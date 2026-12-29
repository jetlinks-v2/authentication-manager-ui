import dayjs from 'dayjs'
import { request } from '@jetlinks-web/core'
import { getOwnMenuThree, readOwnMenuTree } from '@jetlinks-web-core/api/system/menu'
import { getReceivedNoticeProviders } from '@jetlinks-web-core/api/account/center'
import { collectAuthorizedModuleAppIds } from '@jetlinks-web-core/layout/runtime/subscribedModules'
import { queryLevel } from '@jetlinks-web-core/api/account/notificationRecord'
import {
  getTypeList_api,
  type NotificationTypeDefinition,
} from '@jetlinks-web-core/api/account/notificationSubscription'
import { componentsRegistry } from '@jetlinks-web-core/utils/components-registry'
import { moduleRegistry } from '@jetlinks-web-core/utils/module-registry'
import {
  changeNoticeReadState,
  filterSupportedNoticeProviders,
  getNoticeDataSource,
  markNoticeProvidersRead,
  queryNoticeRecordsNoPaging,
  queryNoticeUnreadSummary,
  type NoticeDataSource,
} from '@jetlinks-web-core/layout/components/noticeListHandler'
import { resolveNoticeTexts } from '@jetlinks-web-core/layout/components/noticeTextResolver'
import {
  BADGE_OVERFLOW_COUNT,
  createTabCountMap,
  createUnreadQueryParams,
  type NoticeProvider,
  type NoticeTabItem,
} from '@jetlinks-web-core/layout/components/noticeUtils'
import type {
  WorkbenchActivitySummary,
  WorkbenchAlarmItem,
  WorkbenchAlarmSummary,
  WorkbenchDeviceFilter,
  WorkbenchDeviceItem,
  WorkbenchDeviceSummary,
  WorkbenchGuideStatus,
  WorkbenchMarketplaceDeviceItem,
  WorkbenchNoticeItem,
  WorkbenchNoticeSummary,
  WorkbenchNoticeTabKey,
  WorkbenchNoticeTabSummary,
  WorkbenchQuotaItem,
  WorkbenchScenePackage,
  WorkbenchSpaceSummary,
  WorkbenchTemplateCatalogPage,
  WorkbenchUsageSummary,
} from '../types'
import {
  build30DayActivityBuckets,
  classifyNoticeProviders,
  evaluatePeopleGuideStatus,
  isVisualAlarmTokens,
  mapMarketplaceDeviceRows,
  mapMarketplaceSceneRows,
  selectTopQuotaItems,
  summarizeSpaceTree,
  type NoticeProviderDescriptor,
  type RawSpaceNode,
} from './workbenchHelpers'

type JsonRecord = Record<string, unknown>

const EDGE_ACCESS_PROVIDERS = new Set([
  'agent-device-gateway',
  'agent-media-device-gateway',
  'official-edge-gateway',
])

const recordOf = (value: unknown): JsonRecord => (
  value && typeof value === 'object' && !Array.isArray(value)
    ? value as JsonRecord
    : {}
)

const unwrapResult = (response: unknown): unknown => {
  const rec = recordOf(response)
  if ('result' in rec) return rec.result
  const data = recordOf(rec.data)
  if ('result' in data) return data.result
  return response
}

const assertOkResponse = (response: unknown): void => {
  const rec = recordOf(response)
  const data = recordOf(rec.data)
  if (rec.success === false || data.success === false) {
    throw new Error(String(rec.message || data.message || 'Request failed'))
  }
  if (typeof rec.status === 'number' && rec.status >= 400) {
    throw new Error(String(rec.message || `HTTP ${rec.status}`))
  }
}

const textOf = (...values: unknown[]): string => {
  for (const value of values) {
    if (typeof value === 'string' && value.trim()) return value.trim()
    if (typeof value === 'number' && Number.isFinite(value)) return String(value)
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      const nested = recordOf(value)
      const text = textOf(nested.text, nested.name, nested.value)
      if (text) return text
    }
  }
  return ''
}

const rawEnumValueOf = (...values: unknown[]): string => {
  for (const value of values) {
    if (typeof value === 'string' && value.trim()) return value.trim()
    if (typeof value === 'number' && Number.isFinite(value)) return String(value)
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      const nested = recordOf(value)
      const raw = rawEnumValueOf(nested.value, nested.id, nested.code)
      if (raw) return raw
    }
  }
  return ''
}

const countOf = (response: unknown): number => {
  assertOkResponse(response)
  const result = unwrapResult(response)
  const rec = recordOf(result)
  const raw = Object.keys(rec).length ? rec.total ?? rec.count : result
  // 缺失的计数不是零。主查询显示重试，辅助统计交由 safeCountOf 降级为未知。
  const value = typeof raw === 'number' || (typeof raw === 'string' && raw.trim()) ? Number(raw) : NaN
  if (!Number.isFinite(value) || value < 0) throw new Error()
  return Math.floor(value)
}

