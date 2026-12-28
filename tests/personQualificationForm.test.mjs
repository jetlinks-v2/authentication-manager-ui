import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import test from 'node:test'
import { transformSync } from 'esbuild'

const require = createRequire(import.meta.url)
const dayjs = require('dayjs')
const source = new URL('../views/system/Department/person/usePersonQualificationForm.ts', import.meta.url)
const compiled = transformSync(readFileSync(source, 'utf8'), { loader: 'ts', format: 'cjs' })
const module = { exports: {} }
const load = new Function('require', 'module', 'exports', compiled.code)
load(id => id === '@jetlinks-web-core/components/Upload/utils'
  ? { createFileUploadCustomRequest: () => () => undefined }
  : require(id), module, module.exports)
const { usePersonQualificationForm } = module.exports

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

test('editing a certificate exposes and submits changed legacy fields and start date', () => {
  const saved = []
  const record = {
    name: 'Electrician', type: 'Trade', issuerName: 'Board', description: 'Original',
    validFrom: dayjs('2027-01-02 08:00').valueOf(), validTo: dayjs('2027-01-10 12:30').valueOf(),
    attachments: [],
  }
  const form = usePersonQualificationForm(record, draft => saved.push(draft))
  form.draft.type = 'Safety'
  form.draft.issuerName = 'New Board'
  form.draft.description = 'Updated'
  form.changeStart(dayjs('2027-01-05'))
  form.submit()
  assert.equal(saved.length, 1)
  assert.equal(saved[0].type, 'Safety')
  assert.equal(saved[0].issuerName, 'New Board')
  assert.equal(saved[0].description, 'Updated')
  assert.equal(saved[0].validFrom, dayjs('2027-01-05').startOf('day').valueOf())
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
