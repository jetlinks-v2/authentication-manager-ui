import { WORKBENCH_DEFAULT_HIDDEN_BLOCKS } from '../constants'
import { shouldShowWorkbenchUsage } from './workbenchAccess'
import type {
  WorkbenchActivityBucket,
  WorkbenchActivitySummary,
  WorkbenchGuideStatus,
  WorkbenchHideableBlockKey,
  WorkbenchMarketplaceDeviceItem,
  WorkbenchMarketplaceSceneItem,
  WorkbenchPersistedPreferences,
  WorkbenchQuotaItem,
  WorkbenchSetupStepKey,
  WorkbenchSpaceItem,
  WorkbenchSpaceSummary,
} from '../types'

export { shouldShowWorkbenchUsage }

const VALID_HIDEABLE_KEYS = new Set<WorkbenchHideableBlockKey>([
  'subscribedApps',
  'templateStart',
  'space',
  'act',
  'setup',
  'quick',
])
const VALID_STEP_KEYS = new Set<WorkbenchSetupStepKey>([
  'space',
  'people',
  'device',
  'vision',
  'alarm',
  'knowledge',
  'inspection',
])

const VISUAL_ALARM_TOKENS = new Set([
  'visual',
  'visualalarm',
  'visual_alarm',
  'visual-alarm',
  'ai',
  'channel',
  'media',
  'video',
  'aitask',
  'ai_task',
  'aitaskmediatarget',
  'aiaggregatetask',
  'aitriggertask',
  'type_ai_aggregate_task',
])

/** 统一判定告警记录是否属于视觉告警（兼容 targetType 与 alarmConfigSource）。 */
export const isVisualAlarmTokens = (tokens: readonly string[]): boolean => (
  tokens.some(token => VISUAL_ALARM_TOKENS.has(token.trim().toLowerCase()))
)

export const createDefaultPreferences = (): WorkbenchPersistedPreferences => ({
  version: 1,
  hiddenBlocks: {},
  quickLinkIds: null,
  completedSteps: {},
})

/** 解析个人偏好；保留显式布尔值以便默认隐藏区块（如活动趋势）被开启后可持久化。 */
export const parseWorkbenchPreferences = (raw: unknown): WorkbenchPersistedPreferences => {
  let payload: unknown = raw
  if (typeof payload === 'string') {
    const trimmed = payload.trim()
    if (!trimmed) return createDefaultPreferences()
    try {
      payload = JSON.parse(trimmed)
    } catch {
      return createDefaultPreferences()
    }
  }
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return createDefaultPreferences()
  }

  const record = payload as Record<string, unknown>
  const hiddenBlocks: Partial<Record<WorkbenchHideableBlockKey, boolean>> = {}
  if (record.hiddenBlocks && typeof record.hiddenBlocks === 'object' && !Array.isArray(record.hiddenBlocks)) {
    for (const [key, value] of Object.entries(record.hiddenBlocks as Record<string, unknown>)) {
      if (VALID_HIDEABLE_KEYS.has(key as WorkbenchHideableBlockKey) && typeof value === 'boolean') {
        hiddenBlocks[key as WorkbenchHideableBlockKey] = value
      }
    }
  }

  const completedSteps: Partial<Record<WorkbenchSetupStepKey, boolean>> = {}
  if (record.completedSteps && typeof record.completedSteps === 'object' && !Array.isArray(record.completedSteps)) {
    for (const [key, value] of Object.entries(record.completedSteps as Record<string, unknown>)) {
      if (VALID_STEP_KEYS.has(key as WorkbenchSetupStepKey) && typeof value === 'boolean') {
        completedSteps[key as WorkbenchSetupStepKey] = value
      }
    }
  }

  const quickLinkIds = Array.isArray(record.quickLinkIds)
    ? [...new Set(record.quickLinkIds.filter((item): item is string => typeof item === 'string' && item.trim().length > 0))]
    : null

  return {
    version: 1,
    hiddenBlocks,
    quickLinkIds,
    completedSteps,
  }
}

export const serializeWorkbenchPreferences = (prefs: WorkbenchPersistedPreferences): string => (
  JSON.stringify({
    version: 1,
    hiddenBlocks: prefs.hiddenBlocks,
    quickLinkIds: prefs.quickLinkIds,
    completedSteps: prefs.completedSteps,
  })
)

/** 结合用户显式配置与默认显隐表判断区块是否可见。 */
export const isWorkbenchBlockVisible = (
  hiddenBlocks: Partial<Record<WorkbenchHideableBlockKey, boolean>>,
  key: WorkbenchHideableBlockKey,
  defaultHidden: Readonly<Partial<Record<WorkbenchHideableBlockKey, boolean>>> = WORKBENCH_DEFAULT_HIDDEN_BLOCKS,
): boolean => {
  const explicit = hiddenBlocks[key]
  if (typeof explicit === 'boolean') return !explicit
  return !defaultHidden[key]
}

