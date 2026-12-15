import { computed, onScopeDispose, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { onlyMessage } from '@jetlinks-web/utils'
import { getFixedNotificationMenus, isFixedNotificationAsset, useMenuAssetPermissionEditor } from '@jetlinks-web-core/hooks'
import type { AssetAccessPolicy, AssetTypeName, GrantableAssetType, MenuPermissionNode } from '@jetlinks-web-core/hooks'
import { isNoCommunity } from '@jetlinks-web-core/utils/utils'
import { getAssetsType as queryAssetTypes } from '@authentication-manager-ui/api/system/menu'
import {
  normalizeAssetTypeNames,
  normalizeGrantableAssets,
  unwrapResult,
} from '../../views/application-center/Template/Save/menu-config.shared'
import {
  buildApplicationRoleMenuQuery,
  buildApplicationRolePermissionGrant,
  type ApplicationRolePermissionMode,
  getApplicationRoleMenuCandidates,
  intersectRoleAssetPolicies,
  previousRoleBindings,
  resolveApplicationRolePermissionScope,
} from '../../views/application-center/ProjectApplication/applicationRolePermissionScope'
import type { BusinessApplicationRoleEntity } from '@authentication-manager-ui/api/application-center/businessApplication'
import {
  getBusinessApplicationTemplateMenus,
  getBusinessApplicationMenus,
  getBusinessApplicationRoleMenuGrantDetail,
  saveBusinessApplicationRoleMenuGrant,
} from '@authentication-manager-ui/api/application-center/businessApplication'
import { getCurrentUserMenuTree, getGrantableAssetAccesses } from '@authentication-manager-ui/api/application-center/applicationTemplate'
import { buildMenuOnlyRoleGrant, readRoleMenuBindings } from '../../views/application-center/ProjectApplication/menuOnlyRoleGrant'

interface GrantDetail {
  menus?: MenuPermissionNode[]
  assetAccesses?: AssetAccessPolicy[]
}

export interface ApplicationRoleScope { applicationId: string; templateId: string; isExternal: boolean }
export interface ApplicationRolePermissionTarget {
  scope: ApplicationRoleScope
  role?: Pick<BusinessApplicationRoleEntity, 'id' | 'name'>
}

const inheritedFixedGrantable = (
  menus: MenuPermissionNode[], policies: AssetAccessPolicy[], definitions: GrantableAssetType[],
) => getFixedNotificationMenus(menus).length ? definitions.map(asset => ({
  ...asset,
  accesses: asset.accesses.filter(access => policies.some(policy => policy.assetType === asset.assetType
    && policy.accesses.some(item => item.supportId === access.supportId))),
})) : []

/** 应用详情直接保存菜单勾选；系统角色权限页保存前刷新授权范围。切换目标后忽略过期响应。 */
export function useApplicationRolePermissions(
  target: () => ApplicationRolePermissionTarget, mode: ApplicationRolePermissionMode = 'with-assets',
) {
  const menusOnly = mode === 'menus-only'
  const { t: $t } = useI18n()
  const permissionLoading = ref(false)
  const permissionError = ref(false)
  const savingPermissions = ref(false)
  const initialized = ref(false)
  const inheritedAssetAccesses = ref<AssetAccessPolicy[]>([])
  const blockedMenuNames = ref<string[]>([])
  const refreshError = ref(false)
  const menuSaveFailed = ref(false)
  let savedRoleMenus: MenuPermissionNode[] = []
  const savedFixedPolicies = ref<AssetAccessPolicy[]>([])
  const assetDefinitions = ref<GrantableAssetType[]>([])
  const sharedEditor = useMenuAssetPermissionEditor({ defaultSupportIds: ['creator'] })
  // 本页只有一份菜单/按钮交集。分组编辑器可保留“只授菜单、没有按钮”的原绑定；
  // 在本页也将这种授权显示为勾选，避免误以为已撤销。不改变系统权限页的分组或展示。
  const showExplicitGrants = (rows: MenuPermissionNode[]): MenuPermissionNode[] => rows.map(row => ({
    ...row, _granted: row._granted || (!!row.granted && !row.indeterminate),
    children: row.children?.length ? showExplicitGrants(row.children) : null,
  }))
  const editor = menusOnly ? { ...sharedEditor, showMenuGroups: computed(() => false),
    ownerGroups: computed(() => sharedEditor.ownerGroups.value.map(group => ({ ...group, menus: showExplicitGrants(group.menus) }))),
  } : sharedEditor
  // 展示有效上限，避免共享编辑器的默认 creator 草稿被误认为继承的数据权限。
  const inheritedAssetOptions = computed(() => Object.fromEntries(editor.visibleAssets.value.map(asset => [
    asset.assetType,
    (inheritedAssetAccesses.value.find(policy => policy.assetType === asset.assetType)?.accesses || []).map(access => {
      const definition = assetDefinitions.value.find(item => item.assetType === asset.assetType)?.accesses
        .find(option => option.supportId === access.supportId) || asset.accesses.find(option => option.supportId === access.supportId)
      const label = definition?.i18nName || definition?.name || access.supportId
      return { value: access.supportId, label: label === 'business_application' ? $t('Role.application.applicationData') : label }
    }),
  ])))

  const columns = computed(() => [
    { title: $t('ProjectApplication.role.menu'), dataIndex: 'menu', key: 'menu', width: '38%' },
    { title: $t('ProjectApplication.role.operationPermissions'), dataIndex: 'action', key: 'action' },
  ])
  let loadSequence = 0
  let disposed = false
  let loadedAssetTypes: AssetTypeName[] = []
  onScopeDispose(() => { disposed = true; loadSequence++ })

  const clearPermissions = () => {
    initialized.value = false
    permissionLoading.value = false
    inheritedAssetAccesses.value = []
    savedRoleMenus = []
    menuSaveFailed.value = false
    blockedMenuNames.value = []
    refreshError.value = false
    savedFixedPolicies.value = []
    assetDefinitions.value = []
    editor.reset({ menus: [], assetTypes: [] })
  }

  const assertSuccess = <T,>(response: unknown, fallback: T): T => {
    const result = response as { success?: boolean; message?: string } | undefined
    if (result?.success === false) throw new Error(result.message)
    return unwrapResult(response, fallback)
  }

  const loadAssetTypes = async (): Promise<AssetTypeName[]> => {
    if (menusOnly || !isNoCommunity) return []
    const response = await queryAssetTypes()
    if (response?.success === false) throw new Error(response.message)
    return normalizeAssetTypeNames(response)
  }

  const readRoleDetail = async (applicationId: string, roleId: string): Promise<{
    menus: MenuPermissionNode[]; assetAccesses?: AssetAccessPolicy[]
  }> => {
    if (menusOnly) {
      // 优先回显实际绑定，缺少关系查询权限时使用应用内授权详情。
      const bindings = await readRoleMenuBindings(applicationId, roleId).catch(() => undefined)
      if (bindings) return { menus: bindings.map(b => ({ id: b.menuId, granted: true, buttons: b.buttons })) }
    }
    const response = await getBusinessApplicationRoleMenuGrantDetail(applicationId, roleId)
    const detail = assertSuccess<GrantDetail>(response, {})
    if (!Array.isArray(detail.menus)) throw new Error('Role menus unavailable')
    return { menus: detail.menus, assetAccesses: detail.assetAccesses }
  }

  // 两个入口均刷新菜单/按钮上限；只有权限配置页读取赋权人的资产目录。
  const readScope = async (scope: ApplicationRoleScope) => {
    const [templateResponse, userResponse, applicationResponse] = await Promise.all([
      getBusinessApplicationTemplateMenus(scope.templateId),
      getCurrentUserMenuTree(buildApplicationRoleMenuQuery(scope.isExternal)),
      getBusinessApplicationMenus(scope.applicationId),
    ])
    const template = assertSuccess<GrantDetail>(templateResponse, {})
    const application = assertSuccess<GrantDetail>(applicationResponse, {})
    const currentUserMenus = assertSuccess<MenuPermissionNode[] | null>(userResponse, null)
    if (!Array.isArray(application.menus) || !Array.isArray(template.menus) || !Array.isArray(currentUserMenus)) {
      throw new Error('Application role grant scope unavailable')
    }
    const candidates = getApplicationRoleMenuCandidates({ isExternal: scope.isExternal, currentUserMenus,
      templateMenus: template.menus, applicationMenus: application.menus })
    if (menusOnly) return { isExternal: scope.isExternal, candidates, definitions: [], effectiveAssetAccesses: [] }
    if (!Array.isArray(application.assetAccesses) || !application.assetAccesses.every(policy => policy?.assetType
      && Array.isArray(policy.accesses) && policy.accesses.every(access => typeof access?.supportId === 'string' && access.supportId))) {
      throw new Error('Application role asset scope unavailable')
    }
    const eligible = candidates.filter(menu => menu.granted && Array.isArray(menu.assetTypes) && menu.assetTypes.length)
    const catalog = eligible.length ? assertSuccess<GrantableAssetType[] | null>(await getGrantableAssetAccesses(eligible), null) : []
    if (!Array.isArray(catalog) || !catalog.every(asset => typeof asset?.assetType === 'string' && asset.assetType
      && Array.isArray(asset.accesses) && asset.accesses.every(access => typeof access?.supportId === 'string' && access.supportId))) {
      throw new Error('Grantable asset scopes unavailable')
    }
    const definitions = normalizeGrantableAssets(catalog)
    return { isExternal: scope.isExternal, candidates, definitions,
      effectiveAssetAccesses: intersectRoleAssetPolicies(eligible, application.assetAccesses, definitions) }
  }

  const resetEditor = (bounds: Awaited<ReturnType<typeof readScope>>, roleMenus: MenuPermissionNode[]) => {
    const scope = resolveApplicationRolePermissionScope({ ...bounds, roleMenus }, mode)
    blockedMenuNames.value = scope.blockedMenuNames
    refreshError.value = false
    if (menusOnly) {
      const menus = bounds.candidates.filter(menu => menu.granted)
        .map(menu => ({ id: menu.id, buttonIds: (menu.buttons || []).map(button => button.id) }))
      editor.reset({ menus: scope.menus, grantedMenus: scope.grantedMenus, menuGroups: [{ key: 'app', label: 'app', menus }] })
    } else {
      assetDefinitions.value = bounds.definitions
      inheritedAssetAccesses.value = scope.assetAccesses
      editor.reset({ ...scope, assetTypes: loadedAssetTypes,
        assetAccesses: [...scope.assetAccesses.filter(policy => !isFixedNotificationAsset(policy.assetType)), ...savedFixedPolicies.value],
        fixedAssetGrantable: inheritedFixedGrantable(scope.menus, scope.assetAccesses, bounds.definitions),
      })
    }
    return scope
  }

  const loadPermissions = async () => {
    const sequence = ++loadSequence
    const { scope, role } = target()
    if (scope.isExternal || !role?.id || !scope.applicationId || !scope.templateId) {
      clearPermissions()
      return
    }
    initialized.value = false
    permissionLoading.value = true
    permissionError.value = false
    menuSaveFailed.value = false
    try {
      const [roleDetail, assetTypes, bounds] = await Promise.all([
        readRoleDetail(scope.applicationId, role.id), loadAssetTypes(), readScope(scope),
      ])
      if (sequence !== loadSequence) return
      loadedAssetTypes = assetTypes
      if (!menusOnly) {
        savedFixedPolicies.value = (roleDetail.assetAccesses || []).filter(policy => isFixedNotificationAsset(policy.assetType))
      }
      const permissionScope = resetEditor(bounds, roleDetail.menus)
      // 菜单关系查询只返回 ID，详情页从可编辑节点取回撤销绑定所需的 owner。
      savedRoleMenus = previousRoleBindings(menusOnly ? permissionScope.grantedMenus : roleDetail.menus)
      initialized.value = true
    } catch {
      if (sequence === loadSequence) { clearPermissions(); permissionError.value = true }
    } finally {
      if (sequence === loadSequence) permissionLoading.value = false
    }
  }

  watch([
    () => target().role?.id,
    () => target().scope.applicationId,
    () => target().scope.templateId,
    () => target().scope.isExternal,
  ], loadPermissions, { immediate: true, flush: menusOnly ? 'sync' : 'pre' })

  const savePermissions = async () => {
    const { scope: currentScope, role } = target()
    if (disposed || currentScope.isExternal || !initialized.value || !role?.id || savingPermissions.value) return
    const scope = { ...currentScope }
    const roleId = role.id
    const roleName = role.name
    const sequence = loadSequence
    const draft = editor.getSnapshot()
    // 请求期间切换角色、应用或卸载后，不把旧草稿写给新目标，也不覆盖新角色的回显。
    const isCurrent = () => !disposed && sequence === loadSequence && roleId === target().role?.id
      && scope.applicationId === target().scope.applicationId && scope.templateId === target().scope.templateId
      && scope.isExternal === target().scope.isExternal
    let scopeReady = false
    savingPermissions.value = true
    try {
      let payload: { menus: MenuPermissionNode[]; assetAccesses?: AssetAccessPolicy[] }
      if (menusOnly) {
        menuSaveFailed.value = false
        payload = buildMenuOnlyRoleGrant(draft.menus, savedRoleMenus)
      } else {
        const previousMenus = [...savedRoleMenus, ...editor.flatMenus.value]
        const bounds = await readScope(scope)
        if (!isCurrent()) return
        const permissionScope = resetEditor(bounds, draft.menus)
        const snapshot = editor.getGrantSnapshot()
        if (!snapshot) {
          onlyMessage($t('components.MenuAssetPermissionEditor.fixedScopeSaveBlocked'), 'warning')
          return
        }
        payload = buildApplicationRolePermissionGrant(snapshot, permissionScope, previousMenus)
      }
      scopeReady = true
      const response = await saveBusinessApplicationRoleMenuGrant(
        scope.applicationId, roleId, payload,
      )
      if (menusOnly && response?.success !== true) throw new Error('Menu grant not confirmed')
      assertSuccess(response, undefined)
      if (!isCurrent()) return
      onlyMessage($t('ProjectApplication.role.permissionSuccess', { name: roleName }))
      await loadPermissions()
    } catch {
      if (isCurrent()) {
        if (menusOnly) menuSaveFailed.value = true
        else if (!scopeReady) refreshError.value = true
      }
    } finally {
      savingPermissions.value = false
    }
  }

  return { permissionLoading, permissionError, refreshError, menuSaveFailed, blockedMenuNames, savingPermissions, initialized, inheritedAssetOptions, editor, columns,
    loadPermissions, savePermissions }
}
