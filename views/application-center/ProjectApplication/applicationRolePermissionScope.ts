import { cloneDeep } from 'lodash-es'
import { getFixedNotificationMenus, getMenuPermissionAssetTypes, isFixedNotificationAsset } from '@jetlinks-web-core/hooks'
import type { AssetAccessPolicy, GrantableAssetType, MenuAssetPermissionSnapshot, MenuPermissionNode } from '@jetlinks-web-core/hooks'
import {
  filterApplicationMenuInterfacePermissions,
  normalizeCandidateMenus,
  normalizeGrantedMenus,
} from '../Template/Save/menu-config.shared'

export type ApplicationRolePermissionMode = 'detail' | 'with-assets'

interface MenuSources {
  isExternal: boolean
  currentUserMenus: MenuPermissionNode[]
  applicationMenus: MenuPermissionNode[]
  templateMenus?: MenuPermissionNode[]
}

/** 内置应用只查询应用菜单；保留外部应用的跨 owner 查询约定。 */
export const buildApplicationRoleMenuQuery = (isExternal: boolean) => isExternal
  ? { paging: false }
  : { paging: false, terms: [{ column: 'owner', value: 'app' }] }

/** 兼容模板的扁平 parentId 与用户菜单的嵌套 children，不修改接口响应。 */
const flattenMenus = (menus: MenuPermissionNode[], parentId?: string): MenuPermissionNode[] =>
  menus.flatMap(menu => [
    { ...menu, parentId: menu.parentId || parentId, children: null },
    ...flattenMenus(menu.children || [], menu.id),
  ])

/** 仅保留已绑定节点的撤销标识；授权详情中的其他候选不能作为要替换的 owner。 */
export const previousRoleBindings = (menus: MenuPermissionNode[]) => flattenMenus(menus)
  .filter(menu => menu.granted === true)
  .map(({ id, owner }) => ({ id, owner }))

/** 只从最终交集策略生成菜单级兼容字段，避免使用菜单候选中的未授权范围。 */
const effectiveMenuAccesses = (menu: MenuPermissionNode, policies: AssetAccessPolicy[]) => {
  const assetTypes = new Set(getMenuPermissionAssetTypes(menu))
  return policies.filter(policy => assetTypes.has(policy.assetType))
    .flatMap(policy => policy.accesses.map(access => ({
      ...cloneDeep(access), assetType: policy.assetType, granted: true,
    })))
}

const normalizeMenus = (items: MenuPermissionNode[], external: boolean) => flattenMenus(normalizeGrantedMenus(
  external ? items : filterApplicationMenuInterfacePermissions(items),
))

/** 先求应用、模板与用户的菜单/按钮交集；可授权资产目录只查询其中能授权的节点。 */
export const getApplicationRoleMenuCandidates = (input: MenuSources): MenuPermissionNode[] => {
  const user = new Map(normalizeMenus(input.currentUserMenus, input.isExternal).map(menu => [menu.id, menu]))
  const application = new Map(flattenMenus(input.applicationMenus).map(menu => [menu.id, menu]))
  return normalizeMenus(input.templateMenus || [], input.isExternal).flatMap(menu => {
    const own = user.get(menu.id)
    const app = application.get(menu.id)
    if (!own || !app) return []
    const granted = !!own.granted && !!menu.granted
    const buttons = new Set((own.buttons || []).filter(button => button.granted).map(button => button.id))
    return [{ ...menu, granted,
      assetTypes: [...new Set([...getMenuPermissionAssetTypes(app), ...getMenuPermissionAssetTypes(menu)])],
      buttons: granted ? (menu.buttons || []).filter(button => button.granted && buttons.has(button.id)) : [],
    }]
  })
}

/** 范围包含关系使用服务端候选的 priority，不按文案或客户端顺序推断。 */
const assetScopePriorities = (menus: MenuPermissionNode[]) => {
  const priorities = new Map<string, Map<string, number>>()
  for (const menu of menus) {
    const types = getMenuPermissionAssetTypes(menu)
    for (const type of types) if (!priorities.has(type)) priorities.set(type, new Map())
    for (const access of menu.assetAccesses || []) {
      const type = access.assetType || (types.length === 1 ? types[0] : undefined)
      if (type && Number.isFinite(access.priority)) priorities.get(type)?.set(access.supportId, access.priority)
    }
  }
  return priorities
}

/**
 * 可下授目录按范围 priority 升序返回，菜单中的 priority 仅用于比较宽窄，不作为可授权凭据。
 * 普通资产保留可授的模板值或收窄到用户上限。通知资产还保留交集内更窄的部署候选。
 */
