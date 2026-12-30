import { WORKBENCH_SETUP_STEPS, WORKBENCH_TARGETS, WORKBENCH_TEMPLATE_EXTRA_LINKS } from '../constants'
import type {
  WorkbenchMenuTarget,
  WorkbenchSetupStepDefinition,
  WorkbenchTemplateStartPlacement,
} from '../types'

export interface WorkbenchAccessContext {
  isPrivate: boolean
  isProjectRuntime: boolean
  isApplicationRuntime: boolean
  projectCode: string
  isAdmin: boolean
  isSuperAdmin: boolean
  menuReady: boolean
  grantedCodes: ReadonlySet<string>
  hasMarketplaceService: boolean
  hasPermission: (code: string) => boolean
  hasMenu?: (code: string) => boolean
}

export interface WorkbenchAccess {
  canViewAlarms: boolean
  canViewDeviceAlarm: boolean
  canViewVisualAlarm: boolean
  canConfigAlarm: boolean
  canCreateSpace: boolean
  canAddDevice: boolean
  canAddAlgorithm: boolean
  canAddVisualScene: boolean
  canViewSpaces: boolean
  canViewDevices: boolean
  canViewProducts: boolean
  canViewVideo: boolean
  canViewVisualScene: boolean
  canViewUsers: boolean
  canViewDepartments: boolean
  canViewRoles: boolean
  canViewNotifyChannels: boolean
  canViewKnowledge: boolean
  canViewInspection: boolean
  canViewActivity: boolean
  canViewUsage: boolean
  canViewSubscribedApps: boolean
  canViewTemplateCatalog: boolean
  canViewTemplateStart: boolean
  setupSteps: WorkbenchSetupStepDefinition[]
  canViewSetup: boolean
  canViewNotices: boolean
  canViewQuickLinks: boolean
  hasMarketplaceService: boolean
}

/** 仅按服务端授权菜单树判定准入，不回退到路由表中的静态或隐藏路由。 */
export const hasGrantedWorkbenchTarget = (
  target: WorkbenchMenuTarget,
  grantedCodes: ReadonlySet<string>,
): boolean => target.menus.some(code => grantedCodes.has(code))

/** 按顺序解析当前账号已授权且可路由跳转的第一个菜单编码。 */
export const resolveGrantedWorkbenchMenuCode = (
  target: WorkbenchMenuTarget,
  grantedCodes: ReadonlySet<string>,
  hasMenu: (code: string) => boolean,
  hasPermission: (code: string) => boolean = () => false,
): string | null => {
  for (const code of target.menus) {
    if (grantedCodes.has(code) && hasMenu(code) && (!target.permissions || target.permissions(code).some(hasPermission))) {
      return code
    }
  }
  return null
}

/** 仅在非私有化、项目运行态（非独立应用壳）且存在有效项目编码时开放「使用情况」。 */
export const shouldShowWorkbenchUsage = (context: {
  isPrivate: boolean
  isProjectRuntime: boolean
  isApplicationRuntime: boolean
  projectCode: string
}): boolean => (
  !context.isPrivate
  && context.isProjectRuntime
  && !context.isApplicationRuntime
  && context.projectCode.trim().length > 0
)

export const getAccessibleSetupSteps = (
  isPrivate: boolean,
  canOpen: (target: WorkbenchMenuTarget) => boolean,
): WorkbenchSetupStepDefinition[] => WORKBENCH_SETUP_STEPS.flatMap(step => {
  const actions = step.actions
    .map(action => isPrivate && action.target === WORKBENCH_TARGETS.addVideoSaas
      ? { ...action, target: WORKBENCH_TARGETS.addVideoPrivate } : action)
    .filter(action => canOpen(action.target))

  if (step.key === 'vision' && !canOpen(WORKBENCH_TARGETS.addVisualScene)) return []

  if (step.key === 'alarm') {
    if (!canOpen(WORKBENCH_TARGETS.alarmConfig)) return []
    const hasSpecificAlarmAction = actions.some(
      action => action.target === WORKBENCH_TARGETS.addDeviceAlarm || action.target === WORKBENCH_TARGETS.addVisualAlarm,
    )
    if (!hasSpecificAlarmAction) {
      return [{
        ...step,
        actions: [
          { labelKey: 'projectWorkbench.setup.steps.alarm.actionConfig', target: WORKBENCH_TARGETS.alarmConfig },
          ...actions,
        ],
      }]
    }
  }

  if (!actions.length) return []
  return [{ ...step, actions }]
})

