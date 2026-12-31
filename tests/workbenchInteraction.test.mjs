import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import test from 'node:test'
import { h, reactive } from 'vue'
import { createI18n } from 'vue-i18n'
import { createComponentLoader, createComponentRenderer, flush, textContent, walk } from '../../../jetlinks-web-core/tests/helpers/componentRuntime.mjs'

const require = createRequire(import.meta.url)
const zh = require('../locales/lang/zh.json')
const workbenchFile = path => fileURLToPath(new URL(`../views/project/Workbench/${path}`, import.meta.url))
const defaultMenus = ['iot-user-device-list', 'space/Situation', 'iot-user/device/alarm',
  'machine-vision/VisualAlarm', 'machine-vision/VisualScene', 'system/Department', 'system/User', 'system/Role',
  'system/MessageNotification/Channels', 'knowledgeBase', 'patrol/config',
  'visualization/resource/template', 'rule-engine/Instance', 'algorithm-center']

const cover = 'https://market.example/api/file/model.jpg?accessKey=sample'
const modelCatalog = (sceneNames = ['电梯安全', '楼道安全']) => ({
  items: [
    { id: 'model-0', name: '杂物检测', industryLabels: ['通用', '养老'], sceneNames, cover },
    { id: 'model-1', name: '明火检测', industryLabels: [], sceneNames: [], description: '识别园区内的烟火' },
  ],
  total: 12,
  getSnapshot: () => ({ ready: true, scenes: sceneNames.map((name, id) => ({ id: String(id), name })), bindings: [] }),
})

async function mountWorkbench({
  menus = defaultMenus, write = true, market = true, visual = 0, pending = 0,
  hiddenBlocks = {}, overrides = {}, recent = [], project = { code: 'p' },
  queryModels = async () => modelCatalog(), hasModelPicker = true,
} = {}) {
  const jumps = []
  const calls = []
  const user = reactive({ userInfo: { id: 'user', name: '项目管理员' }, isAdmin: true, alarmUpdateCount: 0 })
  const menu = {
    initialized: true, loading: false, menuResultCache: menus.map(code => ({ code })),
    getMenu: code => menus.includes(code), jumpPage: (code, options) => jumps.push([code, options]),
  }
  const page = items => ({ items, total: items.length, hasMore: false })
  const service = {
    fetchWorkbenchDevices: async filter => {
      calls.push(filter)
      return {
        total: 6, online: 3, notActive: 0, offline: 3, filteredTotal: 3,
        items: ['三号楼西门温湿度传感器', '地库电表', '办公区水表'].map((name, id) => ({
          id: String(id), name, state: filter, stateLabel: filter === 'online' ? '在线' : '离线',
          spaceName: '星河湾小区东门', productName: '温湿度传感器', lastReportTime: Date.now() - 900000,
        })),
      }
    },
    fetchWorkbenchSpaces: async () => ({
      topCount: 2, total: 18, primaryTypeLabel: '小区', childBranchCount: 6, allSpaceIds: ['a', 'b'],
      items: ['星河湾小区', '软件园智慧社区'].map((name, id) => ({
        id: String(id), name, childCount: 3, descendantCount: 8, typeName: '小区',
      })),
    }),
    fetchWorkbenchAlarms: async () => ({
      totalAll: pending, configCount: 0, pending, highestLevelCount: pending, recent30d: pending, handled30d: 0,
      items: pending ? [{ id: 'alarm-1', name: '设备离线告警' }] : [],
    }),
    fetchWorkbenchVisualAlarmConfigCount: async () => visual,
    fetchWorkbenchOrganizationCount: async () => 2,
    fetchWorkbenchVideoDeviceCount: async () => 1,
    fetchWorkbenchVisionTaskCount: async () => 1,
    fetchWorkbenchKnowledgeCount: async () => 1,
    fetchWorkbenchInspectionPlanCount: async () => 1,
    fetchWorkbenchPeopleStatus: async () => 'complete',
    fetchWorkbenchNotices: async () => ({ unreadTotal: 0, tabs: [] }),
    fetchWorkbenchSubscribedAppIds: async () => {
      calls.push('subscribed-apps')
      return []
    },
    fetchWorkbenchMarketplaceDevices: async () => {
      calls.push('device-template')
      return page(['温湿度传感器', '智能电表'].map((name, i) => ({ id: 'device-' + i, name })))
    },
  }
  const slot = (_props, { slots }) => slots.default?.()
  const ModelInstallModal = props => h('div', { class: 'test-model-picker', ...props })
  const stubs = {
    vue: { ...require('vue'), Transition: slot },
    '@authentication-manager-ui/api/workbench': {
      getWorkbenchSettings_api: async () => ({ result: { hiddenBlocks } }),
      saveWorkbenchSettings_api: async () => {},
    },
    '@jetlinks-web-core/api/commandSupports': {
      hasCommandSupport: async () => { calls.push('marketplace'); return market },
    },
    '@jetlinks-web-core/utils/module-registry': {
      moduleRegistry: { getResourceItem(module, type, name) {
        assert.equal(module, 'jetlinks-ai-ui')
        if (type === 'components' && name === 'ModelInstallModal' && hasModelPicker) return ModelInstallModal
        if (type === 'apis' && name === 'queryWorkbenchModelCatalog' && queryModels) return async () => {
          calls.push('model-catalog')
          return queryModels()
        }
      } },
    },
    '@jetlinks-web-core/utils/request-context': { getApplicationAccessContext: () => ({ apiUrl: '/project-api' }) },
    '@jetlinks-web/utils': {},
    '@jetlinks-web/constants': { TOKEN_KEY_URL: 'token' },
    '@jetlinks-web-core/store/menu': { useMenuStore: () => menu },
    '@jetlinks-web-core/store/user': { useUserStore: () => user },
    '@jetlinks-web-core/store/auth': { useAuthStore: () => ({ hasPermission: () => write }) },
    '@jetlinks-web-core/utils/project-runtime': {
      getProjectCodeFromLocation: () => project.code,
      isProjectRuntime: () => true,
      isApplicationRuntime: () => false,
      createModuleAppRuntimeHref: (appId, path = '/', code = project.code) => `/app/${code}/${appId}/#${path}`,
    },
    '@jetlinks-web-core/layout/runtime/subscribedModules': {
      listSubscribedAppMetas: () => [
        { moduleName: 'fire-control-saas-ui', priority: 10, meta: { appId: 'fire-control', nameKey: 'fire.name', descKey: 'fire.desc', fallbackName: '智慧消防', accent: 'danger', sortIndex: 10, logoUrl: '/assets/fire.svg', icon: 'FireOutlined' } },
        { moduleName: 'jetlinks-smart-park-ui', priority: -100, meta: { appId: 'smart-park', nameKey: 'park.name', descKey: 'park.desc', fallbackName: '智慧园区', accent: 'info', sortIndex: 20 } },
        { moduleName: 'jetlinks-eldercare-ui', priority: -100, meta: { appId: 'eldercare', nameKey: 'elder.name', descKey: 'elder.desc', fallbackName: '智慧养老', accent: 'warning', sortIndex: 30 } },
        { moduleName: 'property-base-ui', priority: -100, meta: { appId: 'property-base', nameKey: 'prop.name', descKey: 'prop.desc', fallbackName: '智慧物业', accent: 'success', sortIndex: 40 } },
      ],
      resolveSubscribedAppName: meta => meta.fallbackName || meta.appId,
      resolveSubscribedAppDesc: meta => ({ 'fire.desc': '消控室值守与巡检', 'park.desc': '招商与园区运营' }[meta.descKey] || ''),
    },
    '@jetlinks-web-core/utils/deployment': { isPrivateDeployment: () => false },
    '@authentication-manager-ui/visDashboard/Base/Saas/useSaasRecent': {
      useSaasRecent: () => ({ rows: { value: recent }, open: item => jumps.push(item.id) }),
    },
    '@jetlinks-web-core/router': {},
    'vue-router': { useRoute: () => ({ fullPath: '/workbench' }) },
    '../services/workbenchData.service': { ...service, ...overrides },
    '@jetlinks-web/components': { AIcon: () => h('span') },
    '@jetlinks-web-core/components': { AIcon: props => h('span', { 'data-icon': props.type }) },
    '@jetlinks-web-core/components/Echarts': ({ option }) => h('div', { class: 'test-trend-chart', option }),
    '@jetlinks-web-core/components/IconValue': { IconValueView: () => h('span') },
  }
  const load = createComponentLoader(stubs)
  for (const name of ['Card', 'Collapse', 'ListRow', 'StateView', 'MetricStrip', 'SpaceTreeIllustration',
    'TemplateRail', 'ModelCatalog', 'TemplateStartCard', 'Hero', 'AlarmCard', 'ActivityCard', 'DeviceCard', 'SpaceCard', 'SetupCard',
    'SubscribedAppsCard', 'NoticesCard', 'QuickLinksCard', 'CustomizePanel']) {
    const file = 'Workbench' + name + '.vue'
    const component = load(workbenchFile('components/' + file))
    stubs['./' + file] = stubs['./components/' + file] = component
  }
  const { root, renderer } = createComponentRenderer()
  const app = renderer.createApp(load(workbenchFile('index.vue')).default)
  app.use(createI18n({ legacy: false, locale: 'zh', messages: { zh } }))
  for (const name of ['a-tooltip', 'a-popover', 'a-skeleton', 'a-switch']) app.component(name, slot)
  app.component('j-permission-button', (props, { slots }) => h('button', props, slots.default?.()))
  app.component('a-alert', (props, { slots }) => h('div', { class: 'test-alert', type: props.type }, [props.message, slots.action?.()]))
  app.component('a-button', (props, { slots }) => h('button', { onClick: props.onClick }, slots.default?.()))
  app.mount(root)
  await flush()
  const byClass = name => walk(root, node => node.props.class?.split(' ').includes(name))
  return { root, app, jumps, calls, byClass, user }
}

