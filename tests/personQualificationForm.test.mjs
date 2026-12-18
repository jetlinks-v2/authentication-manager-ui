import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import test from 'node:test'
import { transformSync } from 'esbuild'

const require = createRequire(import.meta.url)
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

test('the date form validates the period and retains a stored date on a clear event', () => {
  const dates = []
  const form = usePersonQualificationForm({ name: 'Electrician', validFrom: 1000 }, draft => dates.push(draft))
  form.changeDate('validFrom', null)
  assert.equal(form.draft.validFrom.valueOf(), 1000)
  const dayjs = require('dayjs')
  form.changeDate('validTo', dayjs(999))
  form.submit()
  assert.equal(form.dateError.value, 'invalidPeriod')
  assert.equal(dates.length, 0)
  form.changeDate('validTo', dayjs(2000))
  form.submit()
  assert.deepEqual([dates[0].validFrom, dates[0].validTo], [1000, 2000])
})

test('new certificates require an expiry choice and never submit hidden legacy fields', () => {
  const saved = []
  const form = usePersonQualificationForm(undefined, draft => saved.push(draft))
  form.draft.name = 'Certificate'
  form.submit()
  assert.equal(form.dateError.value, 'expiryRequired')
  assert.equal(saved.length, 0)
  const day = require('dayjs')('2027-01-05')
  form.changeDate('validTo', day)
  form.submit()
  const expected = { name: 'Certificate', certificateNo: '', attachments: [] }
  assert.deepEqual(saved[0], { ...expected, validTo: day.endOf('day').valueOf() })
  form.permanent.value = true
  form.submit()
  assert.deepEqual(saved[1], expected)
})
