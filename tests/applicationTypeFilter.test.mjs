import assert from 'node:assert/strict'
import test, { beforeEach } from 'node:test'
import { readFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'
import { createSSRApp, h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { parse, compileScript } from 'vue/compiler-sfc'

const moduleRoot = fileURLToPath(new URL('..', import.meta.url))
const coreRoot = fileURLToPath(new URL('../../../jetlinks-web-core/src/', import.meta.url))
const fixtures = {
  'test-runtime': `
    import { createI18n } from 'vue-i18n';
    import zh from ${JSON.stringify(`${moduleRoot}/locales/lang/zh.json`)};
    import en from ${JSON.stringify(`${moduleRoot}/locales/lang/en.json`)};
    import ja from ${JSON.stringify(`${moduleRoot}/locales/lang/ja.json`)};
    export const i18n = createI18n({ legacy: false, locale: 'zh', messages: { zh, en, ja }, missingWarn: false, fallbackWarn: false });
    export const api = { applications: [], templates: [], queryApplications: async () => ({ result: [] }), queryTemplates: async () => ({ result: [] }) };
  `,
  '@jetlinks-web-core/locales': "export { i18n as default } from 'test-runtime';",
  '@jetlinks-web-core/utils': 'export const onlyMessage = () => {};',
  '@jetlinks-web/utils': 'export const onlyMessage = () => {};',
  '@jetlinks-web-core/api/comm': "export const getFileReadUrl = url => '/preview?' + new URLSearchParams({ url })",
  '@jetlinks-web-core/store/menu': 'export const useMenuStore = () => ({ jumpPage() {} });',
  '@jetlinks-web-core/store/auth': 'export const useAuthStore = () => ({ hasPermission: () => false });',
  '@jetlinks-web-core/store/user': "export const useUserStore = () => ({ userInfo: { id: 'user' } });",
  '@jetlinks-web-core/components/AssetOwnershipCondition': "export const createAssetOwnershipField = () => ({ dataIndex: 'assetOwnership' });",
  'vue-router': 'export const useRoute = () => ({ query: {} }); export const useRouter = () => ({ replace() {} });',
  './ownershipSelectors': 'export const createOwnershipCreatorSelector = () => {};',
  './useApplicationOpenGuard': "import { ref } from 'vue'; export const useApplicationOpenGuard = () => ({ openingApplicationIds: ref([]), openApplication() {} });",
  './applicationUserService': 'export const bindProjectUsersToBusinessApplication = () => {}; export const loadBusinessApplicationUsers = () => []; export const unbindProjectUsersFromBusinessApplication = () => {}; export const updateBoundBusinessApplicationUser = () => {};',
  './applicationRoleService': 'export const deleteBusinessApplicationRoleEntity = () => {}; export const loadBusinessApplicationRoles = () => []; export const saveBusinessApplicationRole = () => {};',
  '@jetlinks-web-core/components/CardBox/index.vue': "import { h } from 'vue'; export default { setup: (_, { slots }) => () => h('article', slots.content?.()) };",
  '@jetlinks-web-core/components/CardBox/CardAvatar.vue': 'export default { render: () => null };',
  '@authentication-manager-ui/api/application-center/businessApplication': `
    import { api } from 'test-runtime';
    export const queryBusinessApplications = query => { api.applications.push(JSON.parse(JSON.stringify(query))); return api.queryApplications(query); };
    export const queryBusinessApplicationTemplates = query => { api.templates.push(structuredClone(query)); return api.queryTemplates(query); };
    export const createBusinessApplication = payload => api.create(payload);
    export const deleteBusinessApplication = async () => {};
    export const getBusinessApplication = id => api.get(id);
    export const getBusinessApplicationTemplateMenus = async () => ({});
    export const updateBusinessApplication = async () => ({});
  `,
}
const { outputFiles } = await build({
  stdin: {
    contents: `
      export * from './views/application-center/ProjectApplication/applicationModel';
      export { useProjectApplication } from './views/application-center/ProjectApplication/useProjectApplication';
      export { useApplicationList } from './views/application-center/ProjectApplication/useApplicationList';
      export { default as Card } from './views/application-center/ProjectApplication/components/ApplicationCard.vue';
      export { api, i18n } from 'test-runtime';
    `,
    resolveDir: moduleRoot,
  },
  bundle: true, write: false, format: 'esm', loader: { '.png': 'dataurl' },
  plugins: [{ name: 'application-type-boundaries', setup(plugin) {
    plugin.onResolve({ filter: /^(vue|vue-i18n)$/ }, args => ({ path: import.meta.resolve(args.path), external: true }))
    plugin.onResolve({ filter: /.*/ }, args => Object.hasOwn(fixtures, args.path) ? { path: args.path, namespace: 'fixture' } : undefined)
    plugin.onResolve({ filter: /^@jetlinks-web-core\/layout\/runtime\/layoutVariant$/ }, () => ({ path: `${coreRoot}/layout/runtime/layoutVariant.ts` }))
    plugin.onLoad({ filter: /.*/, namespace: 'fixture' }, args => ({ contents: fixtures[args.path], resolveDir: moduleRoot }))
    plugin.onLoad({ filter: /\.vue$/ }, async args => {
      const { descriptor } = parse(await readFile(args.path, 'utf8'), { filename: args.path })
      return { contents: compileScript(descriptor, { id: args.path, inlineTemplate: true }).content, loader: 'ts', resolveDir: dirname(args.path) }
    })
  }}],
})
const { buildApplicationTerms, useProjectApplication, useApplicationList, Card, api, i18n } = await import(
  `data:text/javascript;base64,${Buffer.from(outputFiles[0].text).toString('base64')}`,
)
const store = useProjectApplication()
const templateRows = [
  { id: 'business', name: '内部模板', code: 'business', provider: 'official' },
  { id: 'third', name: '外部模板', code: 'third', provider: 'third-party' },
  { id: 'legacy', name: '历史模板', code: 'legacy' },
  { id: 'empty', name: '空类型模板', code: 'empty', provider: '' },
  { id: 'custom', name: '扩展模板', code: 'custom', provider: 'custom' },
]
const scope = { column: 'templateId', termType: 'in', value: ['third'] }
const empty = { terms: [] }
const external = { id: 'external', name: 'External', templateId: 'third' }
const internal = { id: 'old', name: 'Old', templateId: 'business' }
const deferred = () => {
  let resolve, reject
  const promise = new Promise((yes, no) => { resolve = yes; reject = no })
  return { promise, resolve, reject }
}
beforeEach(() => {
  store.applications.splice(0)
  store.templates.splice(0)
  api.applications.length = 0
  api.templates.length = 0
  api.create = async () => ({ success: true })
  api.get = async () => ({ result: external })
  api.queryApplications = async () => ({ result: [] })
  api.queryTemplates = async () => ({ result: templateRows })
  i18n.global.locale.value = 'zh'
})

test('fixed template scope includes disabled third-party templates and never sends an empty IN', () => {
  assert.deepEqual(buildApplicationTerms(empty, templateRows), [scope])
  assert.deepEqual(buildApplicationTerms(empty, [...templateRows, {
    id: 'disabled', provider: 'third-party', disabled: true,
  }]), [{ ...scope, value: ['third', 'disabled'] }])
  assert.deepEqual(buildApplicationTerms(empty, [templateRows[0]]), [{ column: 'templateId', termType: 'isnull', value: 1 }])
})

test('groups the full user expression so a top-level OR cannot bypass template scope', () => {
  const filters = { terms: [
    { column: 'name', termType: 'like', value: '%test%' },
    { type: 'or', terms: [
      { column: 'state', termType: 'eq', value: 'enabled' },
      { type: 'and', column: 'id', termType: 'assets', value: { creator: 'user' } },
    ] },
  ] }
  const original = structuredClone(filters)
  assert.deepEqual(buildApplicationTerms(filters, templateRows), [scope, { type: 'and', terms: original.terms }])
  assert.deepEqual(filters, original)
})

async function createList() {
  let list
  const host = createSSRApp({ setup() { list = useApplicationList(); return () => null } })
  host.use(i18n)
  await renderToString(host)
  return list
}

test('list filters and cards exclude historical providers even after detail cache writes', async () => {
  const list = await createList()
  assert.deepEqual(list.filterFields.value.map(field => field.dataIndex), ['assetOwnership', 'name'])
  api.queryApplications = async () => ({ result: [internal, external, { ...internal, templateId: 'missing' }] })
  await store.loadApplications(empty)
  assert.deepEqual(store.applications.map(item => item.id), ['external'])
  api.get = async () => ({ result: internal })
  await store.loadApplication(internal.id)
  assert.deepEqual(list.cardItems.value.map(item => item.application.id), ['external'])
})

test('status segments preserve all scoped counts and never resubmit the search', async () => {
  const list = await createList()
  const counts = () => list.statusOptions.value.map(option => [option.value, option.payload.count])
  const disabled = { ...external, id: 'other', state: { value: 'disabled', text: '無効' } }
  api.queryApplications = async () => ({ result: [external, disabled, internal] })
  assert.equal(list.loading.value, true)
  assert.equal(list.loaded.value, false)
  await list.refresh()
  assert.equal(list.loaded.value, true)
  assert.equal(list.hasFilters.value, false)
  for (const [status, id] of [['enabled', external.id], ['disabled', disabled.id]]) {
    list.statusFilter.value = status
    assert.equal(list.hasFilters.value, true)
    assert.deepEqual(list.cardItems.value.map(item => item.application.id), [id])
    assert.deepEqual(counts(), [['all', 2], ['enabled', 1], ['disabled', 1]])
  }
  list.clearFilters()
  assert.equal(list.cardItems.value.length, 2)
  assert.equal(api.applications.length, 1)

  const terms = [{ column: 'name', termType: 'like', value: '%External%' }]
  list.filterTerms.value = terms
  assert.equal(list.hasFilters.value, false)
  api.queryApplications = async () => ({ result: [external] })
  list.statusFilter.value = 'disabled'
  await list.handleSearch({ filter: { terms } })
  assert.deepEqual(api.applications.at(-1).terms, [scope, { type: 'and', terms }])
  assert.equal(list.cardItems.value.length, 0)
  assert.deepEqual(counts(), [['all', 1], ['enabled', 1], ['disabled', 0]])

  api.queryApplications = async () => ({ result: [external, disabled] })
  await list.clearFilters()
  await list.handleSearch({ filter: empty })
  assert.equal(list.statusFilter.value, 'all')
  assert.deepEqual(list.filterTerms.value, [])
  assert.equal(list.hasFilters.value, false)
  assert.equal(list.cardItems.value.length, 2)
  assert.deepEqual(api.applications.at(-1).terms, [scope])
  assert.equal(api.applications.length, 3)
})

test('initial failure, retry and stale responses do not produce a false empty state', async () => {
  const list = await createList()
  api.queryApplications = async () => { throw new Error('failed') }
  await list.refresh()
  assert.equal(list.loadFailed.value, true)
  assert.equal(list.loaded.value, false)
  const stale = deferred()
  const started = deferred()
  api.queryApplications = () => { started.resolve(); return stale.promise }
  const retry = list.refresh()
  await started.promise
  assert.equal(list.loadFailed.value, false)
  assert.equal(list.loading.value, true)
  api.queryApplications = async () => ({ result: [external] })
  await list.refresh()
  stale.reject(new Error('stale'))
  await retry
  assert.equal(list.loading.value, false)
  assert.equal(list.loadFailed.value, false)
  assert.equal(list.loaded.value, true)
  assert.equal(list.cardItems.value.length, 1)
})

test('card label uses the template name and omits missing or blank names in all locales', async () => {
  for (const locale of ['zh', 'en', 'ja']) {
    i18n.global.locale.value = locale
    const template = templateRows[1]
    const html = await renderCard({ application: external, template })
    assert.ok(html.includes(`title="${template.name}"`), html)
    assert.ok(html.includes(`>${template.name}<`), html)
    for (const name of ['', '  ', undefined]) {
      assert.doesNotMatch(await renderCard({ application: external, template: { name } }), /application-card__template/)
    }
  }
})

test('initial and cleared searches always wait for templates and apply the same scope', async () => {
  const pending = deferred()
  api.queryTemplates = () => pending.promise
  api.queryApplications = async () => ({ result: [external] })
  const loadingTemplates = store.loadTemplates()
  const loadingApplications = store.loadApplications(empty)
  assert.equal(api.templates.length, 1)
  assert.equal(api.applications.length, 0)
  pending.resolve({ result: templateRows })
  await Promise.all([loadingTemplates, loadingApplications])
  await store.loadApplications(empty)
  assert.deepEqual(api.applications.map(query => query.terms), [[scope], [scope]])
  assert.equal(store.applications[0].provider, 'third-party')
})

test('template failures stop list queries, retry with no third-party templates stays empty', async () => {
  api.queryTemplates = async () => { throw new Error('offline') }
  await assert.rejects(store.loadApplications(empty), /offline/)
  api.queryTemplates = async () => ({ success: false, message: 'forbidden', result: [] })
  await assert.rejects(store.loadApplications(empty), /forbidden/)
  api.queryTemplates = async () => ({ result: {} })
  await assert.rejects(store.loadApplications(empty))
  assert.equal(api.applications.length, 0)
  api.queryTemplates = async () => ({ result: [templateRows[0]] })
  api.queryApplications = async () => ({ result: [internal, external] })
  await store.loadApplications(empty)
  assert.deepEqual(api.applications[0].terms, [{ column: 'templateId', termType: 'isnull', value: 1 }])
  assert.equal(store.applications.length, 0)
})

test('latest filters win both before and after the application request starts', async () => {
  const pending = deferred()
  const started = deferred()
  api.queryApplications = async query => {
    if (query.terms.length === 1) return { result: [external] }
    started.resolve()
    return pending.promise
  }
  const filters = { terms: [{ column: 'name', termType: 'like', value: '%old%' }] }
  await Promise.all([store.loadApplications(filters), store.loadApplications(empty)])
  assert.equal(api.applications.length, 1)
  const older = store.loadApplications(filters)
  await started.promise
  await store.loadApplications(empty)
  pending.resolve({ result: [{ ...external, name: 'Old' }] })
  await older
  assert.equal(store.applications[0].name, external.name)
})

test('creation rejects non-third-party, disabled and failed receipts before any fallback', async () => {
  await store.loadTemplates()
  const calls = []
  api.create = async payload => { calls.push(payload); return { success: false, message: 'duplicate', result: external.id } }
  await assert.rejects(store.createApplication(internal))
  await assert.rejects(store.createApplication(external, { ...templateRows[1], disabled: true }))
  await assert.rejects(store.createApplication(external), /duplicate/)
  assert.equal(calls.length, 1)
  assert.deepEqual(calls[0].configuration, {})
  assert.equal(api.applications.length, 0)
})

test('creation without an ID retains template scope and leaves the filtered list untouched', async () => {
  await store.loadTemplates()
  api.queryApplications = async () => ({ result: [{ ...internal, name: external.name }, external] })
  const result = await store.createApplication(external)
  assert.deepEqual(api.applications[0].terms, [scope])
  assert.equal(result.id, external.id)
  assert.equal(store.applications.length, 0)
})

async function renderCard(item, actions = { edit: false, remove: false, toggleStatus: false }) {
  const app = createSSRApp(Card, { item, actions })
  app.use(i18n)
  const shell = { setup: (_, { slots }) => () => h('span', slots.default?.()) }
  for (const name of ['a-tooltip', 'TableActions', 'TableActionsItem', 'a-popconfirm', 'a-button']) {
    app.component(name, shell)
  }
  app.component('a-image', { props: ['fallback'], render: () => h('img') })
  app.component('AIcon', { render: () => null })
  app.component('j-permission-button', {
    inheritAttrs: false,
    props: ['hasPermission'],
    setup: (props, { slots }) => () => h('button', { disabled: !props.hasPermission }, slots.default?.()),
  })
  app.component('StatusTag', {
    props: ['status', 'text', 'bordered'],
    setup: props => () => h('span', { 'data-tone': props.status, 'data-bordered': String(props.bordered) }, props.text),
  })
  return renderToString(app)
}

test('card resolves both the application image and template fallback without rewriting them', async () => {
  const icon = 'http://old.example/file/application.jpg'
  const coverImage = 'http://old.example/file/template.png'
  const item = { application: { name: 'App', icon }, template: { name: 'Template', coverImage } }
  assert.ok((await renderCard(item)).includes('/preview?' + new URLSearchParams({ url: icon })))
  assert.equal(item.application.icon, icon)
  item.application.icon = ''
  assert.ok((await renderCard(item)).includes('/preview?' + new URLSearchParams({ url: coverImage })))
  assert.equal(item.template.coverImage, coverImage)
})

test('card disables unauthorized actions and keeps open available independently', async () => {
  const item = { application: { name: 'App', icon: '/test.png', status: 'enabled' }, template: { name: 'Template' } }
  for (const grant of ['view', 'edit', 'remove', 'toggleStatus']) {
    const actions = { edit: grant === 'edit', remove: grant === 'remove', toggleStatus: grant === 'toggleStatus' }
    const html = await renderCard(item, actions)
    assert.ok(html.includes('application-card__more'))
    assert.equal(html.includes('role="link"'), actions.edit)
    for (const [action, label] of [['edit', 'edit'], ['remove', 'delete'], ['toggleStatus', 'disable']]) {
      const text = i18n.global.t('ProjectApplication.common.' + label)
      const button = [...html.matchAll(/<button( disabled)?>(.*?)<\/button>/g)].find(match => match[2].trim() === text)
      assert.ok(button, text)
      assert.equal(Boolean(button[1]), !actions[action])
    }
    assert.ok(html.includes(i18n.global.t('ProjectApplication.list.open')))
  }
})

test('card footer isolates clicks from card navigation and list keeps loading indicator on empty refresh', async () => {
  const cardSource = await readFile(new URL('../views/application-center/ProjectApplication/components/ApplicationCard.vue', import.meta.url), 'utf8')
  const listSource = await readFile(new URL('../views/application-center/ProjectApplication/index.vue', import.meta.url), 'utf8')
  assert.match(cardSource, /<div class="application-card__footer" @click\.stop>/)
  assert.match(listSource, /<a-spin v-else-if="!loaded \|\| \(loading && !cardItems\.length\)" class="application-loading" \/>/)
})

test('card uses the server status label and borderless tone, with translated list controls', async () => {
  for (const [status, tone, statusText] of [['enabled', 'success', '已启用'], ['disabled', 'disabled', '無効']]) {
    const html = await renderCard({ application: { ...external, status, statusText }, template: templateRows[1] })
    assert.ok(html.includes(`data-tone="${tone}" data-bordered="false">${statusText}</span>`), html)
  }
  for (const [locale, label] of [['zh', '打开'], ['en', 'Open'], ['ja', '開く']]) {
    i18n.global.locale.value = locale
    assert.equal(i18n.global.t('ProjectApplication.list.open'), label)
    for (const key of ['all', 'enabled', 'disabled', 'clearFilters', 'refresh', 'objectName', 'createShort', 'filterPlaceholder']) {
      assert.ok(i18n.global.getLocaleMessage(locale)['ProjectApplication.list.' + key])
    }
  }
})
