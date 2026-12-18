import assert from 'node:assert/strict'
import test from 'node:test'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'
import { createMemoryHistory, createRouter } from 'vue-router'
import { compileScript, compileTemplate, parse } from 'vue/compiler-sfc'

const source = await readFile(new URL('../views/application-center/ProjectApplication/Detail/index.vue', import.meta.url), 'utf8')
const { descriptor } = parse(source)
const { outputFiles } = await build({
  stdin: {
    contents: compileScript(descriptor, { id: 'project-application-detail' }).content + "\nexport { nextTick, ref } from 'vue'",
    resolveDir: fileURLToPath(new URL('../views/application-center/ProjectApplication/Detail/', import.meta.url)),
    loader: 'ts',
  },
  bundle: true, write: false, format: 'esm',
  plugins: [{
    name: 'detail-boundaries',
    setup(plugin) {
      plugin.onResolve({ filter: /vue-router|vue-i18n|@jetlinks|@authentication|useApplicationDeviceBinding|useProjectApplication|useApplicationOpenGuard|\.vue$/ }, args => ({ path: args.path, namespace: 'fixture' }))
      plugin.onLoad({ filter: /.*/, namespace: 'fixture' }, () => ({ contents: `
        export default {};
        export const PageBack = {}, PageChrome = {}, SlantedTabs = {};
        export const useRoute = () => globalThis.syncFixture.route;
        export const useRouter = () => ({ replace: loc => globalThis.syncFixture.redirects.push(loc) });
        export const useAuthStore = () => ({ hasPermission: key => globalThis.syncFixture.grants.value.includes(key) });
        export const useI18n = () => ({ t: key => key });
        export const onlyMessage = text => globalThis.syncFixture.messages.push(text);
        export const useMenuStore = () => ({ getMenu: () => ({ routeName: 'application-center/ProjectApplication' }), jumpPage() {} });
        export const useApplicationDeviceBinding = () => ({});
        export const useApplicationOpenGuard = () => ({ openingApplicationIds: [] });
        export const useProjectApplication = () => globalThis.syncFixture.store;
        export const syncBusinessApplicationCredential = id => globalThis.syncFixture.submit(id);
      ` }))
    },
  }],
})
const { default: Detail, ref, nextTick } = await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].text).toString('base64')}`)
const setupDetail = () => Detail.setup({}, { expose() {} })
const menu = 'application-center/ProjectApplication'
function fixture(grants = ['update']) {
  const calls = [], redirects = []
  const store = {
    applications: [{ id: 'app-1', name: 'App', provider: 'third-party', status: 'enabled' }], details: {}, templates: [],
    loadTemplates: async () => { calls.push('templates') },
    loadApplication: async () => { calls.push('application') },
    loadDetail: async () => { calls.push('detail') },
    updateApplication: async (_id, patch) => { calls.push(patch) },
    removeApplication: async () => { calls.push('delete') },
  }
  return globalThis.syncFixture = {
    route: { name: menu + '/Detail', params: { id: 'app-1', projectId: 'project' }, query: { tab: 'roles', applicationScope: 'scope' } },
    messages: [], calls, redirects, store, grants: ref(grants.map(id => menu + ':' + id)),
  }
}

test('sync blocks duplicate submissions and reports reliable acceptance', async () => {
  let complete
  const calls = []
  const state = fixture()
  const page = setupDetail()
  state.submit = id => {
    calls.push(id)
    return new Promise(resolve => { complete = resolve })
  }
  const pending = page.syncCredential()
  assert.equal(page.syncingCredential.value, true)
  await page.syncCredential()
  assert.deepEqual(calls, ['app-1'])
  assert.deepEqual(globalThis.syncFixture.messages, [])
  complete()
  await pending
  assert.equal(page.syncingCredential.value, false)
  assert.deepEqual(globalThis.syncFixture.messages, ['ProjectApplication.detail.credentialSyncSubmitted'])
})

test('failed submission releases loading and does not report success', async () => {
  const state = fixture()
  const page = setupDetail()
  state.submit = async () => { throw new Error('forbidden') }
  await page.syncCredential()
  assert.equal(page.syncingCredential.value, false)
  assert.deepEqual(globalThis.syncFixture.messages, [])
})

test('summary compiles with the existing edit permission and submission guard', async () => {
  const summary = await readFile(new URL('../views/application-center/ProjectApplication/Detail/components/ApplicationSummary.vue', import.meta.url), 'utf8')
  const { descriptor: component } = parse(summary)
  const script = compileScript(component, { id: 'credential-sync-summary' })
  const compiled = compileTemplate({ source: component.template.content, filename: 'ApplicationSummary.vue', id: 'credential-sync-summary', compilerOptions: { bindingMetadata: script.bindings } })
  assert.deepEqual(compiled.errors, [])
  assert.match(summary, /hasPermission="application-center\/ProjectApplication:update"/)
  assert.match(summary, /:disabled="deleting \|\| syncingCredential"/)
  assert.match(summary, /@click="emits\('sync-credential'\)"/)
})

test('detail route checks edit after menu initialization on direct entry and history navigation', async () => {
  const state = fixture([])
  const history = createMemoryHistory()
  const router = createRouter({ history, routes: [
    { name: menu, path: '/:projectId/open/application', component: {} },
    { name: menu + '/Detail', path: '/:projectId/open/application/Detail/:id', component: Detail },
  ] })
  const list = '/project/open/application'
  const detail = list + '/Detail/app-1?applicationScope=scope&tab=roles'
  let allowed = false
  router.beforeEach(async () => {
    await Promise.resolve()
    state.grants.value = allowed ? [menu + ':update'] : [menu + ':view']
  })
  await router.push(detail)
  assert.equal(router.currentRoute.value.fullPath, list + '?applicationScope=scope')
  allowed = true
  await router.push(detail)
  assert.equal(router.currentRoute.value.path, list + '/Detail/app-1')
  await router.push(list)
  allowed = false
  const settled = new Promise(resolve => {
    const off = router.afterEach(() => { off(); resolve() })
  })
  router.back()
  await settled
  assert.equal(router.currentRoute.value.name, menu)
})

test('denied detail ignores cached data and never starts detail loads', async () => {
  const state = fixture(['view', 'action', 'remove'])
  const page = setupDetail()
  assert.equal(page.application.value, undefined)
  assert.equal(state.redirects.length, 1)
  await page.handleDelete()
  await page.toggleStatus()
  await page.updateSettings({ name: 'Changed' })
  assert.deepEqual(state.calls, [])
})

test('revocation exits detail and stops the pending detail load and saved callbacks', async () => {
  const state = fixture(['update', 'action', 'remove'])
  let release
  state.store.loadApplication = () => new Promise(resolve => { release = resolve })
  const page = setupDetail()
  state.grants.value = []
  release()
  await nextTick()
  await page.handleDelete()
  await page.toggleStatus()
  await page.updateSettings({ name: 'Changed' })
  assert.deepEqual(state.calls, ['templates'])
  assert.equal(page.application.value, undefined)
  assert.equal(state.redirects.length, 1)
})

test('editing detail and confirming destructive actions each check their own grant at submission', async () => {
  const state = fixture(['update'])
  const page = setupDetail()
  await nextTick()
  await page.updateSettings({ name: 'Changed' })
  await page.handleDelete()
  await page.toggleStatus()
  assert.ok(state.calls.some(call => call.name === 'Changed'))
  assert.ok(!state.calls.some(call => call.status || call === 'delete'))
  state.grants.value = ['update', 'remove', 'action'].map(id => menu + ':' + id)
  await page.toggleStatus()
  await page.handleDelete()
  assert.ok(state.calls.some(call => call.status === 'disabled'))
  assert.ok(state.calls.includes('delete'))
})
