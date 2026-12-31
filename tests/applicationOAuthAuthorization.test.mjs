import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import ts from 'typescript'
import { computed, reactive, ref } from 'vue'

const source = readFileSync(new URL('../views/application-center/ThirdPartyApplication/Direct/useDirectDetail.ts', import.meta.url), 'utf8')

function clone(value) {
  return JSON.parse(JSON.stringify(value))
}

function fixture() {
  let latest = {
    id: 'app',
    provider: 'api-application',
    name: 'App',
    configurations: {
      userAuthorization: { enabled: false, redirectUri: 'http://old.example/callback' },
      thirdPartyLinks: [],
    },
  }
  let updateResponse = {}
  const updates = []
  const route = reactive({ params: { id: 'app' }, query: {} })
  const dependencies = {
    vue: { computed, onBeforeUnmount() {}, reactive, ref, watch() {} },
    'vue-router': { useRoute: () => route },
    'vue-i18n': { useI18n: () => ({ t: key => key }) },
    '@jetlinks-web/utils': { onlyMessage() {} },
    '@jetlinks-web-core/store/auth': { useAuthStore: () => ({ hasPermission: () => true }) },
    '@jetlinks-web-core/store/menu': { useMenuStore: () => ({ jumpPage() {} }) },
    './thirdPartyLinks': {
      validLink: value => /^https?:\/\/[^/\\\s]/i.test(value),
      mergeLinks: (application, changes) => ({
        ...application.configurations,
        thirdPartyLinks: [...(application.configurations?.thirdPartyLinks || []), ...changes],
      }),
    },
    '@authentication-manager-ui/api/application-center/apiApplication': {
      getApiApplication: async () => ({ result: clone(latest) }),
      updateApiApplication: async (id, patch) => {
        updates.push({ id, patch: clone(patch) })
        if (updateResponse.success !== false) latest = { ...latest, ...clone(patch) }
        return updateResponse
      },
      deleteApiApplication: async () => ({}),
    },
    '../applicationUtils': {
      apiState: application => application?.state,
      applicationError: error => error?.message || '',
      responseBody: response => response?.result ?? response,
    },
  }
  const js = ts.transpileModule(source, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  }).outputText
  const module = { exports: {} }
  new Function('require', 'module', 'exports', js)(id => {
    assert.ok(id in dependencies, `Unexpected dependency: ${id}`)
    return dependencies[id]
  }, module, module.exports)
  const state = module.exports.useDirectDetail()
  return {
    state,
    latest: value => { latest = clone(value) },
    response: value => { updateResponse = value },
    updates,
    application: () => clone(latest),
  }
}

test('authorization save rejects a changed authorization snapshot', async () => {
  const f = fixture()
  await f.state.load()
  const changed = f.application()
  changed.configurations.userAuthorization.redirectUri = 'http://new.example/callback'
  f.latest(changed)

  assert.equal(await f.state.saveAuthorization({ enabled: true }), false)
  assert.equal(f.updates.length, 0)
  assert.equal(f.state.application.value.configurations.userAuthorization.redirectUri, 'http://new.example/callback')
  assert.equal(f.state.error.value, 'ThirdPartyApplication.oauth.conflict')
})

test('authorization save keeps local state when the API returns a business failure', async () => {
  const f = fixture()
  await f.state.load()
  f.response({ success: false, message: 'denied' })

  assert.equal(await f.state.saveAuthorization({ enabled: true }), false)
  assert.equal(f.updates.length, 1)
  assert.equal(f.state.application.value.configurations.userAuthorization.enabled, false)
  assert.equal(f.state.error.value, 'denied')
})

test('authorization save rejects an enabled configuration without a valid URI', async () => {
  const f = fixture()
  await f.state.load()
  const changed = f.application()
  changed.configurations.userAuthorization.redirectUri = ''
  f.latest(changed)
  f.state.application.value.configurations.userAuthorization.redirectUri = ''

  assert.equal(await f.state.saveAuthorization({ enabled: true }), false)
  assert.equal(f.updates.length, 0)
  assert.equal(f.state.error.value, 'ThirdPartyApplication.oauth.required')
})

test('successful empty API response updates the local authorization state', async () => {
  const f = fixture()
  await f.state.load()

  assert.equal(await f.state.saveAuthorization({ enabled: true }), true)
  assert.equal(f.state.application.value.configurations.userAuthorization.enabled, true)
})

test('unrelated link changes preserve a concurrent authorization update', async () => {
  const f = fixture()
  await f.state.load()
  const changed = f.application()
  changed.configurations.userAuthorization = { enabled: true, redirectUri: 'http://other.example/callback' }
  f.latest(changed)

  assert.equal(await f.state.saveLinks([{ code: 'application-center/ThirdPartyApplication', key: 'home', url: 'http://platform.example' }]), true)
  assert.equal(f.updates[0].patch.configurations.userAuthorization.enabled, true)
})

test('link save rejects empty and invalid changes while allowing removal', async () => {
  const f = fixture()
  await f.state.load()
  const removal = { code: 'application/ability/model', key: 'toolbar', url: '' }
  assert.equal(await f.state.saveLinks([]), false)
  assert.equal(await f.state.saveLinks([removal, { ...removal, key: 'other', url: 'javascript:void(0)' }]), false)
  assert.equal(f.updates.length, 0)
  assert.equal(await f.state.saveLinks([removal]), true)
  assert.equal(f.updates.length, 1)
})
