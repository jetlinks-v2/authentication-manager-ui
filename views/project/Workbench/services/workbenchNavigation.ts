import router from '@jetlinks-web-core/router'
import { useAuthStore } from '@jetlinks-web-core/store/auth'
import { useMenuStore } from '@jetlinks-web-core/store/menu'
import { WORKBENCH_TARGETS } from '../constants'
import { hasGrantedWorkbenchTarget, resolveGrantedWorkbenchMenuCode } from './workbenchAccess'
import type { WorkbenchAlarmItem, WorkbenchMenuTarget } from '../types'

interface GrantedMenuNode {
  code?: string
  children?: GrantedMenuNode[]
}

/** 收集当前账号服务端已授权的全部菜单编码。 */
export const collectGrantedMenuCodes = (): ReadonlySet<string> => {
  const menuStore = useMenuStore()
  const codes = new Set<string>()
  const walk = (nodes: readonly GrantedMenuNode[]) => {
    for (const node of nodes) {
      if (node.code) codes.add(node.code)
      if (Array.isArray(node.children) && node.children.length) {
        walk(node.children)
      }
    }
  }
  if (menuStore.initialized && !menuStore.loading) {
    walk(menuStore.menuResultCache as GrantedMenuNode[])
  }
  return codes
}

/** 查找目标配置中当前账号严格已授权且可路由访问的第一个菜单编码（不回退未授权菜单）。 */
export const resolveAccessibleMenuCode = (
  target: WorkbenchMenuTarget,
  grantedCodes?: ReadonlySet<string>,
): string | null => {
  const menuStore = useMenuStore()
  const codes = grantedCodes ?? collectGrantedMenuCodes()
  return resolveGrantedWorkbenchMenuCode(
    target, codes, code => Boolean(menuStore.getMenu(code)), useAuthStore().hasPermission,
  )
}

/** 判断目标页面在当前账号下是否可跳转。 */
export const canNavigateWorkbenchTarget = (
  target: WorkbenchMenuTarget,
  grantedCodes?: ReadonlySet<string>,
): boolean => {
  if (resolveAccessibleMenuCode(target, grantedCodes)) return true
  return Boolean(target.allowCoreRoute && target.fallbackPath)
}

/** 按严格授权菜单编码跳转到目标页面，仅登录基础核心路由允许 fallbackPath。 */
export const navigateWorkbenchTarget = (
  target: WorkbenchMenuTarget,
  extraQuery?: Record<string, string>,
  extraParams?: Record<string, unknown>,
  grantedCodes?: ReadonlySet<string>,
): boolean => {
  const menuStore = useMenuStore()
  const menuCode = resolveAccessibleMenuCode(target, grantedCodes)
  const mergedQuery = {
    ...(target.query || {}),
    ...(extraQuery || {}),
  }
  const mergedParams = {
    ...(target.params || {}),
    ...(extraParams || {}),
  }
  const hasQuery = Object.keys(mergedQuery).length > 0
  const hasParams = Object.keys(mergedParams).length > 0

  if (menuCode) {
    menuStore.jumpPage(menuCode, {
      ...(hasQuery ? { query: mergedQuery } : {}),
      ...(hasParams ? { params: mergedParams } : {}),
    })
    return true
  }

  if (target.allowCoreRoute && target.fallbackPath) {
    void router.push({
      path: target.fallbackPath,
      ...(hasQuery ? { query: mergedQuery } : {}),
    })
    return true
  }

  return false
}

/** 根据当前待处理告警或已配置告警来源解析默认告警列表入口（全为视觉则优先视觉告警，否则优先物联告警）。 */
export const resolveWorkbenchAlarmListTarget = (
  items: readonly WorkbenchAlarmItem[],
  preferVisualWhenEmpty = false,
): WorkbenchMenuTarget => {
  const preferVisual = items.length > 0
    ? items.every(item => item.isVisual)
    : preferVisualWhenEmpty
  return preferVisual
    ? { menus: [...WORKBENCH_TARGETS.visualAlarm.menus, ...WORKBENCH_TARGETS.deviceAlarm.menus] }
    : { menus: [...WORKBENCH_TARGETS.deviceAlarm.menus, ...WORKBENCH_TARGETS.visualAlarm.menus] }
}

/** 按告警来源（alarmConfigSource / targetType / isVisual）分流物联与视觉告警页，并传递 recordId。 */
export const navigateWorkbenchAlarm = (
  item: WorkbenchAlarmItem,
  grantedCodes?: ReadonlySet<string>,
): boolean => {
  const codes = grantedCodes ?? collectGrantedMenuCodes()
  const target: WorkbenchMenuTarget = item.isVisual
    ? { menus: [...WORKBENCH_TARGETS.visualAlarm.menus, ...WORKBENCH_TARGETS.deviceAlarm.menus] }
    : { menus: [...WORKBENCH_TARGETS.deviceAlarm.menus, ...WORKBENCH_TARGETS.visualAlarm.menus] }

  const query = item.id ? { recordId: item.id } : undefined
  return navigateWorkbenchTarget(target, query, undefined, codes)
}

/** 跳转到空间页：优先 space/Situation 传 spaceId 进场景视图，仅管理页时传 space。 */
export const navigateWorkbenchSpace = (
  spaceId?: string,
  grantedCodes?: ReadonlySet<string>,
): boolean => {
  const codes = grantedCodes ?? collectGrantedMenuCodes()
  const trimmedId = spaceId?.trim()

  if (resolveAccessibleMenuCode(WORKBENCH_TARGETS.spaceSituation, codes)) {
    return navigateWorkbenchTarget(
      WORKBENCH_TARGETS.spaceSituation,
      trimmedId ? { spaceId: trimmedId } : undefined,
      undefined,
      codes,
    )
  }

  if (resolveAccessibleMenuCode(WORKBENCH_TARGETS.spaceManagement, codes)) {
    return navigateWorkbenchTarget(
      WORKBENCH_TARGETS.spaceManagement,
      trimmedId ? { space: trimmedId } : undefined,
      undefined,
      codes,
    )
  }

  return false
}

/** 跳转到设备或边缘节点详情页；仅跳转到对应的已授权路由。 */
export const navigateWorkbenchDeviceDetail = (
  deviceId: string,
  isEdgeGateway: boolean,
  grantedCodes?: ReadonlySet<string>,
): boolean => {
  const menuStore = useMenuStore()
  const codes = grantedCodes ?? collectGrantedMenuCodes()
  if (isEdgeGateway) {
    if (!codes.has('iot-user-edge-node-list') || !menuStore.getMenu('iot-user-edge-node-list/GatewayDetail')) return false
    menuStore.jumpPage('iot-user-edge-node-list/GatewayDetail', { params: { gatewayId: deviceId } })
    return true
  }
  if (!hasGrantedWorkbenchTarget(WORKBENCH_TARGETS.devices, codes)) return false

  if (menuStore.getMenu('device/Instance/Detail')) {
    menuStore.jumpPage('device/Instance/Detail', { params: { id: deviceId } })
    return true
  }

  return navigateWorkbenchTarget(WORKBENCH_TARGETS.devices, undefined, undefined, codes)
}