const safeCountOf = async (pending: Promise<unknown>): Promise<number | null> => {
  try {
    return countOf(await pending)
  } catch {
    return null
  }
}

const rowsOf = (response: unknown): JsonRecord[] => {
  assertOkResponse(response)
  const result = unwrapResult(response)
  if (Array.isArray(result)) return result.map(recordOf)
  const rec = recordOf(result)
  if (Array.isArray(rec.data)) return rec.data.map(recordOf)
  return []
}

const toTimestamp = (value: unknown): number | undefined => {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) return value
  if (typeof value === 'string' && value.trim()) {
    const num = Number(value)
    if (Number.isFinite(num) && num > 0) return num
    const parsed = Date.parse(value)
    if (Number.isFinite(parsed)) return parsed
  }
  return undefined
}

const normalizeLevelNumber = (value: unknown): number | undefined => {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string' && value.trim()) {
    const parsed = Number(value)
    if (Number.isFinite(parsed)) return parsed
  }
  const rec = recordOf(value)
  if (rec.value !== undefined) return normalizeLevelNumber(rec.value)
  if (rec.level !== undefined) return normalizeLevelNumber(rec.level)
  return undefined
}

const loadAlarmLevelMap = async (): Promise<Map<number, string>> => {
  const map = new Map<number, string>()
  try {
    const response = await queryLevel()
    const result = unwrapResult(response)
    const list = Array.isArray(result)
      ? result
      : Array.isArray(recordOf(result).levels)
        ? recordOf(result).levels as unknown[]
        : []
    for (const item of list) {
      const rec = recordOf(item)
      const level = normalizeLevelNumber(rec.level ?? rec.id ?? rec.value)
      const label = textOf(rec.title, rec.name, rec.text)
      if (level !== undefined && label) map.set(level, label)
    }
  } catch {
    // 告警等级字典加载失败时降级为默认文案，不阻断告警卡。
  }
  return map
}

const isVisualAlarmRow = (row: JsonRecord, latest: JsonRecord, targetType: string): boolean => (
  isVisualAlarmTokens([
    targetType,
    rawEnumValueOf(row.alarmConfigSource, latest.alarmConfigSource),
    rawEnumValueOf(row.sourceType, latest.sourceType),
    rawEnumValueOf(row.alarmType, latest.alarmType),
    rawEnumValueOf(row.sceneType, latest.sceneType),
  ])
)

export interface AlarmLabelOptions {
  highestLevelFallback: string
  generalLabel: string
}

/** 查询工作台告警汇总与最新 4 条待处理告警；辅助统计失败保留 null（未知），不吞为 0。 */
export async function fetchWorkbenchAlarms(labels: AlarmLabelOptions, includeDeviceConfig: boolean): Promise<WorkbenchAlarmSummary> {
  const now = Date.now()
  const from30d = dayjs(now).subtract(29, 'day').startOf('day').valueOf()
  const levelMap = await loadAlarmLevelMap()
  const numericLevels = [...levelMap.keys()].sort((a, b) => a - b)
  const highestLevelValue = numericLevels[0] ?? 1
  const highestLevelLabel = levelMap.get(highestLevelValue) || labels.highestLevelFallback

  const [
    pendingResp,
    highestLevelCount,
    recent30d,
    handled30d,
    totalAllRaw,
    configCount,
  ] = await Promise.all([
    request.post(
      '/alarm/record/_query',
      {
        paging: true,
        pageIndex: 0,
        pageSize: 4,
        sorts: [
          { name: 'level', order: 'asc' },
          { name: 'alarmTime', order: 'desc' },
        ],
        terms: [{ column: 'state', termType: 'eq', value: 'warning' }],
      },
      { hiddenError: true },
    ),
    safeCountOf(request.post(
      '/alarm/record/_count',
      {
        terms: [
          { column: 'state', termType: 'eq', value: 'warning' },
          { column: 'level', termType: 'eq', value: highestLevelValue },
        ],
      },
      { hiddenError: true },
    )),
    safeCountOf(request.post(
      '/alarm/record/_count',
      {
        terms: [{ column: 'alarmTime', termType: 'btw', value: [from30d, now] }],
      },
      { hiddenError: true },
    )),
    safeCountOf(request.post(
      '/alarm/record/_count',
      {
        terms: [
          { column: 'state', termType: 'not', value: 'warning' },
          { column: 'alarmTime', termType: 'btw', value: [from30d, now] },
        ],
      },
      { hiddenError: true },
    )),
    safeCountOf(request.post('/alarm/record/_count', { terms: [] }, { hiddenError: true })),
    includeDeviceConfig ? safeCountOf(request.post('/alarm/config/_count', { terms: [] }, { hiddenError: true })) : null,
  ])

  const pendingRows = rowsOf(pendingResp)
  const pendingTotal = countOf(pendingResp)
  const items: WorkbenchAlarmItem[] = pendingRows.map((row, index) => {
    const levelValue = normalizeLevelNumber(row.level)
    const isSevere = levelValue === highestLevelValue
    const latest = recordOf(row.latestHistory)
    const targetName = textOf(row.targetName, latest.sourceName, row.sourceName, row.targetId)
    const targetType = rawEnumValueOf(row.targetType, latest.targetType)
    const levelLabel = (levelValue !== undefined ? levelMap.get(levelValue) : '')
      || (isSevere ? highestLevelLabel : labels.generalLabel)

    return {
      id: textOf(row.id) || `alarm-${index}`,
      name: textOf(row.alarmName, row.alarmConfigName, targetName) || labels.generalLabel,
      levelValue,
      levelLabel,
      isSevere,
      targetName,
      targetType: targetType || undefined,
      isVisual: isVisualAlarmRow(row, latest, targetType),
      alarmTime: toTimestamp(row.alarmTime ?? row.lastAlarmTime),
    }
  })

  return {
    totalAll: totalAllRaw === null ? null : Math.max(totalAllRaw, pendingTotal),
    pending: pendingTotal,
    highestLevelValue,
    highestLevelLabel,
    highestLevelCount,
    recent30d,
    handled30d,
    configCount,
    items,
  }
}