test('工作台只显示四条名称已就绪的真实访问记录，由概览的导航逻辑打开', async t => {
  const recent = [
    { id: 'default', title: '默认推荐' },
    { id: 'pending', title: '加载中', visit: {}, loadingTitle: true },
    ...Array.from({ length: 5 }, (_, id) => ({ id: String(id), title: '设备' + id, visit: {} })),
  ]
  const { app, byClass, jumps } = await mountWorkbench({ recent })
  t.after(() => app.unmount())
  const links = byClass('is-recent')
  assert.deepEqual(links.map(textContent), ['设备0', '设备1', '设备2', '设备3'])
  links[1].props.onClick()
  assert.deepEqual(jumps, ['1'])
})

test('模板卡传递所选资源，折叠可恢复，设备卡不展示不可筛选的观察与无数据提示', async t => {
  const { app, jumps, byClass, calls } = await mountWorkbench()
  t.after(() => app.unmount())
  byClass('wb2-tpl-dev')[1].props.onClick()
  assert.deepEqual(byClass('wb2-tpl-model__description').map(textContent), ['识别园区内的烟火'])
  assert.deepEqual(byClass('wb2-tpl-model__tags').map(textContent), ['通用养老'])
  assert.deepEqual(byClass('wb2-tpl-model__joined').map(node => textContent(node).trim()), ['已加入 2 个场景包'])
  assert.match(textContent(byClass('wb2-tpl-model')[1]), /未加入场景包/)
  const actions = byClass('wb2-tpl-model__footer').map(row => walk(row, node => node.props['aria-label'])[0])
  assert.deepEqual(actions.map(node => node.props['aria-label']), ['添加「杂物检测」', '添加「明火检测」'])
  actions[1].props.onClick()
  await flush()
  const picker = byClass('test-model-picker')[0].props
  assert.equal(picker.open, true)
  assert.equal(picker.context.initialPackageId, 'model-1')
  assert.equal(picker.context.selectInitialModel, true)
  assert.equal(picker.context.canInstall(), true)
  assert.deepEqual(picker.context.getSnapshot().scenes.map(scene => scene.name), ['电梯安全', '楼道安全'])
  picker['onUpdate:open'](false)
  await flush()
  assert.equal(byClass('test-model-picker').length, 0)
  const all = byClass('wb2-tpl-section__title').find(node => textContent(node).includes('算法模型'))
  assert.match(textContent(all), /查看全部 12 个/)
  all.props.onClick()
  await flush()
  assert.equal(byClass('test-model-picker')[0].props.context.initialPackageId, undefined)
  assert.deepEqual(jumps, [
    ['iot-user-device-list', { query: { type: 'device', action: 'create', templateId: 'device-1' } }],
  ])
  const toggle = walk(byClass('wb2-tpl-card')[0], node => node.props['aria-expanded'] !== undefined)[0]
  toggle.props.onClick()
  await flush()
  assert.equal(toggle.props['aria-expanded'], false)
  toggle.props.onClick()
  await flush()
  assert.equal(toggle.props['aria-expanded'], true)
  assert.equal(byClass('wb2-health-note').length, 0)
  byClass('wb2-chip')[1].props.onClick()
  assert.equal(jumps.at(-1)[1].query.status, 'offline')
  assert.ok(calls.includes('offline'))
})

