import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import test from 'node:test'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createModuleLoader } from '../../../jetlinks-web-core/tests/helpers/moduleRuntime.mjs'

const require = createRequire(import.meta.url)
const moduleFile = path => fileURLToPath(new URL('../' + path, import.meta.url))
const page = { name: 'ProjectWorkbenchPage' }

function loadAuthentication(type, options = {}) {
  const {
    fixedProject = false,
    pathname = '/',
    registerModule,
    registerResourceHelp,
    registerAdminHelp,
  } = options
  const prevWindow = globalThis.window
  globalThis.window = { location: { pathname } }
  try {
    const load = createModuleLoader({
      __moduleGlob: () => ({}),
      '@jetlinks-web-core/locales': { global: { t: key => key, locale: { value: 'zh' } } },
      '@jetlinks-web-core/utils/project-runtime': {
        getApplicationRuntimeEntry: () => ({ type }),
        getProjectRuntimeConfig: () => ({ fixedProject }),
      },
      '@jetlinks-web-core/utils/project-path': {
        isRuntimeRootPath: (value = pathname) => value === '/' || value === '/index.html',
      },
      '@jetlinks-web-core/utils/consts': { USER_CENTER_MENU_CODE: 'account-center' },
      '@jetlinks-web-core/utils/module-registry': { moduleRegistry: { register: registerModule ?? (() => {}) } },
      '@jetlinks-web-core/utils': {},
      '@jetlinks-web-core/layout/BasicLayoutPage.vue': { name: 'BasicLayoutPage' },
      '../layout/BasicLayoutPage.vue': { name: 'BasicLayoutPage' },
      '../layout/BlankLayoutPage.vue': { name: 'BlankLayoutPage' },
      '@jetlinks-web/utils': {},
      './navigation': {},
      './register': {},
      './package.json': require('../package.json'),
      './baseMenu.json': require('../baseMenu.json'),
      './views/system/Announcement/managementContext': { isSaasAnnouncementManagement: () => false },
      './views/system/list-page.less': {},
      './views/resources/Dashboard/documentHelpPoints': { registerResourceDashboardHelpPoints: registerResourceHelp ?? (() => {}) },
      './documentHelpPoints': { registerAdministrationHelpPoints: registerAdminHelp ?? (() => {}) },
      './views/system/Announcement/register': {},
      './views/project/Workbench/index.vue': page,
    })
    const registration = load(moduleFile('index.ts')).default
    const catalog = load(moduleFile('baseMenu.ts')).default()
    const handleMenus = load('utils/menu.ts').handleMenus
    const reuseWorkbenchRoute = load('store/menuHelpers.ts').reuseWorkbenchRoute
    // 包装调用以在执行期沿用对应测试入口的 window.location.pathname。
    const withWindow = fn => (...args) => {
      const saved = globalThis.window
      globalThis.window = { location: { pathname } }
      try {
        return fn(...args)
      } finally {
        globalThis.window = saved
      }
    }
    return {
      registration: {
        ...registration,
        getCoreRouteOverrides: withWindow(registration.getCoreRouteOverrides),
        getMenuFilters: () => registration.getMenuFilters().map(item => ({
          ...item,
          filter: withWindow(item.filter),
        })),
      },
      catalog,
      handleMenus,
      reuseWorkbenchRoute,
    }
  } finally {
    globalThis.window = prevWindow
  }
}

test('工作台单独作为项目入口，且不授予额外业务权限', () => {
  const { catalog, registration } = loadAuthentication('project')
  const [area] = catalog.find(item => item.code === 'workbench-group').children
  assert.equal(area.code, 'workbench-pages')
  assert.deepEqual(area.children.map(item => item.code), ['project/Workbench'])
  const [entry] = area.children
  assert.equal(entry.owner, 'iot')
  assert.equal(entry.name, '工作台')
  assert.equal(entry.url, '/workbench')
  assert.equal(entry.options.componentCode, 'project/Workbench')
  assert.equal(entry.options.meta.componentCode, entry.code)
  assert.deepEqual(entry.showPage, ['menu'])
  assert.deepEqual(entry.permissions, [])
  assert.deepEqual(entry.buttons, [])
  assert.equal(registration.getContentPanelOverrides()[entry.code], false)
  assert.equal('project/Overview' in registration.getContentPanelOverrides(), false)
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
  })
  const dispose = router.addRoute(reuseWorkbenchRoute(menuRoutes[0]))
  assert.deepEqual(menus[0].children[0].children.map(item => item.path), ['/workbench'])
  assert.equal(menus[0].children[0].children[0].meta.hideInMenu, false)
  assert.equal(router.resolve({ name: menuMap.get(current.name).routeName }).path, current.path)
  await router.push(group.url)
  assert.equal(router.currentRoute.value.name, current.name)
  assert.equal(router.currentRoute.value.meta.security, 'authenticated')
  dispose()
  assert.equal(router.resolve('/workbench').name, current.name)
})

