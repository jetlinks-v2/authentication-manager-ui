import { cloneDeep } from 'lodash-es'
import type { MenuButton, MenuDefinition, MenuPermission } from '@authentication-manager-ui/api/system/menu'
import { messageSubscribe, USER_CENTER_MENU_CODE } from '@jetlinks-web-core/utils/consts'

export const MENU_OWNERS = ['iot', 'app'] as const
export type MenuOwner = typeof MENU_OWNERS[number]
export const APP_MENU_FILTER_ALL = '__all__'
export const APP_MENU_FILTER_UNGROUPED = '__ungrouped__'
export interface MenuRecord extends MenuDefinition { id: string }
export interface MenuNode extends MenuRecord { key: string; owner: MenuOwner; children?: MenuNode[] }
export type MenuDrafts = Record<MenuOwner, MenuNode[]>
export type MenuPayloads = Record<MenuOwner, MenuRecord[]>
export interface AppMenuGroupSummary {
  key: string
  appId?: string
  count: number
}
export const isMenuOwner = (owner: string): owner is MenuOwner => owner === 'iot' || owner === 'app'
const normalizeOwner = (owner?: string | null) => owner || 'iot'
export const normalizeMenuAppId = (appId?: string | null): string | undefined => {
  if (typeof appId !== 'string') return undefined
  const trimmed = appId.trim()
  return trimmed || undefined
}

const isRecord = (value: unknown): value is Record<string, unknown> => (
  Boolean(value) && typeof value === 'object' && !Array.isArray(value)
)

/** 读取菜单结构性业务应用归属标识（options.meta.businessAppCode / meta.businessAppCode）。 */
export const normalizeMenuBusinessAppCode = (menu?: {
  options?: Record<string, unknown> | null
  meta?: Record<string, unknown> | null
} | null): string | undefined => {
  if (!menu) return undefined
  const optionsMeta = isRecord(menu.options?.meta) ? menu.options.meta : undefined
  const directMeta = isRecord(menu.meta) ? menu.meta : undefined
  const raw = optionsMeta?.businessAppCode ?? directMeta?.businessAppCode
  return typeof raw === 'string' && raw.trim() ? raw.trim() : undefined
}

/** 解析菜单所属的分组标识：owner='app' 兼容 appId 与 businessAppCode，owner='iot' 识别 businessAppCode。 */
export const resolveEffectiveMenuGroup = (
  menu: Pick<MenuDefinition, 'owner' | 'appId' | 'options'> & { meta?: Record<string, unknown> | null },
  inheritedGroup?: string,
): string | undefined => {
  const owner = normalizeOwner(menu.owner)
  if (owner === 'app') {
    return normalizeMenuAppId(menu.appId) ?? normalizeMenuBusinessAppCode(menu) ?? inheritedGroup
  }
  return normalizeMenuBusinessAppCode(menu) ?? inheritedGroup
}

const mergeMenuOptionsWithBusinessApp = (
  local: MenuDefinition | undefined,
  current: MenuDefinition,
  showOverride?: boolean,
): Record<string, unknown> => {
  const localBusinessAppCode = normalizeMenuBusinessAppCode(local)
  const currentBusinessAppCode = normalizeMenuBusinessAppCode(current)
  const effectiveBusinessAppCode = localBusinessAppCode ?? currentBusinessAppCode
  const localMeta = isRecord(local?.options?.meta) ? local.options.meta : undefined
  const currentMeta = isRecord(current.options?.meta) ? current.options.meta : undefined
  const mergedMeta: Record<string, unknown> = {
    ...(localMeta || {}),
    ...(currentMeta || {}),
    ...(effectiveBusinessAppCode ? { businessAppCode: effectiveBusinessAppCode } : {}),
  }
  const nextOptions: Record<string, unknown> = {
    ...(local?.options || {}),
    ...(current.options || {}),
    ...(showOverride !== undefined ? { show: showOverride } : {}),
  }
  if (Object.keys(mergedMeta).length > 0) {
    nextOptions.meta = mergedMeta
  }
  return nextOptions
}

/** 只补齐缺失的 ID、父级与 owner，不根据父节点覆盖子节点归属。 */
export const flattenMenus = (menus: MenuDefinition[], parentId: string | null = null): MenuRecord[] =>
  menus.flatMap(menu => {
    const { children, key: _key, ...item } = cloneDeep(menu)
    const id = item.id || item.code
    return [{ ...item, id, parentId: item.parentId === undefined ? parentId : item.parentId,
      owner: normalizeOwner(item.owner) }, ...flattenMenus(children || [], id)]
  })

