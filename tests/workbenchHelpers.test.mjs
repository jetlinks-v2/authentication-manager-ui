import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import test from 'node:test'
import { build } from 'esbuild'

const src = fileURLToPath(new URL('../views/project/Workbench/', import.meta.url))

async function loadTsModule(relativePath) {
  const entry = resolve(src, relativePath)
  const result = await build({
    entryPoints: [entry],
    bundle: true,
    write: false,
    format: 'esm',
    target: 'es2022',
  })
  return import(`data:text/javascript;base64,${Buffer.from(result.outputFiles[0].text).toString('base64')}`)
}

const helpers = await loadTsModule('services/workbenchHelpers.ts')
const accessMod = await loadTsModule('services/workbenchAccess.ts')
const constantsMod = await loadTsModule('constants.ts')

const {
  parseWorkbenchPreferences,
  serializeWorkbenchPreferences,
  isWorkbenchBlockVisible,
  countToGuideStatus,
  mergeGuideStepStatus,
  resolveGuideStepFinalStatus,
  isVisualAlarmTokens,
  classifyNoticeProviders,
  evaluatePeopleGuideStatus,
  mapMarketplaceDeviceRows,
  summarizeSpaceTree,
  build30DayActivityBuckets,
  selectTopQuotaItems,
  formatRelativeTime,
} = helpers

const {
  shouldShowWorkbenchUsage,
  resolveGrantedWorkbenchMenuCode,
  resolveWorkbenchAccess,
  resolveTemplateStartPlacement,
} = accessMod

const { WORKBENCH_QUICK_LINKS, WORKBENCH_TARGETS } = constantsMod

test('parseWorkbenchPreferences 过滤非法键与已移除的 application/overview 并保留显式 boolean（支持默认隐藏块开启）', () => {
  const raw = JSON.stringify({
    version: 1,
    hiddenBlocks: { act: false, space: true, subscribedApps: true, mobile: true, bogus: false },
    quickLinkIds: ['space', 'overview', 'devices', 'space', '', 'bogus'],
    completedSteps: { space: true, vision: false, knowledge: true, inspection: false, application: false, bogus: true },
  })

  const parsed = parseWorkbenchPreferences(raw)
  assert.deepEqual(parsed.hiddenBlocks, { act: false, space: true, subscribedApps: true })
  assert.deepEqual(parsed.quickLinkIds, ['space', 'devices'])
  assert.deepEqual(parsed.completedSteps, { space: true, vision: false, knowledge: true, inspection: false })
  assert.equal('overview' in WORKBENCH_TARGETS, false)
  assert.equal(WORKBENCH_QUICK_LINKS.some(item => item.id === 'overview'), false)

  const roundTrip = parseWorkbenchPreferences(serializeWorkbenchPreferences(parsed))
  assert.deepEqual(roundTrip, parsed)
})

test('parseWorkbenchPreferences 遇到空值或旧配置时安全回退默认偏好', () => {
  const legacy = parseWorkbenchPreferences(JSON.stringify({ views: [{ id: 'v1' }] }))
  assert.deepEqual(legacy, {
    version: 1,
    hiddenBlocks: {},
    quickLinkIds: null,
    completedSteps: {},
  })

  assert.deepEqual(parseWorkbenchPreferences('not-json'), legacy)
  assert.deepEqual(parseWorkbenchPreferences(null), legacy)
})

test('isWorkbenchBlockVisible 使活动趋势默认隐藏，显式开启后可见', () => {
  assert.equal(isWorkbenchBlockVisible({}, 'act'), false)
  assert.equal(isWorkbenchBlockVisible({ act: false }, 'act'), true)
  assert.equal(isWorkbenchBlockVisible({ act: true }, 'act'), false)
  assert.equal(isWorkbenchBlockVisible({}, 'space'), true)
  assert.equal(isWorkbenchBlockVisible({ space: true }, 'space'), false)
})

