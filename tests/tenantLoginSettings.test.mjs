import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import test from 'node:test'
import { build } from 'esbuild'
import { effectScope, ref } from 'vue'

const moduleRoot = fileURLToPath(new URL('..', import.meta.url))
const { outputFiles } = await build({
  alias: { '@authentication-manager-ui': moduleRoot },
  bundle: true,
  write: false,
  platform: 'node',
  format: 'esm',
  plugins: [{
    name: 'tenant-settings-request-boundary',
    setup(plugin) {
      plugin.onResolve({ filter: /^vue$/ }, () => ({ path: import.meta.resolve('vue'), external: true }))
      plugin.onResolve({ filter: /^@jetlinks-web\/core$/ }, () => ({ path: 'requestFixture', namespace: 'test' }))
      plugin.onLoad({ filter: /.*/, namespace: 'test' }, () => ({
        contents: 'export const requests = []; export const request = Object.fromEntries(["get", "put", "post"].map(method => [method, (...args) => new Promise((resolve, reject) => requests.push({ method, args, resolve, reject }))]));',
      }))
    },
  }],
  stdin: {
    contents: `export * from ${JSON.stringify(`${moduleRoot}views/system/ThirdPartyLogin/useTenantLoginSettings.ts`)}; export { requests } from '@jetlinks-web/core'`,
    resolveDir: moduleRoot,
  },
})
const { loadLoginNotifyOptions, matchingLoginTemplates, requests, useTenantLoginSettings } =
  await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].text).toString('base64')}`)

const settle = () => new Promise(setImmediate)
const takeRequest = () => requests.shift()

test('a scope switch clears old settings and ignores a delayed result', async (t) => {
  const scope = effectScope()
  t.after(() => scope.stop())
  const tenant = ref('A')
  const state = scope.run(() => useTenantLoginSettings(tenant))
  const a = takeRequest()
  tenant.value = 'B'
  const b = takeRequest()
  assert.equal(a.args[0], '/tenant/login/settings')
  assert.equal(a.args[2].signal.aborted, true)

  b.resolve({ result: [{ channel: 'sms', notifierId: 'B-sms', enabled: true }] })
  await settle()
  a.resolve({ result: [{ channel: 'sms', notifierId: 'A-sms', enabled: true }] })
  await settle()
  assert.equal(state.settings.value[0].notifierId, 'B-sms')
})

test('settings stay hidden when the server denies access', async (t) => {
  const scope = effectScope()
  t.after(() => scope.stop())
  const state = scope.run(() => useTenantLoginSettings(ref('A')))
  takeRequest().reject({ response: { status: 403 } })
  await settle()
  assert.deepEqual(state.settings.value, [])
  assert.equal(state.failed.value, false)
})

test('SaaS project settings use the control token and explicit project path', async (t) => {
  const scope = effectScope()
  t.after(() => scope.stop())
  const project = ref('project A')
  const state = scope.run(() => useTenantLoginSettings(project, () => project.value))
  const read = takeRequest()
  assert.equal(read.args[0], '/saas/project/project%20A/login-settings')
  assert.deepEqual({
    projectContext: read.args[2].projectContext,
    applicationScope: read.args[2].applicationScope,
    tenantDomain: read.args[2].tenantDomain,
  }, { projectContext: false, applicationScope: false, tenantDomain: false })
  read.resolve({ result: [{ channel: 'email', enabled: false }] })
  await settle()

  const saved = state.save({ channel: 'email', enabled: false })
  const update = takeRequest()
  assert.equal(update.args[0], '/saas/project/project%20A/login-settings/email')
  assert.equal(update.args[2].projectContext, false)
  update.reject({ response: { status: 403 } })
  await assert.rejects(saved)
  assert.equal(requests.length, 0, 'a denied control request is not retried against the runtime')
})

test('an application context does not request tenant settings', async (t) => {
  const scope = effectScope()
  t.after(() => scope.stop())
  const state = scope.run(() => useTenantLoginSettings(ref('application'), () => undefined, () => false))
  await settle()
  assert.deepEqual(state.settings.value, [])
  assert.equal(requests.length, 0)
})

test('saving a channel reloads its authoritative usage and settings', async (t) => {
  const scope = effectScope()
  t.after(() => scope.stop())
  const state = scope.run(() => useTenantLoginSettings(ref('A')))
  takeRequest().resolve({ result: [{ channel: 'wechat', enabled: false }] })
  await settle()
  const policy = { channel: 'wechat', enabled: true, applicationId: 'A-wechat', rateLimit: 4, rateWindowSeconds: 60 }
  const saved = state.save(policy)
  const update = takeRequest()
  assert.equal(update.method, 'put')
  assert.deepEqual(update.args.slice(0, 2), ['/tenant/login/settings/wechat', policy])
  assert.equal(state.settings.value[0].enabled, false)
  update.resolve({ success: true })
  await settle()
  takeRequest().resolve({ result: [{ ...policy, used: 3 }] })
  assert.equal(await saved, true)
  assert.equal(state.settings.value[0].used, 3)
})

test('notification choices project display fields and require provider, type and account match', async () => {
  const options = loadLoginNotifyOptions('sms')
  const configRequest = takeRequest()
  const templateRequest = takeRequest()
  assert.equal(configRequest.args[0], '/notifier/config/_query')
  assert.equal(templateRequest.args[0], '/notifier/template/_query')
  assert.deepEqual(configRequest.args[1].includes, ['id', 'name', 'type', 'provider'])
  assert.deepEqual(templateRequest.args[1].includes, ['id', 'name', 'type', 'provider', 'configId'])
  const config = { id: 'A-sms', type: { value: 'sms' }, provider: 'sole-provider' }
  const template = { id: 'matching', configId: config.id, type: 'sms', provider: { value: 'sole-provider' } }
  configRequest.resolve({ result: { data: [config, { ...config, id: 'A-email', type: 'email' }] } })
  templateRequest.resolve({ result: { data: [
    template,
    { ...template, id: 'wrong-account', configId: 'B-sms' },
    { ...template, id: 'wrong-provider', provider: 'other-sms-provider' },
    { ...template, id: 'wrong-type', type: 'email' },
  ] } })
  const { configs, templates } = await options
  assert.deepEqual(configs, [config])
  assert.deepEqual(matchingLoginTemplates(config, templates), [template])
})
