import type {
  MenuAssetPermissionSnapshot,
  MenuPermissionGroupDefinition,
  MenuPermissionNode,
} from '@jetlinks-web-core/hooks'
import { normalizeGrantedMenus } from '../../../../application-center/Template/Save/menu-config.shared'

export const GLOBAL_MENU_OWNER = 'iot'
export const MODULE_APP_MENU_OWNER = 'app'
export const MODULE_APP_GROUP_PREFIX = 'app:'

export const toModuleAppGroupKey = (appId: string) => `${MODULE_APP_GROUP_PREFIX}${appId}`

export const parseModuleAppGroupKey = (groupKey: string): string | undefined => (
  groupKey.startsWith(MODULE_APP_GROUP_PREFIX)
    ? groupKey.slice(MODULE_APP_GROUP_PREFIX.length) || undefined
    : undefined
)

const normalizeAppId = (value: unknown): string => (
  typeof value === 'string' ? value.trim() : ''
)

const flattenMenus = (menus: MenuPermissionNode[]): MenuPermissionNode[] =>
  menus.flatMap(menu => [menu, ...flattenMenus(menu.children || [])])

interface FlattenedCandidate {
  menu: MenuPermissionNode
  effectiveAppId: string
}

/** 展平候选菜单树；对于 owner='app' 子树沿祖先继承有效 appId，便于前后端兼容。 */
const flattenCandidatesWithAppId = (
  menus: MenuPermissionNode[],
  inheritedAppId = '',
): FlattenedCandidate[] => menus.flatMap(menu => {
  const effectiveAppId = menu.owner === MODULE_APP_MENU_OWNER
    ? (normalizeAppId(menu.appId) || inheritedAppId)
    : ''
  return [
    { menu, effectiveAppId },
    ...flattenCandidatesWithAppId(menu.children || [], effectiveAppId),
  ]
})

export interface BuildGlobalRoleMenuGroupsOptions {
  /** 已知已装配行业模块的 appId 排序顺序（按 sortIndex 排好）。 */
  orderedAppIds?: string[]
  /** 按 appId 解析展示名称；未提供时回退 appId。 */
  resolveAppLabel?: (appId: string) => string
  /** 项目平台分组展示名称；未提供时回退 'iot'。 */
  iotLabel?: string
}

/**
 * 角色的 granted 只用于回显；可编辑范围包含：
 * 1. 项目基础菜单（owner === 'iot'）与当前用户授权的交集；
 * 2. 本项目实际存在候选且当前用户有权授权的固定 appId 行业模块菜单（owner === 'app' 且 appId 非空）。
 * 未带 appId 的历史应用菜单保持只读并在保存时原样保留，不误改。
 */
export function buildGlobalRoleMenuGroups(
  candidates: MenuPermissionNode[],
  userMenus: MenuPermissionNode[],
  options: BuildGlobalRoleMenuGroupsOptions = {},
): MenuPermissionGroupDefinition[] {
  const userMap = new Map(flattenMenus(normalizeGrantedMenus(userMenus)).map(menu => [menu.id, menu]))
  const iotGroup: MenuPermissionGroupDefinition = {
    key: GLOBAL_MENU_OWNER,
    label: options.iotLabel || GLOBAL_MENU_OWNER,
    visibleOwner: GLOBAL_MENU_OWNER,
    menus: [],
  }
  const appGroupMenus = new Map<string, MenuPermissionGroupDefinition['menus']>()

  for (const { menu, effectiveAppId } of flattenCandidatesWithAppId(candidates)) {
    const userMenu = userMap.get(menu.id)
    if (!userMenu?.granted || userMenu.owner !== menu.owner) continue

    const userButtons = new Set((userMenu.buttons || []).filter(button => button.granted).map(button => button.id))
    const buttonIds = (menu.buttons || menu.actions || [])
      .filter(button => userButtons.has(button.id))
      .map(button => button.id)

    if (menu.owner === GLOBAL_MENU_OWNER) {
      iotGroup.menus.push({ id: menu.id, buttonIds })
      continue
    }

    if (menu.owner === MODULE_APP_MENU_OWNER && effectiveAppId) {
      const userAppId = normalizeAppId(userMenu.appId)
      if (userAppId && userAppId !== effectiveAppId) continue
      const bucket = appGroupMenus.get(effectiveAppId) ?? []
      bucket.push({ id: menu.id, buttonIds })
      appGroupMenus.set(effectiveAppId, bucket)
    }
  }

  const orderedIndex = new Map((options.orderedAppIds || []).map((id, index) => [id, index]))
  const sortedAppIds = [...appGroupMenus.keys()].sort((left, right) => {
    const leftOrder = orderedIndex.get(left) ?? Number.MAX_SAFE_INTEGER
    const rightOrder = orderedIndex.get(right) ?? Number.MAX_SAFE_INTEGER
    if (leftOrder !== rightOrder) return leftOrder - rightOrder
    return left.localeCompare(right)
  })

  const appGroups: MenuPermissionGroupDefinition[] = sortedAppIds.map(appId => ({
    key: toModuleAppGroupKey(appId),
    label: options.resolveAppLabel?.(appId) || appId,
    visibleOwner: MODULE_APP_MENU_OWNER,
    menus: appGroupMenus.get(appId)!,
  }))

  return [iotGroup, ...appGroups]
}