test('resolveGrantedWorkbenchMenuCode 严格校验授权树，不回退未授权静态路由，且巡检使用真实菜单编码', () => {
  const granted = new Set(['space/AreaManagement'])
  const hasMenu = code => ['space/Situation', 'space/AreaManagement', 'iot-user-device-list', 'patrol/config'].includes(code)

  assert.equal(resolveGrantedWorkbenchMenuCode(WORKBENCH_TARGETS.space, granted, hasMenu), 'space/AreaManagement')
  assert.equal(resolveGrantedWorkbenchMenuCode(WORKBENCH_TARGETS.devices, granted, hasMenu), null)
  assert.equal(resolveGrantedWorkbenchMenuCode(WORKBENCH_TARGETS.inspectionPlan, granted, () => true), null)
  assert.equal(
    resolveGrantedWorkbenchMenuCode(WORKBENCH_TARGETS.inspectionPlan, new Set(['patrol/config']), hasMenu),
    'patrol/config',
  )
})

test('resolveWorkbenchAccess 统一门控：菜单未就绪不开放，isAdmin 不替代菜单授权', () => {
  const base = {
    isPrivate: false,
    isProjectRuntime: true,
    isApplicationRuntime: false,
    projectCode: 'proj-01',
    isAdmin: true,
    isSuperAdmin: true,
    menuReady: false,
    grantedCodes: new Set(['iot-user-device-list', 'system/ProjectUsage']),
    hasPermission: code => code === 'iot-user-device-list:add',
    hasMarketplaceService: true,
  }

  const notReady = resolveWorkbenchAccess(base)
  assert.equal(notReady.canViewDevices, false)
  assert.equal(notReady.canViewUsage, false)
  assert.equal(notReady.canViewTemplateCatalog, false)
  assert.equal(notReady.canViewTemplateStart, false)

  const emptyGranted = resolveWorkbenchAccess({ ...base, menuReady: true, grantedCodes: new Set() })
  assert.equal(emptyGranted.canViewAlarms, false)
  assert.equal(emptyGranted.canViewDevices, false)
  assert.equal(emptyGranted.canViewSpaces, false)
  assert.equal(emptyGranted.canViewUsage, false)
  assert.equal(emptyGranted.canViewSetup, false)
  assert.equal(emptyGranted.canViewTemplateStart, false)

  const partial = resolveWorkbenchAccess({ ...base, menuReady: true })
  assert.equal(partial.canViewDevices, true)
  assert.equal(partial.canViewUsage, true)
  assert.equal(partial.canViewAlarms, false)
  assert.equal(partial.canViewTemplateCatalog, true)
  assert.equal(partial.canViewTemplateStart, true)
  assert.equal(partial.canViewSetup, true)

  const viewOnly = resolveWorkbenchAccess({ ...base, menuReady: true, hasPermission: () => false })
  assert.equal(viewOnly.canViewDevices, true)
  assert.equal(viewOnly.canAddDevice, false)
  assert.equal(viewOnly.canViewSetup, false)
  assert.equal(viewOnly.canViewTemplateCatalog, false)

  const offlineNoExtra = resolveWorkbenchAccess({ ...base, menuReady: true, hasMarketplaceService: false })
  assert.equal(offlineNoExtra.canViewTemplateCatalog, false)
  assert.equal(offlineNoExtra.canViewTemplateStart, false)

  const offlineWithExtra = resolveWorkbenchAccess({
    ...base,
    menuReady: true,
    hasMarketplaceService: false,
    grantedCodes: new Set(['rule-engine/Instance']),
  })
  assert.equal(offlineWithExtra.canViewTemplateCatalog, false)
  assert.equal(offlineWithExtra.canViewTemplateStart, true)
})