/** 独立查询物联告警配置数量（供未展示告警卡时的建设引导复用）。 */
export async function fetchWorkbenchAlarmConfigCount(): Promise<number> {
  const response = await request.post('/alarm/config/_count', { terms: [] }, { hiddenError: true })
  return countOf(response)
}

/** 查询当前项目空间树并汇总用于工作台空间卡片。 */
export async function fetchWorkbenchSpaces(fallbackTypeLabel: string): Promise<WorkbenchSpaceSummary> {
  const response = await request.post(
    '/space/_query/tree',
    {
      paging: false,
      sorts: [{ name: 'sortIndex', order: 'asc' }],
    },
    { hiddenError: true },
  )
  const tree = rowsOf(response) as unknown as RawSpaceNode[]
  return summarizeSpaceTree(tree, fallbackTypeLabel)
}

interface DeviceSpaceNames {
  names: Map<string, string>
  boundDeviceIds: Set<string>
}

const isDeviceBinding = (row: JsonRecord): boolean => {
  if (textOf(row.channelId, row.channelRecordId)) return false
  const objectType = textOf(row.objectType, recordOf(row.extensions).assetType)
  return !objectType || objectType === 'device'
}

const queryDeviceSpaceNames = async (deviceIds: readonly string[]): Promise<DeviceSpaceNames | null> => {
  const map = new Map<string, string>()
  const boundDeviceIds = new Set<string>()
  const uniqueIds = [...new Set(deviceIds.filter(Boolean))]
  if (!uniqueIds.length) return { names: map, boundDeviceIds }

  let bindings: JsonRecord[]
  try {
    const response = await request.post(
      '/space/data-bind/_query/no-paging',
      {
        paging: false,
        terms: [{ column: 'deviceId', termType: 'in', value: uniqueIds }],
      },
      { hiddenError: true },
    )
    bindings = rowsOf(response).filter(isDeviceBinding)
    const pendingSpaceIds = new Map<string, string>()
    for (const row of bindings) {
      const ext = recordOf(row.extensions)
      // 有持久化 objectType 时不回退到扩展里的父设备 ID，避免通道行污染整机。
      const deviceId = textOf(row.deviceId, row.objectType ? undefined : ext.deviceId)
      const spaceName = textOf(ext.spaceName, row.spaceName)
      if (deviceId && spaceName && !map.has(deviceId)) map.set(deviceId, spaceName)
      const spaceId = textOf(row.spaceId)
      if (deviceId && spaceId && !map.has(deviceId)) {
        pendingSpaceIds.set(deviceId, spaceId)
        boundDeviceIds.add(deviceId)
      }
    }

    if (pendingSpaceIds.size) {
      try {
        const spaceResponse = await request.post(
          '/space/_query/tree',
          { paging: false, sorts: [{ name: 'sortIndex', order: 'asc' }] },
          { hiddenError: true },
        )
        const spaceNames = new Map<string, string>()
        const collect = (nodes: RawSpaceNode[]): void => {
          for (const node of nodes) {
            const id = textOf(node.id)
            const name = textOf(node.name, node.code, node.id)
            if (id && name) spaceNames.set(id, name)
            if (Array.isArray(node.children) && node.children.length) collect(node.children)
          }
        }
        collect(rowsOf(spaceResponse) as RawSpaceNode[])
        for (const [deviceId, spaceId] of pendingSpaceIds) {
          const spaceName = spaceNames.get(spaceId)
          if (spaceName) map.set(deviceId, spaceName)
        }
      } catch {
        // 保留绑定查询已得到的名称及 spaceId 状态，待补名设备显示未知。
      }
    }
  } catch {
    // 请求失败不能判断为未绑定。
    return null
  }
  return { names: map, boundDeviceIds }
}

