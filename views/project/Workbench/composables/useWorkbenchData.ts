import { computed, onScopeDispose, reactive, ref, watch, type Ref } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { moduleRegistry } from '@jetlinks-web-core/utils/module-registry'
import { hasCommandSupport } from '@jetlinks-web-core/api/commandSupports'
import { useAuthStore } from '@jetlinks-web-core/store/auth'
import { useMenuStore } from '@jetlinks-web-core/store/menu'
import { useUserStore } from '@jetlinks-web-core/store/user'
import { isPrivateDeployment } from '@jetlinks-web-core/utils/deployment'
import {
  createModuleAppRuntimeHref,
  getProjectCodeFromLocation,
  isApplicationRuntime,
  isProjectRuntime,
} from '@jetlinks-web-core/utils/project-runtime'
import {
  listSubscribedAppMetas,
  resolveSubscribedAppDesc,
  resolveSubscribedAppName,
} from '@jetlinks-web-core/layout/runtime/subscribedModules'
import {
  MARKETPLACE_SERVICE_ID,
  WORKBENCH_HIDEABLE_BLOCKS,
  WORKBENCH_TARGETS,
  WORKBENCH_TEMPLATE_EXTRA_LINKS,
} from '../constants'
import {
  resolveTemplateStartPlacement,
  resolveWorkbenchAccess,
} from '../services/workbenchAccess'
import {
  fetchWorkbenchAlarmActivity,
  fetchWorkbenchAlarmConfigCount,
  fetchWorkbenchAlarms,
  fetchWorkbenchDevices,
  fetchWorkbenchInspectionPlanCount,
  fetchWorkbenchKnowledgeCount,
  fetchWorkbenchMarketplaceDevices,
  fetchWorkbenchNotices,
  fetchWorkbenchOrganizationCount,
  fetchWorkbenchPeopleStatus,
  fetchWorkbenchSpaces,
  fetchWorkbenchSubscribedAppIds,
  fetchWorkbenchUsage,
  fetchWorkbenchVideoDeviceCount,
  fetchWorkbenchVisionTaskCount,
  fetchWorkbenchVisualAlarmConfigCount,
  markWorkbenchNoticeGroupRead,
  markWorkbenchNoticeRead,
} from '../services/workbenchData.service'
import {
  build30DayActivityBuckets,
  countToGuideStatus,
  mergeGuideStepStatus,
  resolveGuideStepFinalStatus,
} from '../services/workbenchHelpers'
import {
  canNavigateWorkbenchTarget,
  collectGrantedMenuCodes,
  resolveWorkbenchAlarmListTarget,
} from '../services/workbenchNavigation'
import type {
  WorkbenchActivitySummary,
  WorkbenchAlarmSummary,
  WorkbenchAsyncSection,
  WorkbenchDeviceFilter,
  WorkbenchDeviceSummary,
  WorkbenchGuideStatus,
  WorkbenchHideableBlockDefinition,
  WorkbenchHideableBlockKey,
  WorkbenchModelCatalog,
  WorkbenchNoticeItem,
  WorkbenchNoticeSummary,
  WorkbenchNoticeTabKey,
  WorkbenchPersistedPreferences,
  WorkbenchSetupStepKey,
  WorkbenchSetupStepView,
  WorkbenchSpaceSummary,
  WorkbenchStatusChip,
  WorkbenchSubscribedAppItem,
  WorkbenchTemplateCatalogSummary,
  WorkbenchTemplateExtraLink,
  WorkbenchUsageSummary,
} from '../types'

interface CountProbeState {
  loading: boolean
  value: number | null
}

interface StatusProbeState {
  loading: boolean
  status: WorkbenchGuideStatus
}

const emptyAlarms = (): WorkbenchAlarmSummary => ({
  totalAll: null,
  pending: 0,
  highestLevelValue: 1,
  highestLevelLabel: '',
  highestLevelCount: null,
  recent30d: null,
  handled30d: null,
  configCount: null,
  items: [],
})

const emptySpaces = (): WorkbenchSpaceSummary => ({
  total: 0,
  topCount: 0,
  childBranchCount: 0,
  leafCount: 0,
  primaryTypeLabel: '',
  allSpaceIds: [],
  items: [],
})

const emptyDevices = (): WorkbenchDeviceSummary => ({
  total: 0,
  online: 0,
  offline: 0,
  notActive: 0,
  items: [],
  filteredTotal: 0,
})

const emptyActivity = (): WorkbenchActivitySummary => (
  build30DayActivityBuckets(new Map(), Date.now(), 30)
)

const emptyNotices = (): WorkbenchNoticeSummary => ({
  tabs: [],
  unreadTotal: 0,
  overflow: false,
})

const emptyUsage = (): WorkbenchUsageSummary => ({
  items: [],
  allUnlimited: false,
})

const emptyTemplateCatalog = (): WorkbenchTemplateCatalogSummary => ({
  devices: { items: [], total: null, hasMore: false },
})

export interface UseWorkbenchDataOptions {
  preferences: Ref<WorkbenchPersistedPreferences>
  loadingPreferences: Ref<boolean>
  isBlockVisible: (key: WorkbenchHideableBlockKey) => boolean
}

