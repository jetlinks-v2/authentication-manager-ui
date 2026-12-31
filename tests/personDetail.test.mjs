import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import test from 'node:test'
import { transformSync } from 'esbuild'
import * as vue from 'vue'
import { compileScript, compileTemplate, parse } from 'vue/compiler-sfc'
import { renderToString } from 'vue/server-renderer'
import * as routing from 'vue-router'
import { createDashboardLoader, passthrough } from '../../../jetlinks-web-core/tests/helpers/dashboardRuntime.mjs'

const rootFile = name => new URL(`../${name}`, import.meta.url)
const departmentFile = name => fileURLToPath(rootFile(`views/system/Department/${name}`))
const read = name => readFileSync(rootFile(name), 'utf8')
const settle = () => new Promise(resolve => setImmediate(resolve))

test('the organization menu mounts the hidden detail even when scan results omit its component', async () => {
  const load = createDashboardLoader({
    '@jetlinks-web-core/utils/consts': { USER_CENTER_MENU_CODE: 'user-center' },
    './menuLocale': { getMenuLocaleText: item => item.name, retainMenuSourceLabels: meta => meta },
    './navigation': {},
    '../layout/BasicLayoutPage.vue': { __esModule: true, default: { render: () => vue.h(routing.RouterView) } },
    'vue-router': routing,
    'vue-i18n': { useI18n: () => ({ t: key => key }) },
    '@jetlinks-web-core/store': { useMenuStore: () => ({}) },
    '@jetlinks-web-core/api/comm': { getFileReadUrl: url => url },
    '@jetlinks-web-core/utils': { onlyMessage: () => {} },
    '@jetlinks-web-core/hooks': { usePermission: () => ({ hasPerm: vue.ref(false) }) },
    '@jetlinks-web-core/components': {
      DetailWorkspace: {
        props: ['status', 'errorMessage'],
        render() {
          return vue.h('div', { class: 'person-detail' }, [
            this.status === 'error' ? vue.h('div', this.errorMessage) : null,
            this.$slots.header?.(),
            this.$slots.default?.(),
          ])
        },
      },
    },
    '@authentication-manager-ui/api/system/person': {
      getPersonDetail: () => assert.fail('No detail request should be made without view permission'),
    },
  })
  const { handleMenus } = load('utils/menu.ts')
  const { DEPARTMENT_MENU, PERSON_DETAIL_MENU, DEPARTMENT_POSITION_DETAIL_MENU, UNASSIGNED_ORGANIZATION_KEY,
    personDetailSource, personDetailReturn, readEmployment } = load(departmentFile('person/personDetailNavigation.ts'))
  const entry = read('index.ts').replace("import.meta.glob('./views/**/index.vue')", '{}')
  const { code } = transformSync(entry, { loader: 'ts', format: 'cjs', target: 'es2022', supported: { 'dynamic-import': false } })
  const registration = { exports: {} }
  new Function('require', 'module', 'exports', code)(id => {
    if (id === 'vue') return vue
    if (id === '@jetlinks-web-core/locales') return { global: { t: key => key } }
    if (id.startsWith('@jetlinks-web-core/')) return { __esModule: true, default: () => null }
    if (id.endsWith('.vue')) return load(fileURLToPath(rootFile(id)))
    return {}
  }, registration, registration.exports)
  const extras = registration.exports.default.getExtraRoutesMap()
  const components = {
    [DEPARTMENT_MENU]: async () => ({ render: () => null }),
    [DEPARTMENT_POSITION_DETAIL_MENU]: async () => ({ render: () => null }),
  }
  const { menuRoutes, menuMap, menus } = handleMenus([
    { code: 'system', url: '/system', name: 'System', children: [{ code: DEPARTMENT_MENU, url: '/system/Department', name: 'Organization' }] },
  ], extras, components)
  const router = routing.createRouter({ history: routing.createMemoryHistory(), routes: menuRoutes })
  const detail = router.getRoutes().find(route => route.name === PERSON_DETAIL_MENU)
  assert.equal(detail?.meta.hideInMenu, true)
  assert.equal(typeof detail.components?.default, 'function')
  assert.equal(menuMap.get(PERSON_DETAIL_MENU).routeName, PERSON_DETAIL_MENU)
  assert.deepEqual(menus[0].children.map(item => item.name), [DEPARTMENT_MENU])
  const cases = [
    [{ name: DEPARTMENT_MENU }, personDetailSource('', false, 'active')],
    [{ name: DEPARTMENT_MENU, query: { id: 'org-a', employment: 'departed' } }, personDetailSource('org-a', false, 'departed')],
    [{ name: DEPARTMENT_MENU, query: { id: UNASSIGNED_ORGANIZATION_KEY, employment: 'departed' } }, personDetailSource('', true, 'departed')],
    [{ name: DEPARTMENT_POSITION_DETAIL_MENU, params: { id: 'position-a' },
      query: { departmentId: 'org-a', tab: 'person', employment: 'departed' } }, personDetailSource('org-a', false, 'departed', 'position-a')],
  ]
  for (const [source, query] of cases) {
    const origin = router.resolve(source)
    await router.push(source)
    await router.push({ name: PERSON_DETAIL_MENU, params: { id: 'person/a' }, query })
    const direct = router.resolve(router.currentRoute.value.fullPath)
    assert.equal(direct.params.id, 'person/a')
    assert.equal(readEmployment(direct.query), origin.query.employment ?? 'active')
    const { menu, params, query: returnQuery } = personDetailReturn(direct.query)
    assert.equal(router.resolve({ name: menu, params, query: returnQuery }).fullPath, origin.fullPath)
    router.back()
    await settle()
    assert.equal(router.currentRoute.value.fullPath, origin.fullPath)
  }
  const direct = router.resolve('/system/Department/person/Detail/person-a')
  assert.equal(direct.name, PERSON_DETAIL_MENU)
  assert.equal(personDetailReturn(direct.query).menu, DEPARTMENT_MENU)
  await router.push(direct.fullPath)
  const app = vue.createSSRApp({ render: () => vue.h(routing.RouterView) })
  app.use(router)
  for (const tag of ['j-page-container', 'a-skeleton', 'a-button', 'a-avatar', 'a-tag', 'AIcon', 'a-tabs', 'a-tab-pane']) {
    app.component(tag, passthrough('test-element'))
  }
  app.component('a-alert', {
    props: ['message'],
    render() { return vue.h('div', this.message) },
  })
  const html = await renderToString(app)
  assert.match(html, /class="person-detail"/)
  assert.match(html, /Department.person.noPermission/)
})