export interface DeviceLabelOptions {
  onlineLabel: string
  offlineLabel: string
  notActiveLabel: string
  unboundSpaceLabel: string
}

/** 查询设备总数、在线/离线/未启用计数以及当前筛选条件下的前 5 台设备。 */
export async function fetchWorkbenchDevices(
  filter: WorkbenchDeviceFilter,
  labels: DeviceLabelOptions,
  includeSpaces: boolean,
): Promise<WorkbenchDeviceSummary> {
  const filterTerms = filter === 'online'
    ? [{ column: 'state', termType: 'eq', value: 'online' }]
    : filter === 'offline'
      ? [{ column: 'state', termType: 'eq', value: 'offline' }]
      : filter === 'notActive'
        ? [{ column: 'state', termType: 'eq', value: 'notActive' }]
        : []

  const [totalResp, onlineResp, offlineResp, notActiveResp, pageResp] = await Promise.all([
    request.post('/device/instance/_count', { terms: [] }, { hiddenError: true }),
    request.post(
      '/device/instance/_count',
      { terms: [{ column: 'state', termType: 'eq', value: 'online' }] },
      { hiddenError: true },
    ),
    request.post(
      '/device/instance/_count',
      { terms: [{ column: 'state', termType: 'eq', value: 'offline' }] },
      { hiddenError: true },
    ),
    request.post(
      '/device/instance/_count',
      { terms: [{ column: 'state', termType: 'eq', value: 'notActive' }] },
      { hiddenError: true },
    ),
    request.post(
      '/device/instance/detail/_query',
      {
        paging: true,
        pageIndex: 0,
        pageSize: 5,
        sorts: [{ name: 'createTime', order: 'desc' }],
        terms: filterTerms,
        context: {
          includeTags: false,
          includeRelations: false,
          includeBind: false,
          includeFirmwareInfos: false,
          includeParent: false,
        },
      },
      { hiddenError: true },
    ),
  ])

  const rows = rowsOf(pageResp)
  const deviceIds = rows.map(row => textOf(row.id)).filter(Boolean)
  const spaceNameMap = includeSpaces ? await queryDeviceSpaceNames(deviceIds) : null

  const items: WorkbenchDeviceItem[] = rows.map((row, index) => {
    const id = textOf(row.id) || `device-${index}`
    const stateObj = recordOf(row.state)
    const rawState = textOf(stateObj.value, row.state).toLowerCase()
    const state: WorkbenchDeviceItem['state'] = rawState === 'online'
      ? 'online'
      : rawState === 'offline'
        ? 'offline'
        : 'notActive'
    const stateLabel = textOf(stateObj.text)
      || (state === 'online' ? labels.onlineLabel : state === 'offline' ? labels.offlineLabel : labels.notActiveLabel)
    const accessProvider = rawEnumValueOf(row.accessProvider, recordOf(row.product).accessProvider)

    return {
      id,
      name: textOf(row.name, id),
      productName: textOf(row.productName, recordOf(row.product).name) || '—',
      spaceName: includeSpaces
        ? spaceNameMap?.names.get(id) || textOf(row.spaceName)
          || (spaceNameMap?.boundDeviceIds.has(id) ? '—' : spaceNameMap ? labels.unboundSpaceLabel : '—')
        : '',
      state,
      stateLabel,
      // 取最近一次上报、上线或离线时间，不把创建时间混入设备活动。
      lastReportTime: Math.max(...[row.lastReportTime, row.onlineTime, row.offlineTime]
        .map(time => toTimestamp(time) ?? 0)) || undefined,
      isEdgeGateway: EDGE_ACCESS_PROVIDERS.has(accessProvider),
    }
  })

  const total = countOf(totalResp)
  const online = Math.min(countOf(onlineResp), total)
  const offline = Math.min(countOf(offlineResp), total)
  const notActive = Math.min(countOf(notActiveResp), total)
  const filteredTotal = countOf(pageResp)

  return {
    total,
    online,
    offline,
    notActive,
    items,
    filteredTotal,
  }
}

/** 轻计数查询已接入视频设备数量，不分页扫描全量通道。 */
export async function fetchWorkbenchVideoDeviceCount(): Promise<number> {
  const response = await request.post(
    '/media/device/_query',
    { paging: true, pageIndex: 0, pageSize: 1 },
    { hiddenError: true },
  )
  return countOf(response)
}