test('告警趋势按实际日期展示 30 天，保留零值和今日数量', async t => {
  const days = Array.from({ length: 30 }, (_, i) => ({
    dateKey: '2026-11-' + String(i + 1).padStart(2, '0'),
    label: '11/' + (i + 1),
    count: i === 27 ? 136 : i === 29 ? 22 : 0,
  }))
  const { app, byClass } = await mountWorkbench({
    hiddenBlocks: { act: false },
    overrides: { fetchWorkbenchAlarmActivity: async () => ({ days, total: 158, today: 22 }) },
  })
  t.after(() => app.unmount())
  const chart = byClass('test-trend-chart')[0].props.option
  assert.deepEqual(chart.xAxis.data, days.map(day => day.label))
  assert.deepEqual(chart.series[0].data, days.map(day => day.count || null))
  assert.ok(chart.tooltip.axisPointer.z < chart.series[0].z, '悬停高亮带应位于告警柱体下方')
  assert.match(chart.tooltip.formatter([{ dataIndex: 0 }]), /0 条告警/)
  assert.match(chart.tooltip.formatter([{ dataIndex: 29 }]), /今天.*22 条告警/s)
  assert.match(textContent(byClass('wb2-activity__big')[0]), /158/)
  assert.match(textContent(byClass('wb2-activity__stats')[0]), /今日22单日峰值\s*11\/28\s*136/)
})

test('告警趋势无数据时显示空态，隐藏或无告警权限时不发请求', async t => {
  let queries = 0
  const overrides = { fetchWorkbenchAlarmActivity: async () => {
    queries++
    return { days: [], total: 0, today: 0 }
  } }
  for (const args of [{}, { menus: ['iot-user-device-list'], hiddenBlocks: { act: false } }]) {
    const { app, byClass } = await mountWorkbench({ ...args, overrides })
    t.after(() => app.unmount())
    assert.equal(byClass('test-trend-chart').length, 0)
  }
  assert.equal(queries, 0)
  const { app, root, byClass } = await mountWorkbench({ hiddenBlocks: { act: false }, overrides })
  t.after(() => app.unmount())
  assert.equal(queries, 1)
  assert.equal(byClass('test-trend-chart').length, 0)
  assert.match(textContent(root), /暂无告警记录/)
})

test('无市场仍显示快捷入口（不含应用模板），未配置时不误报无告警', async t => {
  const { app, byClass, calls } = await mountWorkbench({ market: false })
  t.after(() => app.unmount())
  assert.ok(!calls.includes('model-catalog'))
  assert.equal(byClass('wb2-tpl-pill').length, 4)
  assert.equal(byClass('wb2-tpl-more__label').length, 0)
  assert.equal(byClass('wb2-tpl-card')[0].children.some(node => textContent(node).includes('收起')), false)
  assert.equal(textContent(byClass('wb2-chip')[0]), '未配置告警')
  assert.equal(textContent(byClass('wb2-step')[4]).includes('标记完成'), true)
})

test('只读时隐藏创建操作，实际告警状态取所有可见来源，待处理优先', async t => {
  for (const [args, expected] of [[{ visual: 1 }, '无待处理告警'], [{ pending: 1 }, '1 条待处理告警']]) {
    const { app, root, calls, byClass } = await mountWorkbench({ write: false, ...args })
    t.after(() => app.unmount())
    assert.ok(textContent(byClass('wb2-chip')[0]).includes(expected))
    assert.doesNotMatch(textContent(root), /新建空间|接入设备|配置告警|添加人员|配置算法/)
    assert.equal(byClass('wb2-tpl-model').length, 0)
    assert.ok(!calls.includes('marketplace') && !calls.includes('device-template') && !calls.includes('model-catalog'))
    assert.equal(byClass('wb2-step').length, 0)
  }
})

test('仅有人员权限时移除空主栏，个人引导不宣称项目全配置', async t => {
  const { app, root, byClass } = await mountWorkbench({ menus: ['system/User'] })
  t.after(() => app.unmount())
  assert.equal(byClass('wb2-col--main').length, 0)
  assert.equal(byClass('is-side-only').length, 1)
  assert.equal(byClass('wb2-step').length, 1)
  assert.match(textContent(root), /你的引导步骤已完成/)
})