/** 保持配置页已有的 showPage 全部满足规则，未开放的新菜单不作为候选。 */
export const filterMenuDefinitions = (menus: MenuDefinition[], permissions: Set<string>): MenuDefinition[] =>
  menus.flatMap(menu => {
    const children = filterMenuDefinitions(menu.children || [], permissions)
    const allowed = !!menu.showPage?.length && menu.showPage.every(permission => permissions.has(permission))
    return allowed || children.length ? [{ ...cloneDeep(menu), children }] : []
  })

/** 按 ID 重建同 owner 的展示树，跨 owner 节点提升展示但保留真实 parentId。 */
const buildTrees = (menus: MenuRecord[]): MenuDrafts => {
  const drafts: MenuDrafts = { iot: [], app: [] }
  const nodes = new Map<string, MenuNode>()
  for (const menu of menus) {
    const owner = normalizeOwner(menu.owner)
    if (isMenuOwner(owner)) nodes.set(menu.id, { ...cloneDeep(menu), key: menu.id, owner, children: [] })
  }
  for (const node of nodes.values()) {
    const parent = node.parentId ? nodes.get(node.parentId) : undefined
    if (parent && parent.owner === node.owner) parent.children!.push(node)
    else drafts[node.owner].push(node)
  }
  const sort = (tree: MenuNode[]) => {
    tree.sort((left, right) => (left.sortIndex || 0) - (right.sortIndex || 0))
    tree.forEach(node => sort(node.children || []))
  }
  MENU_OWNERS.forEach(owner => sort(drafts[owner]))
  return drafts
}

/** 本地配置决定归属，服务端决定已有菜单的显示、层级和排序。 */
export const createMenuDrafts = (base: MenuDefinition[], saved: MenuDefinition[], definitions = base) => {
  const configured = new Map(flattenMenus(definitions).map(menu => [menu.id, menu]))
  const merged = new Map<string, MenuRecord>()
  for (const menu of flattenMenus(base)) {
    merged.set(menu.id, { ...menu, options: { ...menu.options, show: false } })
  }
  for (const menu of flattenMenus(saved)) {
    const local = configured.get(menu.id)
    const effectiveOwner = normalizeOwner(local?.owner ?? menu.owner)
    const localBusinessAppCode = normalizeMenuBusinessAppCode(local)
    // 本地定义已迁入 owner='iot' 且通过 businessAppCode 归属时，清理历史残留的顶层 appId，防止被误判为第三方 iframe。
    const isMigratedBusinessApp = Boolean(
      local && effectiveOwner === 'iot' && localBusinessAppCode && !normalizeMenuAppId(local.appId),
    )
    const resolvedAppId = isMigratedBusinessApp
      ? undefined
      : (normalizeMenuAppId(local?.appId) ?? normalizeMenuAppId(menu.appId))
    const nextRecord: MenuRecord = {
      ...local,
      ...menu,
      owner: effectiveOwner,
      options: mergeMenuOptionsWithBusinessApp(local, menu, menu.options?.show !== false),
    }
    if (resolvedAppId !== undefined) {
      nextRecord.appId = resolvedAppId
    } else {
      delete nextRecord.appId
    }
    merged.set(menu.id, nextRecord)
  }
  const hiddenCodes = new Set([USER_CENTER_MENU_CODE, messageSubscribe])
  const isHidden = (menu: MenuRecord): boolean => {
    const visited = new Set<string>()
    let current: MenuRecord | undefined = menu
    while (current && !visited.has(current.id)) {
      if (hiddenCodes.has(current.code)) return true
      visited.add(current.id)
      current = current.parentId ? merged.get(current.parentId) : undefined
    }
    return false
  }
  const supported = [...merged.values()].filter(menu => isMenuOwner(normalizeOwner(menu.owner)))
  return { drafts: buildTrees(supported.filter(menu => !isHidden(menu))),
    preserved: supported.filter(isHidden) }
}

/** 全量保存必须包含未勾选项及隐藏系统菜单；平铺后每份载荷只含一个 owner。 */
export const buildMenuPayloads = (drafts: MenuDrafts, preserved: MenuRecord[]): MenuPayloads => {
  const payloads: MenuPayloads = { iot: [], app: [] }
  const records = [...flattenMenus(drafts.iot), ...flattenMenus(drafts.app), ...cloneDeep(preserved)]
  for (const { removeOnSync: _removeOnSync, ...menu } of records) {
    const owner = normalizeOwner(menu.owner)
    if (isMenuOwner(owner)) payloads[owner].push({ ...menu, owner })
  }
  return payloads
}

const mergePermissions = (current: MenuPermission[] = [], configured: MenuPermission[] = []) => {
  const merged = new Map(current.map(permission => [permission.permission, cloneDeep(permission)]))
  for (const permission of configured) {
    const existing = merged.get(permission.permission)
    merged.set(permission.permission, { ...permission, ...existing,
      actions: [...new Set([...(existing?.actions || []), ...(permission.actions || [])])] })
  }
  return [...merged.values()]
}