test('只读菜单不能解锁创建、告警配置和引导，跨菜单权限不得误选第一个入口，且按模块动态扩展引导步骤', () => {
  const codes = new Set(['space/Situation', 'iot-user-device-list', 'iot-user/device/alarm',
    'machine-vision/VisualAlarm', 'machine-vision/VisualScene', 'system/MessageNotification/Channels',
    'system/Department', 'knowledgeBase', 'patrol/config'])
  const buttons = new Set()
  const context = {
    grantedCodes: codes, menuReady: true, isPrivate: false, hasMarketplaceService: true,
    hasPermission: code => buttons.has(code),
  }
  const readOnly = resolveWorkbenchAccess(context)
  assert.ok(readOnly.canViewDevices && readOnly.canViewAlarms && readOnly.canViewSpaces)
  assert.ok(!readOnly.canConfigAlarm && !readOnly.canCreateSpace && !readOnly.canAddDevice)
  assert.ok(!readOnly.canAddVisualScene && !readOnly.canViewTemplateCatalog)
  assert.deepEqual(readOnly.setupSteps, [])
  buttons.add('machine-vision/VisualAlarm:add-alarm')
  buttons.add('machine-vision/VisualScene:add-scene')
  buttons.add('project/space/Situation:add')
  buttons.add('device/Instance:add')
  buttons.add('system/Department:save-person')
  buttons.add('knowledgeBase:save')
  buttons.add('patrol/config:update')
  const allowed = resolveWorkbenchAccess(context)
  assert.ok(allowed.canAddDevice && allowed.canCreateSpace && allowed.canConfigAlarm && allowed.canAddVisualScene)
  assert.deepEqual(allowed.setupSteps.map(step => step.key), ['space', 'people', 'device', 'vision', 'alarm', 'knowledge', 'inspection'])
  assert.equal(resolveGrantedWorkbenchMenuCode(WORKBENCH_TARGETS.alarmConfig, codes, () => true,
    context.hasPermission), 'machine-vision/VisualAlarm')
  assert.equal(resolveWorkbenchAccess({ ...context, hasMenu: () => false }).canViewSetup, false)
  buttons.clear()
  buttons.add('system/User:add')
  const people = resolveWorkbenchAccess({ ...context, grantedCodes: new Set(['system/User']) })
  assert.deepEqual(people.setupSteps.map(step => step.key), ['people'])
})

test('isVisualAlarmTokens 准确识别 aiTaskMediaTarget 与 aiAggregateTask/aiTriggerTask，不误判物联告警', () => {
  assert.equal(isVisualAlarmTokens(['aiTaskMediaTarget']), true)
  assert.equal(isVisualAlarmTokens(['device', 'aiAggregateTask']), true)
  assert.equal(isVisualAlarmTokens(['device', 'aiTriggerTask']), true)
  assert.equal(isVisualAlarmTokens(['device', 'device-property-preprocessor']), false)
  assert.equal(isVisualAlarmTokens(['device', 'metric-config']), false)
})

test('resolveTemplateStartPlacement 单区块判定：可用且未隐藏时默认顶部展开', () => {
  const base = {
    available: true,
    hiddenByUser: false,
    loading: false,
    hasError: false,
    deviceTotal: 0,
    productTotal: 0,
    pendingAlarms: 0,
    canCheckDevices: true,
    canCheckProducts: true,
  }
  assert.equal(resolveTemplateStartPlacement(base), 'top-expanded')
  assert.equal(resolveTemplateStartPlacement({ ...base, deviceTotal: 5 }), 'top-expanded')
  assert.equal(resolveTemplateStartPlacement({ ...base, productTotal: 2 }), 'top-expanded')
  assert.equal(resolveTemplateStartPlacement({ ...base, pendingAlarms: 1 }), 'top-expanded')
  assert.equal(resolveTemplateStartPlacement({ ...base, hiddenByUser: true }), 'hidden')
  assert.equal(resolveTemplateStartPlacement({ ...base, available: false }), 'hidden')
})

test('引导四态合并与手动勾选：失败保留 unknown 且不被手动勾选覆盖', () => {
  assert.equal(countToGuideStatus(null, false), 'unknown')
  assert.equal(countToGuideStatus(0, true), 'loading')
  assert.equal(countToGuideStatus(0, false), 'incomplete')
  assert.equal(countToGuideStatus(2, false), 'complete')

  assert.equal(mergeGuideStepStatus(['complete', 'unknown']), 'complete')
  assert.equal(mergeGuideStepStatus(['incomplete', 'unknown']), 'unknown')
  assert.equal(mergeGuideStepStatus(['incomplete', 'loading']), 'loading')
  assert.equal(mergeGuideStepStatus(['incomplete', 'incomplete']), 'incomplete')
  assert.equal(mergeGuideStepStatus([]), 'unknown')

  assert.equal(resolveGuideStepFinalStatus('unknown', true), 'unknown')
  assert.equal(resolveGuideStepFinalStatus('loading', true), 'loading')
  assert.equal(resolveGuideStepFinalStatus('incomplete', true), 'complete')
  assert.equal(resolveGuideStepFinalStatus('complete', false), 'incomplete')
})

