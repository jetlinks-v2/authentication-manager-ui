import { computed, onScopeDispose, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { onlyMessage } from '@jetlinks-web-core/utils'
import { useMenuAssetPermissionEditor, useRegistryOptions } from '@jetlinks-web-core/hooks'
import { isDeploymentFixedNotificationAsset } from '@jetlinks-web-core/hooks/useMenuAssetPermissionEditor'
import type { AssetAccessPolicy, AssetTypeName, MenuPermissionNode } from '@jetlinks-web-core/hooks'
import { isNoCommunity } from '@jetlinks-web-core/utils/utils'
import { USER_CENTER_MENU_CODE } from '@jetlinks-web-core/utils/consts'
import { NotificationSubscriptionCode } from '@jetlinks-web-core/router/menu'
import { getOwnMenuThree, readOwnMenuTree } from '@jetlinks-web-core/api/system/menu'
import {
  listSubscribedAppMetas,
  resolveModuleAppDisplayName,
} from '@jetlinks-web-core/layout/runtime/subscribedModules'
import { getPermissionDetail_api } from '@authentication-manager-ui/api/system/role'
import { getAssetsType } from '@authentication-manager-ui/api/system/menu'
import { cleanRoleAssetPermissions } from './roleAssetPermissions'
import {
  GLOBAL_MENU_OWNER,
  buildGlobalRoleMenuGroups,
  buildOwnerEditTree,
  buildRoleGrantSnapshot,
  countRoleMenuGroupSelection,
  globalRoleMenuScopeFingerprint,
  parseModuleAppGroupKey,
} from './roleMenuPermissions'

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

export interface RolePermissionGroupOption {
  value: string
  payload: {
    key: string
    label: string
    selected: number
    total: number
  }
}

/** 全局角色支持在「项目平台 (iot)」与本项目已订阅行业模块 (appId) 间分组编辑，并一次提交完整授权快照。 */
export function useGlobalRolePermissions() {
  const route = useRoute()
  const { t, te } = useI18n()
  const translateExists = typeof te === 'function' ? te : undefined
  const loading = ref(false)
  const validating = ref(false)
  const initialized = ref(false)
  const loadError = ref(false)
  const scopeChanged = ref(false)
  const activeGroupKey = ref<string>(GLOBAL_MENU_OWNER)
  let sequence = 0
  let fingerprint = ''
  let sourceMenus: MenuPermissionNode[] = []
  const legacyPolicies = new Map<string, AssetAccessPolicy>()
  const draft = useMenuAssetPermissionEditor({
    notificationScopeMode: 'deployment',
    defaultSupportIds: ['creator'], protectedMenuCode: USER_CENTER_MENU_CODE, protectedButtonId: 'view',
  })

  const resolveGroupLabel = (groupKey: string, fallback: string) => {
    if (groupKey === GLOBAL_MENU_OWNER) {
      return t('Role.globalPermissions.projectPlatform')
    }
    const appId = parseModuleAppGroupKey(groupKey)
    if (!appId) return fallback
    return resolveModuleAppDisplayName(appId, t, translateExists, fallback)
  }

  const groupOptions = computed<RolePermissionGroupOption[]>(() => (
    draft.ownerGroups.value.map(group => {
      const counts = countRoleMenuGroupSelection(group.menus)
      return {
        value: group.key,
        payload: {
          key: group.key,
          label: resolveGroupLabel(group.key, group.label),
          selected: counts.selected,
          total: counts.total,
        },
      }
    })
  ))

  const showGroupSegmented = computed(() => groupOptions.value.length > 1)

  watch(
    () => draft.ownerGroups.value.map(group => group.key),
    keys => {
      if (!keys.length) {
        activeGroupKey.value = GLOBAL_MENU_OWNER
        return
      }
      if (!keys.includes(activeGroupKey.value)) {
        activeGroupKey.value = keys[0]
      }
    },
    { immediate: true },
  )

  const activeOwnerGroups = computed(() => {
    const groups = draft.ownerGroups.value
    if (groups.length <= 1) return groups
    const active = groups.find(group => group.key === activeGroupKey.value) || groups[0]
    return active ? [active] : []
  })

  const editor = {
    ...draft,
    // 顶部 a-segmented 负责在项目平台与已订阅行业模块间切换，避免编辑器内部重复渲染第二套标签页。
    ownerGroups: activeOwnerGroups,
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

  const buildMenuGroups = (candidates: MenuPermissionNode[], userMenus: MenuPermissionNode[]) => {
    const metas = listSubscribedAppMetas()
    return buildGlobalRoleMenuGroups(candidates, userMenus, {
      orderedAppIds: metas.map(item => item.meta.appId),
      iotLabel: t('Role.globalPermissions.projectPlatform'),
      resolveAppLabel: (appId) => resolveModuleAppDisplayName(appId, t, translateExists),
    })
  }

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
      const groups = buildMenuGroups(menus, userMenus)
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
      const groups = buildMenuGroups(sourceMenus, userMenus)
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
  return {
    editor,
    columns,
    loading,
    validating,
    initialized,
    loadError,
    scopeChanged,
    canSave,
    load,
    onSave,
    isNoCommunity,
    activeGroupKey,
    groupOptions,
    showGroupSegmented,
  }
}
