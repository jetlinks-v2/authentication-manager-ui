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
  findMissingNotificationScope,
  getApplicationRoleMenuCandidates,
  getFixedNotificationHistory,
  intersectRoleAssetPolicies,
  previousRoleBindings,
  resolveApplicationRolePermissionScope,
  selectNotificationAccess,
} from '../../views/application-center/ProjectApplication/applicationRolePermissionScope'
import type { BusinessApplicationRoleEntity } from '@authentication-manager-ui/api/application-center/businessApplication'
import {
  getBusinessApplicationTemplateMenus,
  getBusinessApplicationMenus,
  getBusinessApplicationRoleMenuGrantDetail,
  saveBusinessApplicationRoleMenuGrant,
} from '@authentication-manager-ui/api/application-center/businessApplication'
import { getCurrentUserMenuTree, getGrantableAssetAccesses } from '@authentication-manager-ui/api/application-center/applicationTemplate'
import { readRoleMenuBindings } from '../../views/application-center/ProjectApplication/roleMenuBindings'

interface GrantDetail {
  menus?: MenuPermissionNode[]
  assetAccesses?: AssetAccessPolicy[]
}

/** 全量覆盖前区分有效空策略和损坏的响应，读取失败时禁止写入。 */
const hasAssetPolicies = (value: unknown): value is AssetAccessPolicy[] => Array.isArray(value)
  && value.every(policy => typeof policy?.assetType === 'string' && policy.assetType.trim() && Array.isArray(policy.accesses)
    && policy.accesses.every((access: { supportId?: unknown }) => typeof access?.supportId === 'string' && access.supportId.trim()))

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