/** 查询视觉告警触发任务数量，与数据概览 QuickGuide 保持一致。 */
export async function fetchWorkbenchVisualAlarmConfigCount(): Promise<number> {
  const response = await request.post(
    '/ai/trigger/tasks/_query',
    {
      paging: true,
      pageIndex: 0,
      pageSize: 1,
      terms: [{ column: 'type', termType: 'eq', value: 'visualAlarm' }],
    },
    { hiddenError: true },
  )
  return countOf(response)
}

/** 轻计数查询当前项目组织节点数量（供「添加组织和人员」引导复用）。 */
export async function fetchWorkbenchOrganizationCount(): Promise<number> {
  const response = await request.post(
    '/organization/_all/tree',
    { paging: false },
    { hiddenError: true },
  )
  return rowsOf(response).length
}

/** 轻计数查询当前项目已创建的视觉分析任务数量。 */
export async function fetchWorkbenchVisionTaskCount(): Promise<number> {
  const response = await request.post(
    '/ai/task/_count',
    { terms: [] },
    { hiddenError: true },
  )
  return countOf(response)
}

/** 轻计数查询当前项目知识库资料数量。 */
export async function fetchWorkbenchKnowledgeCount(): Promise<number> {
  const response = await request.post(
    '/knowledge/resource/detail/_query',
    { paging: true, pageIndex: 0, pageSize: 1 },
    { hiddenError: true },
  )
  return countOf(response)
}

/** 轻计数查询当前项目巡检计划数量。 */
export async function fetchWorkbenchInspectionPlanCount(): Promise<number> {
  const response = await request.post(
    '/inspection/plans/_count',
    { terms: [] },
    { hiddenError: true },
  )
  return countOf(response)
}

/** 校验人员与角色引导状态：需存在除当前/内置 admin 外且已分配角色的成员。 */
export async function fetchWorkbenchPeopleStatus(currentUserId?: string): Promise<WorkbenchGuideStatus> {
  const response = await request.post(
    '/user/detail/_query',
    {
      paging: true,
      pageIndex: 0,
      pageSize: 10,
      sorts: [{ name: 'createTime', order: 'desc' }],
    },
    { hiddenError: true },
  )
  const total = countOf(response)
  const rows = rowsOf(response).map(row => ({
    id: textOf(row.id) || undefined,
    username: textOf(row.username) || undefined,
    roleList: row.roleList,
    roles: row.roles,
  }))
  return evaluatePeopleGuideStatus(rows, total, currentUserId)
}

/** 查询近 30 天每天新增告警数量，用于活动柱状图。 */
export async function fetchWorkbenchAlarmActivity(): Promise<WorkbenchActivitySummary> {
  const now = Date.now()
  const from = dayjs(now).subtract(29, 'day').startOf('day')
  const payload = {
    columns: [{ column: 'id', alias: 'count', aggregation: 'COUNT' }],
    groupByTime: {
      column: 'alarmTime',
      alias: 'time',
      interval: '1d',
      format: 'yyyy-MM-dd',
      from: from.format('YYYY-MM-DD HH:mm:ss'),
      to: dayjs(now).format('YYYY-MM-DD HH:mm:ss'),
    },
    filter: {
      terms: [{ column: 'alarmTime', termType: 'btw', value: [from.valueOf(), now] }],
    },
    limit: 60,
  }

  let response: unknown
  try {
    response = await request.post('/alarm/record/_aggregation', payload, { hiddenError: true })
    assertOkResponse(response)
  } catch {
    response = await request.post('/alarm/record/device/_aggregation', payload, { hiddenError: true })
  }

  const counts = new Map<string, number>()
  for (const item of rowsOf(response)) {
    const row = Object.keys(recordOf(item.value)).length ? recordOf(item.value) : item
    const rawTime = textOf(row.time, item.time, row.date)
    const dateKey = rawTime.slice(0, 10)
    const count = Number(row.count ?? item.count ?? 0)
    if (dateKey && Number.isFinite(count)) {
      counts.set(dateKey, (counts.get(dateKey) || 0) + Math.max(0, Math.floor(count)))
    }
  }

  return build30DayActivityBuckets(counts, now, 30)
}

const queryGroupedNoticeRows = async (
  providers: readonly string[],
  limit: number,
): Promise<JsonRecord[]> => {
  if (!providers.length) return []
  const ordinary: string[] = []
  const bySource = new Map<NoticeDataSource, string[]>()

  for (const provider of providers) {
    const source = getNoticeDataSource([provider])
    if (!source) {
      ordinary.push(provider)
    } else {
      const bucket = bySource.get(source) || []
      bucket.push(provider)
      bySource.set(source, bucket)
    }
  }

  const buckets = [
    ...(ordinary.length ? [ordinary] : []),
    ...bySource.values(),
  ]

  const responses = await Promise.all(buckets.map(bucket => (
    queryNoticeRecordsNoPaging(bucket, createUnreadQueryParams(bucket, limit))
  )))

  const merged = responses.flatMap(response => rowsOf(response))
  merged.sort((a, b) => (
    (toTimestamp(b.notifyTime ?? b.createTime) ?? 0)
    - (toTimestamp(a.notifyTime ?? a.createTime) ?? 0)
  ))
  return merged.slice(0, limit)
}