/** 将可空计数转换为引导四态；查询失败或无权限保留 unknown，不等同于未完成。 */
export const countToGuideStatus = (
  value: number | null | undefined,
  loading: boolean,
): WorkbenchGuideStatus => {
  if (loading) return 'loading'
  if (typeof value !== 'number' || !Number.isFinite(value)) return 'unknown'
  return value > 0 ? 'complete' : 'incomplete'
}

/** 合并多来源引导状态（如物联 + 视联、物联告警 + 视觉告警）：任一完成即完成，全部明确未完成才未完成。 */
export const mergeGuideStepStatus = (
  sources: readonly WorkbenchGuideStatus[],
): WorkbenchGuideStatus => {
  if (!sources.length) return 'unknown'
  if (sources.some(status => status === 'complete')) return 'complete'
  if (sources.some(status => status === 'loading')) return 'loading'
  if (sources.every(status => status === 'incomplete')) return 'incomplete'
  return 'unknown'
}

/** 合成引导步骤最终状态：个人手动勾选不覆盖真实 loading/unknown 错误态。 */
export const resolveGuideStepFinalStatus = (
  autoStatus: WorkbenchGuideStatus,
  manualCompleted?: boolean,
): WorkbenchGuideStatus => {
  if (autoStatus === 'loading' || autoStatus === 'unknown') return autoStatus
  if (typeof manualCompleted === 'boolean') return manualCompleted ? 'complete' : 'incomplete'
  return autoStatus
}

export interface NoticeProviderDescriptor {
  provider: string
  typeId?: string
  isAnnouncement?: boolean
}

const isAlarmProviderDescriptor = (item: NoticeProviderDescriptor): boolean => {
  if (item.isAnnouncement) return false
  const typeId = (item.typeId || '').trim().toLowerCase()
  const provider = item.provider.trim().toLowerCase()
  return typeId === 'alarm'
    || provider === 'alarm'
    || provider.startsWith('alarm-')
    || provider.startsWith('alarm_')
    || provider.endsWith('-alarm')
    || provider.endsWith('_alarm')
}

/** 基于 provider 注册元数据区分「系统与公告」与「告警通知」，不按正文文本正则过滤。 */
export const classifyNoticeProviders = (
  providers: readonly NoticeProviderDescriptor[],
): { general: string[]; alarm: string[] } => {
  const general = new Set<string>()
  const alarm = new Set<string>()
  for (const item of providers) {
    const id = item.provider.trim()
    if (!id) continue
    if (isAlarmProviderDescriptor(item)) alarm.add(id)
    else general.add(id)
  }
  return { general: [...general], alarm: [...alarm] }
}

export interface RawSpaceNode {
  id?: string
  name?: string
  code?: string
  spaceTypeName?: string
  type?: string
  children?: RawSpaceNode[]
}

const collectNodeIds = (nodes: readonly RawSpaceNode[], result: Set<string>): void => {
  for (const node of nodes) {
    if (node?.id) result.add(String(node.id))
    if (Array.isArray(node?.children) && node.children.length) {
      collectNodeIds(node.children, result)
    }
  }
}

const countDescendants = (node: RawSpaceNode): number => {
  const children = Array.isArray(node.children) ? node.children : []
  return children.reduce((sum, child) => sum + 1 + countDescendants(child), 0)
}

const countLeaves = (nodes: readonly RawSpaceNode[]): number => {
  let leaves = 0
  for (const node of nodes) {
    const children = Array.isArray(node.children) ? node.children : []
    if (!children.length) leaves += 1
    else leaves += countLeaves(children)
  }
  return leaves
}