export const intersectRoleAssetPolicies = (
  menus: MenuPermissionNode[], template: AssetAccessPolicy[], catalog: GrantableAssetType[],
): AssetAccessPolicy[] => {
  const priorities = assetScopePriorities(menus)
  const policies = new Map(template.map(policy => [policy.assetType, policy]))
  return catalog.flatMap(({ assetType, accesses }) => {
    const ranks = priorities.get(assetType)
    const fixed = isFixedNotificationAsset(assetType)
    const policy = policies.get(assetType) ?? policies.get('*')
    const allowed = accesses.filter(access => !access.disabled)
    if (!ranks || !policy || !allowed.length || assetType === '*') return []
    const enabledIds = new Set(allowed.map(access => access.supportId))
    const last = allowed[allowed.length - 1].supportId
    const max = ranks.get(last)
    // 可直接下授的模板值排在首位。需要收窄时按服务端优先级从宽到窄，不能以 creator 等首个候选替代上限。
    const candidates = fixed ? [...allowed].reverse() : allowed.filter(access =>
      access.supportId === last || (max !== undefined && ranks.get(access.supportId) === max))
    const values = new Map<string, AssetAccessPolicy['accesses'][number]>()
    const options = (policy as AssetAccessPolicy & { options?: Record<string, unknown> }).options
    for (const access of policy.accesses) {
      if (enabledIds.has(access.supportId)) {
        values.set(access.supportId, access)
        if (!fixed) continue
      }
      // 未知扩展配置不能从某个 support 移植到另一个。
      if (Object.keys(access).some(key => key !== 'supportId')
        || Object.keys(policy).some(key => !['assetType', 'accesses', 'options'].includes(key))
        || Object.keys(options || {}).some(key => key !== 'scopeStrategy')) continue
      const limit = ranks.get(access.supportId)
      for (const { supportId } of candidates) {
        const rank = ranks.get(supportId)
        // 与后端下授校验一致，只有全部数据或严格更宽的范围才能覆盖不同 ID。
        if (access.supportId !== 'ignore' && !(limit !== undefined && rank !== undefined && rank < limit)) continue
        if (!values.has(supportId)) values.set(supportId, { supportId })
      }
    }
    return values.size ? [{ ...policy, assetType, accesses: [...values.values()] }] : []
  })
}

/** 部署首选项必须属于双方交集。未提供该项时沿用可授的模板范围，不能凭环境补造授权。 */
export const selectNotificationAccess = (policy: AssetAccessPolicy, preferred?: string) =>
  policy.accesses.find(access => access.supportId === preferred) ?? policy.accesses[0]

/** 只校验本次真正授权的菜单。撤销时无需提供通知范围，缺少依据时保留草稿并指出来源。 */
export const findMissingNotificationScope = (
  payload: MenuAssetPermissionSnapshot, template: AssetAccessPolicy[], catalog: GrantableAssetType[],
) => {
  const grantedTypes = new Set(payload.assetAccesses.filter(policy => policy.accesses.length).map(policy => policy.assetType))
  for (const menu of payload.menus) {
    if (!menu.granted) continue
    const type = getMenuPermissionAssetTypes(menu).find(id => isFixedNotificationAsset(id) && !grantedTypes.has(id))
    if (!type) continue
    const policy = template.find(item => item.assetType === type) ?? template.find(item => item.assetType === '*')
    const grantable = catalog.find(item => item.assetType === type)
    const target = { menu: menu.i18nName || menu.name || menu.id, type }
    if (!policy?.accesses.length) return { ...target, reason: 'missingTemplateScope' }
    if (!grantable?.accesses.some(item => !item.disabled)) return { ...target, reason: 'missingGrantableScope' }
    return { ...target, reason: 'unmatchedNotificationScope' }
  }
}

/** 旧策略只用于固定通知的历史提示。普通资产一律使用模板与当前赋权人的交集。 */
export const getFixedNotificationHistory = (menus: MenuPermissionNode[], policies: AssetAccessPolicy[]): AssetAccessPolicy[] => {
  if (policies.some(policy => policy.accesses.length)) {
    return policies.filter(policy => isFixedNotificationAsset(policy.assetType))
  }
  // 兼容尚未保存独立策略的角色，只读取旧菜单中明确勾选的通知范围。
  return getFixedNotificationMenus(menus).filter(menu => menu.granted).flatMap(menu => {
    const types = getMenuPermissionAssetTypes(menu)
    return (menu.assetAccesses || []).flatMap(access => {
      const assetType = access.assetType || (types.length === 1 ? types[0] : undefined)
      return access.granted === true && isFixedNotificationAsset(assetType) && access.supportId
        ? [{ assetType, accesses: [{ supportId: access.supportId }] }] : []
    })
  })
}

