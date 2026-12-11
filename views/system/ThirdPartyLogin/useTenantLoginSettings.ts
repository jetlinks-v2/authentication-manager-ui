import { onScopeDispose, ref, watch, type WatchSource } from 'vue'
import {
  getLoginNotifyConfigs,
  getLoginNotifyTemplates,
  getTenantLoginSettings,
  updateTenantLoginSetting,
  type LoginNotifyConfig,
  type LoginNotifyTemplate,
  type TenantLoginPolicy,
  type TenantLoginSetting,
} from '@authentication-manager-ui/api/system/tenantLogin'
import type { EnumValue, PagerResult } from '@authentication-manager-ui/api/system/thirdPartyLogin'

const unavailable = (error: unknown) => {
  const status = (error as { response?: { status?: number } })?.response?.status
  return status === 403 || status === 404
}

export function useTenantLoginSettings(scope: WatchSource<string>,
                                       projectId: () => string | undefined = () => undefined,
                                       available: () => boolean = () => true) {
  const settings = ref<TenantLoginSetting[]>([])
  const loading = ref(false)
  const saving = ref(false)
  const failed = ref(false)
  let currentRequest: AbortController | undefined
  let scopeRevision = 0

  async function load() {
    if (!available()) return
    currentRequest?.abort()
    const request = new AbortController()
    currentRequest = request
    loading.value = true
    failed.value = false
    try {
      const response = await getTenantLoginSettings(projectId(), request.signal)
      if (response.success === false || !Array.isArray(response.result)) {
        throw new Error('Tenant login settings unavailable')
      }
      if (!request.signal.aborted) settings.value = response.result
    } catch (error) {
      if (!request.signal.aborted) {
        if (unavailable(error)) settings.value = []
        else failed.value = true
      }
    } finally {
      if (!request.signal.aborted) loading.value = false
    }
  }

  async function save(policy: TenantLoginPolicy) {
    if (!available()) return false
    saving.value = true
    const revision = scopeRevision
    try {
      const response = await updateTenantLoginSetting(policy, projectId())
      if (response.success === false) throw new Error('Tenant login settings update failed')
      if (revision !== scopeRevision) return false
      await load()
      return revision === scopeRevision
    } finally {
      if (revision === scopeRevision) saving.value = false
    }
  }

  watch(scope, () => {
    scopeRevision++
    currentRequest?.abort()
    settings.value = []
    loading.value = false
    saving.value = false
    failed.value = false
    void load()
  }, { immediate: true, flush: 'sync' })
  onScopeDispose(() => {
    scopeRevision++
    currentRequest?.abort()
  })

  return { settings, loading, saving, failed, load, save }
}

const enumValue = (value: string | EnumValue) => typeof value === 'string' ? value : value.value
const records = <T,>(result: PagerResult<T> | T[]) => Array.isArray(result) ? result : result.data

export async function loadLoginNotifyOptions(type: 'sms' | 'email') {
  const [configResponse, templateResponse] = await Promise.all([
    getLoginNotifyConfigs(type), getLoginNotifyTemplates(type),
  ])
  if (configResponse.success === false || templateResponse.success === false) {
    throw new Error('Login notification choices unavailable')
  }
  return {
    configs: records(configResponse.result).filter(item => enumValue(item.type) === type),
    templates: records(templateResponse.result).filter(item => enumValue(item.type) === type),
  }
}

export function matchingLoginTemplates(config: LoginNotifyConfig | undefined, templates: LoginNotifyTemplate[]) {
  return config
    ? templates.filter(item => item.configId === config.id
      && enumValue(item.type) === enumValue(config.type)
      && enumValue(item.provider) === enumValue(config.provider))
    : []
}
