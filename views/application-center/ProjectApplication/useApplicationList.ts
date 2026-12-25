import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { onlyMessage } from '@jetlinks-web-core/utils'
import type { ConditionFilterChangePayload, ConditionFilterField } from '@jetlinks-web-core/components/ConditionFilter'
import { useMenuStore } from '@jetlinks-web-core/store/menu'
import { useAuthStore } from '@jetlinks-web-core/store/auth'
import { applicationMenu, useApplicationActionPermissions } from './applicationPermissions'
import { useApplicationDeletion } from './useApplicationDeletion'
import { useApplicationOpenGuard } from './useApplicationOpenGuard'
import { useProjectApplication } from './useProjectApplication'
import type { ApplicationStatus, ProjectApplication } from './types'
import { createAssetOwnershipField } from '@jetlinks-web-core/components/AssetOwnershipCondition'
import { useUserStore } from '@jetlinks-web-core/store/user'
import { createOwnershipCreatorSelector } from './ownershipSelectors'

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
  const loading = ref(true)
  const loaded = ref(false)
  const loadFailed = ref(false)
  const createOpen = ref(false)
  // 顶部、空状态和路由快捷入口共用按钮授权，不能由菜单访问权限代替。
  const openCreate = () => {
    if (canCreate.value) createOpen.value = true
  }
  watch(canCreate, allowed => {
    if (!allowed) createOpen.value = false
  }, { flush: 'sync' })
  const statusFilter = ref<'all' | ApplicationStatus>('all')
  const filterTerms = ref<ConditionFilterChangePayload['terms']>([])
  const filters = ref<ConditionFilterChangePayload['filter']>({ terms: [] })
  const updatingApplicationIds = ref<string[]>([])
  const { deletingApplicationIds, deleteApplication } = useApplicationDeletion()
  let refreshSequence = 0
  const {
    openingApplicationIds,
    openApplication,
  } = useApplicationOpenGuard()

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
  ])
  const hasFilters = computed(() => statusFilter.value !== 'all' || filters.value.terms.length > 0)

  // 快捷入口先挂载列表，再把一次性路由动作转换为本页创建弹窗状态。
  watch(() => route.query.action, (action) => {
    if (action !== 'create') return
    openCreate()
    const { action: _action, ...query } = route.query
    void router.replace({ query })
  }, { immediate: true })

  // 详情按 ID 写入共享缓存，卡片只展示能匹配到第三方模板的记录。
  const matchingItems = computed(() => {
    const templates = new Map(store.templates.map(item => [item.id, item]))
    return store.applications.flatMap(application => {
      const template = templates.get(application.templateId)
      return template?.provider === 'third-party' ? [{ application, template }] : []
    })
  })

  // 接口按归属和名称返回完整集合，状态仅切换可见卡片，不改变统计范围。
  const statusOptions = computed(() => {
    const all = matchingItems.value.length
    const enabled = matchingItems.value.filter(item => item.application.status === 'enabled').length
    return [
      { value: 'all', payload: { text: $t('ProjectApplication.list.all'), count: all } },
      { value: 'enabled', payload: { text: $t('ProjectApplication.list.enabled'), count: enabled, dot: 'enabled' } },
      { value: 'disabled', payload: { text: $t('ProjectApplication.list.disabled'), count: all - enabled, dot: 'disabled' } },
    ]
  })
  const cardItems = computed(() => statusFilter.value === 'all'
    ? matchingItems.value
    : matchingItems.value.filter(item => item.application.status === statusFilter.value))

  /** 筛选和刷新可以重叠，仅最新请求更新加载和错误状态。 */
  const refresh = async () => {
    const sequence = ++refreshSequence
    loading.value = true
    loadFailed.value = false
    try {
      await store.loadApplications(filters.value)
      if (sequence === refreshSequence) loaded.value = true
    } catch {
      if (sequence === refreshSequence) {
        loaded.value = false
        loadFailed.value = true
      }
    } finally {
      if (sequence === refreshSequence) loading.value = false
    }
  }

  onMounted(() => { void refresh() })

  /** 应用筛选不依赖 URL 中的项目参数。 */
  const handleSearch = ({ filter }: ConditionFilterChangePayload) => {
    // 清空草稿时 ConditionFilter 也会提交空条件，避免重复刷新。
    if (!filter.terms.length && !filters.value.terms.length) return
    filters.value = filter
    return refresh()
  }

  const clearFilters = () => {
    statusFilter.value = 'all'
    filterTerms.value = []
    if (filters.value.terms.length) {
      filters.value = { terms: [] }
      return refresh()
    }
  }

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
    loaded,
    loadFailed,
    createOpen,
    filterFields,
    filterTerms,
    statusFilter,
    statusOptions,
    clearFilters,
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