/** 补充模块定义并移除该节点显式声明的旧项，保留已有的显示、排序和层级设置。 */
export const synchronizeMenuDefinitions = (drafts: MenuDrafts, base: MenuDefinition[]): MenuDrafts => {
  const definitions = new Map(flattenMenus(base).map(menu => [menu.id, menu]))
  const sync = (tree: MenuNode[]): MenuNode[] => tree.map(menu => {
    const local = definitions.get(menu.id)
    const removedPermissions = new Set(local?.removeOnSync?.permissions)
    const removedAssets = new Set(local?.removeOnSync?.assetTypes)
    const buttons = new Map<string, MenuButton>((menu.buttons || []).map(button => [button.id, cloneDeep(button)]))
    for (const button of local?.buttons || []) {
      const existing = buttons.get(button.id)
      buttons.set(button.id, { ...button, ...existing,
        permissions: mergePermissions(existing?.permissions, button.permissions) })
    }
    const localBusinessAppCode = normalizeMenuBusinessAppCode(local)
    const isMigratedBusinessApp = Boolean(
      local && normalizeOwner(local.owner ?? menu.owner) === 'iot' && localBusinessAppCode && !normalizeMenuAppId(local.appId),
    )
    const syncedAppId = isMigratedBusinessApp
      ? undefined
      : (normalizeMenuAppId(local?.appId) ?? normalizeMenuAppId(menu.appId))
    const nextNode: MenuNode = {
      ...cloneDeep(menu),
      buttons: [...buttons.values()],
      options: mergeMenuOptionsWithBusinessApp(local, menu),
      permissions: mergePermissions(menu.permissions, local?.permissions).filter(({ permission }) => !removedPermissions.has(permission)),
      assetTypes: [...new Set([...(menu.assetTypes || []), ...(local?.assetTypes || [])])].filter(type => !removedAssets.has(type)),
      ...(menu.assetType && removedAssets.has(menu.assetType) && { assetType: null }),
      children: sync(menu.children || []),
    }
    if (syncedAppId !== undefined) {
      nextNode.appId = syncedAppId
    } else {
      delete nextNode.appId
    }
    return nextNode
  })
  return { iot: sync(drafts.iot), app: sync(drafts.app) }
}

/** 统计菜单树中按业务应用标识（businessAppCode / appId）分布的分组与节点数，保留已知模块排序权重。 */
export const collectAppMenuGroups = (
  tree: MenuNode[],
  orderedAppIds: string[] = [],
): AppMenuGroupSummary[] => {
  const counts = new Map<string, number>()
  const visit = (nodes: MenuNode[], inheritedAppId?: string) => {
    for (const node of nodes) {
      const effectiveAppId = resolveEffectiveMenuGroup(node, inheritedAppId)
      const key = effectiveAppId ?? APP_MENU_FILTER_UNGROUPED
      counts.set(key, (counts.get(key) ?? 0) + 1)
      if (node.children?.length) visit(node.children, effectiveAppId)
    }
  }
  visit(tree)

  const orderIndex = new Map(orderedAppIds.map((id, index) => [id, index]))
  const appIds = [...counts.keys()]
    .filter(key => key !== APP_MENU_FILTER_UNGROUPED)
    .sort((left, right) => {
      const leftOrder = orderIndex.get(left) ?? Number.MAX_SAFE_INTEGER
      const rightOrder = orderIndex.get(right) ?? Number.MAX_SAFE_INTEGER
      return leftOrder !== rightOrder ? leftOrder - rightOrder : left.localeCompare(right)
    })

  const groups: AppMenuGroupSummary[] = appIds.map(appId => ({
    key: appId,
    appId,
    count: counts.get(appId) ?? 0,
  }))

  const ungroupedCount = counts.get(APP_MENU_FILTER_UNGROUPED) ?? 0
  if (ungroupedCount > 0) {
    groups.push({ key: APP_MENU_FILTER_UNGROUPED, count: ungroupedCount })
  }

  return groups
}

/** 按指定业务应用标识过滤展示树，仅用于渲染视图，不改变完整草稿中的其他模块节点。 */
export const filterMenuTreeByAppId = (
  tree: MenuNode[],
  filterKey: string,
): MenuNode[] => {
  if (!filterKey || filterKey === APP_MENU_FILTER_ALL) return tree

  const matches = (effectiveAppId?: string) => (
    filterKey === APP_MENU_FILTER_UNGROUPED
      ? !effectiveAppId
      : effectiveAppId === filterKey
  )

  const visit = (nodes: MenuNode[], inheritedAppId?: string): MenuNode[] => nodes.flatMap(node => {
    const effectiveAppId = resolveEffectiveMenuGroup(node, inheritedAppId)
    const children = visit(node.children || [], effectiveAppId)
    if (matches(effectiveAppId) || children.length) {
      return [{ ...node, children }]
    }
    return []
  })

  return visit(tree)
}
