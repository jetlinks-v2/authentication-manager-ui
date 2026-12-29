import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import test from 'node:test'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createModuleLoader } from '../../../jetlinks-web-core/tests/helpers/moduleRuntime.mjs'

const require = createRequire(import.meta.url)
const moduleFile = path => fileURLToPath(new URL('../' + path, import.meta.url))
const page = { name: 'ProjectWorkbenchPage' }

function loadAuthentication(type) {
  const load = createModuleLoader({
    __moduleGlob: () => ({}),
    '@jetlinks-web-core/locales': { global: { t: key => key, locale: { value: 'zh' } } },
    '@jetlinks-web-core/utils/project-runtime': { getApplicationRuntimeEntry: () => ({ type }) },
    '@jetlinks-web-core/utils/consts': { USER_CENTER_MENU_CODE: 'account-center' },
    '@jetlinks-web-core/utils/module-registry': {},
    '@jetlinks-web-core/utils': {},
    '@jetlinks-web-core/layout/BasicLayoutPage.vue': { name: 'BasicLayoutPage' },
    '@jetlinks-web-core/components/PageRouteSkeleton/DetailSkeleton.vue': { name: 'DetailSkeleton' },
    '../layout/BasicLayoutPage.vue': { name: 'BasicLayoutPage' },
    '../layout/BlankLayoutPage.vue': { name: 'BlankLayoutPage' },
    '@jetlinks-web/utils': {},
    './navigation': {},
    './register': {},
    './package.json': require('../package.json'),
    './baseMenu.json': require('../baseMenu.json'),
    './views/system/Announcement/managementContext': { isSaasAnnouncementManagement: () => false },
    './views/system/list-page.less': {},
    './visDashboard/Base/QuickGuide/documentHelpPoints': {},
    './views/resources/Dashboard/documentHelpPoints': {},
    './documentHelpPoints': {},
    './views/system/Announcement/register': {},
    './views/project/Workbench/index.vue': page,
  })
  return {
    registration: load(moduleFile('index.ts')).default,
    catalog: load(moduleFile('baseMenu.ts')).default(),
    handleMenus: load('utils/menu.ts').handleMenus,
    reuseWorkbenchRoute: load('store/menuHelpers.ts').reuseWorkbenchRoute,
  }
}

test('工作台和数据概览同组，工作台排在首位且不授予额外业务权限', () => {
  const { catalog, registration } = loadAuthentication('project')
  const [area] = catalog.find(item => item.code === 'workbench-group').children
  assert.equal(area.code, 'workbench-pages')
  assert.deepEqual(area.children.map(item => item.name), ['工作台', '数据概览'])
  const entries = area.children.filter(item => item.url === '/workbench' || item.code === 'project/Workbench')
  assert.equal(entries.length, 1)
  const [entry] = entries
  assert.equal(entry.owner, 'iot')
  assert.equal(entry.name, '工作台')
  assert.equal(entry.options.componentCode, 'project/Workbench')
  assert.equal(entry.options.meta.componentCode, entry.code)
  assert.ok(entry.sortIndex < area.children.find(item => item.code === 'project/Overview').sortIndex)
  assert.deepEqual(entry.showPage, ['menu'])
  assert.deepEqual(entry.permissions, [])
  assert.deepEqual(entry.buttons, [])
  assert.equal(registration.getContentPanelOverrides()[entry.code], false)
})

test('旧项目仍可直达工作台，同步菜单后复用同一路由且侧栏仅出现一次', async () => {
  const { catalog, registration, handleMenus, reuseWorkbenchRoute } = loadAuthentication('project')
  const router = createRouter({ history: createMemoryHistory(), routes: registration.getCoreRouteOverrides() })
  await router.push('/workbench')
  const current = router.currentRoute.value
  assert.equal(current.name, 'project/Workbench')
  assert.equal(current.meta.security, 'authenticated')
  assert.equal(current.meta.hideInMenu, true)
  assert.equal(current.matched.at(-1).components.default.name, page.name)

  const group = catalog.find(item => item.code === 'workbench-group')
  const { menuRoutes, menus, menuMap } = handleMenus([group], {}, {
    [current.name]: async () => page,
    'project/Overview': async () => ({ name: 'OverviewPage' }),
  })
  const dispose = router.addRoute(reuseWorkbenchRoute(menuRoutes[0]))
  assert.deepEqual(menus[0].children[0].children.map(item => item.path), ['/workbench', '/overview'])
  assert.equal(menus[0].children[0].children[0].meta.hideInMenu, false)
  assert.equal(router.resolve({ name: menuMap.get(current.name).routeName }).path, current.path)
  await router.push('/overview')
  await router.push(group.url)
  assert.equal(router.currentRoute.value.name, current.name)
  assert.equal(router.currentRoute.value.meta.security, 'authenticated')
  dispose()
  assert.equal(router.hasRoute('project/Overview'), false)
  assert.equal(router.resolve('/workbench').name, current.name)
})

test('应用端和租户端不注册项目工作台路由', () => {
  for (const type of ['application', 'tenant']) {
    const { registration } = loadAuthentication(type)
    assert.equal(registration.getCoreRouteOverrides().some(route => route.path === '/workbench'), false)
  }
})

test('独立组织架构入口仍可直达人员和岗位详情', () => {
  const { catalog, registration, handleMenus } = loadAuthentication('project')
  const entry = catalog.find(item => item.code === 'system/Department')
  const { menuRoutes, menus } = handleMenus([entry], registration.getExtraRoutesMap(), {
    [entry.code]: async () => ({ name: 'Department' }),
    'system/Department/positions/Detail': async () => ({ name: 'Position' }),
  })
  const router = createRouter({ history: createMemoryHistory(), routes: menuRoutes })
  assert.deepEqual(menus.map(item => item.path), ['/system/ou/department'])
  for (const type of ['person', 'positions']) {
    const detail = router.resolve('/system/ou/department/' + type + '/Detail/u1')
    assert.equal(detail.name, 'system/Department/' + type + '/Detail')
    assert.equal(detail.meta.hideInMenu, true)
    assert.equal(detail.params.id, 'u1')
  }
})
