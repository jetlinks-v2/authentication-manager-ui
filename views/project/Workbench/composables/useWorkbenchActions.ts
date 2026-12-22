import { computed, type ComputedRef, type Ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useMenuStore } from '@jetlinks-web-core/store/menu'
import { useUserStore } from '@jetlinks-web-core/store/user'
import { WORKBENCH_QUICK_LINKS, WORKBENCH_TARGETS } from '../constants'
import {
  canNavigateWorkbenchTarget,
  navigateWorkbenchAlarm,
  navigateWorkbenchDeviceDetail,
  navigateWorkbenchSpace,
  navigateWorkbenchTarget,
} from '../services/workbenchNavigation'
import type {
  WorkbenchAlarmItem,
  WorkbenchDeviceFilter,
  WorkbenchDeviceItem,
  WorkbenchMenuTarget,
  WorkbenchNoticeItem,
  WorkbenchQuickLinkDefinition,
  WorkbenchSetupStepAction,
  WorkbenchSpaceItem,
  WorkbenchStatusChip,
} from '../types'

export interface UseWorkbenchActionsOptions {
  grantedMenuCodes: ComputedRef<ReadonlySet<string>>
  activeQuickLinkIds: Ref<string[]>
  showToast: (text: string, undo?: () => void) => void
  markSingleNoticeRead: (item: WorkbenchNoticeItem) => Promise<void>
}

export function useWorkbenchActions(options: UseWorkbenchActionsOptions) {
  const { t } = useI18n()
  const userStore = useUserStore()
  const menuStore = useMenuStore()

  const displayUserName = computed(() => (
    userStore.userInfo?.name || userStore.userInfo?.username || ''
  ))

  const permittedQuickLinks = computed(() => {
    const codes = options.grantedMenuCodes.value
    menuStore.menuResultCache
    return WORKBENCH_QUICK_LINKS.filter(item => canNavigateWorkbenchTarget(item.target, codes))
  })

  const visibleQuickLinks = computed(() => {
    const map = new Map(permittedQuickLinks.value.map(item => [item.id, item]))
    return options.activeQuickLinkIds.value
      .map(id => map.get(id))
      .filter((item): item is WorkbenchQuickLinkDefinition => Boolean(item))
  })

  const availableQuickLinks = computed(() => {
    const activeSet = new Set(visibleQuickLinks.value.map(item => item.id))
    return permittedQuickLinks.value.filter(item => !activeSet.has(item.id))
  })

  const openTarget = (
    target: WorkbenchMenuTarget,
    extraQuery?: Record<string, string>,
    extraParams?: Record<string, unknown>,
  ) => {
    if (!navigateWorkbenchTarget(target, extraQuery, extraParams, options.grantedMenuCodes.value)) {
      options.showToast(t('projectWorkbench.toast.routeUnavailable'))
    }
  }

  const handleOpenDeviceTemplate = (templateId?: string) => {
    openTarget(WORKBENCH_TARGETS.addDevice, templateId ? { templateId } : undefined)
  }

  const handleOpenSceneTemplate = (templateId?: string) => {
    if (templateId) openTarget(WORKBENCH_TARGETS.addVisualScene, { templateId })
    else openTarget(WORKBENCH_TARGETS.visualScene)
  }

  const handleChipClick = (chip: WorkbenchStatusChip) => {
    if (chip.anchor) {
      document.querySelector(chip.anchor)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      return
    }
    if (chip.target) openTarget(chip.target)
  }

  const handleOpenAlarm = (item: WorkbenchAlarmItem) => {
    if (!navigateWorkbenchAlarm(item, options.grantedMenuCodes.value)) {
      options.showToast(t('projectWorkbench.toast.routeUnavailable'))
    }
  }

  const handleOpenSpace = (item?: WorkbenchSpaceItem) => {
    if (!navigateWorkbenchSpace(item?.id, options.grantedMenuCodes.value)) {
      options.showToast(t('projectWorkbench.toast.routeUnavailable'))
    }
  }

  const handleOpenDeviceList = (filter: WorkbenchDeviceFilter) => {
    if (filter === 'online') openTarget(WORKBENCH_TARGETS.devicesOnline)
    else if (filter === 'offline') openTarget(WORKBENCH_TARGETS.devicesOffline)
    else if (filter === 'notActive') openTarget(WORKBENCH_TARGETS.devicesNotActive)
    else openTarget(WORKBENCH_TARGETS.devices)
  }

  const handleOpenDeviceDetail = (device: WorkbenchDeviceItem) => {
    if (!navigateWorkbenchDeviceDetail(device.id, device.isEdgeGateway, options.grantedMenuCodes.value)) {
      options.showToast(t('projectWorkbench.toast.routeUnavailable'))
    }
  }

  const handleSetupAction = (action: WorkbenchSetupStepAction) => {
    openTarget(action.target)
  }

  const handleOpenNotice = async (item: WorkbenchNoticeItem) => {
    await options.markSingleNoticeRead(item)
    openTarget(
      WORKBENCH_TARGETS.messageCenter,
      undefined,
      item.raw ? { row: item.raw } : undefined,
    )
  }

  const handleOpenQuickLink = (item: WorkbenchQuickLinkDefinition) => {
    openTarget(item.target)
  }

  return {
    displayUserName,
    visibleQuickLinks,
    availableQuickLinks,
    openTarget,
    handleChipClick,
    handleOpenDeviceTemplate,
    handleOpenSceneTemplate,
    handleOpenAlarm,
    handleOpenSpace,
    handleOpenDeviceList,
    handleOpenDeviceDetail,
    handleSetupAction,
    handleOpenNotice,
    handleOpenQuickLink,
  }
}
