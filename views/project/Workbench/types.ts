import type { RecentVisitLink } from '@authentication-manager-ui/visDashboard/Base/Saas/useRecentVisitNavigation'
import type { SubscribedAppAccent, SubscribedAppIconSvg } from '@jetlinks-web-core/types/module'

export type WorkbenchHideableBlockKey = 'subscribedApps' | 'templateStart' | 'space' | 'act' | 'setup' | 'quick'

export interface WorkbenchSubscribedAppItem {
  appId: string
  name: string
  desc: string
  href: string
  accent: SubscribedAppAccent
  logoUrl?: string
  icon?: string
  iconSvg?: SubscribedAppIconSvg
}

export type WorkbenchSetupStepKey = 'space' | 'people' | 'device' | 'vision' | 'alarm' | 'knowledge' | 'inspection'

export type WorkbenchGuideStatus = 'complete' | 'incomplete' | 'loading' | 'unknown'

export type WorkbenchDeviceFilter = 'all' | 'online' | 'offline' | 'notActive'

export type WorkbenchNoticeTabKey = 'general' | 'alarm'

export type WorkbenchTemplateStartPlacement = 'top-expanded' | 'hidden'

export type WorkbenchTone = 'default' | 'info' | 'ok' | 'warn' | 'bad'

export interface WorkbenchAsyncSection<T> {
  loading: boolean
  error: string | null
  data: T
}

export interface WorkbenchMenuTarget {
  menus: readonly string[]
  /** 同一入口可兼容多个菜单，按钮权限按实际落点校验。 */
  permissions?: (menuCode: string) => readonly string[]
  query?: Record<string, string>
  params?: Record<string, string>
  fallbackPath?: string
  /** 仅允许用于登录即开放的核心基础路由（如个人中心），不得用于业务菜单。 */
  allowCoreRoute?: boolean
}

export interface WorkbenchHideableBlockDefinition {
  key: WorkbenchHideableBlockKey
  labelKey: string
}

export interface WorkbenchMetricItem {
  key: string
  label: string
  value: number | string
  tone?: 'default' | 'bad'
}

export interface WorkbenchStatusChip {
  key: string
  label: string
  color: string
  anchor?: string
  target?: WorkbenchMenuTarget
}

export interface WorkbenchAlarmItem {
  id: string
  name: string
  levelValue?: number
  levelLabel: string
  isSevere: boolean
  targetName: string
  targetType?: string
  isVisual: boolean
  alarmTime?: number
}

export interface WorkbenchAlarmSummary {
  totalAll: number | null
  pending: number
  highestLevelValue: number
  highestLevelLabel: string
  highestLevelCount: number | null
  recent30d: number | null
  handled30d: number | null
  configCount: number | null
  items: WorkbenchAlarmItem[]
}

export interface WorkbenchSpaceItem {
  id: string
  name: string
  typeName: string
  childCount: number
  descendantCount: number
}

export interface WorkbenchSpaceSummary {
  total: number
  topCount: number
  childBranchCount: number
  leafCount: number
  primaryTypeLabel: string
  allSpaceIds: string[]
  items: WorkbenchSpaceItem[]
}

export interface WorkbenchDeviceItem {
  id: string
  name: string
  productName: string
  spaceName: string
  state: 'online' | 'offline' | 'notActive'
  stateLabel: string
  lastReportTime?: number
  isEdgeGateway: boolean
}

export interface WorkbenchDeviceSummary {
  total: number
  online: number
  offline: number
  notActive: number
  items: WorkbenchDeviceItem[]
  filteredTotal: number
}

export interface WorkbenchActivityBucket {
  dateKey: string
  label: string
  count: number
}

export interface WorkbenchActivitySummary {
  days: WorkbenchActivityBucket[]
  total: number
  today: number
}

export interface WorkbenchNoticeItem {
  id: string
  title: string
  category: string
  notifyTime?: number
  topicProvider?: string
  isAlarm: boolean
  raw?: Record<string, unknown>
}

export interface WorkbenchNoticeTabSummary {
  key: WorkbenchNoticeTabKey
  providers: string[]
  count: number
  overflow: boolean
  items: WorkbenchNoticeItem[]
}

export interface WorkbenchNoticeSummary {
  tabs: WorkbenchNoticeTabSummary[]
  unreadTotal: number
  overflow: boolean
}

export interface WorkbenchQuotaItem {
  id: string
  label: string
  usage: number
  limit: number | null
  unlimited: boolean
  unit: string
  percent: number
  status: 'ok' | 'near' | 'out' | 'inf'
}

export interface WorkbenchUsageSummary {
  items: WorkbenchQuotaItem[]
  allUnlimited: boolean
}

export interface WorkbenchMarketplaceDeviceItem {
  id: string
  name: string
  icon?: string
}

export interface WorkbenchMarketplaceModelItem {
  id: string
  name: string
  cover?: string
  description?: string
  industryLabels: string[]
  sceneNames: string[]
}

export interface WorkbenchModelCatalog {
  items: WorkbenchMarketplaceModelItem[]
  total: number
  /** 场景与绑定快照由 AI 模块提供并消费，工作台仅透传。 */
  getSnapshot: () => object
}

export interface WorkbenchTemplateCatalogPage<T> {
  items: T[]
  total: number | null
  hasMore: boolean
}

export interface WorkbenchTemplateCatalogSummary {
  devices: WorkbenchTemplateCatalogPage<WorkbenchMarketplaceDeviceItem>
  models?: WorkbenchModelCatalog
}

export interface WorkbenchTemplateExtraLink {
  key: string
  labelKey: string
  target: WorkbenchMenuTarget
}

export interface WorkbenchRecentVisitItem extends RecentVisitLink {
  title: string
  icon: string
  fullPath?: string
}

export interface WorkbenchSetupStepAction {
  labelKey: string
  target: WorkbenchMenuTarget
}

export interface WorkbenchSetupStepDefinition {
  key: WorkbenchSetupStepKey
  titleKey: string
  descKey: string
  icon: string
  showSpaceTree?: boolean
  actions: readonly WorkbenchSetupStepAction[]
}

export interface WorkbenchSetupStepView extends WorkbenchSetupStepDefinition {
  status: WorkbenchGuideStatus
  autoStatus: WorkbenchGuideStatus
  done: boolean
  canToggleManual: boolean
  noticeKey?: string
}

export interface WorkbenchQuickLinkDefinition {
  id: string
  labelKey: string
  icon: string
  target: WorkbenchMenuTarget
  isDefault?: boolean
  isAdminDefault?: boolean
}

export interface WorkbenchPersistedPreferences {
  version: 1
  hiddenBlocks: Partial<Record<WorkbenchHideableBlockKey, boolean>>
  quickLinkIds: string[] | null
  completedSteps: Partial<Record<WorkbenchSetupStepKey, boolean>>
}

export interface WorkbenchToastState {
  text: string
  undo?: () => void
}
