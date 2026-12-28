import { computed, onActivated, onDeactivated, onMounted, onScopeDispose, ref, watch } from 'vue'
import { message } from 'ant-design-vue'
import { useI18n } from 'vue-i18n'
import { useAuthStore } from '@jetlinks-web-core/store/auth'
import { useUserStore } from '@jetlinks-web-core/store/user'
import { isEqual } from 'lodash-es'
import { getApplicationAccessContext } from '@jetlinks-web-core/utils/request-context'
import {
  errorStatus, loadIdentitySettings, queryIdentityChannel, saveIdentityChannel, saveLoginPolicy,
  type LoginPolicy, type Provider,
} from '../../../api/system/identity'
import { channelPayload, channelProviders, selectProvider, type ChannelDraft } from './identitySettings'

/** 基础配置页独立管理策略和渠道草稿。切换会话或离开缓存页后清掉凭据，旧请求不再回写。 */
export function useLoginSettings() {
  const auth = useAuthStore()
  const user = useUserStore()
  const { t } = useI18n()
  const canEdit = computed(() => auth.hasPermission('system/Basis:update'))
  const settings = ref<Awaited<ReturnType<typeof loadIdentitySettings>>>()
  const policy = ref<LoginPolicy>()
  const draft = ref<ChannelDraft>()
  const channel = computed(() => draft.value && settings.value?.channels[draft.value.provider])
  const candidates = computed(() => draft.value && channel.value ? channelProviders(draft.value.provider, channel.value) : [])
  const queryCommand = computed(() => draft.value && canEdit.value ? queryIdentityChannel(draft.value.provider) : undefined)
  const selected = computed(() => candidates.value.find(item => item.id === draft.value?.channelProvider))
  const loading = ref(false)
  const saving = ref(false)
  const error = ref('')
  let active = false
  let revision = 0
  let context: ReturnType<typeof getApplicationAccessContext> | undefined

  function cancel() {
    if (saving.value) return
    policy.value = undefined
    draft.value = undefined
    error.value = ''
  }

  function clear() {
    revision++
    context = undefined
    loading.value = saving.value = false
    settings.value = undefined
    cancel()
  }

  async function reload() {
    // 首次读取同时探测部署能力，旧部署和无权限的账号不闪现设置卡片。
    const showLoading = !!(settings.value || error.value)
    clear()
    context = getApplicationAccessContext()
    const request = revision
    loading.value = showLoading
    try {
      const result = await loadIdentitySettings()
      if (revision === request) settings.value = result
    } catch {
      if (revision === request) error.value = 'loadFailed'
    } finally {
      if (revision === request) loading.value = false
    }
  }

  function editPolicy() {
    if (!canEdit.value || !settings.value || draft.value) return
    const { version, channels } = settings.value.policy
    policy.value = { version, channels: { ...channels } }
  }

  function editChannel(provider: Provider) {
    const status = settings.value?.channels[provider]
    if (!canEdit.value || !status || policy.value) return
    draft.value = {
      provider, mode: status.mode, configuration: {}, template: {}, customText: false, channelProvider: '',
    }
    selectProvider(draft.value, candidates.value[0]?.id ?? '')
  }

  async function save() {
    const current = settings.value
    if (!canEdit.value || !current || saving.value || error.value === 'conflict') return
    if (!isEqual(context, getApplicationAccessContext())) return reload()
    const request = revision
    saving.value = true
    error.value = ''
    try {
      if (draft.value && channel.value) {
        const { provider } = draft.value
        const payload = channelPayload(draft.value, channel.value.version, selected.value)
        if (provider === 'email' && payload.mode === 'custom') {
          const port = payload.configuration.port
          if (typeof port !== 'number' || !Number.isInteger(port) || port < 1 || port > 65535 ||
            /[{}]/.test(payload.template.subject ?? '')) {
            error.value = 'invalid'
            return
          }
        }
        const result = await saveIdentityChannel(provider, payload)
        if (revision !== request) return
        current.channels[provider] = result
        draft.value = undefined
      } else if (policy.value) {
        const result = await saveLoginPolicy(policy.value)
        if (revision !== request) return
        current.policy = result
        policy.value = undefined
      } else return
      message.success(t('Basis.identity.saved'))
    } catch (err) {
      if (revision !== request) return
      const status = errorStatus(err)
      if (status === 403 || status === 404) return reload()
      error.value = status === 409 ? 'conflict' : status === 400 ? 'invalid' : 'saveFailed'
    } finally {
      if (revision === request) saving.value = false
    }
  }

  function activate() {
    if (active) return
    active = true
    void reload()
  }

  function leave() {
    active = false
    clear()
  }

  onMounted(activate)
  onActivated(activate)
  onDeactivated(leave)
  onScopeDispose(leave)
  watch(() => user.userInfo.id, () => { if (active) void reload() })
  watch(canEdit, allowed => { if (!allowed && active) void reload() })
  return { settings, policy, draft, channel, candidates, selected, queryCommand, canEdit, loading, saving, error, reload, editPolicy, editChannel, cancel, save }
}