/** 复用顶栏通知目录、能力过滤、权威未读汇总与分组读取，避免正文正则过滤与误读。 */
export async function fetchWorkbenchNotices(
  fallbackCategory: string,
  announcementCategory: string,
): Promise<WorkbenchNoticeSummary> {
  const [channelResult, typeResult] = await Promise.allSettled([
    getReceivedNoticeProviders(),
    getTypeList_api(),
  ])

  let catalogSuccess = false
  const merged = new Map<string, NoticeProvider>()

  if (typeResult.status === 'fulfilled') {
    try {
      const types = rowsOf(typeResult.value) as unknown as NotificationTypeDefinition[]
      catalogSuccess = true
      for (const item of types) {
        if (item.id) merged.set(item.id, { provider: item.id, name: item.name, type: item.type })
      }
    } catch {
      // 保留已成功获取的其他目录来源
    }
  }

  if (channelResult.status === 'fulfilled') {
    try {
      const channels = rowsOf(channelResult.value) as unknown as NoticeProvider[]
      catalogSuccess = true
      for (const item of channels) {
        if (item.provider) merged.set(item.provider, item)
      }
    } catch {
      // 保留已成功获取的其他目录来源
    }
  }

  const announcements = componentsRegistry
    .getRegistry('notification-provider:default')
    .filter(item => item.props?.messageCategory === 'announcement')
  const announcementCodes = new Set(announcements.map(item => item.code).filter(Boolean))

  if (!catalogSuccess && !announcementCodes.size) {
    throw new Error('Notice catalog unavailable')
  }

  const candidateIds = [...new Set([...merged.keys(), ...announcementCodes])]
  if (!candidateIds.length) {
    return { tabs: [], unreadTotal: 0, overflow: false }
  }

  const supportedIds = await filterSupportedNoticeProviders(candidateIds)
  if (!supportedIds.length) {
    return { tabs: [], unreadTotal: 0, overflow: false }
  }

  const descriptors: NoticeProviderDescriptor[] = supportedIds.map(id => {
    const meta = merged.get(id)
    return {
      provider: id,
      typeId: meta?.type?.id,
      isAnnouncement: announcementCodes.has(id),
    }
  })

  const grouped = classifyNoticeProviders(descriptors)
  const rawTabs: NoticeTabItem[] = [
    ...(grouped.general.length ? [{ key: 'general', tab: 'general', type: grouped.general }] : []),
    ...(grouped.alarm.length ? [{ key: 'alarm', tab: 'alarm', type: grouped.alarm }] : []),
  ]
  const allSupported = [...new Set([...grouped.general, ...grouped.alarm])]
  if (!allSupported.length) {
    return { tabs: [], unreadTotal: 0, overflow: false }
  }

  const summaryResp = await queryNoticeUnreadSummary(
    allSupported,
    createUnreadQueryParams(allSupported, BADGE_OVERFLOW_COUNT),
  )
  const countMap = createTabCountMap(rawTabs, summaryResp.result)

  const tabs: WorkbenchNoticeTabSummary[] = await Promise.all(rawTabs.map(async tab => {
    const key = tab.key as WorkbenchNoticeTabKey
    const bucketCount = countMap[key]
    const rawRows = (bucketCount?.count || 0) > 0
      ? await queryGroupedNoticeRows(tab.type, 3)
      : []
    const resolved = rawRows.length ? await resolveNoticeTexts(rawRows) : []
    const items: WorkbenchNoticeItem[] = resolved.map((record, index) => {
      const topicProvider = textOf(record.topicProvider)
      const meta = topicProvider ? merged.get(topicProvider) : undefined
      const fallback = announcementCodes.has(topicProvider) ? announcementCategory : fallbackCategory
      return {
        id: textOf(record.id) || `notice-${key}-${index}`,
        title: textOf(record.title, record.topicName, record.message) || fallback,
        category: textOf(record.noticeTag, record.topicName, meta?.type?.name, meta?.name) || fallback,
        notifyTime: toTimestamp(record.notifyTime ?? record.createTime),
        topicProvider: topicProvider || undefined,
        isAlarm: key === 'alarm',
        raw: record,
      }
    })

    return {
      key,
      providers: tab.type,
      count: Number(bucketCount?.count || 0),
      overflow: Boolean(bucketCount?.overflow),
      items,
    }
  }))

  const totalCount = Number(summaryResp.result?.total?.count || 0)
  const overflow = Boolean(summaryResp.result?.total?.overflow)
  return {
    tabs,
    unreadTotal: totalCount,
    overflow,
  }
}