/** 两个入口统一保存已选菜单及当前赋权人与模板的共同授权范围。 */
export function useApplicationRolePermissions(
  target: () => ApplicationRolePermissionTarget, mode: ApplicationRolePermissionMode = 'with-assets',
) {
  const detailMode = mode === 'detail'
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
  const assetDefinitions = ref<GrantableAssetType[]>([])
  const sharedEditor = useMenuAssetPermissionEditor({ defaultSupportIds: ['creator'] })
  // 本页只有一份菜单/按钮交集。分组编辑器可保留“只授菜单、没有按钮”的原绑定；
  // 在本页也将这种授权显示为勾选，避免误以为已撤销。不改变系统权限页的分组或展示。
  const showExplicitGrants = (rows: MenuPermissionNode[]): MenuPermissionNode[] => rows.map(row => ({
    ...row, _granted: row._granted || (!!row.granted && !row.indeterminate),
    children: row.children?.length ? showExplicitGrants(row.children) : null,
  }))
  // 公共编辑器只识别部署固定值。应用角色还可继承其他合法范围，此时走本页的只读展示。
  const visibleAssets = computed(() => sharedEditor.visibleAssets.value.map(asset => {
    if (!asset.fixedScope || asset.selectedSupportId) return asset
    const policy = inheritedAssetAccesses.value.find(item => item.assetType === asset.assetType)
    const access = policy && selectNotificationAccess(policy)
    return access ? { ...asset, fixedScope: undefined, selectedSupportId: access.supportId, accesses: [access] } : asset
  }))
  const editor = {
    ...sharedEditor,
    visibleAssets,
    ...(detailMode ? {
      showMenuGroups: computed(() => false),
      ownerGroups: computed(() => sharedEditor.ownerGroups.value.map(group => ({ ...group, menus: showExplicitGrants(group.menus) }))),
    } : {}),
  }
  // 只读展示和提交使用相同的通知策略，避免回显未获授的编辑器默认值。
  const inheritedAssetOptions = computed(() => Object.fromEntries(editor.visibleAssets.value.map(asset => {
    const accesses = isFixedNotificationAsset(asset.assetType)
      ? asset.accesses
      : inheritedAssetAccesses.value.find(policy => policy.assetType === asset.assetType)?.accesses || []
    const definitions = assetDefinitions.value.find(item => item.assetType === asset.assetType)?.accesses
    return [asset.assetType, accesses.map(access => {
      const definition = definitions?.find(option => option.supportId === access.supportId)
        || asset.accesses.find(option => option.supportId === access.supportId)
      const label = definition?.i18nName || definition?.name || access.supportId
      return { value: access.supportId, label: label === 'business_application' ? $t('Role.application.applicationData') : label }
    })]
  })))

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
    assetDefinitions.value = []
    editor.reset({ menus: [], assetTypes: [] })
  }

  const assertSuccess = <T,>(response: unknown, fallback: T): T => {
    const result = response as { success?: boolean; message?: string } | undefined
    if (result?.success === false) throw new Error(result.message)
    return unwrapResult(response, fallback)
  }

  const loadAssetTypes = async (): Promise<AssetTypeName[]> => {
    if (detailMode || !isNoCommunity) return []
    const response = await queryAssetTypes()
    if (response?.success === false) throw new Error(response.message)
    return normalizeAssetTypeNames(response)
  }

  /** 角色提供菜单勾选、撤销所需的归属和固定通知历史，不参与普通资产范围计算。 */
  const readRoleDetail = async (applicationId: string, roleId: string) => {
    const response = await getBusinessApplicationRoleMenuGrantDetail(applicationId, roleId)
    const detail = assertSuccess<GrantDetail>(response, {})
    if (!Array.isArray(detail.menus) || !hasAssetPolicies(detail.assetAccesses)) throw new Error('Role grant unavailable')
    return {
      menus: detail.menus,
      previousMenus: previousRoleBindings(detail.menus),
      fixedPolicies: getFixedNotificationHistory(detail.menus, detail.assetAccesses),
    }
  }

  // 两个入口均读取赋权人的可下授目录，避免仅授菜单后回退到 creator 而看不到共享资产。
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
    if (!hasAssetPolicies(application.assetAccesses)) {
      throw new Error('Application role asset scope unavailable')
    }
    const eligible = candidates.filter(menu => menu.granted && Array.isArray(menu.assetTypes) && menu.assetTypes.length)
    const catalog = eligible.length ? assertSuccess<GrantableAssetType[] | null>(await getGrantableAssetAccesses(eligible), null) : []
    if (!hasAssetPolicies(catalog)) throw new Error('Grantable asset scopes unavailable')
    const definitions = normalizeGrantableAssets(catalog)
    return { isExternal: scope.isExternal, candidates, definitions, templatePolicies: application.assetAccesses,
      effectiveAssetAccesses: intersectRoleAssetPolicies(eligible, application.assetAccesses, definitions) }
  }

  /** 加载时回显已绑定菜单，保存前只带回当前勾选，两个时点均按最新的双方交集计算权限。 */
  const resetEditor = (
    bounds: Awaited<ReturnType<typeof readScope>>, roleMenus: MenuPermissionNode[], fixedPolicies: AssetAccessPolicy[],
  ) => {
    const scope = resolveApplicationRolePermissionScope({ ...bounds, roleMenus })
    blockedMenuNames.value = scope.blockedMenuNames
    refreshError.value = false
    assetDefinitions.value = bounds.definitions
    inheritedAssetAccesses.value = scope.assetAccesses
    const menuGroups = detailMode ? [{
      key: 'app', label: 'app',
      menus: bounds.candidates.filter(menu => scope.grantableMenuIds.has(menu.id))
        .map(menu => ({ id: menu.id, buttonIds: (menu.buttons || []).map(button => button.id) })),
    }] : undefined
    editor.reset({ ...scope, assetTypes: loadedAssetTypes, menuGroups,
      assetAccesses: [...scope.assetAccesses.filter(policy => !isFixedNotificationAsset(policy.assetType)), ...fixedPolicies],
      fixedAssetGrantable: inheritedFixedGrantable(scope.menus, scope.assetAccesses, bounds.definitions) })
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
      const [roleDetail, assetTypes, bounds, bindings] = await Promise.all([
        readRoleDetail(scope.applicationId, role.id), loadAssetTypes(), readScope(scope),
        // 仅应用详情回显需要分页查询实际绑定。保存前复核范围时保留用户当前的勾选。
        detailMode ? readRoleMenuBindings(scope.applicationId, role.id).catch(() => undefined) : undefined,
      ])
      if (sequence !== loadSequence) return
      loadedAssetTypes = assetTypes
      const roleMenus = bindings?.map(binding => ({ id: binding.menuId, granted: true, buttons: binding.buttons }))
      resetEditor(bounds, roleMenus ?? roleDetail.menus, roleDetail.fixedPolicies)
      // 已移出交集的菜单不会进入编辑器，撤销时仍需提交授权详情中的 owner。
      savedRoleMenus = roleDetail.previousMenus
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
  ], loadPermissions, { immediate: true, flush: detailMode ? 'sync' : 'pre' })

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
      menuSaveFailed.value = false
      const [bounds, roleDetail] = await Promise.all([readScope(scope), readRoleDetail(scope.applicationId, roleId)])
      if (!isCurrent()) return
      const previousMenus = [...savedRoleMenus, ...editor.flatMenus.value, ...roleDetail.previousMenus]
      const permissionScope = resetEditor(bounds, draft.menus, roleDetail.fixedPolicies)
      // 应用角色由赋权人和模板共同限定。按实际提交的菜单核验交集，避免公共编辑器再按部署值拦截。
      const payload = buildApplicationRolePermissionGrant(editor.getSnapshot(), permissionScope, previousMenus)
      const issue = findMissingNotificationScope(payload, bounds.templatePolicies, bounds.definitions)
      if (issue) {
        const asset = $t(`ProjectApplication.role.${issue.type}`)
        onlyMessage($t(`ProjectApplication.role.${issue.reason}`, { menu: issue.menu, asset }), 'warning')
        return
      }
      scopeReady = true
      const response = await saveBusinessApplicationRoleMenuGrant(
        scope.applicationId, roleId, payload,
      )
      if (detailMode && response?.success !== true) throw new Error('Menu grant not confirmed')
      assertSuccess(response, undefined)
      if (!isCurrent()) return
      onlyMessage($t('ProjectApplication.role.permissionSuccess', { name: roleName }))
      await loadPermissions()
    } catch {
      if (isCurrent()) {
        if (!scopeReady) refreshError.value = true
        else if (detailMode) menuSaveFailed.value = true
      }
    } finally {
      savingPermissions.value = false
    }
  }

  return { permissionLoading, permissionError, refreshError, menuSaveFailed, blockedMenuNames, savingPermissions, initialized, inheritedAssetOptions, editor, columns,
    loadPermissions, savePermissions }
}
