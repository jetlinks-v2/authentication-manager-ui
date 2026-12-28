import assert from 'node:assert/strict'
import test from 'node:test'
import { build } from 'esbuild'
import * as Vue from 'vue'
import { isEqual } from 'lodash-es'

const root = new URL('../views/system/Basis/', import.meta.url).pathname
const { outputFiles } = await build({
  stdin: { contents: "export * from './identitySettings';export * from './useLoginSettings'", resolveDir: root },
  alias: { '@jetlinks-web-core/components/NotificationConfig/legacy': new URL('../../../jetlinks-web-core/src/components/NotificationConfig/legacy.ts', import.meta.url).pathname },
  platform: 'node', format: 'cjs', bundle: true, packages: 'external', external: ['@jetlinks-web-core/*'], write: false,
})

function fixture(t, { editable = true, get, put } = {}) {
  const calls = []
  let apiUrl = '/api'
  const scope = Vue.effectScope()
  t.after(() => scope.stop())
  const api = {
    vue: { ...Vue, onMounted() {}, onActivated() {}, onDeactivated() {} },
    'vue-i18n': { useI18n: () => ({ t: key => key }) },
    'ant-design-vue': { message: { success() {} } },
    '@jetlinks-web-core/store/user': { useUserStore: () => ({ userInfo: { id: 'manager' } }) },
    '@jetlinks-web-core/store/auth': { useAuthStore: () => ({ hasPermission: code => editable && code === 'system/Basis:update' }) },
    'lodash-es': { isEqual },
    '@jetlinks-web-core/utils/request-context': { getApplicationAccessContext: () => ({ apiUrl }) },
    '@jetlinks-web/core': { Request: class {
      constructor(path) { assert.equal(path, '/user/identity') }
      async get(path, _, options) {
        assert.deepEqual(options, { hiddenError: true })
        calls.push(path)
        return { result: await (get ?? read)(path) }
      }
      async post(path, input, options) {
        assert.deepEqual(options, { hiddenError: true })
        calls.push({ path, input })
        return { result: [{ signName: 'Example' }] }
      }
      async put(path, input, options) {
        assert.deepEqual(options, { hiddenError: true })
        const data = JSON.parse(JSON.stringify(input))
        calls.push({ path, data })
        return { result: put ? await put(path, data) : { ...read(path), version: data.version + 1 } }
      }
    } },
  }
  const mod = {}
  new Function('module', 'require', outputFiles[0].text)(mod, name => api[name])
  return { ...mod.exports, ...scope.run(mod.exports.useLoginSettings), calls, switchContext() { apiUrl = '/other' } }
}

test('channel preview uses identity settings permission and does not submit a save', async t => {
  const f = fixture(t)
  await f.reload()
  f.editChannel('mobile')
  const input = { type: 'sms', provider: 'fixture', configuration: { secret: 'test' } }
  const before = f.calls.length
  assert.deepEqual(await f.queryCommand.value('getSmsSigns', input), [{ signName: 'Example' }])
  assert.deepEqual(f.calls.slice(before), [{ path: '/channels/mobile/command/getSmsSigns/_execute', input }])
  f.cancel()
  assert.equal(f.queryCommand.value, undefined)
})

function read(path) {
  if (path === '/policy') return { version: 3, channels: { mobile: {
    bind: 'enabled', passwordAlias: 'inherit', codeLogin: 'enabled', verify: 'disabled',
  } } }
  const sms = path === '/channels/mobile'
  return { version: 1, mode: sms ? 'managed' : 'custom', available: true, managedAvailable: sms, customAvailable: !sms }
}

test('optional endpoints, forbidden users and read-only access never trigger writes', async t => {
  for (const status of [403, 404]) {
    const f = fixture(t, { get: () => { throw { response: { status } } } })
    await f.reload()
    assert.deepEqual(f.calls, ['/policy'])
    assert.equal(f.settings.value, undefined)
    assert.equal(f.error.value, '')
  }
  const f = fixture(t, { editable: false })
  await f.reload()
  f.editPolicy()
  f.editChannel('mobile')
  await f.save()
  assert.equal(f.policy.value, undefined)
  assert.equal(f.draft.value, undefined)
  assert.deepEqual(f.calls, ['/policy', '/channels/mobile', '/channels/email'])
})