test('已保存的数据概览不再进入菜单，旧地址转到工作台并保留查询参数', async () => {
  const { registration, handleMenus } = loadAuthentication('project')
  const persisted = {
    code: 'workbench-group', name: '工作台', url: '/project-workbench', owner: 'iot',
    children: [{
      code: 'workbench-pages', name: '工作台', url: '/project-workbench/pages', owner: 'iot',
      children: [
        { code: 'project/Overview', name: '数据概览', url: '/overview', owner: 'iot' },
        { code: 'legacy-overview', name: '旧概览', url: '/project/p1/overview/', owner: 'cloud', options: { componentCode: 'project/Overview' } },
        { code: 'project/Workbench', name: '工作台', url: '/workbench', owner: 'iot', children: [] },
      ],
    }],
  }
  const [filtered] = registration.getMenuFilters()[0].filter([persisted], {})
  assert.deepEqual(filtered.children[0].children.map(item => item.code), ['project/Workbench'])
  const { menus } = handleMenus([filtered], {}, {
    'project/Workbench': async () => page,
  })
  assert.deepEqual(menus[0].children[0].children.map(item => item.path), ['/workbench'])
  const router = createRouter({ history: createMemoryHistory(), routes: registration.getCoreRouteOverrides() })
  await router.push('/overview?from=bookmark')
  assert.equal(router.currentRoute.value.name, 'project/Workbench')
  assert.equal(router.currentRoute.value.path, '/workbench')
  assert.equal(router.currentRoute.value.query.from, 'bookmark')
})

test('仅含数据概览的工作台分组会被整体裁剪，不留空壳入口；叶子空 children 不受影响', () => {
  const { registration } = loadAuthentication('project')
  const persisted = [
    {
      code: 'workbench-group', name: '工作台', url: '/project-workbench', owner: 'iot',
      children: [{
        code: 'workbench-pages', name: '工作台', url: '/project-workbench/pages', owner: 'iot',
        children: [{ code: 'project/Overview', name: '数据概览', url: '/overview', owner: 'iot' }],
      }],
    },
    {
      code: 'resources', name: '资源中心', url: '/resources', owner: 'iot',
      children: [{ code: 'resources/Dashboard', name: '仪表盘', url: '/resources/dashboard', owner: 'iot', children: [] }],
    },
  ]
  const filtered = registration.getMenuFilters()[0].filter(persisted, {})
  assert.deepEqual(filtered.map(item => item.code), ['resources'])
  assert.deepEqual(filtered[0].children.map(item => item.code), ['resources/Dashboard'])
})

test('概览菜单过滤器仅作用于项目自身菜单，不误删应用端与第三方嵌入的 /overview', () => {
  const appMenu = [{ id: 'app-1', code: 'overview', name: '概览', url: '/overview', owner: 'app' }]
  const projectFilter = loadAuthentication('project').registration.getMenuFilters()[0].filter
  assert.deepEqual(projectFilter(appMenu, { applicationScope: 'biz-app' }), appMenu)
  assert.deepEqual(projectFilter(appMenu, {}), appMenu)

  const iframeMenu = [{ id: 'ext-1', code: 'ext-overview', name: '外部概览', url: '/overview', owner: 'iot', appId: 'third-party' }]
  assert.deepEqual(projectFilter(iframeMenu, {}), iframeMenu)

  for (const type of ['application', 'tenant']) {
    const filter = loadAuthentication(type).registration.getMenuFilters()[0].filter
    assert.deepEqual(filter(appMenu, {}), appMenu)
    assert.deepEqual(filter([{ code: 'project/Overview', name: '数据概览', url: '/overview' }], {}), [{ code: 'project/Overview', name: '数据概览', url: '/overview' }])
  }

  // 固定项目构建的边缘代理路径不是根入口，不启用项目壳概览过滤与重定向。
  const edgeProxy = loadAuthentication('tenant', { fixedProject: true, pathname: '/api/ui/edge/cloud/default/' }).registration
  assert.equal(edgeProxy.getCoreRouteOverrides().some(route => route.path === '/overview'), false)
  assert.deepEqual(edgeProxy.getMenuFilters()[0].filter([{ code: 'project/Overview', name: '数据概览', url: '/overview' }], {}), [{ code: 'project/Overview', name: '数据概览', url: '/overview' }])
})

test('固定项目构建的根入口（如 localhost:9200/#/）同样移除数据概览并重定向 /overview', async () => {
  for (const pathname of ['/', '/index.html']) {
    const { registration } = loadAuthentication('tenant', { fixedProject: true, pathname })
    const [filtered] = registration.getMenuFilters()[0].filter([{
      code: 'workbench-group', name: '工作台', url: '/project-workbench', owner: 'iot',
      children: [{
        code: 'workbench-pages', name: '工作台', url: '/project-workbench/pages', owner: 'iot',
        children: [
          { code: 'project/Overview', name: '数据概览', url: '/overview', owner: 'iot' },
          { code: 'project/Workbench', name: '工作台', url: '/workbench', owner: 'iot' },
        ],
      }],
    }], {})
    assert.deepEqual(filtered.children[0].children.map(item => item.code), ['project/Workbench'])
    const router = createRouter({ history: createMemoryHistory(), routes: registration.getCoreRouteOverrides() })
    await router.push('/overview')
    assert.equal(router.currentRoute.value.name, 'project/Workbench')
    assert.equal(router.currentRoute.value.path, '/workbench')
  }
})

test('模块初始化不再注册不可达的概览帮助点位，仍保留资源仪表盘与管理页点位', () => {
  const calls = []
  const { registration } = loadAuthentication('project', {
    registerModule: () => calls.push('module'),
    registerResourceHelp: () => calls.push('resource'),
    registerAdminHelp: () => calls.push('admin'),
  })
  registration.register()
  assert.deepEqual(calls, ['module', 'resource', 'admin'])
})

test('应用端和租户端不注册项目工作台路由', () => {
  for (const type of ['application', 'tenant']) {
    const { registration } = loadAuthentication(type)
    assert.equal(registration.getCoreRouteOverrides().some(route => route.path === '/workbench' || route.path === '/overview'), false)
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