/** 标记单条通知为已读（兼容独立注册数据源，如系统公告）。 */
export async function markWorkbenchNoticeRead(item: WorkbenchNoticeItem): Promise<void> {
  if (!item.id) return
  await changeNoticeReadState(
    item.topicProvider ? [item.topicProvider] : [],
    '_read',
    [item.id],
  )
}

/** 仅标记当前选中分组的 provider 为已读，避免误清未展示分组的未读通知。 */
export async function markWorkbenchNoticeGroupRead(providers: readonly string[]): Promise<void> {
  if (!providers.length) return
  await markNoticeProvidersRead(providers)
}

/** 查询当前项目租户额度与用量（Top 4）。 */
export async function fetchWorkbenchUsage(): Promise<WorkbenchUsageSummary> {
  const response = await request.get('/tenant/me/limits', undefined, { hiddenError: true })
  assertOkResponse(response)
  const result = unwrapResult(response)
  const resources = Array.isArray(result)
    ? result
    : Array.isArray(recordOf(result).data)
      ? recordOf(result).data as unknown[]
      : []

  const items: WorkbenchQuotaItem[] = []
  for (const resource of resources) {
    const resRec = recordOf(resource)
    const resourceId = textOf(resRec.id)
    const metrics = Array.isArray(resRec.metrics) ? resRec.metrics : []
    for (const metric of metrics) {
      const mRec = recordOf(metric)
      const def = recordOf(mRec.metric)
      const lim = recordOf(mRec.limit)
      const metricId = textOf(def.id, mRec.metricId)
      if (!metricId) continue

      const usageNum = Number(mRec.usage ?? 0)
      const usage = Number.isFinite(usageNum) && usageNum >= 0 ? usageNum : 0
      const rawLimit = lim.limit ?? lim.value
      const limitNum = rawLimit === undefined || rawLimit === null || rawLimit === '' ? null : Number(rawLimit)
      const validLimit = limitNum !== null && Number.isFinite(limitNum) ? limitNum : null
      const unlimited = validLimit === -1
      const percent = !unlimited && validLimit !== null && validLimit > 0
        ? Math.min(Math.round((usage / validLimit) * 1000) / 10, 100)
        : 0
      const ratio = !unlimited && validLimit !== null && validLimit > 0 ? usage / validLimit : 0
      const status: WorkbenchQuotaItem['status'] = unlimited
        ? 'inf'
        : ratio >= 1
          ? 'out'
          : ratio >= 0.8
            ? 'near'
            : 'ok'

      items.push({
        id: `${resourceId}:${metricId}`,
        label: metricId === 'entityQuota'
          ? textOf(resRec.name, resourceId)
          : textOf(def.name, metricId),
        usage,
        limit: validLimit,
        unlimited,
        unit: textOf(def.unit, lim.unit),
        percent,
        status,
      })
    }
  }

  return selectTopQuotaItems(items, 4)
}

const emptyCatalogPage = <T>(): WorkbenchTemplateCatalogPage<T> => ({
  items: [],
  total: null,
  hasMore: false,
})

const httpStatusOf = (error: unknown): number | undefined => {
  const rec = recordOf(error)
  const response = recordOf(rec.response)
  if (typeof response.status === 'number') return response.status
  if (typeof rec.status === 'number') return rec.status
  return undefined
}

const parseMarketplacePage = <T>(
  response: unknown,
  pageSize: number,
  mapper: (rows: readonly unknown[]) => T[],
): WorkbenchTemplateCatalogPage<T> => {
  assertOkResponse(response)
  const result = unwrapResult(response)
  if (Array.isArray(result)) {
    const items = mapper(result)
    return {
      items,
      total: result.length < pageSize ? items.length : null,
      hasMore: result.length >= pageSize,
    }
  }
  const rec = recordOf(result)
  const rawRows = Array.isArray(rec.data)
    ? rec.data
    : Array.isArray(rec.records)
      ? rec.records
      : []
  const items = mapper(rawRows)
  const rawTotal = rec.total === undefined || rec.total === null ? Number.NaN : Number(rec.total)
  const total = Number.isFinite(rawTotal) && rawTotal >= 0 ? Math.floor(rawTotal) : null
  return {
    items,
    total,
    hasMore: total !== null ? items.length < total : rawRows.length >= pageSize,
  }
}

async function fetchMarketplaceCapabilityPage<T>(
  type: 'device-template' | 'AiTaskScene',
  pageSize: number,
  isPrivate: boolean,
  mapper: (rows: readonly unknown[]) => T[],
): Promise<WorkbenchTemplateCatalogPage<T>> {
  const payload = { type, paging: true, pageIndex: 0, pageSize }
  if (!isPrivate) {
    try {
      const response = await request.post('/marketplace/capabilities/version/_query', payload, {
        hiddenError: true,
        skipTokenExpiration: true,
      })
      return parseMarketplacePage(response, pageSize, mapper)
    } catch (error) {
      const status = httpStatusOf(error)
      if (status === 401 || status === 403) return emptyCatalogPage<T>()
    }
  }

  try {
    const response = await request.post('/marketplace/capabilities/version/_search', payload, {
      hiddenError: true,
      skipTokenExpiration: true,
    })
    return parseMarketplacePage(response, pageSize, mapper)
  } catch (error) {
    const status = httpStatusOf(error)
    if (status === 401 || status === 403) return emptyCatalogPage<T>()
    throw error
  }
}

