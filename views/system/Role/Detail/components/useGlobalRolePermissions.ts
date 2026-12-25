import { computed, onScopeDispose, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { onlyMessage } from '@jetlinks-web/utils'
import { useMenuAssetPermissionEditor, useRegistryOptions } from '@jetlinks-web-core/hooks'
import { isDeploymentFixedNotificationAsset } from '@jetlinks-web-core/hooks/useMenuAssetPermissionEditor'
import type { AssetAccessPolicy, AssetTypeName, MenuPermissionNode } from '@jetlinks-web-core/hooks'
import { isNoCommunity } from '@jetlinks-web-core/utils/utils'
import { USER_CENTER_MENU_CODE } from '@jetlinks-web-core/utils/consts'
import { NotificationSubscriptionCode } from '@jetlinks-web-core/router/menu'
import { getOwnMenuThree, readOwnMenuTree } from '@jetlinks-web-core/api/system/menu'
import { getPermissionDetail_api } from '@authentication-manager-ui/api/system/role'
import { getAssetsType } from '@authentication-manager-ui/api/system/menu'
import { cleanRoleAssetPermissions } from './roleAssetPermissions'
import { buildGlobalRoleMenuGroups, buildOwnerEditTree, buildRoleGrantSnapshot, globalRoleMenuScopeFingerprint } from './roleMenuPermissions'

const BUSINESS_APPLICATION_SUPPORT_ID = 'business_application'

const filterMenus = (menus: MenuPermissionNode[]): MenuPermissionNode[] => menus
  .filter(menu => menu.code !== NotificationSubscriptionCode)
  .map(menu => ({
    ...menu,
    // 在计算默认值和批量候选前禁用此范围，保留菜单声明及已授予的历史值。
    assetAccesses: menu.assetAccesses?.map(access =>
      (access.supportId ?? access.id ?? access.type ?? access.value) === BUSINESS_APPLICATION_SUPPORT_ID
        ? { ...access, disabled: true }
        : access),
    children: filterMenus(menu.children || []),
  }))

const requirePermissionResult = <T>(response: { success?: boolean; result?: T; message?: string }): T => {
  if (response?.success === false || response?.result == null) throw new Error(response?.message || 'Permission data unavailable')
  return response.result
}

const loadUserMenus = async (): Promise<MenuPermissionNode[]> =>
  readOwnMenuTree(await getOwnMenuThree({ paging: false }, false))

/** 全局角色仅编辑基础菜单，保存前复核可编辑范围并保留其他菜单的历史授权。 */
export function useGlobalRolePermissions() {
  const route = useRoute()
  const { t } = useI18n()
  const loading = ref(false)
  const validating = ref(false)
  const initialized = ref(false)
  const loadError = ref(false)
  const scopeChanged = ref(false)
  let sequence = 0
  let fingerprint = ''
  let sourceMenus: MenuPermissionNode[] = []
  const legacyPolicies = new Map<string, AssetAccessPolicy>()
  const draft = useMenuAssetPermissionEditor({
    notificationScopeMode: 'deployment',
    defaultSupportIds: ['creator'], protectedMenuCode: USER_CENTER_MENU_CODE, protectedButtonId: 'view',
  })
  const editor = {
    ...draft,
    showMenuGroups: computed(() => false),
    visibleAssets: computed(() => draft.visibleAssets.value.map(asset => ({
      ...asset,
      accesses: asset.accesses.filter(access => access.supportId !== BUSINESS_APPLICATION_SUPPORT_ID),
    }))),
    setAssetAccess(assetType: string, supportId?: string) {
      if (!supportId || supportId === BUSINESS_APPLICATION_SUPPORT_ID) return
      legacyPolicies.delete(assetType)
      draft.setAssetAccess(assetType, supportId)
    },
    applyAssetBatch(supportId?: string) {
      if (!draft.batchAssetOptions.value.some(option => option.value === supportId)) return
      draft.visibleAssets.value.forEach(asset => legacyPolicies.delete(asset.assetType))
      draft.applyAssetBatch(supportId)
    },
  }
  const baseColumns = computed(() => [
    { title: t('components.PermissionTree.954862-0'), dataIndex: 'menu', key: 'menu', width: '38%' },
    { title: t('components.PermissionTree.954862-6'), dataIndex: 'action', key: 'action' },
  ])
  const { mergedOptions: columns } = useRegistryOptions({ baseOptions: baseColumns, code: 'permission-tree-columns' })
  const query = { 'terms[0].column': 'options', 'terms[0].termType': 'nlike', 'terms[0].value': '%show":false%' }

  const loadAssetTypes = async (): Promise<AssetTypeName[]> => {
    if (!isNoCommunity) return []
    try {
      const result = requirePermissionResult<AssetTypeName[]>(await getAssetsType())
      return Array.isArray(result) ? result : []
    } catch {
      onlyMessage(t('Permission.index.071527-3'), 'error')
      return []
    }
  }

  const load = async () => {
    const current = ++sequence
    const roleId = String(route.params.id || '')
    initialized.value = false
    loadError.value = false
    if (!roleId) { loading.value = false; return }
    loading.value = true
    try {
      const [response, userMenus, assetTypes] = await Promise.all([
        getPermissionDetail_api(roleId, query), loadUserMenus(), loadAssetTypes(),
      ])
      if (current !== sequence) return
      const detail = requirePermissionResult(response)
      if (!Array.isArray(detail.menus) || !Array.isArray(detail.assetAccesses)) throw new Error('Role permissions unavailable')
      const menus = filterMenus(detail.menus)
      const groups = buildGlobalRoleMenuGroups(menus, userMenus)
      const input = cleanRoleAssetPermissions({
        menus, assetAccesses: detail.assetAccesses, assetTypes,
        menuGroups: groups,
      })
      legacyPolicies.clear()
      input.assetAccesses?.forEach(policy => {
        if (!isDeploymentFixedNotificationAsset(policy.assetType)
          && policy.accesses?.some(access => access.supportId === BUSINESS_APPLICATION_SUPPORT_ID)) {
          legacyPolicies.set(policy.assetType, policy)
        }
      })
      sourceMenus = input.menus
      editor.reset({ ...input, menus: buildOwnerEditTree(sourceMenus) })
      fingerprint = globalRoleMenuScopeFingerprint(groups)
      scopeChanged.value = false
      initialized.value = true
    } catch {
      if (current === sequence) loadError.value = true
    } finally {
      if (current === sequence) loading.value = false
    }
  }

  const onSave = async () => {
    if (!initialized.value || scopeChanged.value || validating.value) return undefined
    const current = sequence
    validating.value = true
    try {
      const userMenus = await loadUserMenus()
      if (current !== sequence || !initialized.value) return undefined
      const groups = buildGlobalRoleMenuGroups(sourceMenus, userMenus)
      if (globalRoleMenuScopeFingerprint(groups) !== fingerprint) {
        scopeChanged.value = true
        return undefined
      }
      const snapshot = editor.getGrantSnapshot()
      if (!snapshot) return undefined
      // 独立策略可能包含多项范围或扩展配置；未显式改选时不把它压缩为编辑器的单选值。
      snapshot.assetAccesses = snapshot.assetAccesses.map(policy => legacyPolicies.get(policy.assetType) ?? policy)
      return buildRoleGrantSnapshot(sourceMenus, editor.flatMenus.value, snapshot)
    } catch {
      if (current === sequence) onlyMessage(t('Role.globalPermissions.verifyFailed'), 'error')
      return undefined
    } finally {
      validating.value = false
    }
  }

  watch(() => route.params.id, load, { immediate: true, flush: 'sync' })
  onScopeDispose(() => { sequence++; initialized.value = false })
  const canSave = computed(() => initialized.value && !scopeChanged.value && !validating.value)
  return { editor, columns, loading, validating, initialized, loadError, scopeChanged, canSave, load, onSave, isNoCommunity }
}
