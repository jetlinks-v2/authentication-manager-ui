import { computed, onActivated, onBeforeUnmount, onDeactivated, onMounted, ref } from 'vue'
import { useAuthStore } from '@jetlinks-web-core/store/auth'
import { useMenuStore } from '@jetlinks-web-core/store/menu'
import type { ConditionFilterTerm } from '@jetlinks-web-core/components/ConditionFilter'
import { listPreProvisionChannels, type ThirdPartyUserSyncChannel } from '@authentication-manager-ui/api/system/thirdPartyUserSync'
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
  CHANNEL_HEALTH_STATUS,
  HEALTH_POLL_INITIAL_MS,
  HEALTH_POLL_MAX_MS,
  THIRD_PARTY_PERMISSION,
  THIRD_PARTY_ROUTE,
} from './constants'
import {
  filterConfigs,
  fromApplication,
  isSupportedApplication,
  toApplicationPayload,
  type LoginConfig,
  type LoginConfigDraft,
  type MethodFilter,
} from './model'

const permission = THIRD_PARTY_PERMISSION.base

function useLoginPermission() {
  const auth = useAuthStore()
  // 既有 save 同时授权新增、编辑和启停，提交时重新读取以响应权限撤回。
  const canSave = computed(() => auth.hasPermission(THIRD_PARTY_PERMISSION.save))
  const canDelete = computed(() => auth.hasPermission(THIRD_PARTY_PERMISSION.delete))
  return { canSave, canDelete }
}

export function useThirdPartyLogin() {
  const menu = useMenuStore()
  const { canSave, canDelete } = useLoginPermission()
  const records = ref<LoginConfig[]>([])
  const selectedMethod = ref<MethodFilter>('all')
  const filterTerms = ref<ConditionFilterTerm[]>([])
  const loading = ref(true)
  const loaded = ref(false)
  const error = ref(false)
  let listRequest = 0
  const health = ref(new Map<string, ThirdPartyUserSyncChannel['health']>())
  let healthTimer: ReturnType<typeof setTimeout> | undefined

  async function loadHealth(request: number, delay = HEALTH_POLL_INITIAL_MS) {
    const channels = await listPreProvisionChannels({ hiddenError: true }).catch(() => undefined)
    if (request !== listRequest || !channels) return
    health.value = new Map(channels.map(channel => [channel.id, channel.health]))
    if (delay <= HEALTH_POLL_MAX_MS && channels.some(channel => channel.health?.status === CHANNEL_HEALTH_STATUS.unknown && channel.userSync.enabled)) {
      healthTimer = setTimeout(() => void loadHealth(request, delay * 2), delay)
    }
  }

  const visibleRecords = computed(() => filterConfigs(records.value, selectedMethod.value, filterTerms.value))
  const countFor = (method: MethodFilter) => method === 'all'
    ? records.value.length
    : records.value.filter(item => item.method === method).length

  /** 从应用管理读取并筛选当前后端已支持的第三方 SSO 应用。 */
  async function loadRecords() {
    const request = ++listRequest
    clearTimeout(healthTimer)
    health.value.clear()
    void loadHealth(request)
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
      clearTimeout(healthTimer)
      error.value = true
      throw reason
    } finally {
      if (request === listRequest) loading.value = false
    }
  }

  function openCreate() {
    if (!canSave.value) return
    const method = selectedMethod.value
    menu.jumpPage(THIRD_PARTY_ROUTE.save, { query: method === 'all' ? {} : { method } })
  }

  function openEdit(record: LoginConfig, tab?: 'sso' | 'userSync') {
    if (!canSave.value) return
    menu.jumpPage(THIRD_PARTY_ROUTE.save, { query: tab ? { id: record.id, tab } : { id: record.id } })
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

  const refresh = () => loadRecords().catch(() => undefined)
  let reentering = false
  onMounted(refresh)
  onDeactivated(() => {
    reentering = true
    clearTimeout(healthTimer)
    listRequest++
  })
  onActivated(() => {
    if (reentering) void refresh()
  })
  onBeforeUnmount?.(() => {
    clearTimeout(healthTimer)
    listRequest++
  })

  return {
    permission, canSave, canDelete,
    records, selectedMethod, filterTerms, visibleRecords, loading, loaded, error, health,
    countFor, loadRecords, openCreate, openEdit, remove, updateEnabled,
  }
}

export function useLoginEditor() {
  const { canSave } = useLoginPermission()
  const editing = ref<LoginConfig>()
  const loading = ref(false)
  const saving = ref(false)
  const error = ref(false)
  const callbackBasePath = ref('')
  let application: ThirdPartyApplication | undefined
  let revision = 0

  function reset() {
    revision++
    application = undefined
    editing.value = undefined
    callbackBasePath.value = ''
    error.value = false
    loading.value = false
  }

  function loadCallbackBasePath(current: number) {
    void getSystemPaths().then(({ result }) => {
      if (current === revision) callbackBasePath.value = result['base-path']?.replace(/\/+$/, '') || ''
    }).catch(() => undefined)
  }

  async function load(id?: string) {
    reset()
    if (!canSave.value) return
    const current = revision
    if (id === undefined) {
      loadCallbackBasePath(current)
      return
    }
    loading.value = true
    try {
      if (!id) throw new Error()
      const { result, success } = await getThirdPartyApplication(id)
      if (current !== revision || !canSave.value) return
      const config = success !== false && result?.id === id && fromApplication(result, true)
      if (!config) throw new Error()
      application = result
      editing.value = config
      loadCallbackBasePath(current)
    } catch {
      if (current === revision) error.value = true
    } finally {
      if (current === revision) loading.value = false
    }
  }

  async function save(draft: LoginConfigDraft) {
    if (!canSave.value || saving.value || loading.value || error.value) return false
    const current = revision
    saving.value = true
    try {
      const payload = toApplicationPayload(draft, application)
      if (application) {
        const { result, success } = await updateThirdPartyApplication(application.id, payload)
        if (success === false || !result) throw new Error()
      } else {
        const { result, success } = await createThirdPartyApplication(payload)
        if (current !== revision || !canSave.value) return false
        if (success === false) throw new Error()
        if (!result?.id) {
          error.value = true
          throw new Error()
        }
        application = result
      }
      return current === revision && canSave.value
    } finally {
      saving.value = false
    }
  }

  async function reload() {
    if (!canSave.value || !application?.id) return
    const current = revision
    const id = application.id
    try {
      const { result, success } = await getThirdPartyApplication(id)
      if (current !== revision || !canSave.value) return
      const config = success !== false && result?.id === id && fromApplication(result, true)
      if (!config) return
      application = result
      editing.value = config
    } catch {
      // 静默刷新失败时保留当前编辑态，不阻断停留在当前页。
    }
  }

  return { canSave, editing, loading, saving, error, callbackBasePath, load, reload, reset, save }
}