test('evaluatePeopleGuideStatus 要求除当前与内置 admin 外存在已分配角色成员', () => {
  assert.equal(evaluatePeopleGuideStatus([{ id: 'u1', username: 'admin', roleList: [{ id: 'r1' }] }], 1, 'u1'), 'incomplete')
  assert.equal(evaluatePeopleGuideStatus([
    { id: 'u1', username: 'admin', roleList: [{ id: 'r1' }] },
    { id: 'u2', username: 'ops', roleList: [] },
  ], 2, 'u1'), 'incomplete')
  assert.equal(evaluatePeopleGuideStatus([
    { id: 'u1', username: 'owner', roleList: [{ id: 'r1' }] },
    { id: 'u2', username: 'ops', roleList: [{ id: 'r2' }] },
  ], 2, 'u1'), 'complete')
  assert.equal(evaluatePeopleGuideStatus([
    { id: 'u1', username: 'owner' },
    { id: 'u2', username: 'ops' },
  ], 2, 'u1'), 'unknown')
})

test('classifyNoticeProviders 基于元数据区分系统/公告与告警通知', () => {
  const grouped = classifyNoticeProviders([
    { provider: 'system-bulletin', isAnnouncement: true, typeId: 'alarm' },
    { provider: 'device-alarm', typeId: 'alarm' },
    { provider: 'visual_alarm' },
    { provider: 'system-event', typeId: 'system' },
  ])
  assert.deepEqual(grouped.general, ['system-bulletin', 'system-event'])
  assert.deepEqual(grouped.alarm, ['device-alarm', 'visual_alarm'])
})

test('summarizeSpaceTree 正确统计空间总数、下级节点、主类型与去重 ID', () => {
  const summary = summarizeSpaceTree(
    [
      {
        id: 'c1',
        name: '星河湾',
        spaceTypeName: '小区',
        children: [
          { id: 'b1', name: '1 栋', children: [{ id: 'f1', name: '1 层' }] },
          { id: 'b2', name: '2 栋' },
        ],
      },
      {
        id: 'c2',
        name: '星河苑',
        spaceTypeName: '小区',
        children: [{ id: 'b3', name: '3 栋' }],
      },
    ],
    '空间',
  )

  assert.equal(summary.topCount, 2)
  assert.equal(summary.childBranchCount, 3)
  assert.equal(summary.total, 6)
  assert.equal(summary.leafCount, 3)
  assert.equal(summary.primaryTypeLabel, '小区')
  assert.equal(summary.items[0].descendantCount, 3)
  assert.deepEqual(summary.allSpaceIds.sort(), ['b1', 'b2', 'b3', 'c1', 'c2', 'f1'])
})

test('build30DayActivityBuckets 补齐连续 30 天并准确计算总数与今日新增', () => {
  const now = new Date(2026, 9, 27, 15, 23).getTime()
  const counts = new Map([
    ['2026-10-27', 5],
    ['2026-10-25', 3],
    ['2026-09-28', 2],
  ])
  const res = build30DayActivityBuckets(counts, now, 30)

  assert.equal(res.days.length, 30)
  assert.equal(res.days[0].dateKey, '2026-09-28')
  assert.equal(res.days[29].dateKey, '2026-10-27')
  assert.equal(res.total, 10)
  assert.equal(res.today, 5)
})

test('selectTopQuotaItems 有限额时按使用率降序取前 4 项，全不限时展示不限项', () => {
  const mixed = selectTopQuotaItems([
    { id: 'a', label: 'A', usage: 10, limit: 100, unlimited: false, unit: '', percent: 10, status: 'ok' },
    { id: 'b', label: 'B', usage: 90, limit: 100, unlimited: false, unit: '', percent: 90, status: 'near' },
    { id: 'c', label: 'C', usage: 100, limit: 100, unlimited: false, unit: '', percent: 100, status: 'out' },
    { id: 'd', label: 'D', usage: 50, limit: 100, unlimited: false, unit: '', percent: 50, status: 'ok' },
    { id: 'e', label: 'E', usage: 20, limit: 100, unlimited: false, unit: '', percent: 20, status: 'ok' },
    { id: 'f', label: 'F', usage: 500, limit: -1, unlimited: true, unit: '', percent: 0, status: 'inf' },
  ])

  assert.equal(mixed.allUnlimited, false)
  assert.deepEqual(mixed.items.map(item => item.id), ['c', 'b', 'd', 'e'])
})

