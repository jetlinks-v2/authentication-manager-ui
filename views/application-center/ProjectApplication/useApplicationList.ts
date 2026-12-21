import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { onlyMessage } from '@jetlinks-web/utils'
import type { ConditionFilterChangePayload, ConditionFilterField } from '@jetlinks-web-core/components/ConditionFilter'
import { useMenuStore } from '@jetlinks-web-core/store/menu'
import { useAuthStore } from '@jetlinks-web-core/store/auth'
import { applicationMenu, useApplicationActionPermissions } from './applicationPermissions'
import { useApplicationDeletion } from './useApplicationDeletion'
import { useApplicationOpenGuard } from './useApplicationOpenGuard'
import { useProjectApplication } from './useProjectApplication'
import type { ProjectApplication } from './types'
import { createAssetOwnershipField } from '@jetlinks-web-core/components/AssetOwnershipCondition'
import { useUserStore } from '@jetlinks-web-core/store/user'
import { createOwnershipCreatorSelector } from '../../../components/AssetOwnership'
import { getApplicationProviderOptions } from './applicationModel'

/** 编排应用列表、筛选和创建后的刷新，复用现有应用服务及访问检查。 */
export const useApplicationList = () => {
  const { t: $t } = useI18n()
  const route = useRoute()
  const router = useRouter()
  const menuStore = useMenuStore()
  const authStore = useAuthStore()
  const permission = applicationMenu
  const actions = useApplicationActionPermissions()
  const canCreate = computed(() => authStore.hasPermission(`${permission}:add`))
  const store = useProjectApplication()
  const userStore = useUserStore()
  const loading = ref(false)
  const loadFailed = ref(false)
  const createOpen = ref(false)
  // 顶部、空状态和路由快捷入口共用按钮授权，不能由菜单访问权限代替。
  const openCreate = () => {
    if (canCreate.value) createOpen.value = true
  }
  watch(canCreate, allowed => {
    if (!allowed) createOpen.value = false
  }, { flush: 'sync' })
  const filters = ref<ConditionFilterChangePayload['filter']>({ terms: [] })
  const updatingApplicationIds = ref<string[]>([])
  const { deletingApplicationIds, deleteApplication } = useApplicationDeletion()
  let refreshSequence = 0
  const {
    openingApplicationIds,
    openApplication,
  } = useApplicationOpenGuard()

  const statusOptions = computed(() => [
    { label: $t('ProjectApplication.common.enabled'), value: 'enabled' },
    { label: $t('ProjectApplication.common.disabled'), value: 'disabled' },
  ])
  const filterFields = computed<ConditionFilterField[]>(() => [
    createAssetOwnershipField({
      assetType: 'business_application', column: 'id', userId: userStore.userInfo.id,
      createCreatorSelector: createOwnershipCreatorSelector,
    }),
    {
      title: $t('ProjectApplication.create.name'),
      dataIndex: 'name',
      search: {
        type: 'string',
        defaultTermType: 'like',
        componentProps: {
          placeholder: $t('ProjectApplication.list.searchPlaceholder'),
        },
      },
    },
    {
      title: $t('ProjectApplication.create.applicationKind'),
      dataIndex: 'provider',
      search: {
        type: 'select',
        defaultTermType: 'in',
        termTypeOptions: ['in', 'nin'],
        options: getApplicationProviderOptions($t),
      },
    },
    {
      title: $t('ProjectApplication.detail.status'),
      dataIndex: 'state',
      search: {
        type: 'select',
        defaultTermType: 'eq',
        options: statusOptions,
        componentProps: {
          placeholder: $t('ProjectApplication.list.allStatus'),
        },
      },
    },
  ])
  const hasFilters = computed(() => filters.value.terms.length > 0)

  // 快捷入口先挂载列表，再把一次性路由动作转换为本页创建弹窗状态。
  watch(() => route.query.action, (action) => {
    if (action !== 'create') return
    openCreate()
    const { action: _action, ...query } = route.query
    void router.replace({ query })
  }, { immediate: true })

  const cardItems = computed(() => store.applications.map(application => ({
    application,
    template: store.templates.find(item => item.id === application.templateId) || {
      id: application.templateId,
      name: application.templateId,
      code: application.templateId,
      description: '',
      status: 'disabled' as const,
      statusText: '',
      sortIndex: 0,
      layoutVariant: 'application' as const,
      layout: 'side',
      disabled: true,
    },
  })))

  /** 筛选和刷新可以重叠，仅最新请求更新加载和错误状态。 */
  const refresh = async () => {
    const sequence = ++refreshSequence
    loading.value = true
    loadFailed.value = false
    try {
      await store.loadApplications(filters.value)
    } catch {
      if (sequence === refreshSequence) loadFailed.value = true
    } finally {
      if (sequence === refreshSequence) loading.value = false
    }
  }

  onMounted(() => { void refresh() })

  /** 应用筛选不依赖 URL 中的项目参数。 */
  const handleSearch = ({ filter }: ConditionFilterChangePayload) => {
    filters.value = filter
    void refresh()
  }

  onMounted(() => store.loadTemplates().catch(() => undefined))

  /** 按应用 ID 打开详情。 */
  const openDetail = (id: string) => {
    if (actions.value.edit) menuStore.jumpPage(`${permission}/Detail`, { params: { id } })
  }

  /** 更新应用启停状态，防止重复提交。 */
  const toggleApplicationStatus = async (application: ProjectApplication) => {
    if (!actions.value.toggleStatus) return
    if (updatingApplicationIds.value.includes(application.id) || deletingApplicationIds.has(application.id)) return
    const actionKey = application.status === 'enabled' ? 'disable' : 'enable'
    const nextStatus = application.status === 'enabled' ? 'disabled' : 'enabled'
    updatingApplicationIds.value = [...updatingApplicationIds.value, application.id]
    try {
      const updated = await store.updateApplication(application.id, { status: nextStatus })
      if (updated) {
        onlyMessage($t('ProjectApplication.detail.statusSuccess', {
          action: $t(`ProjectApplication.common.${actionKey}`),
          name: updated.name,
        }))
      }
    } finally {
      updatingApplicationIds.value = updatingApplicationIds.value.filter(id => id !== application.id)
    }
  }

  /** 删除成功后使用当前筛选条件重新查询，避免旧查询结果回填已删除的卡片。 */
  const handleDelete = async (application: ProjectApplication) => {
    if (!actions.value.remove) return
    const { id } = application
    if (updatingApplicationIds.value.includes(id) || openingApplicationIds.value.includes(id)) return
    if (await deleteApplication(application)) await refresh()
  }

  /** 创建完成后关闭弹窗并刷新应用列表。 */
  const handleCreated = () => {
    createOpen.value = false
    void refresh()
  }

  return {
    permission,
    actions,
    canCreate,
    openCreate,
    loading,
    loadFailed,
    createOpen,
    filterFields,
    hasFilters,
    cardItems,
    updatingApplicationIds,
    openingApplicationIds,
    deletingApplicationIds,
    openApplication,
    refresh,
    handleSearch,
    openDetail,
    toggleApplicationStatus,
    handleDelete,
    handleCreated,
  }
}