/** 两个入口统一按菜单、按钮与有效资产范围裁剪，展示布局不影响保存契约。 */
export const resolveApplicationRolePermissionScope = (input: {
  isExternal: boolean; candidates: MenuPermissionNode[]; effectiveAssetAccesses: AssetAccessPolicy[]; roleMenus?: MenuPermissionNode[]
}) => {
    const roleMenus = new Map(normalizeMenus(input.roleMenus || [], input.isExternal).map(menu => [menu.id, menu]))
    const assetAccesses = cloneDeep(input.effectiveAssetAccesses.filter(policy => policy.accesses.length > 0))
    const effectiveTypes = new Set(assetAccesses.map(policy => policy.assetType))
    const blockedMenuNames: string[] = []
    const byId = new Map(input.candidates.map(menu => {
        const granted = !!menu.granted && getMenuPermissionAssetTypes(menu)
          .every(type => effectiveTypes.has(type) || isFixedNotificationAsset(type))
        if (menu.granted && !granted) blockedMenuNames.push(menu.i18nName || menu.name || menu.id)
        return [menu.id, { ...menu, granted, buttons: granted ? menu.buttons : [],
          assetAccesses: effectiveMenuAccesses(menu, assetAccesses), children: [] as MenuPermissionNode[],
        }]
    }))
    const roots: MenuPermissionNode[] = []
    byId.forEach(menu => {
        const parent = menu.parentId && menu.parentId !== menu.id ? byId.get(menu.parentId) : undefined
        if (parent) parent.children.push(menu)
        else roots.push(menu)
    })
    // 无授权的祖先只有保留子菜单时才进入候选，避免把纯目录变成可授权叶节点。
    const prune = (items: MenuPermissionNode[]): MenuPermissionNode[] => items.flatMap(menu => {
        const children = prune(menu.children || [])
        return menu.granted || children.length ? [{ ...menu, children }] : []
    })
    const menus = normalizeCandidateMenus(prune(roots))
    const echo = (items: MenuPermissionNode[]): MenuPermissionNode[] => items.map(menu => {
        const role = roleMenus.get(menu.id)
        const selectedButtons = new Set((role?.buttons || []).filter(button => button.granted).map(button => button.id))
        return {
            ...menu,
            granted: grantableMenuIds.has(menu.id) && role?.granted === true,
            buttons: (menu.buttons || []).map(button => ({ ...button, granted: selectedButtons.has(button.id) })),
            // 通知资产的旧角色值仅用于回显；可授值仍受模板和当前用户共同约束。
            assetAccesses: [
                ...(menu.assetAccesses || []).filter(access => !isFixedNotificationAsset(access.assetType)),
                ...(role?.assetAccesses || []).filter(access => isFixedNotificationAsset(access.assetType)),
            ],
            children: echo(menu.children || []),
        }
    })
    const grantableMenuIds = new Set([...byId.values()].filter(menu => menu.granted).map(menu => menu.id))
    return { menus, grantedMenus: echo(menus), assetAccesses, grantableMenuIds, blockedMenuNames }
}

/** 资产类型跟随有效菜单，保留共享类型及模板扩展配置，不修改输入策略。 */
const policiesForMenus = (policies: AssetAccessPolicy[], menus: MenuPermissionNode[]) => {
  const assetTypes = new Set(menus.flatMap(getMenuPermissionAssetTypes))
  return cloneDeep(policies.filter(policy => assetTypes.has(policy.assetType)))
}

/** 仅提交最终已选菜单的交集策略，同步兼容字段，防止编辑器默认值或旧角色策略恢复越权项。 */
export const buildApplicationRolePermissionGrant = (
  snapshot: MenuAssetPermissionSnapshot,
  scope: ReturnType<typeof resolveApplicationRolePermissionScope>,
  previousMenus: MenuPermissionNode[] = [],
): MenuAssetPermissionSnapshot => {
  const selectedMenus = snapshot.menus.filter(menu => scope.grantableMenuIds.has(menu.id) && menu.granted === true)
  const fixedSupportIds = new Map(snapshot.assetAccesses.filter(policy => isFixedNotificationAsset(policy.assetType))
    .map(policy => [policy.assetType, policy.accesses[0]?.supportId]))
  const assetAccesses = policiesForMenus(scope.assetAccesses, selectedMenus).flatMap(policy => {
    if (!isFixedNotificationAsset(policy.assetType)) return [policy]
    const access = selectNotificationAccess(policy, fixedSupportIds.get(policy.assetType))
    return access ? [{ ...policy, accesses: [access] }] : []
  })
  const menus = snapshot.menus.map(menu => {
    // 公共编辑器会勾选有已选子项的祖先；导航祖先本身不在模板授权范围时，不能作为新授权提交。
    const granted = scope.grantableMenuIds.has(menu.id) && menu.granted === true
    return { ...menu, granted, buttons: granted ? menu.buttons : [],
      assetAccesses: granted ? effectiveMenuAccesses(menu, assetAccesses) : [] }
  })
  const included = new Set(menus.map(menu => menu.id))
  // 后端按提交节点的 owner 替换旧绑定；保留撤销标记，确保清空或移出交集后仍删除旧菜单。
  flattenMenus([...scope.menus, ...previousMenus]).forEach(menu => {
    if (included.has(menu.id)) return
    included.add(menu.id)
    menus.push({ id: menu.id, owner: menu.owner, granted: false, buttons: [], assetAccesses: [] })
  })
  return { menus, assetAccesses }
}