test('shouldShowWorkbenchUsage 仅在项目态且存在项目编码时展示使用情况', () => {
  assert.equal(shouldShowWorkbenchUsage({ isPrivate: false, isProjectRuntime: true, isApplicationRuntime: false, projectCode: 'proj-01' }), true)
  assert.equal(shouldShowWorkbenchUsage({ isPrivate: false, isProjectRuntime: false, isApplicationRuntime: false, projectCode: '' }), false)
  assert.equal(shouldShowWorkbenchUsage({ isPrivate: false, isProjectRuntime: true, isApplicationRuntime: false, projectCode: '   ' }), false)
  assert.equal(shouldShowWorkbenchUsage({ isPrivate: true, isProjectRuntime: true, isApplicationRuntime: false, projectCode: 'proj-01' }), false)
  assert.equal(shouldShowWorkbenchUsage({ isPrivate: false, isProjectRuntime: true, isApplicationRuntime: true, projectCode: 'proj-01' }), false)
})

test('formatRelativeTime 输出稳定', () => {
  const now = 1_700_000_000_000
  const labels = {
    justNow: '刚刚',
    minutesAgo: n => `${n} 分钟前`,
    hoursAgo: n => `${n} 小时前`,
    daysAgo: n => `${n} 天前`,
    never: '从未上报',
  }
  assert.equal(formatRelativeTime(undefined, now, labels), '从未上报')
  assert.equal(formatRelativeTime(now - 20_000, now, labels), '刚刚')
  assert.equal(formatRelativeTime(now - 15 * 60_000, now, labels), '15 分钟前')
  assert.equal(formatRelativeTime(now - 3 * 3_600_000, now, labels), '3 小时前')
  assert.equal(formatRelativeTime(now - 2 * 86_400_000, now, labels), '2 天前')
})