test('detail loading skips unauthorized requests, discards stale data and distinguishes failure states', async t => {
  const requests = []
  const load = createDashboardLoader({ '@authentication-manager-ui/api/system/person': {
    getPersonDetail: (id, signal) => new Promise((resolve, reject) => requests.push({ id, signal, resolve, reject })),
  } })
  const { usePersonDetail } = load(departmentFile('person/usePersonDetail.ts'))
  const root = vue.effectScope()
  t.after(() => root.stop())
  const id = vue.ref('person-a')
  const allowed = vue.ref(false)
  const { state, retry } = root.run(() => usePersonDetail(id, allowed))
  assert.equal(state.value.kind, 'forbidden')
  assert.equal(requests.length, 0)
  allowed.value = true
  await settle()
  id.value = 'person-b'
  await settle()
  assert.equal(requests[0].signal.aborted, true)
  requests[1].resolve({ success: true, result: { id: 'person-b', name: 'B' } })
  requests[0].resolve({ success: true, result: { id: 'person-a', name: 'A' } })
  await settle()
  assert.deepEqual(state.value, { kind: 'ready', person: { id: 'person-b', name: 'B' } })
  for (const [status, kind] of [[403, 'forbidden'], [404, 'missing'], [500, 'failed']]) {
    retry()
    await settle()
    requests.at(-1).reject({ isAxiosError: true, response: { status } })
    await settle()
    assert.equal(state.value.kind, kind)
  }
  retry()
  await settle()
  allowed.value = false
  await settle()
  assert.equal(requests.at(-1).signal.aborted, true)
  assert.equal(state.value.kind, 'forbidden')
})