/** 汇总空间树的核心指标、全部去重节点 ID 与顶层空间列表。 */
export const summarizeSpaceTree = (
  tree: readonly RawSpaceNode[],
  fallbackTypeLabel: string,
): WorkbenchSpaceSummary => {
  const validRoots = tree.filter(node => Boolean(node && (node.id || node.name)))
  const items: WorkbenchSpaceItem[] = validRoots.map((node, index) => {
    const children = Array.isArray(node.children) ? node.children : []
    return {
      id: String(node.id || `space-${index}`),
      name: String(node.name || node.code || node.id || '').trim() || `Space ${index + 1}`,
      typeName: String(node.spaceTypeName || node.type || '').trim() || fallbackTypeLabel,
      childCount: children.length,
      descendantCount: countDescendants(node),
    }
  })

  const idSet = new Set<string>()
  collectNodeIds(validRoots, idSet)

  const total = validRoots.reduce((sum, node) => sum + 1 + countDescendants(node), 0)
  const childBranchCount = items.reduce((sum, item) => sum + item.childCount, 0)
  const leafCount = countLeaves(validRoots)
  const typeCounts = new Map<string, number>()
  for (const item of items) {
    typeCounts.set(item.typeName, (typeCounts.get(item.typeName) || 0) + 1)
  }
  const primaryTypeLabel = [...typeCounts.entries()]
    .sort((a, b) => b[1] - a[1])[0]?.[0] || fallbackTypeLabel

  return {
    total,
    topCount: items.length,
    childBranchCount,
    leafCount,
    primaryTypeLabel,
    allSpaceIds: [...idSet],
    items,
  }
}

/** 根据 30 天时间窗口与每日计数映射生成完整连续的 30 根柱状图数据。 */
export const build30DayActivityBuckets = (
  countsByDate: ReadonlyMap<string, number>,
  nowMs: number,
  daysCount = 30,
): WorkbenchActivitySummary => {
  const dayMs = 86_400_000
  const baseDate = new Date(nowMs)
  const startOfToday = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate()).getTime()
  const days: WorkbenchActivityBucket[] = []

  for (let i = daysCount - 1; i >= 0; i -= 1) {
    const dt = new Date(startOfToday - i * dayMs)
    const y = dt.getFullYear()
    const m = String(dt.getMonth() + 1).padStart(2, '0')
    const d = String(dt.getDate()).padStart(2, '0')
    const dateKey = `${y}-${m}-${d}`
    days.push({
      dateKey,
      label: `${dt.getMonth() + 1}/${dt.getDate()}`,
      count: Math.max(0, countsByDate.get(dateKey) || 0),
    })
  }

  const total = days.reduce((sum, item) => sum + item.count, 0)
  const today = days.length ? days[days.length - 1].count : 0
  return { days, total, today }
}

/** 排序并选取使用情况卡片的 Top 4 额度指标。 */
export const selectTopQuotaItems = (
  items: readonly WorkbenchQuotaItem[],
  maxItems = 4,
): { items: WorkbenchQuotaItem[]; allUnlimited: boolean } => {
  const limited = items
    .filter(item => !item.unlimited && item.limit !== null && item.limit > 0)
    .sort((a, b) => b.percent - a.percent || b.usage - a.usage)

  if (limited.length > 0) {
    return {
      items: limited.slice(0, maxItems),
      allUnlimited: false,
    }
  }

  const unlimited = items
    .filter(item => item.unlimited)
    .sort((a, b) => b.usage - a.usage)
    .slice(0, maxItems)

  return {
    items: unlimited,
    allUnlimited: unlimited.length > 0,
  }
}

export interface RelativeTimeLabels {
  justNow: string
  minutesAgo: (n: number) => string
  hoursAgo: (n: number) => string
  daysAgo: (n: number) => string
  never: string
}

/** 统一相对时间格式化，供告警列表与设备最后上报时间复用。 */
export const formatRelativeTime = (
  timestamp: number | undefined,
  nowMs: number,
  labels: RelativeTimeLabels,
): string => {
  if (!timestamp || !Number.isFinite(timestamp)) return labels.never
  const diffMin = Math.floor((nowMs - timestamp) / 60_000)
  if (diffMin < 1) return labels.justNow
  if (diffMin < 60) return labels.minutesAgo(diffMin)
  if (diffMin < 1440) return labels.hoursAgo(Math.floor(diffMin / 60))
  return labels.daysAgo(Math.floor(diffMin / 1440))
}

/** 格式化通知短时间戳（MM-DD HH:mm）。 */
export const formatShortMonthDayTime = (timestamp: number | undefined): string => {
  if (!timestamp || !Number.isFinite(timestamp)) return ''
  const dt = new Date(timestamp)
  if (Number.isNaN(dt.getTime())) return ''
  const mm = String(dt.getMonth() + 1).padStart(2, '0')
  const dd = String(dt.getDate()).padStart(2, '0')
  const hh = String(dt.getHours()).padStart(2, '0')
  const mi = String(dt.getMinutes()).padStart(2, '0')
  return `${mm}-${dd} ${hh}:${mi}`
}