test('workbenchNavigation 严格授权、告警传 recordId 分流、空间传 spaceId/space、网关走 GatewayDetail', async () => {
  const jumps = []
  const pushes = []
  const permissions = new Set()
  let grantedTree = []
  let existingMenus = new Set()

  const built = await build({
    entryPoints: [resolve(src, 'services/workbenchNavigation.ts')],
    bundle: true,
    write: false,
    format: 'esm',
    target: 'es2022',
    plugins: [{
      name: 'wb-nav-fixture',
      setup(plugin) {
        plugin.onResolve({ filter: /^@jetlinks-web-core\/(router|store\/menu|store\/auth)$/ }, args => ({ path: args.path, namespace: 'fixture' }))
        plugin.onLoad({ filter: /.*/, namespace: 'fixture' }, args => {
          if (args.path.endsWith('/auth')) {
            return { contents: 'export const useAuthStore = () => ({ hasPermission: code => globalThis.__wbNav.permissions.has(code) })' }
          }
          if (args.path.endsWith('/router')) {
            return { contents: 'export default { push: arg => globalThis.__wbNav.pushes.push(arg) }' }
          }
          return {
            contents: `export const useMenuStore = () => ({
              initialized: true,
              loading: false,
              get menuResultCache() { return globalThis.__wbNav.grantedTree },
              getMenu: code => globalThis.__wbNav.existingMenus.has(code) ? { code } : undefined,
              jumpPage: (code, opts) => globalThis.__wbNav.jumps.push([code, opts]),
            })`,
          }
        })
      },
    }],
  })
  globalThis.__wbNav = { jumps, pushes, permissions, get grantedTree() { return grantedTree }, get existingMenus() { return existingMenus } }
  try {
    const nav = await import(`data:text/javascript;base64,${Buffer.from(built.outputFiles[0].text).toString('base64')}`)
    existingMenus = new Set([
      'iot-user/device/alarm',
      'machine-vision/VisualAlarm',
      'space/Situation',
      'space/AreaManagement',
      'iot-user-device-list',
      'iot-user-edge-node-list/GatewayDetail',
      'device/Instance/Detail',
    ])
    grantedTree = [{ code: 'iot-user/device/alarm' }, { code: 'machine-vision/VisualAlarm' }, { code: 'space/Situation' }]

    // 未授权设备菜单即使存在于路由表也禁止跳转
    assert.equal(nav.navigateWorkbenchDeviceDetail('gw-1', true), false)
    assert.equal(jumps.length, 0)

    // 视觉告警与物联告警按 isVisual 分流并传 recordId；告警列表按待处理来源优先分流
    assert.equal(nav.navigateWorkbenchAlarm({ id: 'rec-v', isVisual: true }), true)
    assert.equal(nav.navigateWorkbenchAlarm({ id: 'rec-d', isVisual: false }), true)
    assert.deepEqual(jumps[0], ['machine-vision/VisualAlarm', { query: { recordId: 'rec-v' } }])
    assert.deepEqual(jumps[1], ['iot-user/device/alarm', { query: { recordId: 'rec-d' } }])
    assert.deepEqual(
      nav.resolveWorkbenchAlarmListTarget([{ id: 'rec-v', isVisual: true }]).menus,
      ['machine-vision/VisualAlarm', 'iot-user/device/alarm'],
    )
    assert.deepEqual(
      nav.resolveWorkbenchAlarmListTarget([{ id: 'rec-v', isVisual: true }, { id: 'rec-d', isVisual: false }]).menus,
      ['iot-user/device/alarm', 'machine-vision/VisualAlarm'],
    )
    assert.deepEqual(
      nav.resolveWorkbenchAlarmListTarget([], true).menus,
      ['machine-vision/VisualAlarm', 'iot-user/device/alarm'],
    )

    // 空间有 space/Situation 时传 spaceId，仅 AreaManagement 时传 space
    assert.equal(nav.navigateWorkbenchSpace('sp-1'), true)
    assert.deepEqual(jumps[2], ['space/Situation', { query: { spaceId: 'sp-1' } }])
    grantedTree = [{ code: 'space/AreaManagement' }, { code: 'iot-user-device-list' }]
    assert.equal(nav.navigateWorkbenchSpace('sp-2'), true)
    assert.deepEqual(jumps[3], ['space/AreaManagement', { query: { space: 'sp-2' } }])

    // 边缘网关走 GatewayDetail + gatewayId，普通设备走 device/Instance/Detail + id
    assert.equal(nav.navigateWorkbenchDeviceDetail('gw-1', true), false)
    grantedTree.push({ code: 'iot-user-edge-node-list' })
    assert.equal(nav.navigateWorkbenchDeviceDetail('gw-1', true), true)
    assert.equal(nav.navigateWorkbenchDeviceDetail('dev-1', false), true)
    assert.deepEqual(jumps[4], ['iot-user-edge-node-list/GatewayDetail', { params: { gatewayId: 'gw-1' } }])
    assert.deepEqual(jumps[5], ['device/Instance/Detail', { params: { id: 'dev-1' } }])

    // 每次点击重新检查按钮，不把工作台渲染时的权限当作跳转授权。
    assert.equal(nav.navigateWorkbenchTarget(WORKBENCH_TARGETS.addDevice, { templateId: 'meter-a' }), false)
    permissions.add('iot-user-device-list:add')
    assert.equal(nav.navigateWorkbenchTarget(WORKBENCH_TARGETS.addDevice, { templateId: 'meter-a' }), true)
    assert.deepEqual(jumps.at(-1), ['iot-user-device-list', { query: { type: 'device', action: 'create', templateId: 'meter-a' } }])
    permissions.clear()
    assert.equal(nav.navigateWorkbenchTarget(WORKBENCH_TARGETS.addDevice), false)
    existingMenus.add('machine-vision/VisualScene')
    grantedTree.push({ code: 'machine-vision/VisualScene' })
    permissions.add('machine-vision/VisualScene:add-scene')
    assert.equal(nav.navigateWorkbenchTarget(WORKBENCH_TARGETS.addVisualScene, { templateId: 'scene-a' }), true)
    assert.deepEqual(jumps.at(-1), ['machine-vision/VisualScene', { query: { templateId: 'scene-a' } }])
    permissions.add('space/AreaManagement:add')
    assert.equal(nav.navigateWorkbenchTarget(WORKBENCH_TARGETS.createSpace), true)
    assert.deepEqual(jumps.at(-1), ['space/AreaManagement', { query: { view: 'management', action: 'create' } }])

    // 核心基础路由允许 fallbackPath
    assert.equal(nav.navigateWorkbenchTarget(WORKBENCH_TARGETS.messageCenter), true)
    assert.deepEqual(pushes[0], { path: '/account/center' })
  } finally {
    delete globalThis.__wbNav
  }
})