test('个人标记只改变开始使用进度，撤销后回到原步骤', async t => {
  const { app, byClass, jumps } = await mountWorkbench()
  t.after(() => app.unmount())
  const markDone = walk(byClass('wb2-step')[4], node => node.type === 'button' && textContent(node) === '标记完成')[0]
  markDone.props.onClick()
  await flush()
  assert.ok(byClass('wb2-step').every(step => step.props.class.includes('is-done')))
  assert.equal(textContent(byClass('wb2-chip')[0]), '未配置告警')
  assert.equal(byClass('wb2-chip').length, 2)
  byClass('wb2-toast__undo')[0].props.onClick()
  await flush()
  assert.ok(!byClass('wb2-step')[4].props.class.includes('is-done'))
  assert.match(textContent(byClass('wb2-chip')[2]), /6 \/ 7/)
  assert.deepEqual(jumps, [])
})

test('视觉分析在未接入摄像头时显示前置提示，且全视觉告警标题与记录均跳视觉告警页', async t => {
  const { app, root, byClass, jumps } = await mountWorkbench({
    menus: [...defaultMenus, 'video/resources'],
    overrides: {
      fetchWorkbenchVideoDeviceCount: async () => 0,
      fetchWorkbenchVisionTaskCount: async () => 0,
      fetchWorkbenchAlarms: async () => ({
        totalAll: 2, configCount: 0, pending: 1, highestLevelCount: 1, recent30d: 2, handled30d: 1,
        items: [{ id: 'vis-1', name: '安全帽检测', levelLabel: '一级', isSevere: true, targetName: '东门摄像头', isVisual: true }],
      }),
    },
  })
  t.after(() => app.unmount())
  assert.match(textContent(root), /未接入摄像头/)
  assert.doesNotMatch(textContent(root), /创建并交付业务应用|应用管理|应用模板/)
  // 点击告警卡片标题、顶部告警胶囊、以及单条视觉告警记录，全部进入视觉告警页
  byClass('wb2-card__title-link').find(node => textContent(node).includes('告警')).props.onClick()
  byClass('wb2-chip')[0].props.onClick()
  byClass('wb2-row')[0].props.onClick()
  assert.deepEqual(jumps, [
    ['machine-vision/VisualAlarm', {}],
    ['machine-vision/VisualAlarm', {}],
    ['machine-vision/VisualAlarm', { query: { recordId: 'vis-1' } }],
  ])
})

test('fetchWorkbenchAlarms 将 aiTaskMediaTarget 与 aiAggregateTask/aiTriggerTask 识别为视觉告警', async () => {
  const service = loadDataService(async url => {
    if (url === '/alarm/record/_query') {
      return {
        result: {
          total: 3,
          data: [
            { id: 'v1', alarmName: '明火识别', targetType: 'aiTaskMediaTarget', alarmConfigSource: 'aiAggregateTask', level: 1 },
            { id: 'v2', alarmName: '离岗检测', targetType: 'device', alarmConfigSource: 'aiTriggerTask', level: 2 },
            { id: 'd1', alarmName: '温度过高', targetType: 'device', alarmConfigSource: 'device-property-preprocessor', level: 1 },
          ],
        },
      }
    }
    return { result: 1 }
  })
  const summary = await service.fetchWorkbenchAlarms({ highestLevelFallback: '最高级', generalLabel: '一般' }, true)
  assert.deepEqual(summary.items.map(item => [item.id, item.isVisual]), [
    ['v1', true],
    ['v2', true],
    ['d1', false],
  ])
})

test('配置查询失败不显示无告警，重试成功后重新判断，隐藏引导不影响告警', async t => {
  let attempts = 0
  const { app, root, byClass } = await mountWorkbench({
    hiddenBlocks: { setup: true, templateStart: true },
    overrides: {
      fetchWorkbenchVisualAlarmConfigCount: async () => {
        if (++attempts === 1) throw new Error('offline')
        return 1
      },
    },
  })
  t.after(() => app.unmount())
  assert.equal(byClass('wb2-step').length, 0)
  assert.match(textContent(root), /暂时无法确认告警配置/)
  assert.doesNotMatch(textContent(root), /未配置告警|无待处理告警/)
  const retry = walk(root, node => node.type === 'button' && textContent(node) === zh.projectWorkbench.common.retry)[0]
  retry.props.onClick()
  await flush()
  assert.equal(attempts, 2)
  assert.equal(textContent(byClass('wb2-chip')[0]), '无待处理告警')
  assert.match(textContent(root), /没有待处理的告警/)
})

test('设备库单独失败时算法模型仍可用，支持重试与隐藏后撤销', async t => {
  let attempts = 0
  const { app, byClass, calls } = await mountWorkbench({
    overrides: {
      fetchWorkbenchMarketplaceDevices: async () => {
        if (++attempts === 1) throw new Error('offline')
        return { items: [{ id: 'r1', name: '温度传感器' }], total: 1, hasMore: false }
      },
    },
  })
  t.after(() => app.unmount())
  assert.equal(byClass('wb2-tpl-model').length, 2)
  assert.equal(byClass('wb2-tpl-dev').length, 0)
  walk(byClass('wb2-tpl-error')[0], node => node.type === 'button')[0].props.onClick()
  await flush()
  assert.equal(byClass('wb2-tpl-error').length, 0)
  assert.equal(calls.filter(call => call === 'model-catalog').length, 1)
  assert.equal(byClass('wb2-tpl-dev').length, 1)
  walk(byClass('wb2-tpl-card')[0], node => node.props.class === 'wb2-icon-btn')[0].props.onClick()
  await flush()
  assert.equal(byClass('wb2-tpl-card').length, 0)
  byClass('wb2-toast__undo')[0].props.onClick()
  await flush()
  assert.equal(byClass('wb2-tpl-dev').length, 1)
})