/**
 * 编辑器按子节点推导父节点授权；编辑树只连接同归属桶（iot / app:<appId> / app:）的最近祖先，
 * 避免不同行业模块或历史无 appId 节点互相连带修改授权。
 */
export function buildOwnerEditTree(menus: MenuPermissionNode[]): MenuPermissionNode[] {
  const roots: MenuPermissionNode[] = []
  const ancestors = new Map<string, { id: string; children: MenuPermissionNode[] }>()
  const visit = (source: MenuPermissionNode, inheritedAppId = '') => {
    const effectiveAppId = source.owner === MODULE_APP_MENU_OWNER
      ? (normalizeAppId(source.appId) || inheritedAppId)
      : ''
    const bucketKey = source.owner === MODULE_APP_MENU_OWNER
      ? `${MODULE_APP_MENU_OWNER}:${effectiveAppId}`
      : String(source.owner ?? '')
    const parent = ancestors.get(bucketKey)
    const children: MenuPermissionNode[] = []
    const node = { ...source, parentId: parent?.id, children }
    const siblings = parent?.children ?? roots
    siblings.push(node)
    ancestors.set(bucketKey, node)
    source.children?.forEach(child => visit(child, effectiveAppId))
    if (parent) ancestors.set(bucketKey, parent)
    else ancestors.delete(bucketKey)
  }
  menus.forEach(menu => visit(menu))
  return roots
}

/** 统计某个分组内可编辑菜单叶子节点的「已选/总数」，供顶部分段器展示。 */
export function countRoleMenuGroupSelection(menus: MenuPermissionNode[]): { selected: number; total: number } {
  let selected = 0
  let total = 0
  const visit = (items: MenuPermissionNode[]) => {
    for (const item of items) {
      if (item.children?.length) {
        visit(item.children)
      } else {
        total += 1
        if (item.granted || item._granted) selected += 1
      }
    }
  }
  visit(menus)
  return { selected, total }
}

/** 保存前复核全部可编辑分组（iot + 已订阅 appId）的菜单与按钮范围，返回顺序不影响草稿。 */
export function globalRoleMenuScopeFingerprint(groups: MenuPermissionGroupDefinition[]): string {
  const normalized = groups
    .map(group => [
      group.key,
      group.menus
        .map(({ id, buttonIds }) => [id, [...buttonIds].sort()] as const)
        .sort(([a], [b]) => a.localeCompare(b)),
    ] as const)
    .sort(([a], [b]) => a.localeCompare(b))
  return JSON.stringify(normalized)
}

/** 将同一份编辑快照还原到详情原树；保留混合 owner 的父子关系，显式提交未授权的菜单及按钮。 */
export function buildRoleGrantSnapshot(
  sourceMenus: MenuPermissionNode[], draftMenus: MenuPermissionNode[], snapshot: MenuAssetPermissionSnapshot,
): MenuAssetPermissionSnapshot {
  const drafts = new Map(draftMenus.map(menu => [menu.id, menu]))
  const granted = new Map(snapshot.menus.map(menu => [menu.id, menu]))
  const visit = (menus: MenuPermissionNode[], parentId?: string): MenuPermissionNode[] => menus.map(source => {
    const draft = drafts.get(source.id) ?? source
    const menu: MenuPermissionNode = { ...source, granted: !!draft.granted,
      ...(!source.parentId && parentId ? { parentId } : {}),
      buttons: (draft.buttons || draft.actions || []).map(button => ({ ...button, granted: !!button.granted })),
      assetAccesses: granted.get(source.id)?.assetAccesses || [],
      children: source.children?.length ? visit(source.children, source.id) : null }
    delete menu.actions
    delete menu._granted
    delete menu.indeterminate
    delete menu.dataAccesses
    delete menu.selectAccesses
    delete menu.selectAccessesByAssetType
    return menu
  })
  return { ...snapshot, menus: visit(sourceMenus) }
}
