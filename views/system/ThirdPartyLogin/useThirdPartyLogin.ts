import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useAuthStore } from '@jetlinks-web-core/store/auth'
import type { ConditionFilterTerm } from '@jetlinks-web-core/components/ConditionFilter'
import {
  createThirdPartyApplication,
  deleteThirdPartyApplication,
  getThirdPartyApplication,
  getSystemPaths,
  queryThirdPartyApplications,
  updateThirdPartyApplication,
  updateThirdPartyApplicationState,
  type ThirdPartyApplication,
} from '@authentication-manager-ui/api/system/thirdPartyLogin'
import {
  filterConfigs,
  fromApplication,
  isSupportedApplication,
  toApplicationPayload,
  type LoginConfig,
  type LoginConfigDraft,
  type LoginMethod,
  type MethodFilter,
} from './model'

export function useThirdPartyLogin() {
  const auth = useAuthStore()
  const permission = 'system/ThirdPartyLogin'
  // 既有 save 同时授权新增、编辑和启停，提交时重新读取以响应权限撤回。
  const canSave = computed(() => auth.hasPermission(permission + ':save'))
  const canDelete = computed(() => auth.hasPermission(permission + ':delete'))
  const records = ref<LoginConfig[]>([])
  const selectedMethod = ref<MethodFilter>('all')
  const filterTerms = ref<ConditionFilterTerm[]>([])
  const drawerOpen = ref(false)
  const editing = ref<LoginConfig>()
  const editingApplication = ref<ThirdPartyApplication>()
  const creatingMethod = ref<LoginMethod>('wechat')
  const loading = ref(true)
  let listRequest = 0
  const saving = ref(false)
  const error = ref(false)
  const callbackBasePath = ref('')
  const loaded = ref(false)
  const detailLoading = ref(false)
  const detailError = ref(false)
  const detailSessionId = ref(0)
  const detailRecord = ref<LoginConfig>()

  const visibleRecords = computed(() => filterConfigs(records.value, selectedMethod.value, filterTerms.value))
  const countFor = (method: MethodFilter) => method === 'all'
    ? records.value.length
    : records.value.filter(item => item.method === method).length

  /** 从应用管理读取并筛选当前后端已支持的第三方 SSO 应用。 */
  async function loadRecords() {
    const request = ++listRequest
    loading.value = true
    error.value = false
    try {
      const response = await queryThirdPartyApplications()
      if (request !== listRequest) return
      if (response.success === false) throw new Error()
      records.value = response.result.data
        .filter(isSupportedApplication)
        .map(item => fromApplication(item))
        .filter((item): item is LoginConfig => Boolean(item))
      loaded.value = true
    } catch (reason) {
      if (request !== listRequest) return
      error.value = true
      throw reason
    } finally {
      if (request === listRequest) loading.value = false
    }
  }

  async function loadCallbackBasePath() {
    try {
      const response = await getSystemPaths()
      if (response.success === false) throw new Error()
      callbackBasePath.value = response.result['base-path']?.replace(/\/+$/, '') || ''
    } catch {
      console.warn('Unable to load the SSO callback base path')
      callbackBasePath.value = ''
    }
  }

  function closeDrawer() {
    drawerOpen.value = false
    detailSessionId.value++
    detailRecord.value = undefined
    detailLoading.value = false
    detailError.value = false
    editing.value = undefined
    editingApplication.value = undefined
  }

  function openCreate() {
    if (!canSave.value || saving.value) return
    closeDrawer()
    creatingMethod.value = selectedMethod.value === 'all' ? 'wechat' : selectedMethod.value
    drawerOpen.value = true
  }

  /** 先打开抽屉，再按会话代次回填完整配置，避免详情请求阻塞主表。 */
  async function openEdit(record: LoginConfig) {
    if (!canSave.value || saving.value) return
    detailRecord.value = record
    editing.value = record
    editingApplication.value = undefined
    drawerOpen.value = true
    return loadEditDetail()
  }

  async function loadEditDetail() {
    const session = ++detailSessionId.value
    const record = detailRecord.value
    if (!record) return
    detailLoading.value = true
    detailError.value = false
    try {
      const response = await getThirdPartyApplication(record.id)
      if (session !== detailSessionId.value || !drawerOpen.value) return
      if (!canSave.value) return closeDrawer()
      if (response.success === false || response.result?.id !== record.id) throw new Error()
      const config = fromApplication(response.result, true)
      if (!config) throw new Error('Unsupported SSO configuration')
      editingApplication.value = response.result
      editing.value = config
    } catch {
      if (session === detailSessionId.value) detailError.value = true
    } finally {
      if (session === detailSessionId.value) detailLoading.value = false
    }
  }

  function retryEdit() {
    if (drawerOpen.value && canSave.value && detailRecord.value && !detailLoading.value) return loadEditDetail()
  }

  /** 新增或更新现有应用 SSO 配置，成功后刷新服务端列表。 */
  async function save(draft: LoginConfigDraft): Promise<boolean> {
    if (!drawerOpen.value || !canSave.value || saving.value || detailLoading.value || detailError.value) return false
    if (editing.value && editingApplication.value?.id !== editing.value.id) return false
    const session = detailSessionId.value
    saving.value = true
    try {
      const payload = toApplicationPayload(draft, editingApplication.value)
      const response = editing.value
        ? await updateThirdPartyApplication(editing.value.id, payload)
        : await createThirdPartyApplication(payload)
      if (response.success === false || response.result === false) throw new Error()
      if (session === detailSessionId.value) closeDrawer()
      await loadRecords().catch(() => undefined)
      return true
    } finally {
      saving.value = false
    }
  }

  /** 删除应用后重新读取列表，避免保留服务端已失效的数据。 */
  async function remove(record: LoginConfig) {
    if (!canDelete.value || record.enabled) return false
    const response = await deleteThirdPartyApplication(record.id)
    if (response.success === false) throw new Error()
    await loadRecords()
    return true
  }

  /** 启停直接复用应用管理的 state 局部更新语义。 */
  async function updateEnabled(id: string, enabled: boolean) {
    if (!canSave.value) return false
    const response = await updateThirdPartyApplicationState(id, enabled ? 'enabled' : 'disabled')
    if (response.success === false || response.result === false) throw new Error()
    await loadRecords()
    return true
  }

  onMounted(() => {
    onBeforeUnmount(() => {
      listRequest++
      closeDrawer()
    })
    void loadRecords().catch(() => undefined)
    void loadCallbackBasePath()
  })

  return {
    closeDrawer, permission, canSave, canDelete,
    records, selectedMethod, filterTerms, visibleRecords, drawerOpen, editing, creatingMethod,
    loading, saving, error, callbackBasePath, loaded, detailLoading, detailError, detailSessionId,
    countFor, loadRecords, openCreate, openEdit, retryEdit, save, remove, updateEnabled,
  }
}