test('已隐藏模板中心不查询模板，新建空间与查看空间分别落到表单和态势', async t => {
  const { app, root, calls, byClass, jumps } = await mountWorkbench({ hiddenBlocks: { templateStart: true } })
  t.after(() => app.unmount())
  assert.ok(!calls.includes('device-template') && !calls.includes('model-catalog'))
  assert.equal(byClass('wb2-tpl-card').length, 0)
  walk(root, node => node.type === 'button' && textContent(node) === '新建空间')[0].props.onClick()
  byClass('wb2-card__title-link').find(node => textContent(node).includes('空间')).props.onClick()
  assert.deepEqual(jumps, [
    ['space/Situation', { query: { view: 'management', action: 'create' } }],
    ['space/Situation', {}],
  ])
})

test('Less 编译后保留具名容器和条件之间的空格，设备表可按实际栏宽切换，模板卡片具备稳定宽限', async () => {
  const less = readFileSync(workbenchFile('workbench.less'), 'utf8')
  assert.match(less, /\.wb2-page\s*\{[^}]*width: 100%;\s*max-width: none;\s*margin: 0;/)
  assert.match(less, /clamp\(310px, 31%, 360px\)/)
  assert.match(less, /@container workbench \(max-width: 985px\)\s*\{\s*\.wb2-layout\s*\{\s*grid-template-columns: minmax\(0, 1fr\);/)
  assert.match(less, /\.wb2-tpl-dev\s*\{[^}]*flex: 1 0 min\(100%, 12\.25rem\);\s*max-width: min\(100%, 15rem\);/)
  assert.match(less, /\.wb2-tpl-dev__icon\s*\{[\s\S]*?\.icon-value-view\s*\{[^}]*width: 100% !important;/)
  assert.match(less, /\.wb2-tpl-model\s*\{[^}]*flex: 1 0 min\(100%, 18rem\);\s*max-width: min\(100%, 25rem\);/)
  assert.match(less, /\.wb2-tpl-model__cover\s*\{[^}]*mask-image: linear-gradient\(to right, transparent, black/)
  const { css } = await require('less').render(less)
  assert.match(css, /@container workbench-device\s+\(max-width:\s*575px\)/)
  assert.match(css, /@container workbench\s+\(max-width:\s*985px\)/)
})

test('空项目仅在引导中展示空间示例，空间管理保留列表入口', async t => {
  const { app, byClass, jumps, root } = await mountWorkbench({
    overrides: {
      fetchWorkbenchSpaces: async () => ({ total: 0, items: [], allSpaceIds: [] }),
    },
  })
  t.after(() => app.unmount())
  assert.equal(byClass('wb2-tree').length, 1)
  assert.match(textContent(root), /暂无空间/)
  walk(root, node => node.type === 'button' && textContent(node) === '空间管理')[0].props.onClick()
  assert.deepEqual(jumps, [['space/Situation', { query: { view: 'management' } }]])
})

function loadDataService(post) {
  const load = createComponentLoader({
    '@jetlinks-web/core': { request: { post } },
    '@jetlinks-web-core/api/account/center': {},
    '@jetlinks-web-core/api/system/menu': {
      getOwnMenuThree: async (data, scope, cfg) => post('/menu/user-own/tree', data, { scope, ...cfg }),
      readOwnMenuTree: resp => resp.result || [],
    },
    '@jetlinks-web-core/layout/runtime/subscribedModules': {
      collectAuthorizedModuleAppIds: menus => new Set((menus || []).filter(m => m.owner === 'app' && m.appId).map(m => m.appId)),
    },
    '@jetlinks-web-core/api/account/notificationRecord': { queryLevel: async () => [] },
    '@jetlinks-web-core/api/account/notificationSubscription': {},
    '@jetlinks-web-core/utils/components-registry': {},
    '@jetlinks-web-core/layout/components/noticeListHandler': {},
    '@jetlinks-web-core/layout/components/noticeTextResolver': {},
    '@jetlinks-web-core/layout/components/noticeUtils': {},
  })
  return load(workbenchFile('services/workbenchData.service.ts'))
}

test('缺少算法中心菜单或模型目录注册时只加载设备库', async t => {
  for (const options of [{ menus: ['iot-user-device-list', 'machine-vision/VisualScene'] }, { queryModels: null }]) {
    const { app, calls, byClass } = await mountWorkbench(options)
    t.after(() => app.unmount())
    assert.ok(!calls.includes('model-catalog'))
    assert.equal(byClass('wb2-tpl-dev').length, 2)
    assert.equal(byClass('wb2-tpl-model').length, 0)
    assert.equal(byClass('wb2-tpl-error').length, 0)
  }
})

async function openModelPicker(byClass) {
  byClass('wb2-tpl-section__title').find(node => textContent(node).includes('算法模型')).props.onClick()
  await flush()
  return byClass('test-model-picker')[0]?.props.context
}

test('安装弹窗未注册时保留模型预览，禁用添加操作', async t => {
  const { app, byClass } = await mountWorkbench({ hasModelPicker: false })
  t.after(() => app.unmount())
  const add = walk(byClass('wb2-tpl-model__footer')[0], node => node.props['aria-label'])[0]
  assert.equal(add.props.disabled, true)
  assert.equal(await openModelPicker(byClass), undefined)
})

test('模型封面保留原地址，加载失败不占位，目录刷新后可重新加载', async t => {
  const { app, byClass } = await mountWorkbench()
  t.after(() => app.unmount())
  const images = byClass('wb2-tpl-model__cover')
  assert.equal(images.length, 1)
  assert.equal(images[0].props.src, cover)
  images[0].props.onError()
  await flush()
  assert.equal(byClass('wb2-tpl-model__cover').length, 0)
  assert.equal(byClass('wb2-tpl-model__copy').length, 2)
  const { refresh } = await openModelPicker(byClass)
  await refresh()
  await flush()
  assert.deepEqual(byClass('wb2-tpl-model__cover').map(image => image.props.src), [cover])
})

test('安装后只刷新算法模型，刷新失败可重试并保留已有模型和设备库', async t => {
  let attempts = 0
  const { app, calls, byClass } = await mountWorkbench({
    queryModels: async () => {
      if (++attempts === 2) throw new Error('offline')
      return modelCatalog(attempts === 1 ? [] : ['园区消防'])
    },
  })
  t.after(() => app.unmount())
  const { refresh } = await openModelPicker(byClass)
  await assert.rejects(refresh(), /offline/)
  assert.match(textContent(byClass('wb2-tpl-model')[0]), /未加入场景包/)
  await refresh()
  await flush()
  assert.equal(textContent(byClass('wb2-tpl-model__joined')[0]).trim(), '已加入 1 个场景包')
  assert.equal(calls.filter(call => call === 'device-template').length, 1)
  assert.equal(calls.filter(call => call === 'model-catalog').length, 3)
})

for (const devicesFirst of [true, false]) {
  test(`设备库重试与安装刷新交错，${devicesFirst ? '设备库' : '模型'}先返回也保留最新计数`, async t => {
    const devices = Promise.withResolvers()
    const models = Promise.withResolvers()
    let deviceCalls = 0
    let modelCalls = 0
    const { app, byClass } = await mountWorkbench({
      overrides: { fetchWorkbenchMarketplaceDevices: async () => {
        if (++deviceCalls === 1) throw new Error('offline')
        return devices.promise
      } },
      queryModels: async () => ++modelCalls === 1 ? modelCatalog([]) : models.promise,
    })
    t.after(() => app.unmount())
    const { refresh } = await openModelPicker(byClass)
    const refreshing = refresh()
    walk(byClass('wb2-tpl-error')[0], node => node.type === 'button')[0].props.onClick()
    const finishDevices = () => devices.resolve({ items: [{ id: 'sensor', name: '传感器' }], total: 1, hasMore: false })
    if (devicesFirst) finishDevices()
    await flush()
    models.resolve(modelCatalog(['新增场景包']))
    await refreshing
    if (!devicesFirst) finishDevices()
    await flush()
    assert.equal(textContent(byClass('wb2-tpl-model__joined')[0]).trim(), '已加入 1 个场景包')
    assert.equal(byClass('wb2-tpl-dev').length, 1)
    assert.equal(byClass('wb2-tpl-error').length, 0)
    assert.equal(modelCalls, 2)
  })
}

test('连续模型刷新只接受最新结果，跨项目的旧刷新无效', async t => {
  const project = reactive({ code: 'first' })
  const slow = Promise.withResolvers()
  const previousProject = Promise.withResolvers()
  const responses = [modelCatalog([]), slow.promise, modelCatalog(['最新']), previousProject.promise, modelCatalog([])]
  const { app, byClass } = await mountWorkbench({ project, queryModels: async () => responses.shift() })
  t.after(() => app.unmount())
  const { refresh } = await openModelPicker(byClass)
  const first = refresh()
  await refresh()
  slow.resolve(modelCatalog(['旧场景一', '旧场景二']))
  await first
  await flush()
  assert.equal(textContent(byClass('wb2-tpl-model__joined')[0]).trim(), '已加入 1 个场景包')
  const pending = refresh()
  project.code = 'second'
  await flush()
  previousProject.resolve(modelCatalog(['上一项目']))
  await pending
  await flush()
  assert.match(textContent(byClass('wb2-tpl-model')[0]), /未加入场景包/)
})

test('切换项目后迟到的算法目录不会覆盖新项目的已加入状态', async t => {
  const project = reactive({ code: 'first' })
  let finish
  const { app, byClass } = await mountWorkbench({
    project,
    queryModels: async () => project.code === 'first'
      ? new Promise(resolve => { finish = resolve })
      : modelCatalog([]),
  })
  t.after(() => app.unmount())
  project.code = 'second'
  await flush()
  assert.match(textContent(byClass('wb2-tpl-model')[0]), /未加入场景包/)
  finish(modelCatalog(['上一项目']))
  await flush()
  assert.match(textContent(byClass('wb2-tpl-model')[0]), /未加入场景包/)
})

test('模型目录查询失败时保留设备库，重试后恢复已加入状态', async t => {
  let attempts = 0
  const { app, byClass, calls } = await mountWorkbench({
    queryModels: async () => {
      if (++attempts === 1) throw new Error('offline')
      return modelCatalog()
    },
  })
  t.after(() => app.unmount())
  assert.equal(byClass('wb2-tpl-dev').length, 2)
  assert.equal(byClass('wb2-tpl-model').length, 0)
  walk(byClass('wb2-tpl-error')[0], node => node.type === 'button')[0].props.onClick()
  await flush()
  assert.equal(byClass('wb2-tpl-error').length, 0)
  assert.equal(textContent(byClass('wb2-tpl-model__joined')[0]).trim(), '已加入 2 个场景包')
  assert.equal(calls.filter(call => call === 'device-template').length, 1)
})

test('告警计数缺失保留未知，仅视觉菜单无需调用物联配置接口', async () => {
  const requests = []
  const service = loadDataService(async url => {
    requests.push(url)
    if (url === '/alarm/record/_query') return { result: { total: 0, data: [] } }
    return { result: null }
  })
  assert.equal((await service.fetchWorkbenchAlarms({}, false)).configCount, null)
  assert.equal(requests.includes('/alarm/config/_count'), false)
  assert.equal((await service.fetchWorkbenchAlarms({}, true)).configCount, null)
  assert.equal(requests.includes('/alarm/config/_count'), true)
  await assert.rejects(service.fetchWorkbenchVisualAlarmConfigCount())
})

test('仅设备权限时不渲染空间列，也不查询空间绑定，最近活动取三个时间的最新值', async t => {
  const { app, root } = await mountWorkbench({ menus: ['iot-user-device-list'], write: false })
  t.after(() => app.unmount())
  assert.doesNotMatch(textContent(root), /所在空间|星河湾小区东门/)
  let spaceRequests = 0
  const service = loadDataService(async url => {
    if (url === '/device/instance/_count') return { result: 1 }
    if (url === '/device/instance/detail/_query') return { result: { total: 1, data: [
      { id: 'dev', onlineTime: 10, lastReportTime: 15, offlineTime: 20, state: 'offline' },
    ] } }
    if (url.startsWith('/space/')) ++spaceRequests
    throw new Error('unavailable')
  })
  const devices = await service.fetchWorkbenchDevices('offline', {}, false)
  assert.equal(spaceRequests, 0)
  assert.equal(devices.items[0].lastReportTime, 20)
  const withSpaces = await service.fetchWorkbenchDevices('offline', { unboundSpaceLabel: '未绑定空间' }, true)
  assert.equal(spaceRequests, 1)
  assert.equal(withSpaces.items[0].spaceName, '—')
})

test('已订阅应用挂件在 0 模块时不渲染，隐藏时不发请求，1-4 模块自适应且按 system/Role 门控角色管理入口', async t => {
  // 0 个可用模块：不渲染挂件
  const zero = await mountWorkbench()
  t.after(() => zero.app.unmount())
  assert.equal(zero.byClass('wb2-sub-apps').length, 0)
  assert.doesNotMatch(textContent(zero.root), /已订阅的应用/)

  // 隐藏挂件：不发请求
  let probeCalls = 0
  const hidden = await mountWorkbench({
    hiddenBlocks: { subscribedApps: true },
    overrides: {
      fetchWorkbenchSubscribedAppIds: async () => {
        probeCalls += 1
        return ['fire-control']
      },
    },
  })
  t.after(() => hidden.app.unmount())
  assert.equal(probeCalls, 0)
  assert.equal(hidden.byClass('wb2-sub-apps').length, 0)

  // 4 个可用模块且具备 system/Role 菜单：置于右侧栏首位、原生 target=_blank 链接、不暴露 appId 文本、可见「角色管理」
  const four = await mountWorkbench({
    menus: defaultMenus,
    overrides: {
      fetchWorkbenchSubscribedAppIds: async () => ['property-base', 'fire-control', 'eldercare', 'smart-park'],
    },
  })
  t.after(() => four.app.unmount())
  const sideCol = four.byClass('wb2-col--side')[0]
  assert.match(textContent(sideCol.children[0]), /已订阅的应用/)
  const links = walk(four.byClass('wb2-sub-apps')[0], node => node.type === 'a')
  assert.deepEqual(links.map(link => link.props.href), [
    '/app/p/fire-control/#/',
    '/app/p/smart-park/#/',
    '/app/p/eldercare/#/',
    '/app/p/property-base/#/',
  ])
  for (const link of links) {
    assert.equal(link.props.target, '_blank')
    assert.equal(link.props.rel, 'noopener noreferrer')
  }
  const [logo] = walk(links[0], node => node.type === 'img')
  assert.equal(logo.props.src, '/assets/fire.svg')
  logo.props.onError()
  await flush()
  assert.equal(walk(links[0], node => node.type === 'img').length, 0)
  assert.equal(walk(links[0], node => node.props['data-icon'] === 'FireOutlined').length, 1)
  assert.equal(walk(links[1], node => node.props['data-icon'] === 'AppstoreOutlined').length, 1)
  assert.doesNotMatch(textContent(four.byClass('wb2-sub-apps')[0]), /fire-control|smart-park|eldercare|property-base/)
  const roleButton = walk(sideCol.children[0], node => node.type === 'button' && textContent(node).includes('角色管理'))[0]
  assert.ok(roleButton)
  roleButton.props.onClick()
  assert.deepEqual(four.jumps, [['system/Role', {}]])

  // 无 system/Role 菜单的普通账号：不渲染「角色管理」入口，1 个模块使用单行横条展示定位文案
  const member = await mountWorkbench({
    menus: ['iot-user-device-list'],
    overrides: {
      fetchWorkbenchSubscribedAppIds: async () => ['fire-control'],
    },
  })
  t.after(() => member.app.unmount())
  const memberSide = member.byClass('wb2-col--side')[0]
  assert.equal(walk(memberSide.children[0], node => node.type === 'button' && textContent(node).includes('角色管理')).length, 0)
  assert.equal(member.byClass('wb2-sub-quick').length, 1)
  assert.equal(member.byClass('wb2-sub-icon')[0].props.src, '/assets/fire.svg')
  assert.match(textContent(member.byClass('wb2-sub-quick')[0]), /消控室值守与巡检/)
})

test('已订阅应用探测失败不吞错伪装成无订阅，重试后恢复；切换项目中止迟到请求', async t => {
  let attempts = 0
  const errCase = await mountWorkbench({
    overrides: {
      fetchWorkbenchSubscribedAppIds: async () => {
        if (++attempts === 1) throw new Error('network down')
        return ['fire-control', 'smart-park']
      },
    },
  })
  t.after(() => errCase.app.unmount())
  assert.equal(errCase.byClass('test-alert').length, 1)
  walk(errCase.byClass('test-alert')[0], node => node.type === 'button')[0].props.onClick()
  await flush()
  assert.equal(attempts, 2)
  assert.equal(errCase.byClass('wb2-sub-quick').length, 2)

  // 切换项目时中止旧请求且忽略迟到响应
  const project = reactive({ code: 'proj-a' })
  let staleSignal
  let resolveStale
  const race = await mountWorkbench({
    project,
    overrides: {
      fetchWorkbenchSubscribedAppIds: async signal => {
        if (project.code === 'proj-a') {
          staleSignal = signal
          return new Promise(resolve => { resolveStale = resolve })
        }
        return ['eldercare']
      },
    },
  })
  t.after(() => race.app.unmount())
  project.code = 'proj-b'
  await flush()
  assert.equal(staleSignal?.aborted, true)
  resolveStale?.(['fire-control'])
  await flush()
  const links = walk(race.byClass('wb2-sub-apps')[0], node => node.type === 'a')
  assert.deepEqual(links.map(link => link.props.href), ['/app/proj-b/eldercare/#/'])
})

test('设备绑定只返回 spaceId 时，工作台按空间树补齐空间名称', async () => {
  const requests = []
  const service = loadDataService(async (url, body) => {
    requests.push([url, body])
    if (url === '/device/instance/_count') return { result: 1 }
    if (url === '/device/instance/detail/_query') {
      return { result: { total: 1, data: [{ id: 'dev-1', state: 'offline' }] } }
    }
    if (url === '/space/data-bind/_query/no-paging') {
      return { result: [{ deviceId: 'dev-1', spaceId: 'space-child', extensions: {} }] }
    }
    if (url === '/space/_query/tree') {
      return { result: [{ id: 'space-root', name: '南昌视频测试区域', children: [{ id: 'space-child', name: '南昌房建监控区' }] }] }
    }
    throw new Error(`unexpected request: ${url}`)
  })

  const devices = await service.fetchWorkbenchDevices('offline', { unboundSpaceLabel: '未绑定空间' }, true)
  assert.equal(devices.items[0].spaceName, '南昌房建监控区')
  assert.deepEqual(requests.map(([url]) => url), [
    '/device/instance/_count',
    '/device/instance/_count',
    '/device/instance/_count',
    '/device/instance/_count',
    '/device/instance/detail/_query',
    '/space/data-bind/_query/no-paging',
    '/space/_query/tree',
  ])
})

test('通道和其他对象的空间绑定不污染整机设备', async () => {
  const requests = []
  const service = loadDataService(async url => {
    requests.push(url)
    if (url === '/device/instance/_count') return { result: 1 }
    if (url === '/device/instance/detail/_query') {
      return { result: { total: 1, data: [{ id: 'dev-1', state: 'offline' }] } }
    }
    if (url === '/space/data-bind/_query/no-paging') {
      return { result: [
        { deviceId: 'dev-1', spaceId: 'space-channel', objectType: 'mediaChannel', channelId: 'channel-1' },
        { deviceId: 'dev-1', spaceId: 'space-object', objectType: 'managed-object' },
      ] }
    }
    throw new Error(`unexpected request: ${url}`)
  })

  const devices = await service.fetchWorkbenchDevices('offline', { unboundSpaceLabel: '未绑定空间' }, true)
  assert.equal(devices.items[0].spaceName, '未绑定空间')
  assert.equal(requests.includes('/space/_query/tree'), false)
})

test('空间树未命中已绑定空间时显示未知而不是未绑定', async () => {
  const service = loadDataService(async url => {
    if (url === '/device/instance/_count') return { result: 2 }
    if (url === '/device/instance/detail/_query') {
      return { result: { total: 2, data: [
        { id: 'dev-visible', state: 'offline' },
        { id: 'dev-hidden', state: 'offline' },
      ] } }
    }
    if (url === '/space/data-bind/_query/no-paging') {
      return { result: [
        { deviceId: 'dev-visible', spaceId: 'space-hidden' },
        { deviceId: 'dev-hidden', spaceId: 'space-missing' },
      ] }
    }
    if (url === '/space/_query/tree') return { result: [{ id: 'other-space', name: '其他空间' }] }
    throw new Error(`unexpected request: ${url}`)
  })

  const devices = await service.fetchWorkbenchDevices('offline', { unboundSpaceLabel: '未绑定空间' }, true)
  assert.deepEqual(devices.items.map(item => item.spaceName), ['—', '—'])
})

test('空间树补查失败保留已有空间名称并标记待补名设备为未知', async () => {
  const service = loadDataService(async url => {
    if (url === '/device/instance/_count') return { result: 2 }
    if (url === '/device/instance/detail/_query') {
      return { result: { total: 2, data: [
        { id: 'dev-known', state: 'offline' },
        { id: 'dev-failed', state: 'offline' },
      ] } }
    }
    if (url === '/space/data-bind/_query/no-paging') {
      return { result: [
        { deviceId: 'dev-known', extensions: { spaceName: '已有空间名称' } },
        { deviceId: 'dev-failed', spaceId: 'space-failed' },
      ] }
    }
    if (url === '/space/_query/tree') throw new Error('space tree unavailable')
    throw new Error(`unexpected request: ${url}`)
  })

  const devices = await service.fetchWorkbenchDevices('offline', { unboundSpaceLabel: '未绑定空间' }, true)
  assert.deepEqual(devices.items.map(item => item.spaceName), ['已有空间名称', '—'])
})

test('绑定已带空间名称时不重复查询空间树', async () => {
  const requests = []
  const service = loadDataService(async url => {
    requests.push(url)
    if (url === '/device/instance/_count') return { result: 1 }
    if (url === '/device/instance/detail/_query') {
      return { result: { total: 1, data: [{ id: 'dev-1', state: 'offline' }] } }
    }
    if (url === '/space/data-bind/_query/no-paging') {
      return { result: [{ deviceId: 'dev-1', extensions: { spaceName: '已有空间名称' } }] }
    }
    throw new Error(`unexpected request: ${url}`)
  })

  const devices = await service.fetchWorkbenchDevices('offline', { unboundSpaceLabel: '未绑定空间' }, true)
  assert.equal(devices.items[0].spaceName, '已有空间名称')
  assert.equal(requests.includes('/space/_query/tree'), false)
})