/**
 * 统一计算工作台各区块与引导来源的准入边界，供查询、展示、跳转共用。
 * 顺序：运行环境 -> 模块/服务可用性 -> 服务端授权菜单（isAdmin 不替代授权）。
 */
export const resolveWorkbenchAccess = (context: WorkbenchAccessContext): WorkbenchAccess => {
  const { grantedCodes, menuReady } = context
  const granted = (target: WorkbenchMenuTarget) => menuReady && Boolean(
    resolveGrantedWorkbenchMenuCode(target, grantedCodes, context.hasMenu ?? (() => true), context.hasPermission),
  )

  const canViewDeviceAlarm = granted(WORKBENCH_TARGETS.deviceAlarm)
  const canViewVisualAlarm = granted(WORKBENCH_TARGETS.visualAlarm)
  const canViewAlarms = canViewDeviceAlarm || canViewVisualAlarm
  const canConfigAlarm = granted(WORKBENCH_TARGETS.alarmConfig)
  const canCreateSpace = granted(WORKBENCH_TARGETS.createSpace)
  const canAddDevice = granted(WORKBENCH_TARGETS.addDevice)
  const canAddAlgorithm = granted(WORKBENCH_TARGETS.algorithmCenter) && context.hasPermission('algorithm-center:add-algorithm')
  const canAddVisualScene = granted(WORKBENCH_TARGETS.addVisualScene)
  const canViewSpaces = granted(WORKBENCH_TARGETS.space)
  const canViewDevices = granted(WORKBENCH_TARGETS.devices)
  const canViewProducts = granted(WORKBENCH_TARGETS.products)
  const canViewVideo = granted(WORKBENCH_TARGETS.video)
  const canViewVisualScene = granted(WORKBENCH_TARGETS.visualScene)
  const canViewUsers = granted(WORKBENCH_TARGETS.users)
  const canViewDepartments = granted(WORKBENCH_TARGETS.departments)
  const canViewRoles = granted(WORKBENCH_TARGETS.roles)
  const canViewNotifyChannels = granted(WORKBENCH_TARGETS.notifyChannels)
  const canViewKnowledge = granted(WORKBENCH_TARGETS.knowledgeBase)
  const canViewInspection = granted(WORKBENCH_TARGETS.inspectionPlan)
  const canViewUsage = menuReady
    && shouldShowWorkbenchUsage(context)
    && granted(WORKBENCH_TARGETS.usage)
  const canViewSubscribedApps = menuReady
    && context.isProjectRuntime
    && !context.isApplicationRuntime

  const canViewTemplateCatalog = context.hasMarketplaceService && (canAddDevice || canAddAlgorithm)
  const canViewTemplateMore = WORKBENCH_TEMPLATE_EXTRA_LINKS.some(link => granted(link.target))
  const canViewTemplateStart = canViewTemplateCatalog || canViewTemplateMore
  const setupSteps = getAccessibleSetupSteps(context.isPrivate, granted)

  return {
    canViewAlarms,
    canViewDeviceAlarm,
    canViewVisualAlarm,
    canConfigAlarm,
    canAddDevice,
    canAddAlgorithm,
    canCreateSpace,
    canAddVisualScene,
    canViewSpaces,
    canViewDevices,
    canViewProducts,
    canViewVideo,
    canViewVisualScene,
    canViewUsers,
    canViewDepartments,
    canViewRoles,
    canViewNotifyChannels,
    canViewKnowledge,
    canViewInspection,
    canViewActivity: canViewAlarms,
    canViewUsage,
    canViewSubscribedApps,
    canViewTemplateCatalog,
    canViewTemplateStart,
    setupSteps,
    canViewSetup: setupSteps.length > 0,
    canViewNotices: menuReady,
    canViewQuickLinks: menuReady,
    hasMarketplaceService: context.hasMarketplaceService,
  }
}

export interface TemplateStartPlacementInput {
  available: boolean
  hiddenByUser: boolean
}

/**
 * 模板中心单区块显隐与位置判定：
 * - 对齐原型，只要具备可用内容且未被用户隐藏，默认在主栏顶部展开（支持用户一键收起或隐藏）。
 */
export const resolveTemplateStartPlacement = (
  input: TemplateStartPlacementInput,
): WorkbenchTemplateStartPlacement => {
  if (!input.available || input.hiddenByUser) return 'hidden'
  return 'top-expanded'
}