test('the read-only qualifications tab previews only the selected attachment and never writes', async t => {
  const writes = []
  const reads = []
  const record = { id: 'qual-a', name: 'Qualification', attachments: [
    { id: 'a', name: 'first.png' }, { id: 'b', name: 'second.png' },
  ] }
  const load = createDashboardLoader({
    'vue-i18n': { useI18n: () => ({ t: key => key }) },
    '@jetlinks-web-core/utils': { onlyMessage: () => {} },
    '@jetlinks-web-core/store/auth': { useAuthStore: () => ({ hasPermission: () => true }) },
    '@authentication-manager-ui/api/system/person': {
      queryPersonQualifications: async () => ({ success: true, result: { data: [record], total: 1 } }),
      readPersonQualificationAttachment: (id, signal) => new Promise(resolve => reads.push({ id, signal, resolve })),
      createPersonQualification: async () => { writes.push('create'); return { success: true } },
      updatePersonQualification: async () => { writes.push('update'); return { success: true } },
      deletePersonQualification: async () => { writes.push('delete'); return { success: true } },
    },
  })
  const { usePersonQualifications } = load(departmentFile('person/usePersonQualifications.ts'))
  const root = vue.effectScope()
  t.after(() => root.stop())
  const detail = root.run(() => usePersonQualifications('person-a', () => true))
  await settle()
  assert.deepEqual(detail.records.value, [record])
  assert.equal(reads.length, 0)
  detail.openDetails(record)
  await settle()
  assert.equal(detail.details.value.id, record.id)
  assert.deepEqual(reads.map(read => read.id), ['a'])
  detail.attachmentPage.value = 2
  await settle()
  assert.equal(reads[0].signal.aborted, true)
  assert.equal(reads[1].id, 'b')
  reads[1].resolve(new Blob(['second']))
  await settle()
  const imageUrl = detail.imageUrl.value
  assert.match(imageUrl, /^blob:/)
  reads[0].resolve(new Blob(['first']))
  await settle()
  assert.equal(detail.imageUrl.value, imageUrl)
  detail.details.value = undefined
  await settle()
  assert.equal(detail.imageUrl.value, undefined)
  assert.equal(reads[1].signal.aborted, true)
  await assert.rejects(fetch(imageUrl))
  detail.openEditor(record)
  assert.equal(detail.editor.value, undefined)
  await detail.save({ name: 'Changed' })
  await detail.changeRecord(record, 'void')
  await detail.changeRecord(record, 'delete')
  assert.deepEqual(writes, [])

  const drawer = root.run(() => usePersonQualifications('person-a'))
  drawer.openEditor(record)
  await drawer.save({ name: 'Changed' })
  assert.deepEqual(writes, ['update'])
})

test('the displayed tree appends the unassigned leaf while editing and export still use real organizations', () => {
  const { descriptor } = parse(read('views/system/Department/components/LeftTree.vue'))
  const script = descriptor.scriptSetup.content
  const template = descriptor.template.content
  assert.match(script, /\[\s*\.\.\.sourceTree\.value,\s*\{\s*id:\s*UNASSIGNED,[\s\S]*?isLeaf:\s*true/)
  assert.match(template, /<NavigationTree[\s\S]*?:tree-data="displayTree"/)
  assert.match(template, /<Save\s+v-if="visible"\s+:tree-data="sourceTree"/)
  assert.match(script, /await downloadSheet\('organization', format, false\)/)
  assert.match(template, /<DirectoryImportDialog[\s\S]*?kind="organization"[\s\S]*?@saved="getTree\(\)"/)
})

test('person details and editing keep separate entry points and localized states', () => {
  for (const path of ['index.vue', 'Detail/index.vue', 'PersonDetailOverview.vue', 'PersonQualificationPanel.vue', 'PersonQualificationsDrawer.vue']) {
    const filename = departmentFile(`person/${path}`)
    const { descriptor } = parse(readFileSync(filename, 'utf8'), { filename })
    assert.doesNotThrow(() => compileScript(descriptor, { id: path }))
    const { content } = descriptor.template
    assert.deepEqual(compileTemplate({ source: content, id: path, filename }).errors, [])
    if (path === 'index.vue') {
      assert.match(content, /<RouterLink v-if="personDetailRoute"/)
      assert.match(content, /<TableActionsItem common>\s*<j-permission-button[^>]*@click="editPerson\(person\)">\s*<template #icon><AIcon type="EditOutlined"/)
    }
    if (path === 'Detail/index.vue' || path === 'PersonDetailOverview.vue') {
      assert.match(readFileSync(filename, 'utf8'), /person.organizationAssigned \? 'Department.organization.hiddenOrganization' : 'Department.organization.unassigned'/)
    }
    if (path === 'Detail/index.vue') {
      assert.match(content, /<PersonQualificationPanel [^>]*@total-change/)
      assert.doesNotMatch(content, /read-only/)
      assert.match(descriptor.scriptSetup.content, /route.query.tab === 'qualifications'/)
    }
    if (path === 'index.vue') {
      assert.equal(content.match(/openQualifications\(person.id\)/g)?.length, 2)
      assert.doesNotMatch(content, /PersonQualificationsDrawer/)
    }
  }
  for (const lang of ['zh', 'en', 'ja']) {
    const messages = JSON.parse(read(`locales/lang/${lang}.json`))
    for (const key of ['title', 'back', 'missing', 'noPositions', 'overview', 'noTypes', 'contact']) {
      assert.ok(messages[`Department.person.detail.${key}`], `${lang}/${key}`)
    }
  }
})