test('policy-only deployments preserve inherited states, absent providers and the original on cancel', async t => {
  const f = fixture(t, { get: path => {
    if (path !== '/policy') throw { status: 404 }
    return { ...read(path), loginEnabled: false }
  } })
  await f.reload()
  assert.equal(f.settings.value.loginEnabled, false)
  assert.equal(f.settings.value.channels.mobile, undefined)
  f.editPolicy()
  f.changePurpose(f.policy.value, 'email', 'bind', true)
  f.cancel()
  assert.deepEqual(f.settings.value.policy, read('/policy'))
  f.editPolicy()
  f.changePurpose(f.policy.value, 'mobile', 'verify', true)
  await f.save()
  const expected = read('/policy')
  expected.channels.mobile.verify = 'enabled'
  assert.deepEqual(f.calls.at(-1), { path: '/policy', data: expected })
  assert.equal(f.settings.value.policy.version, 4)
  assert.equal(f.settings.value.loginEnabled, false)
})

test('a failed channel does not prevent managing the other channel or the policy', async t => {
  const f = fixture(t, { get: path => {
    if (path === '/channels/email') throw { response: { status: 500 } }
    return read(path)
  } })
  await f.reload()
  assert.equal(f.settings.value.channels.email, null)
  f.editChannel('email')
  assert.equal(f.draft.value, undefined)
  f.editChannel('mobile')
  f.draft.value.mode = 'disabled'
  await f.save()
  assert.equal(f.settings.value.channels.mobile.version, 2)
  f.editPolicy()
  f.changePurpose(f.policy.value, 'mobile', 'verify', true)
  await f.save()
  assert.equal(f.settings.value.policy.version, 4)
})

test('channel writes are independent, strip credentials when switching modes and reset on close', async t => {
  const f = fixture(t)
  await f.reload()
  f.editChannel('email')
  const fields = { host: 'mail.example.org', username: 'test', password: 'dummy', sender: 'me', subject: 'Sign in' }
  Object.assign(f.draft.value.configuration, fields)
  const before = f.calls.length
  for (const [port, subject] of [[0, 'Test'], [65536, 'Test'], [465, '${code}']]) {
    f.draft.value.configuration.port = port
    f.draft.value.template.subject = subject
    await f.save()
    assert.equal(f.error.value, 'invalid')
    assert.equal(f.calls.length, before)
  }
  f.draft.value.template.subject = fields.subject
  await f.save()
  assert.deepEqual(f.calls.at(-1), { path: '/channels/email', data: {
    version: 1, mode: 'custom', channelProvider: 'embedded', template: { subject: 'Sign in' },
    configuration: { host: fields.host, username: 'test', password: 'dummy', sender: 'me', port: 465, ssl: true },
  } })
  assert.equal(f.settings.value.channels.mobile.version, 1)
  assert.equal(f.settings.value.policy.version, 3)
  f.editChannel('email')
  assert.deepEqual(f.draft.value.configuration, { port: 465 })
  Object.assign(f.draft.value.configuration, fields)
  f.draft.value.template.subject = fields.subject
  f.draft.value.mode = 'disabled'
  await f.save()
  assert.deepEqual(f.calls.at(-1), { path: '/channels/email', data: { version: 2, mode: 'disabled' } })
  f.editChannel('mobile')
  const mobile = f.draft.value
  const meta = f.selected.value
  f.cancel()
  assert.equal(f.draft.value, undefined)
  const sms = { regionId: 'cn-hangzhou', accessKeyId: 'id', secret: 'dummy', signName: 'Example', code: 'SMS_1' }
  assert.equal(mobile.channelProvider, 'aliyunSms')
  assert.deepEqual(f.channelPayload({ ...mobile, mode: 'custom', configuration: sms, template: sms }, 0, meta), {
    version: 0, mode: 'custom', channelProvider: 'aliyunSms',
    configuration: { regionId: sms.regionId, accessKeyId: 'id', secret: 'dummy' },
    template: { signName: 'Example', code: 'SMS_1' },
  })
  assert.deepEqual(f.channelPayload({ provider: 'mobile', mode: 'managed', fields: sms }, 0), { version: 0, mode: 'managed' })
})

