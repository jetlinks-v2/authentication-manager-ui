import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import test from 'node:test'
import dayjs from 'dayjs'
import { createSSRApp } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { createDashboardLoader, passthrough } from '../../../jetlinks-web-core/tests/helpers/dashboardRuntime.mjs'

const load = createDashboardLoader({
  '@jetlinks-web-core/components/Upload/utils': { createFileUploadCustomRequest: () => () => undefined },
  'vue-i18n': {
    useI18n: () => ({
      t: (key, values) => values?.from ? `${key.split('.').at(-1)}:${values.from}` : key.split('.').at(-1),
    }),
  },
})
const personFile = name => fileURLToPath(new URL('../views/system/Department/person/' + name, import.meta.url))
const { usePersonQualificationForm } = load(personFile('usePersonQualificationForm.ts'))

test('create and edit show the same qualification fields in order and expose legacy start boundary hint', async () => {
  const Form = load(personFile('PersonQualificationForm.vue')).default
  const validFrom = dayjs('2027-01-02 08:00').valueOf()
  for (const record of [undefined, { name: 'Electrician', type: 'Trade', validFrom }]) {
    const app = createSSRApp(Form, { record, names: [], saving: false })
    for (const name of ['a-form', 'a-form-item', 'a-form-item-rest', 'a-auto-complete', 'a-input',
      'a-date-picker', 'a-checkbox', 'a-upload', 'a-button', 'AIcon', 'a-flex', 'j-permission-button']) {
      app.component(name, passthrough(name))
    }
    const html = await renderToString(app)
    assert.deepEqual(Array.from(html.matchAll(/<a-form-item\b[^>]* label="([^"]+)"/g), match => match[1]),
      ['certificate', 'validTo', 'optionalNumber', 'optionalPhoto'])
    if (record) {
      assert.match(html, /help="periodFrom:2027-01-02 08:00"/)
    } else {
      assert.doesNotMatch(html, /periodFrom:/)
    }
  }
})

test('parallel upload events preserve each result and save just the file references', () => {
  const uploads = []
  const form = usePersonQualificationForm(undefined, draft => uploads.push(draft))
  form.permanent.value = true
  form.draft.name = ' Electrician '
  const pending = (uid, name) => ({ uid, name, status: 'uploading' })
  const first = pending('one', 'first.pdf')
  const second = pending('two', 'second.pdf')
  const start = [first, second]

  form.updateFiles({ file: first, fileList: start })
  form.updateFiles({ file: second, fileList: start })
  form.submit()
  assert.equal(uploads.length, 0)

  const done = { ...first, status: 'done', response: {
    success: true, result: { id: 'f-one', name: 'proof.pdf', accessUrl: 'unused', others: { accessKey: 'unused' } },
  } }
  const failed = { ...second, status: 'done', response: { success: false } }
  form.updateFiles({ file: done, fileList: [done, second] })
  form.updateFiles({ file: failed, fileList: [first, failed] })
  assert.equal(form.uploading.value, false)
  assert.equal(form.uploadFailed.value, true)
  assert.deepEqual(form.files.value.map(file => file.status), ['done', 'error'])
  form.submit()
  assert.equal(uploads.length, 0)

  form.updateFiles({ file: { ...failed, status: 'removed' }, fileList: [done] })
  form.updateFiles({ file: failed, fileList: [done, failed] })
  form.submit()
  assert.equal(uploads[0].name, 'Electrician')
  assert.deepEqual(uploads[0].attachments, [{ id: 'f-one', name: 'proof.pdf' }])
})

test('editing a certificate preserves legacy details and validates changed dates against its original start', () => {
  const saved = []
  const record = {
    name: 'Electrician', certificateNo: 'E1', type: 'Trade', issuerName: 'Board', description: 'Original',
    validFrom: dayjs('2027-01-02 08:00').valueOf(), validTo: dayjs('2027-01-10 12:30').valueOf(),
    attachments: [{ id: 'old', name: 'proof.pdf' }],
  }
  const form = usePersonQualificationForm(record, draft => saved.push(draft))
  assert.equal(form.permanent.value, false)
  assert.equal(form.disabledExpiryDate(dayjs('2027-01-01')), true)
  assert.equal(form.disabledExpiryDate(dayjs('2027-01-02')), false)
  assert.equal(form.disabledExpiryDate(dayjs('2027-01-03')), false)
  assert.equal(usePersonQualificationForm(undefined, () => {}).disabledExpiryDate(dayjs('2027-01-01')), false)
  form.changeExpiry(null)
  assert.equal(form.draft.validTo.valueOf(), record.validTo)
  form.changeExpiry(dayjs('2027-01-01'))
  form.submit()
  assert.equal(form.dateError.value, 'invalidPeriod')
  assert.equal(saved.length, 0)
  form.changeExpiry(dayjs('2027-01-10'))
  form.submit()
  assert.deepEqual(saved[0], record)
  form.changeExpiry(dayjs('2027-01-02'))
  form.submit()
  assert.deepEqual(saved[1], { ...record, validTo: dayjs('2027-01-02').endOf('day').valueOf() })
})

test('editing the number keeps hidden details intact without submitting record identifiers', () => {
  const saved = []
  const record = {
    name: 'Electrician', type: 'Trade', issuerName: 'Board', description: ' Original ',
    validFrom: dayjs('2027-01-02 08:00').valueOf(), validTo: dayjs('2027-01-10 12:30').valueOf(),
    attachments: [],
  }
  const form = usePersonQualificationForm({ ...record, id: 'q1', personId: 'p1' }, draft => saved.push(draft))
  form.draft.certificateNo = ' E2 '
  form.submit()
  assert.deepEqual(saved, [{ ...record, certificateNo: 'E2' }])
})

test('editing a permanent certificate preselects no expiry and requires a date when unchecked', () => {
  const saved = []
  const form = usePersonQualificationForm({ name: 'Electrician' }, draft => saved.push(draft))
  assert.equal(form.permanent.value, true)
  form.submit()
  assert.equal('validTo' in saved[0], false)
  form.permanent.value = false
  form.submit()
  assert.equal(form.dateError.value, 'expiryRequired')
  assert.equal(saved.length, 1)
  const day = dayjs('2027-01-05')
  form.changeExpiry(day)
  form.submit()
  assert.equal(saved[1].validTo, day.endOf('day').valueOf())
})

test('new certificates require an expiry choice and never submit hidden legacy fields', () => {
  const saved = []
  const form = usePersonQualificationForm(undefined, draft => saved.push(draft))
  form.draft.name = 'Certificate'
  form.submit()
  assert.equal(form.dateError.value, 'expiryRequired')
  assert.equal(saved.length, 0)
  const day = dayjs('2027-01-05')
  form.changeExpiry(day)
  form.submit()
  const expected = { name: 'Certificate', certificateNo: '', attachments: [] }
  assert.deepEqual(saved[0], { ...expected, validTo: day.endOf('day').valueOf() })
  form.permanent.value = true
  form.submit()
  assert.deepEqual(saved[1], expected)
})