/** 查询能力市场设备库卡片列表（SaaS 优先分页 _query 获取总数，私有化或降级走 _search）。 */
export const fetchWorkbenchMarketplaceDevices = (
  isPrivate: boolean,
  locale: string,
): Promise<WorkbenchTemplateCatalogPage<WorkbenchMarketplaceDeviceItem>> => (
  fetchMarketplaceCapabilityPage('device-template', 12, isPrivate, rows => mapMarketplaceDeviceRows(rows, locale))
)

// 安装记录用 dataId 关联项目场景，resourceId 才是卡片和预选所用的市场包 ID。
async function fetchInstalledScenePackageIds() {
  const queryScenes = moduleRegistry.getResourceItem<(params: Record<string, unknown>) => Promise<unknown>>(
    'jetlinks-ai-ui', 'apis', 'queryAiScenesNoPaging',
  )
  if (!queryScenes) return null
  const response = await queryScenes({ paging: false, includes: ['id'] })
  assertOkResponse(response)
  const scenes = unwrapResult(response)
  if (!Array.isArray(scenes)) throw new Error('Invalid project scene list')
  const sceneIds = new Set(scenes.map(scene => textOf(recordOf(scene).id)).filter(Boolean))
  const installed = new Set<string>()
  if (!sceneIds.size) return installed

  const bindings = await request.post('/marketplace/capabilities/AiTaskScene/installed', [...sceneIds], {
    hiddenError: true,
    skipTokenExpiration: true,
  })
  assertOkResponse(bindings)
  const rows = unwrapResult(bindings)
  if (!Array.isArray(rows)) throw new Error('Invalid scene package bindings')
  for (const row of rows) {
    const { type, dataId, resourceId } = recordOf(row)
    if (type === 'AiTaskScene' && sceneIds.has(textOf(dataId)) && typeof resourceId === 'string' && resourceId.trim()) {
      installed.add(resourceId.trim())
    }
  }
  return installed
}

export async function fetchWorkbenchMarketplaceScenes(
  isPrivate: boolean,
  locale: string,
): Promise<WorkbenchTemplateCatalogPage<WorkbenchScenePackage>> {
  const [page, installed] = await Promise.all([
    fetchMarketplaceCapabilityPage('AiTaskScene', 8, isPrivate, rows => mapMarketplaceSceneRows(rows, locale)),
    fetchInstalledScenePackageIds(),
  ])
  if (!installed) return emptyCatalogPage()
  const packages = new Map(page.items.map(item => [item.id, item]))
  const missing = [...installed].filter(id => !packages.has(id))
  if (page.hasMore && missing.length) {
    // 单包沿用场景选择器的 ID 检索。多包只补查一次，按 ID 过滤，避免逐包请求。
    const response = await request.post('/marketplace/capabilities/version/_search', {
      type: 'AiTaskScene', paging: false, keyword: missing.length === 1 ? missing[0] : undefined,
    }, { hiddenError: true, skipTokenExpiration: true })
    assertOkResponse(response)
    const rows = unwrapResult(response)
    if (!Array.isArray(rows)) throw new Error('Invalid scene package results')
    for (const item of mapMarketplaceSceneRows(rows, locale)) {
      if (installed.has(item.id) && !packages.has(item.id)) packages.set(item.id, item)
    }
  }
  const items = [...packages.values()].map(item => ({ ...item, installed: installed.has(item.id) }))
  items.sort((a, b) => Number(b.installed) - Number(a.installed))
  return { ...page, items, hasMore: page.total === null ? page.hasMore : items.length < page.total }
}

/**
 * 探测当前项目下当前账号至少拥有 1 条可访问叶子菜单的行业模块 appId 列表。
 *
 * 显式禁用旧 `X-Asset-Scope: business_application` 头，按项目上下文查询 `owner = 'app'` 授权菜单树。
 */
export async function fetchWorkbenchSubscribedAppIds(signal?: AbortSignal): Promise<string[]> {
  const response = await getOwnMenuThree(
    {
      paging: false,
      terms: [{ column: 'owner', value: 'app' }],
      sorts: [{ name: 'sortIndex', order: 'asc' }],
    },
    false,
    signal ? { signal } : undefined,
  )
  const menus = readOwnMenuTree(response)
  return [...collectAuthorizedModuleAppIds(menus)]
}