test('SMS uses the selected provider, including deployments without provider metadata', async t => {
  const f = fixture(t, { get: path => path === '/channels/mobile'
    ? { ...read(path), customAvailable: true, channelProviders: ['aliyunSms', 'other'] }
    : read(path) })
  await f.reload()
  assert.deepEqual(f.channelProviders('mobile', read('/channels/mobile')).map(p => p.id), ['aliyunSms'])
  assert.deepEqual(f.channelProviders('mobile', { channelProviders: [] }), [])
  f.editChannel('mobile')
  assert.equal(f.draft.value.channelProvider, 'aliyunSms')
  f.draft.value.mode = 'custom'
  f.draft.value.channelProvider = 'other'
  await f.save()
  assert.equal(f.calls.at(-1).data.channelProvider, 'other')
})

test('provider metadata selects fields independently and changing providers drops the old draft', async t => {
  const providerMetadata = ['first', 'second'].map(id => ({ id, type: 'sms', name: id,
    configuration: [{ id: 'token', type: 'password' }], template: [{ id: 'number', type: 'string' }] }))
  const f = fixture(t, { get: path => path === '/channels/mobile'
    ? { ...read(path), customAvailable: true, providerMetadata } : read(path) })
  await f.reload()
  f.editChannel('mobile')
  const draft = f.draft.value
  assert.equal(draft.channelProvider, 'first')
  draft.mode = 'custom'
  draft.configuration.token = 'previous'
  draft.template.number = 'old'
  f.selectProvider(draft, 'second')
  assert.deepEqual(draft.configuration, {})
  assert.deepEqual(draft.template, {})
  draft.configuration = { token: 'new', extra: 'discard' }
  draft.template = { number: 'N_1', sendTo: 'discard' }
  await f.save()
  assert.deepEqual(f.calls.at(-1).data, { version: 1, mode: 'custom', channelProvider: 'second',
    configuration: { token: 'new' }, template: { number: 'N_1' } })
  assert.deepEqual(f.channelProviders('mobile', { providerMetadata: [], channelProviders: ['previous'] }), [])
})

test('custom email uses the configured code variable and never leaks a stale body to other modes', async t => {
  const f = fixture(t)
  const text = 'Test\n${pin}'
  assert.equal(f.validEmailText(text, '${pin}'), true)
  for (const invalid of ['', '${code}', '${pin} ${url}', '${pin} {', 'x'.repeat(1000) + '${pin}']) {
    assert.equal(f.validEmailText(invalid, '${pin}'), false)
  }
  await f.reload()
  f.editChannel('email')
  const draft = f.draft.value
  draft.template = { subject: 'Test', text }
  draft.customText = true
  assert.deepEqual(f.channelPayload(draft, 1, f.selected.value).template, { subject: 'Test', text })
  draft.customText = false
  assert.deepEqual(f.channelPayload(draft, 1, f.selected.value).template, { subject: 'Test' })
  draft.mode = 'managed'
  assert.deepEqual(f.channelPayload(draft, 1), { mode: 'managed', version: 1 })
})

test('conflicts require refresh, and a context change cannot submit an old draft', async t => {
  const f = fixture(t, { put: () => { throw { response: { status: 409 } } } })
  await f.reload()
  f.editChannel('email')
  await f.save()
  assert.equal(f.error.value, 'conflict')
  await f.save()
  await f.reload()
  assert.equal(f.draft.value, undefined)
  f.editPolicy()
  f.switchContext()
  await f.save()
  assert.equal(f.policy.value, undefined)
  assert.equal(f.calls.filter(call => call.data).length, 1)
})

test('late settings cannot overwrite a newer context response', async t => {
  let release
  const first = new Promise(resolve => { release = resolve })
  let count = 0
  const f = fixture(t, { get: path => count++ === 0 ? first : read(path) })
  const previous = f.reload()
  f.switchContext()
  await f.reload()
  release({ version: 8, channels: {} })
  await previous
  assert.equal(f.settings.value.policy.version, 3)
})