export function useWorkbenchData(options: UseWorkbenchDataOptions) {
  const { t, te, locale } = useI18n()
  const translateExists = typeof te === 'function' ? te : undefined
  const route = useRoute()
  const menuStore = useMenuStore()
  const auth = useAuthStore()
  const userStore = useUserStore()
  const isPrivate = isPrivateDeployment()

  const projectCode = computed(() => {
    void route.fullPath
    return getProjectCodeFromLocation()
  })

  const menuReady = computed(() => Boolean(menuStore.initialized && !menuStore.loading))

  const grantedMenuCodes = computed<ReadonlySet<string>>(() => {
    void menuStore.menuResultCache
    void menuStore.initialized
    void menuStore.loading
    return collectGrantedMenuCodes()
  })

  const hasMarketplaceService = ref(false)
  let marketplaceSeq = 0

  const probeMarketplace = async () => {
    const seq = ++marketplaceSeq
    try {
      // marketplaceService 声明了 @Hidden，必须走 /service/{id}/exists（与设备库、算法模型一致），不能走 /services 目录。
      const supported = await hasCommandSupport(MARKETPLACE_SERVICE_ID)
      if (seq === marketplaceSeq) hasMarketplaceService.value = supported
    } catch {
      if (seq === marketplaceSeq) hasMarketplaceService.value = false
    }
  }

  const access = computed(() => resolveWorkbenchAccess({
    isPrivate,
    isProjectRuntime: isProjectRuntime(),
    isApplicationRuntime: isApplicationRuntime(),
    projectCode: projectCode.value,
    isAdmin: userStore.isAdmin,
    isSuperAdmin: userStore.isSuperAdmin,
    menuReady: menuReady.value,
    grantedCodes: grantedMenuCodes.value,
    hasPermission: auth.hasPermission,
    hasMenu: code => Boolean(menuStore.getMenu(code)),
    hasMarketplaceService: hasMarketplaceService.value,
  }))

  const showAlarms = computed(() => access.value.canViewAlarms)
  const showSpaces = computed(() => access.value.canViewSpaces && !options.loadingPreferences.value && options.isBlockVisible('space'))
  const showDevices = computed(() => access.value.canViewDevices)
  const showActivity = computed(() => access.value.canViewActivity && options.isBlockVisible('act'))
  const showUsage = computed(() => access.value.canViewUsage)
  const visibleSteps = computed(() => access.value.setupSteps)
  const showSetup = computed(() => visibleSteps.value.length > 0 && !options.loadingPreferences.value && options.isBlockVisible('setup'))
  const needsStep = (key: WorkbenchSetupStepKey) => showSetup.value && visibleSteps.value.some(step => step.key === key)
  const showNotices = computed(() => access.value.canViewNotices)
  const showQuickLinks = computed(() => access.value.canViewQuickLinks && !options.loadingPreferences.value && options.isBlockVisible('quick'))
  const showSubscribedAppsPreference = computed(() => (
    access.value.canViewSubscribedApps
    && !options.loadingPreferences.value
    && options.isBlockVisible('subscribedApps')
  ))
  const templateStartHidden = computed(() => !options.isBlockVisible('templateStart'))

  const subscribedAppIds = reactive<WorkbenchAsyncSection<string[]>>({
    loading: false,
    error: null,
    data: [],
  })

  const subscribedApps = computed<WorkbenchAsyncSection<WorkbenchSubscribedAppItem[]>>(() => {
    void locale.value
    const authorized = new Set(subscribedAppIds.data)
    if (!authorized.size) {
      return {
        loading: subscribedAppIds.loading,
        error: subscribedAppIds.error,
        data: [],
      }
    }

    const metas = listSubscribedAppMetas()
    const matchedIds = new Set<string>()
    const items: WorkbenchSubscribedAppItem[] = []

    for (const { meta } of metas) {
      if (!authorized.has(meta.appId)) continue
      matchedIds.add(meta.appId)
      const href = createModuleAppRuntimeHref(meta.appId, '/', projectCode.value)
      if (!href) continue
      items.push({
        appId: meta.appId,
        name: resolveSubscribedAppName(meta, t, translateExists),
        desc: resolveSubscribedAppDesc(meta, t, translateExists),
        href,
        accent: meta.accent || 'primary',
        icon: meta.icon,
        iconSvg: meta.iconSvg,
      })
    }

    // 兜底承接后端已授权但前端未登记静态元数据的 appId，避免遗漏有效订阅入口。
    for (const appId of [...authorized].sort()) {
      if (matchedIds.has(appId)) continue
      const href = createModuleAppRuntimeHref(appId, '/', projectCode.value)
      if (!href) continue
      items.push({
        appId,
        name: appId,
        desc: '',
        href,
        accent: 'primary',
        icon: 'AppstoreOutlined',
      })
    }

    return {
      loading: subscribedAppIds.loading,
      error: subscribedAppIds.error,
      data: items,
    }
  })

  const showSubscribedApps = computed(() => (
    showSubscribedAppsPreference.value
    && (subscribedAppIds.loading || Boolean(subscribedAppIds.error) || subscribedApps.value.data.length > 0)
  ))

  const availableHideableBlocks = computed<WorkbenchHideableBlockDefinition[]>(() => (
    WORKBENCH_HIDEABLE_BLOCKS.filter(block => {
      if (block.key === 'subscribedApps') {
        return access.value.canViewSubscribedApps && (
          subscribedApps.value.data.length > 0
          || Boolean(subscribedAppIds.error)
          || !options.isBlockVisible('subscribedApps')
        )
      }
      if (block.key === 'templateStart') return access.value.canViewTemplateStart
      if (block.key === 'space') return access.value.canViewSpaces
      if (block.key === 'act') return access.value.canViewActivity
      if (block.key === 'setup') return visibleSteps.value.length > 0
      if (block.key === 'quick') return access.value.canViewQuickLinks
      return false
    })
  ))

  const alarms = reactive<WorkbenchAsyncSection<WorkbenchAlarmSummary>>({
    loading: false,
    error: null,
    data: emptyAlarms(),
  })

  const spaces = reactive<WorkbenchAsyncSection<WorkbenchSpaceSummary>>({
    loading: false,
    error: null,
    data: emptySpaces(),
  })

  const devices = reactive<WorkbenchAsyncSection<WorkbenchDeviceSummary>>({
    loading: false,
    error: null,
    data: emptyDevices(),
  })

  const activity = reactive<WorkbenchAsyncSection<WorkbenchActivitySummary>>({
    loading: false,
    error: null,
    data: emptyActivity(),
  })

  const notices = reactive<WorkbenchAsyncSection<WorkbenchNoticeSummary>>({
    loading: false,
    error: null,
    data: emptyNotices(),
  })

  const usage = reactive<WorkbenchAsyncSection<WorkbenchUsageSummary>>({
    loading: false,
    error: null,
    data: emptyUsage(),
  })

  const templateCatalog = reactive<WorkbenchAsyncSection<WorkbenchTemplateCatalogSummary>>({
    loading: false,
    error: null,
    data: emptyTemplateCatalog(),
  })

  const spaceCountFallback = reactive<CountProbeState>({ loading: false, value: null })
  const organizationsCount = reactive<CountProbeState>({ loading: false, value: null })
  const videoDevices = reactive<CountProbeState>({ loading: false, value: null })
  const visionTasks = reactive<CountProbeState>({ loading: false, value: null })
  const alarmConfigFallback = reactive<CountProbeState>({ loading: false, value: null })
  const visualAlarmConfigs = reactive<CountProbeState>({ loading: false, value: null })
  const knowledgeResources = reactive<CountProbeState>({ loading: false, value: null })
  const inspectionPlans = reactive<CountProbeState>({ loading: false, value: null })
  const peopleProbe = reactive<StatusProbeState>({ loading: false, status: 'unknown' })

  const deviceFilter = ref<WorkbenchDeviceFilter>('all')
  const userSelectedDeviceFilter = ref(false)
  const activeNoticeTab = ref<WorkbenchNoticeTabKey>('general')
  const userSelectedNoticeTab = ref(false)
  const markingNoticesRead = ref(false)

  const seqMap = {
    subscribedApps: 0,
    alarms: 0,
    spaces: 0,
    devices: 0,
    activity: 0,
    notices: 0,
    usage: 0,
    templateCatalog: 0,
    spaceCountFallback: 0,
    organizationsCount: 0,
    videoDevices: 0,
    visionTasks: 0,
    alarmConfigFallback: 0,
    visualAlarmConfigs: 0,
    knowledgeResources: 0,
    inspectionPlans: 0,
    people: 0,
  }

  const loadedScope: Partial<Record<keyof typeof seqMap, string>> = {}
  const dataScope = computed(() => `${projectCode.value}:${userStore.userInfo?.id || ''}`)
  // 记录当前作用域最近一次成功加载，避免切换设备筛选 Tab 或后台刷新告警时顶部胶囊与引导步闪烁。
  const alarmsSettledScope = ref('')
  const devicesSettledScope = ref('')
  const deviceScope = computed(() => [dataScope.value, access.value.canViewSpaces].join(':'))
  const hasDevicesSnapshot = computed(() => devicesSettledScope.value === deviceScope.value && !devices.error)

  const errorMessageOf = (error: unknown): string => (
    error instanceof Error && error.message
      ? error.message
      : t('projectWorkbench.common.loadFailed')
  )

  const alarmScope = computed(() => [
    dataScope.value, access.value.canViewDeviceAlarm, access.value.canViewVisualAlarm,
  ].join(':'))

  const hasAlarmsSnapshot = computed(() => alarmsSettledScope.value === alarmScope.value && !alarms.error)

  let subscribedAppsController: AbortController | undefined

  const cancelSubscribedAppsRequest = () => {
    subscribedAppsController?.abort()
    subscribedAppsController = undefined
  }

  onScopeDispose(() => {
    ++seqMap.subscribedApps
    cancelSubscribedAppsRequest()
  })

  const reloadSubscribedApps = async () => {
    cancelSubscribedAppsRequest()
    const seq = ++seqMap.subscribedApps
    if (!showSubscribedAppsPreference.value) {
      subscribedAppIds.loading = false
      subscribedAppIds.error = null
      subscribedAppIds.data = []
      delete loadedScope.subscribedApps
      return
    }
    const controller = typeof AbortController === 'function' ? new AbortController() : undefined
    subscribedAppsController = controller
    loadedScope.subscribedApps = dataScope.value
    subscribedAppIds.loading = true
    subscribedAppIds.error = null
    try {
      const next = await fetchWorkbenchSubscribedAppIds(controller?.signal)
      if (seq !== seqMap.subscribedApps || controller?.signal.aborted) return
      subscribedAppIds.data = next
    } catch (error) {
      if (seq !== seqMap.subscribedApps || controller?.signal.aborted) return
      subscribedAppIds.error = errorMessageOf(error)
    } finally {
      if (seq === seqMap.subscribedApps) {
        subscribedAppIds.loading = false
        if (subscribedAppsController === controller) subscribedAppsController = undefined
      }
    }
  }

  const reloadAlarms = async () => {
    const seq = ++seqMap.alarms
    const scope = alarmScope.value
    if (!showAlarms.value) {
      alarms.loading = false
      alarms.error = null
      alarms.data = emptyAlarms()
      alarmsSettledScope.value = ''
      return
    }
    loadedScope.alarms = scope
    if (access.value.canViewVisualAlarm) {
      void runCountProbe('visualAlarmConfigs', visualAlarmConfigs, true, fetchWorkbenchVisualAlarmConfigCount)
    }
    alarms.loading = true
    alarms.error = null
    try {
      const next = await fetchWorkbenchAlarms({
        highestLevelFallback: t('projectWorkbench.alarm.highestLevelFallback'),
        generalLabel: t('projectWorkbench.alarm.general'),
      }, access.value.canViewDeviceAlarm)
      if (seq !== seqMap.alarms) return
      alarms.data = next
      alarmsSettledScope.value = scope
    } catch (error) {
      if (seq !== seqMap.alarms) return
      alarms.error = errorMessageOf(error)
    } finally {
      if (seq === seqMap.alarms) alarms.loading = false
    }
  }

  const reloadSpaces = async () => {
    const seq = ++seqMap.spaces
    if (!showSpaces.value) {
      spaces.loading = false
      spaces.error = null
      spaces.data = emptySpaces()
      return
    }
    loadedScope.spaces = dataScope.value
    spaces.loading = true
    spaces.error = null
    try {
      const next = await fetchWorkbenchSpaces(t('projectWorkbench.space.defaultType'))
      if (seq !== seqMap.spaces) return
      spaces.data = next
    } catch (error) {
      if (seq !== seqMap.spaces) return
      spaces.error = errorMessageOf(error)
    } finally {
      if (seq === seqMap.spaces) spaces.loading = false
    }
  }

  const reloadDevices = async (filter: WorkbenchDeviceFilter = deviceFilter.value) => {
    const seq = ++seqMap.devices
    const scope = deviceScope.value
    if (!showDevices.value) {
      devices.loading = false
      devices.error = null
      devices.data = emptyDevices()
      devicesSettledScope.value = ''
      return
    }
    loadedScope.devices = scope
    devices.loading = true
    devices.error = null
    try {
      const next = await fetchWorkbenchDevices(filter, {
        onlineLabel: t('projectWorkbench.device.status.online'),
        offlineLabel: t('projectWorkbench.device.status.offline'),
        notActiveLabel: t('projectWorkbench.device.status.notActive'),
        unboundSpaceLabel: t('projectWorkbench.device.unboundSpace'),
      }, access.value.canViewSpaces)
      if (seq !== seqMap.devices) return
      devices.data = next
      devicesSettledScope.value = scope
      // 首次加载存在离线设备时自动切到离线页签，避免铺设正常在线设备。
      if (!userSelectedDeviceFilter.value && filter === 'all' && next.offline > 0) {
        deviceFilter.value = 'offline'
        void reloadDevices('offline')
      }
    } catch (error) {
      if (seq !== seqMap.devices) return
      devices.error = errorMessageOf(error)
    } finally {
      if (seq === seqMap.devices) devices.loading = false
    }
  }

  const reloadActivity = async () => {
    const seq = ++seqMap.activity
    if (!showActivity.value) {
      activity.loading = false
      activity.error = null
      activity.data = emptyActivity()
      return
    }
    loadedScope.activity = dataScope.value
    activity.loading = true
    activity.error = null
    try {
      const next = await fetchWorkbenchAlarmActivity()
      if (seq === seqMap.activity) activity.data = next
    } catch (error) {
      if (seq === seqMap.activity) activity.error = errorMessageOf(error)
    } finally {
      if (seq === seqMap.activity) activity.loading = false
    }
  }

  const syncDefaultNoticeTab = (summary: WorkbenchNoticeSummary) => {
    const keys = summary.tabs.map(tab => tab.key)
    if (!keys.length) {
      activeNoticeTab.value = 'general'
      return
    }
    if (userSelectedNoticeTab.value && keys.includes(activeNoticeTab.value)) return
    if (showAlarms.value && keys.includes('general')) {
      activeNoticeTab.value = 'general'
      return
    }
    const firstWithUnread = summary.tabs.find(tab => tab.count > 0)
    activeNoticeTab.value = firstWithUnread?.key || keys[0]
  }

  const reloadNotices = async () => {
    const seq = ++seqMap.notices
    if (!showNotices.value) {
      notices.loading = false
      notices.error = null
      notices.data = emptyNotices()
      return
    }
    loadedScope.notices = dataScope.value
    notices.loading = true
    notices.error = null
    try {
      const next = await fetchWorkbenchNotices(
        t('projectWorkbench.notices.defaultCategory'),
        t('projectWorkbench.notices.announcementCategory'),
      )
      if (seq !== seqMap.notices) return
      notices.data = next
      syncDefaultNoticeTab(next)
    } catch (error) {
      if (seq !== seqMap.notices) return
      notices.error = errorMessageOf(error)
    } finally {
      if (seq === seqMap.notices) notices.loading = false
    }
  }

  const reloadUsage = async () => {
    const seq = ++seqMap.usage
    if (!showUsage.value) {
      usage.loading = false
      usage.error = null
      usage.data = emptyUsage()
      return
    }
    loadedScope.usage = dataScope.value
    usage.loading = true
    usage.error = null
    try {
      const next = await fetchWorkbenchUsage()
      if (seq === seqMap.usage) usage.data = next
    } catch (error) {
      if (seq === seqMap.usage) usage.error = errorMessageOf(error)
    } finally {
      if (seq === seqMap.usage) usage.loading = false
    }
  }

  const queryModels = moduleRegistry.getResourceItem<() => Promise<WorkbenchModelCatalog>>(
    'jetlinks-ai-ui', 'apis', 'queryWorkbenchModelCatalog',
  )
  const catalogScope = computed(() => [
    dataScope.value, locale.value, access.value.canAddDevice, access.value.canAddAlgorithm,
  ].join(':'))

  const reloadTemplateCatalog = async () => {
    const seq = ++seqMap.templateCatalog
    if (!access.value.canViewTemplateCatalog || templateStartHidden.value || options.loadingPreferences.value) {
      templateCatalog.loading = false
      templateCatalog.error = null
      templateCatalog.data = emptyTemplateCatalog()
      return
    }
    // 同一项目、语言和授权范围内重试时保留已成功展示的列表。
    const retry = loadedScope.templateCatalog === catalogScope.value && Boolean(templateCatalog.error)
    if (!retry) templateCatalog.data = emptyTemplateCatalog()
    loadedScope.templateCatalog = catalogScope.value
    templateCatalog.loading = true
    templateCatalog.error = null
    const lang = String(locale.value || '').replace('_', '-')
    try {
      const [devicePage, modelCatalog] = await Promise.allSettled([
        access.value.canAddDevice && !templateCatalog.data.devices.items.length
          ? fetchWorkbenchMarketplaceDevices(isPrivate, lang)
          : templateCatalog.data.devices,
        access.value.canAddAlgorithm && !templateCatalog.data.models
          ? queryModels?.()
          : templateCatalog.data.models,
      ])
      if (seq !== seqMap.templateCatalog) return
      const empty = emptyTemplateCatalog()
      templateCatalog.data = {
        devices: devicePage.status === 'fulfilled' ? devicePage.value : empty.devices,
        models: modelCatalog.status === 'fulfilled' ? modelCatalog.value : undefined,
      }
      if (devicePage.status === 'rejected' || modelCatalog.status === 'rejected') {
        templateCatalog.error = t('projectWorkbench.templateStart.loadFailed')
      }
    } finally {
      if (seq === seqMap.templateCatalog) templateCatalog.loading = false
    }
  }

  // 安装弹窗单独重试模型刷新，保留设备库及已展开的模板中心。
  const refreshModels = async () => {
    const catalog = templateCatalog.data
    const models = await queryModels?.()
    if (catalog === templateCatalog.data) catalog.models = models
  }

  const runCountProbe = async (
    key:
      | 'spaceCountFallback'
      | 'organizationsCount'
      | 'videoDevices'
      | 'visionTasks'
      | 'alarmConfigFallback'
      | 'visualAlarmConfigs'
      | 'knowledgeResources'
      | 'inspectionPlans',
    state: CountProbeState,
    enabled: boolean,
    loader: () => Promise<number>,
  ) => {
    const seq = ++seqMap[key]
    if (!enabled) {
      state.loading = false
      state.value = null
      return
    }
    loadedScope[key] = dataScope.value
    state.loading = true
    state.value = null
    try {
      const value = await loader()
      if (seq === seqMap[key]) state.value = value
    } catch {
      if (seq === seqMap[key]) state.value = null
    } finally {
      if (seq === seqMap[key]) state.loading = false
    }
  }

  const reloadPeopleStatus = async () => {
    const seq = ++seqMap.people
    if (!needsStep('people') || !access.value.canViewUsers) {
      peopleProbe.loading = false
      peopleProbe.status = 'unknown'
      return
    }
    loadedScope.people = dataScope.value
    peopleProbe.loading = true
    try {
      const status = await fetchWorkbenchPeopleStatus(userStore.userInfo?.id)
      if (seq === seqMap.people) peopleProbe.status = status
    } catch {
      if (seq === seqMap.people) peopleProbe.status = 'unknown'
    } finally {
      if (seq === seqMap.people) peopleProbe.loading = false
    }
  }

  const needAlarmConfigFallback = computed(() => (
    needsStep('alarm') && access.value.canConfigAlarm && !showAlarms.value
  ))

  const ensureEligibleLoaded = () => {
    if (!menuReady.value) return
    const scope = dataScope.value
    if (showSubscribedAppsPreference.value && loadedScope.subscribedApps !== scope) void reloadSubscribedApps()
    else if (!showSubscribedAppsPreference.value && (subscribedAppIds.loading || loadedScope.subscribedApps)) {
      cancelSubscribedAppsRequest()
      ++seqMap.subscribedApps
      subscribedAppIds.loading = false
      subscribedAppIds.error = null
      delete loadedScope.subscribedApps
    }
    if (showAlarms.value && loadedScope.alarms !== alarmScope.value) void reloadAlarms()
    if (showSpaces.value && loadedScope.spaces !== scope) void reloadSpaces()
    if (showDevices.value && loadedScope.devices !== deviceScope.value) void reloadDevices()
    if (showActivity.value && loadedScope.activity !== scope) void reloadActivity()
    if (showUsage.value && loadedScope.usage !== scope) void reloadUsage()
    if (showNotices.value && loadedScope.notices !== scope) void reloadNotices()
    if (
      access.value.canViewTemplateCatalog
      && !templateStartHidden.value
      && !options.loadingPreferences.value
      && loadedScope.templateCatalog !== catalogScope.value
    ) {
      void reloadTemplateCatalog()
    }

    if (
      needsStep('space')
      && access.value.canViewSpaces
      && !showSpaces.value
      && loadedScope.spaceCountFallback !== scope
    ) {
      void runCountProbe(
        'spaceCountFallback',
        spaceCountFallback,
        true,
        async () => (await fetchWorkbenchSpaces(t('projectWorkbench.space.defaultType'))).total,
      )
    }
    if (needsStep('people') && access.value.canViewDepartments && loadedScope.organizationsCount !== scope) {
      void runCountProbe('organizationsCount', organizationsCount, true, fetchWorkbenchOrganizationCount)
    }
    if ((needsStep('device') || needsStep('vision')) && access.value.canViewVideo && loadedScope.videoDevices !== scope) {
      void runCountProbe('videoDevices', videoDevices, true, fetchWorkbenchVideoDeviceCount)
    }
    if (needsStep('vision') && access.value.canViewVisualScene && loadedScope.visionTasks !== scope) {
      void runCountProbe('visionTasks', visionTasks, true, fetchWorkbenchVisionTaskCount)
    }
    if (needAlarmConfigFallback.value && loadedScope.alarmConfigFallback !== scope) {
      void runCountProbe('alarmConfigFallback', alarmConfigFallback, true, fetchWorkbenchAlarmConfigCount)
    }
    if (needsStep('knowledge') && access.value.canViewKnowledge && loadedScope.knowledgeResources !== scope) {
      void runCountProbe('knowledgeResources', knowledgeResources, true, fetchWorkbenchKnowledgeCount)
    }
    if (needsStep('inspection') && access.value.canViewInspection && loadedScope.inspectionPlans !== scope) {
      void runCountProbe('inspectionPlans', inspectionPlans, true, fetchWorkbenchInspectionPlanCount)
    }
    if (needsStep('people') && access.value.canViewUsers && loadedScope.people !== scope) {
      void reloadPeopleStatus()
    }
  }

  const resetScopeState = () => {
    cancelSubscribedAppsRequest()
    for (const key of Object.keys(seqMap) as Array<keyof typeof seqMap>) ++seqMap[key]
    for (const key of Object.keys(loadedScope) as Array<keyof typeof seqMap>) {
      delete loadedScope[key]
    }
    subscribedAppIds.loading = false
    subscribedAppIds.error = null
    subscribedAppIds.data = []
    alarmsSettledScope.value = ''
    devicesSettledScope.value = ''
    userSelectedDeviceFilter.value = false
    deviceFilter.value = 'all'
    userSelectedNoticeTab.value = false
    activeNoticeTab.value = 'general'
    alarms.data = emptyAlarms()
    spaces.data = emptySpaces()
    devices.data = emptyDevices()
    activity.data = emptyActivity()
    notices.data = emptyNotices()
    usage.data = emptyUsage()
    templateCatalog.data = emptyTemplateCatalog()
    templateCatalog.loading = false
    templateCatalog.error = null
    spaceCountFallback.value = null
    organizationsCount.value = null
    videoDevices.value = null
    visionTasks.value = null
    alarmConfigFallback.value = null
    visualAlarmConfigs.value = null
    knowledgeResources.value = null
    inspectionPlans.value = null
    peopleProbe.status = 'unknown'
  }

  watch(dataScope, () => {
    resetScopeState()
    hasMarketplaceService.value = false
    ensureEligibleLoaded()
  })

  watch(
    [
      menuReady,
      showSubscribedAppsPreference,
      showAlarms,
      showSpaces,
      showDevices,
      showActivity,
      showUsage,
      showSetup,
      showNotices,
      templateStartHidden,
      options.loadingPreferences,
      visibleSteps,
      needAlarmConfigFallback,
      () => access.value.canViewTemplateCatalog,
      catalogScope,
      () => access.value.canViewVideo,
      () => access.value.canViewVisualScene,
      alarmScope,
      () => access.value.canViewDepartments,
      () => access.value.canViewUsers,
      () => access.value.canViewKnowledge,
      () => access.value.canViewInspection,
      () => access.value.canViewSpaces,
    ],
    () => {
      ensureEligibleLoaded()
    },
    { immediate: true },
  )

  watch(
    () => userStore.alarmUpdateCount,
    () => {
      if (showNotices.value) void reloadNotices()
      if (showAlarms.value) void reloadAlarms()
    },
  )

  watch(
    [dataScope, () => access.value.canAddDevice || access.value.canAddAlgorithm],
    ([, eligible]) => {
      if (eligible) {
        void probeMarketplace()
      } else {
        ++marketplaceSeq
        hasMarketplaceService.value = false
      }
    },
    { immediate: true },
  )

  const setDeviceFilter = (filter: WorkbenchDeviceFilter) => {
    userSelectedDeviceFilter.value = true
    if (deviceFilter.value === filter && !devices.error) return
    deviceFilter.value = filter
    void reloadDevices(filter)
  }

  const setNoticeTab = (tab: WorkbenchNoticeTabKey) => {
    userSelectedNoticeTab.value = true
    activeNoticeTab.value = tab
  }

  const templateExtraLinks = computed<WorkbenchTemplateExtraLink[]>(() => {
    const codes = grantedMenuCodes.value
    void menuStore.menuResultCache
    return WORKBENCH_TEMPLATE_EXTRA_LINKS.filter(link => canNavigateWorkbenchTarget(link.target, codes))
  })

  const hasTemplateCatalogContent = computed(() => (
    access.value.hasMarketplaceService && (
      (access.value.canAddDevice && templateCatalog.data.devices.items.length > 0)
      || (access.value.canAddAlgorithm && Boolean(templateCatalog.data.models?.items.length))
    )
  ))

  const hasTemplateStartContent = computed(() => (
    templateExtraLinks.value.length > 0
    || hasTemplateCatalogContent.value
    || (access.value.canViewTemplateCatalog && Boolean(templateCatalog.error))
    || (access.value.canViewTemplateCatalog && (templateCatalog.loading || loadedScope.templateCatalog !== catalogScope.value))
  ))

  const templateStartPlacement = computed(() => resolveTemplateStartPlacement({
    available: access.value.canViewTemplateStart && hasTemplateStartContent.value,
    hiddenByUser: templateStartHidden.value || options.loadingPreferences.value,
  }))

  // 卡片与顶部状态共用实际配置结果，个人的引导标记不会改变这里的判断。
  const alarmConfigStatus = computed(() => {
    const sources: WorkbenchGuideStatus[] = []
    if (access.value.canViewDeviceAlarm) {
      sources.push(countToGuideStatus(
        hasAlarmsSnapshot.value ? alarms.data.configCount : null,
        alarms.loading && !hasAlarmsSnapshot.value,
      ))
    } else if (needAlarmConfigFallback.value) {
      sources.push(countToGuideStatus(alarmConfigFallback.value, alarmConfigFallback.loading))
    }
    if (access.value.canViewVisualAlarm) {
      sources.push(countToGuideStatus(visualAlarmConfigs.value, visualAlarmConfigs.loading))
    }
    return mergeGuideStepStatus(sources)
  })

  const preferVisualAlarmList = computed(() => (
    (visualAlarmConfigs.value ?? 0) > 0 && !(alarms.data.configCount !== null && alarms.data.configCount > 0)
  ))

  const alarmListTarget = computed(() => (
    resolveWorkbenchAlarmListTarget(alarms.data.items, preferVisualAlarmList.value)
  ))

  const autoStepStatus = computed<Record<WorkbenchSetupStepKey, WorkbenchGuideStatus>>(() => {
    const spaceStatus: WorkbenchGuideStatus = !access.value.canViewSpaces
      ? 'unknown'
      : showSpaces.value
        ? countToGuideStatus(
          spaces.error ? null : spaces.data.total,
          spaces.loading || loadedScope.spaces !== dataScope.value,
        )
        : countToGuideStatus(spaceCountFallback.value, spaceCountFallback.loading)

    const peopleSources: WorkbenchGuideStatus[] = []
    if (access.value.canViewDepartments) {
      peopleSources.push(countToGuideStatus(organizationsCount.value, organizationsCount.loading))
    }
    if (access.value.canViewUsers) {
      peopleSources.push(peopleProbe.loading ? 'loading' : peopleProbe.status)
    }
    const peopleStatus = mergeGuideStepStatus(peopleSources)

    const deviceSources: WorkbenchGuideStatus[] = []
    if (showDevices.value) {
      deviceSources.push(countToGuideStatus(
        hasDevicesSnapshot.value ? devices.data.total : null,
        devices.loading && !hasDevicesSnapshot.value,
      ))
    }
    if (access.value.canViewVideo) {
      deviceSources.push(countToGuideStatus(videoDevices.value, videoDevices.loading))
    }
    const deviceStatus = mergeGuideStepStatus(deviceSources)

    const visionStatus = access.value.canViewVisualScene
      ? countToGuideStatus(visionTasks.value, visionTasks.loading)
      : 'unknown'

    const knowledgeStatus = access.value.canViewKnowledge
      ? countToGuideStatus(knowledgeResources.value, knowledgeResources.loading)
      : 'unknown'

    const inspectionStatus = access.value.canViewInspection
      ? countToGuideStatus(inspectionPlans.value, inspectionPlans.loading)
      : 'unknown'

    return {
      space: spaceStatus,
      people: peopleStatus,
      device: deviceStatus,
      vision: visionStatus,
      alarm: alarmConfigStatus.value,
      knowledge: knowledgeStatus,
      inspection: inspectionStatus,
    }
  })

  const setupSteps = computed<WorkbenchSetupStepView[]>(() => {
    const missingCamera = access.value.canViewVideo && !videoDevices.loading && videoDevices.value === 0
    return visibleSteps.value.map(step => {
      const autoStatus = autoStepStatus.value[step.key]
      const manual = options.preferences.value.completedSteps[step.key]
      const status = resolveGuideStepFinalStatus(autoStatus, manual)
      const isVisionMissingCamera = step.key === 'vision' && status === 'incomplete' && missingCamera
      const actions = step.key === 'vision' && !isVisionMissingCamera
        ? step.actions.filter(action => action.labelKey !== 'projectWorkbench.setup.steps.vision.actionVideo')
        : step.actions
      return {
        ...step,
        actions,
        status,
        autoStatus,
        done: status === 'complete',
        canToggleManual: autoStatus !== 'loading' && autoStatus !== 'unknown',
        ...(isVisionMissingCamera ? { noticeKey: 'projectWorkbench.setup.steps.vision.noCamera' } : {}),
      }
    })
  })

  const completedStepCount = computed(() => setupSteps.value.filter(step => step.status === 'complete').length)
  const hasIncompleteStep = computed(() => setupSteps.value.some(step => step.status === 'incomplete'))
  const allStepsDone = computed(() => (
    setupSteps.value.length > 0 && setupSteps.value.every(step => step.status === 'complete')
  ))

  const statusChips = computed<WorkbenchStatusChip[]>(() => {
    const chips: WorkbenchStatusChip[] = []

    if (showAlarms.value && hasAlarmsSnapshot.value) {
      const highestCount = alarms.data.highestLevelCount
      if (alarms.data.pending > 0) {
        chips.push({
          key: 'alarm',
          color: highestCount !== null && highestCount > 0 ? '#f53f3f' : '#ff7d00',
          target: alarmListTarget.value,
          label: highestCount !== null && highestCount > 0
            ? t('projectWorkbench.hero.pendingAlarmsWithHighest', {
              pending: alarms.data.pending,
              level: alarms.data.highestLevelLabel || t('projectWorkbench.alarm.highestLevelFallback'),
              count: highestCount,
            })
            : t('projectWorkbench.hero.pendingAlarms', {
              pending: alarms.data.pending,
            }),
        })
      } else if (alarmConfigStatus.value === 'incomplete' || alarmConfigStatus.value === 'complete') {
        const unconfigured = alarmConfigStatus.value === 'incomplete'
        chips.push({
          key: 'alarm',
          color: '#c9cdd4',
          target: unconfigured && access.value.canConfigAlarm ? WORKBENCH_TARGETS.alarmConfig : alarmListTarget.value,
          label: unconfigured ? t('projectWorkbench.alarm.freshEmptyTitle') : t('projectWorkbench.hero.noPendingAlarms'),
        })
      }
    }

    if (showDevices.value && hasDevicesSnapshot.value && devices.data.total > 0) {
      if (devices.data.offline > 0) {
        chips.push({
          key: 'device',
          color: '#ff7d00',
          target: WORKBENCH_TARGETS.devicesOffline,
          label: t('projectWorkbench.hero.offlineDevices', { count: devices.data.offline }),
        })
      } else if (devices.data.notActive === 0) {
        chips.push({
          key: 'device',
          color: '#00b42a',
          target: WORKBENCH_TARGETS.devices,
          label: t('projectWorkbench.hero.allDevicesOnline'),
        })
      } else {
        chips.push({
          key: 'device',
          color: '#8f959e',
          target: WORKBENCH_TARGETS.devices,
          label: t('projectWorkbench.hero.devicesNoOffline', {
            online: devices.data.online,
            notActive: devices.data.notActive,
          }),
        })
      }
    }

    if (showSetup.value && setupSteps.value.length > 0 && hasIncompleteStep.value) {
      chips.push({
        key: 'setup',
        color: '#1677ff',
        anchor: '#wb-setup',
        label: t('projectWorkbench.hero.setupProgress', {
          done: completedStepCount.value,
          total: setupSteps.value.length,
        }),
      })
    }

    return chips
  })

  const markSingleNoticeRead = async (item: WorkbenchNoticeItem) => {
    try {
      await markWorkbenchNoticeRead(item)
      let needsReload = false
      const nextTabs = notices.data.tabs.map(tab => {
        if (!tab.items.some(current => current.id === item.id)) return tab
        if (tab.overflow) needsReload = true
        return {
          ...tab,
          count: tab.overflow ? tab.count : Math.max(0, tab.count - 1),
          items: tab.items.filter(current => current.id !== item.id),
        }
      })
      const overflow = nextTabs.some(tab => tab.overflow)
      const unreadTotal = nextTabs.reduce((sum, tab) => sum + tab.count, 0)
      notices.data = { tabs: nextTabs, unreadTotal, overflow }
      userStore.updateAlarm()
      if (needsReload) void reloadNotices()
    } catch {
      // 单条已读失败不阻断页面跳转
    }
  }

  const markAllNoticesRead = async () => {
    const targetTab = notices.data.tabs.find(tab => tab.key === activeNoticeTab.value)
    if (markingNoticesRead.value || !targetTab || targetTab.count <= 0) return
    markingNoticesRead.value = true
    try {
      await markWorkbenchNoticeGroupRead(targetTab.providers)
      const nextTabs = notices.data.tabs.map(tab => (
        tab.key === targetTab.key
          ? { ...tab, count: 0, overflow: false, items: [] }
          : tab
      ))
      const overflow = nextTabs.some(tab => tab.overflow)
      const unreadTotal = nextTabs.reduce((sum, tab) => sum + tab.count, 0)
      notices.data = { tabs: nextTabs, unreadTotal, overflow }
      userStore.updateAlarm()
    } catch {
      // 保留当前未读状态以便重试
    } finally {
      markingNoticesRead.value = false
    }
  }

  return {
    menuReady,
    grantedMenuCodes,
    access,
    showAlarms,
    showSpaces,
    showDevices,
    showActivity,
    showUsage,
    showSetup,
    showNotices,
    showQuickLinks,
    showSubscribedApps,
    availableHideableBlocks,
    subscribedApps,
    alarms,
    alarmConfigStatus,
    alarmListTarget,
    spaces,
    devices,
    activity,
    notices,
    usage,
    templateCatalog,
    deviceFilter,
    activeNoticeTab,
    markingNoticesRead,
    setupSteps,
    completedStepCount,
    allStepsDone,
    templateExtraLinks,
    templateStartPlacement,
    statusChips,
    setDeviceFilter,
    setNoticeTab,
    reloadSubscribedApps,
    reloadAlarms,
    reloadTemplateCatalog,
    refreshModels,
    reloadSpaces,
    reloadDevices,
    reloadActivity,
    reloadNotices,
    reloadUsage,
    markSingleNoticeRead,
    markAllNoticesRead,
  }
}