/** 校验用户列表是否存在除当前/内置 admin 外且已分配角色的成员。 */
export const evaluatePeopleGuideStatus = (
  rows: ReadonlyArray<{ id?: string; username?: string; roleList?: unknown; roles?: unknown }>,
  total: number,
  currentUserId?: string,
): WorkbenchGuideStatus => {
  if (!Number.isFinite(total) || total < 0) return 'unknown'
  if (total <= 1) return 'incomplete'

  let hasOtherUser = false
  let sawRoleField = false
  for (const row of rows) {
    const isBuiltInAdmin = row.username === 'admin'
    const isCurrent = Boolean(currentUserId && row.id && row.id === currentUserId)
    if (isBuiltInAdmin || isCurrent) continue
    hasOtherUser = true
    const roles = Array.isArray(row.roleList)
      ? row.roleList
      : Array.isArray(row.roles)
        ? row.roles
        : undefined
    if (roles !== undefined) {
      sawRoleField = true
      if (roles.length > 0) return 'complete'
    }
  }

  if (!hasOtherUser) return total > 2 ? 'unknown' : 'incomplete'
  return sawRoleField ? 'incomplete' : 'unknown'
}

const asRecord = (value: unknown): Record<string, unknown> | null => (
  value && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null
)

const firstNonEmptyText = (...values: unknown[]): string => {
  for (const value of values) {
    if (typeof value === 'string' && value.trim()) return value.trim()
  }
  return ''
}

const resolveMarketplaceI18nText = (
  messages: unknown,
  field: string,
  locale: string,
  fallback: string,
): string => {
  const root = asRecord(messages)
  const bucket = root ? asRecord(root[field]) : null
  if (!bucket) return fallback
  const normalized = locale.trim().replace('_', '-')
  const base = normalized.includes('-') ? normalized.split('-')[0] : ''
  return firstNonEmptyText(normalized ? bucket[normalized] : undefined, base ? bucket[base] : undefined) || fallback
}

const unwrapMarketplaceEntry = (
  row: unknown,
): { resource: Record<string, unknown>; version: Record<string, unknown> | null } | null => {
  const rec = asRecord(row)
  if (!rec) return null
  const resource = asRecord(rec.resource) ?? asRecord(rec.capability) ?? asRecord(rec.data) ?? rec
  const version = asRecord(rec.version) ?? asRecord(resource.version)
  if (rec.available === false || resource.available === false || version?.available === false) return null
  return { resource, version }
}

/** 将能力市场设备库响应行映射为工作台卡片项（兼容 resource/capability 包装与 i18nMessages）。 */
export const mapMarketplaceDeviceRows = (
  rows: readonly unknown[],
  locale = '',
): WorkbenchMarketplaceDeviceItem[] => {
  const seen = new Set<string>()
  const items: WorkbenchMarketplaceDeviceItem[] = []
  for (const row of rows) {
    const entry = unwrapMarketplaceEntry(row)
    if (!entry) continue
    const { resource } = entry
    const id = firstNonEmptyText(resource.id)
    if (!id || seen.has(id)) continue
    seen.add(id)
    const fallbackName = firstNonEmptyText(resource.name, resource.code, id)
    const name = resolveMarketplaceI18nText(resource.i18nMessages, 'name', locale, fallbackName)
    const icon = firstNonEmptyText(resource.icon) || undefined
    items.push({ id, name, ...(icon ? { icon } : {}) })
  }
  return items
}

/** 将能力市场视觉场景包响应行映射为工作台卡片项，提取 AiModel 依赖算法名。 */
export const mapMarketplaceSceneRows = (
  rows: readonly unknown[],
  locale = '',
): WorkbenchMarketplaceSceneItem[] => {
  const seen = new Set<string>()
  const items: WorkbenchMarketplaceSceneItem[] = []
  for (const row of rows) {
    const entry = unwrapMarketplaceEntry(row)
    if (!entry) continue
    const { resource, version } = entry
    const id = firstNonEmptyText(resource.id)
    if (!id || seen.has(id)) continue
    seen.add(id)
    const fallbackName = firstNonEmptyText(resource.name, resource.code, id)
    const name = resolveMarketplaceI18nText(resource.i18nMessages, 'name', locale, fallbackName)
    const description = resolveMarketplaceI18nText(
      resource.i18nMessages, 'description', locale, firstNonEmptyText(resource.description),
    )
    const deps = Array.isArray(version?.dependencyDetails) ? version.dependencyDetails : []
    const algorithms: string[] = []
    // 与视觉场景安装页按 AiModel 依赖条数计数。同名或缺少名称的依赖也需逐条展示。
    for (const dep of deps) {
      const depRec = asRecord(dep)
      if (!depRec || depRec.provider !== 'AiModel') continue
      algorithms.push(resolveMarketplaceI18nText(depRec.i18nMessages, 'name', locale, firstNonEmptyText(depRec.name)))
    }
    items.push({ id, name, ...(description ? { description } : {}), algorithms })
  }
  return items
}
