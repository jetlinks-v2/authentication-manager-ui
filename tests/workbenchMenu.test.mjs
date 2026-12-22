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
    '@jetlinks-web-core/layout/BasicLayoutPage.vue': { name: 'BasicLayoutPage' },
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
  }
}

test('工作台是概览前的独立项目菜单，不授予额外业务权限', () => {
  const { catalog, registration } = loadAuthentication('project')
  const entries = catalog.filter(item => item.url === '/workbench' || item.code === 'project/Workbench')
  assert.equal(entries.length, 1)
  const [entry] = entries
  assert.equal(entry.owner, 'iot')
  assert.equal(entry.name, '工作台')
  assert.equal(entry.options.componentCode, 'project/Workbench')
  assert.equal(entry.options.meta.componentCode, entry.code)
  assert.ok(entry.sortIndex < catalog.find(item => item.code === 'project/Overview').sortIndex)
  assert.deepEqual(entry.showPage, ['menu'])
  assert.deepEqual(entry.permissions, [])
  assert.deepEqual(entry.buttons, [])
  assert.equal(registration.getContentPanelOverrides()[entry.code], false)
})

test('旧项目仍可直达工作台，同步菜单后复用同一路由且侧栏仅出现一次', async () => {
  const { catalog, registration, handleMenus } = loadAuthentication('project')
  const router = createRouter({ history: createMemoryHistory(), routes: registration.getCoreRouteOverrides() })
  await router.push('/workbench')
  const current = router.currentRoute.value
  assert.equal(current.name, 'project/Workbench')
  assert.equal(current.meta.security, 'authenticated')
  assert.equal(current.meta.hideInMenu, true)
  assert.equal(current.matched.at(-1).components.default.name, page.name)

  const entry = catalog.find(item => item.code === current.name)
  const { menuRoutes, menus, menuMap } = handleMenus([entry], {}, { [entry.code]: async () => page })
  assert.ok(router.hasRoute(menuRoutes[0].name))
  assert.deepEqual(menus.map(item => item.path), ['/workbench'])
  assert.equal(menus[0].meta.hideInMenu, false)
  assert.equal(router.resolve({ name: menuMap.get(entry.code).routeName }).path, current.path)
})

test('应用端和租户端不注册项目工作台路由', () => {
  for (const type of ['application', 'tenant']) {
    const { registration } = loadAuthentication(type)
    assert.equal(registration.getCoreRouteOverrides().some(route => route.path === '/workbench'), false)
  }
})