test('mapMarketplaceDeviceRows 兼容 resource 包装、i18nMessages 并按 id 去重', () => {
  const rows = [
    {
      resource: {
        id: 'tpl-1',
        name: 'Default Sensor',
        icon: 'font:icon-sensor',
        i18nMessages: { name: { 'zh-CN': '温湿度传感器', en: 'Temp Sensor' } },
      },
    },
    { capability: { id: 'tpl-1', name: 'Duplicate' } },
    { id: 'tpl-2', code: 'dev-meter', icon: '  ' },
    { id: 'tpl-3', name: '设备库插座', icon: 'img:https://catalog.example/api/file/socket.jpg?accessKey=sample' },
    { id: '' },
    { resource: { code: 'not-an-id' }, version: { id: 'version-id' } },
    { resource: { id: 'disabled' }, version: { available: false } },
  ]
  assert.deepEqual(mapMarketplaceDeviceRows(rows, 'zh_CN'), [
    { id: 'tpl-1', name: '温湿度传感器', icon: 'font:icon-sensor' },
    { id: 'tpl-2', name: 'dev-meter' },
    { id: 'tpl-3', name: '设备库插座', icon: 'img:https://catalog.example/api/file/socket.jpg?accessKey=sample' },
  ])
  assert.deepEqual(mapMarketplaceDeviceRows(rows, 'en-US')[0], {
    id: 'tpl-1',
    name: 'Temp Sensor',
    icon: 'font:icon-sensor',
  })
})

test('模型目录需要算法中心菜单、添加算法权限和可用的能力市场，添加场景包权限不能代替', () => {
  const context = {
    isPrivate: false, isProjectRuntime: true, isApplicationRuntime: false, projectCode: 'project',
    isAdmin: true, isSuperAdmin: true, menuReady: true, hasMarketplaceService: true,
    grantedCodes: new Set(['algorithm-center']),
    hasPermission: code => code === 'algorithm-center:add-algorithm',
  }
  const allowed = resolveWorkbenchAccess(context)
  assert.equal(allowed.canAddAlgorithm, true)
  assert.equal(allowed.canViewTemplateCatalog, true)
  assert.equal(allowed.canAddVisualScene, false)

  for (const denied of [
    { menuReady: false },
    { grantedCodes: new Set() },
    { hasMenu: () => false },
    { grantedCodes: new Set(['algorithm-center', 'machine-vision/VisualScene']),
      hasPermission: code => code === 'machine-vision/VisualScene:add-scene' },
  ]) {
    const access = resolveWorkbenchAccess({ ...context, ...denied })
    assert.equal(access.canAddAlgorithm, false)
    assert.equal(access.canViewTemplateCatalog, false)
  }
  const offline = resolveWorkbenchAccess({ ...context, hasMarketplaceService: false })
  assert.equal(offline.canAddAlgorithm, true)
  assert.equal(offline.canViewTemplateCatalog, false)
})

test('工作台只依赖本模块和公共能力，不静态引入其他业务模块', () => {
  const files = [
    'index.vue',
    'constants.ts',
    'components/WorkbenchSubscribedAppsCard.vue',
    'components/WorkbenchTemplateStartCard.vue',
    'components/WorkbenchModelCatalog.vue',
    'components/WorkbenchAlarmCard.vue',
    'services/workbenchAccess.ts',
    'services/workbenchHelpers.ts',
    'services/workbenchNavigation.ts',
    'services/workbenchData.service.ts',
    'composables/useWorkbenchData.ts',
    'composables/useWorkbenchActions.ts',
    'composables/useWorkbenchPreferences.ts',
  ]
  for (const file of files) {
    const content = readFileSync(resolve(src, file), 'utf8')
    assert.equal(/@(?!authentication-manager-ui\/)[a-z0-9-]+-ui\//.test(content), false, `${file} must not statically import other business modules`)
  }
})

test('resolveWorkbenchAccess 仅在项目运行态且菜单就绪时开放已订阅应用挂件探测', () => {
  const base = {
    isPrivate: false,
    isProjectRuntime: true,
    isApplicationRuntime: false,
    projectCode: 'proj-01',
    isAdmin: false,
    isSuperAdmin: false,
    menuReady: true,
    grantedCodes: new Set([]),
    hasPermission: () => false,
    hasMarketplaceService: false,
  }
  assert.equal(resolveWorkbenchAccess(base).canViewSubscribedApps, true)
  assert.equal(resolveWorkbenchAccess({ ...base, menuReady: false }).canViewSubscribedApps, false)
  assert.equal(resolveWorkbenchAccess({ ...base, isProjectRuntime: false }).canViewSubscribedApps, false)
  assert.equal(resolveWorkbenchAccess({ ...base, isApplicationRuntime: true }).canViewSubscribedApps, false)
})
