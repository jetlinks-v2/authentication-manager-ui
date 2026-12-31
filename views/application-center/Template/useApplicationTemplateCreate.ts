import { computed, nextTick, onScopeDispose, reactive, ref, watch } from 'vue'
import type { FormInstance } from 'ant-design-vue'
import type { RuleObject } from 'ant-design-vue/es/form/interface'
import { useI18n } from 'vue-i18n'
import { useAuthStore } from '@jetlinks-web-core/store/auth'
import { onlyMessage } from '@jetlinks-web-core/utils'
import { createApplicationTemplate, type I18nMessages } from '@authentication-manager-ui/api/application-center/applicationTemplate'
import { isHttpExternalApplicationUrl } from '../ProjectApplication/applicationConfiguration'
import { unwrapResult } from './Save/menu-config.shared'
import { useApplicationTemplateMedia } from './useApplicationTemplateMedia'

interface TemplateCreateOptions {
  open: () => boolean
  onOpenChange: (open: boolean) => void
  onCreated: (id: string) => void
}

interface TemplateCreateDraft {
  name: string
  description: string
  code: string
  icon: string
  coverImage: string
  provider: 'official' | 'third-party'
  redirectUri: string
  i18nMessages: I18nMessages
}

const CREATE_PERMISSION = 'application-center/Template:add'

const extractErrorMessage = (response: unknown, fallback: string) => {
  if (response && typeof response === 'object' && 'message' in response) {
    const message = String((response as { message?: unknown }).message || '').trim()
    if (message) return message
  }
  return fallback
}

/** 模板只配置应用入口；出站认证和实例回调仍在应用实例中维护。 */
export const useApplicationTemplateCreate = (options: TemplateCreateOptions) => {
  const { t } = useI18n()
  const authStore = useAuthStore()
  const formRef = ref<FormInstance>()
  const loading = ref(false)
  const error = ref('')
  let generation = 0
  const dialogOpen = computed({ get: options.open, set: options.onOpenChange })
  const canCreate = computed(() => authStore.hasPermission(CREATE_PERMISSION))
  const formData = reactive<TemplateCreateDraft>({
    name: '',
    description: '',
    code: '',
    icon: '',
    coverImage: '',
    provider: 'official',
    redirectUri: '',
    i18nMessages: {},
  })
  const media = useApplicationTemplateMedia(formData, () => loading.value)
  const busy = computed(() => loading.value || media.mediaBusy.value)
  const thirdParty = computed(() => formData.provider === 'third-party')

  // 与详情基本信息保持同一校验口径，同步覆盖非当前语言译文长度与纯空格拦截。
  const validateI18nText = (field: 'name' | 'description') => {
    const value = formData[field].trim()
    if (!value) return t(`ApplicationTemplate.message.${field}Required`)
    const limit = field === 'name' ? 64 : 512
    const translations = Object.values(formData.i18nMessages[field] || {})
    return value.length > limit || translations.some(text => text.length > limit)
      ? t(`ApplicationTemplate.message.${field}MaxLength`)
      : ''
  }

  const rules = computed<Record<string, RuleObject[]>>(() => ({
    name: [
      {
        required: true,
        whitespace: true,
        trigger: 'blur',
        validator: async () => {
          const message = validateI18nText('name')
          if (message) throw new Error(message)
        },
      },
    ],
    description: [
      {
        required: true,
        whitespace: true,
        trigger: 'blur',
        validator: async () => {
          const message = validateI18nText('description')
          if (message) throw new Error(message)
        },
      },
    ],
    code: [
      { required: true, whitespace: true, message: t('ApplicationTemplate.message.codeRequired'), trigger: 'blur' },
      { max: 64, message: t('ApplicationTemplate.message.codeMaxLength'), trigger: 'blur' },
      { pattern: /^[a-zA-Z0-9_-]+$/, message: t('ApplicationTemplate.message.codeFormat'), trigger: 'blur' },
    ],
    icon: [{ max: 256, message: t('ApplicationTemplate.message.iconMaxLength'), trigger: 'change' }],
    coverImage: [{ max: 1024, message: t('ApplicationTemplate.message.coverImageMaxLength'), trigger: 'change' }],
    redirectUri: thirdParty.value ? [
      { required: true, whitespace: true, message: t('ApplicationTemplate.parameters.redirectUriRequired'), trigger: 'blur' },
      {
        validator: async (_rule, value: string) => {
          if (!value?.trim()) return
          const address = value.trim()
          if (isHttpExternalApplicationUrl(address)) {
            const url = new URL(address)
            if (url.hostname && !url.username && !url.password) return
          }
          throw new Error(t('ApplicationTemplate.parameters.redirectUriInvalid'))
        },
        trigger: 'blur',
      },
    ] : [],
  }))

  const resetForm = () => {
    formData.name = ''
    formData.description = ''
    formData.code = ''
    formData.icon = ''
    formData.coverImage = ''
    formData.provider = 'official'
    formData.redirectUri = ''
    formData.i18nMessages = {}
    error.value = ''
    media.resetMedia()
  }

  watch(() => formData.provider, () => {
    formData.redirectUri = ''
    formRef.value?.clearValidate('redirectUri')
  })

  watch(options.open, async () => {
    generation++
    loading.value = false
    resetForm()
    await nextTick()
    formRef.value?.clearValidate()
  }, { immediate: true, flush: 'sync' })

  onScopeDispose(() => {
    generation++
  })

  const handleOk = async () => {
    if (busy.value || !options.open() || !canCreate.value) return
    const current = generation
    loading.value = true
    error.value = ''
    try {
      try {
        await formRef.value?.validate()
      } catch {
        return
      }
      const nameInvalid = validateI18nText('name')
      if (nameInvalid) {
        onlyMessage(nameInvalid, 'error')
        return
      }
      const descInvalid = validateI18nText('description')
      if (descInvalid) {
        onlyMessage(descInvalid, 'error')
        return
      }
      if (current !== generation || !options.open() || !canCreate.value || media.mediaBusy.value) return

      const name = formData.name.trim()
      const description = formData.description.trim()
      const code = formData.code.trim()
      const response: unknown = await createApplicationTemplate({
        name,
        description,
        code,
        ...(formData.icon ? { icon: formData.icon } : {}),
        ...(formData.coverImage ? { coverImage: formData.coverImage } : {}),
        provider: formData.provider,
        i18nMessages: formData.i18nMessages,
        ...(thirdParty.value
          ? { configuration: { redirectUri: formData.redirectUri.trim() } }
          : { layoutVariant: 'application' as const }),
        state: 'enabled',
      })
      if (current !== generation || !options.open()) return
      if (response && typeof response === 'object' && 'success' in response && (response as { success?: unknown }).success === false) {
        error.value = extractErrorMessage(response, t('ApplicationTemplate.message.saveFailed'))
        return
      }
      const saved = unwrapResult<unknown>(response, undefined)
      const id = typeof saved === 'string'
        ? saved
        : typeof saved === 'object' && saved !== null && 'id' in saved && typeof saved.id === 'string'
          ? saved.id
          : undefined
      onlyMessage(t('ApplicationTemplate.message.success'))
      dialogOpen.value = false
      if (id) options.onCreated(id)
    } catch (cause) {
      if (current === generation) {
        error.value = cause instanceof Error
          ? cause.message || t('ApplicationTemplate.message.saveFailed')
          : t('ApplicationTemplate.message.saveFailed')
      }
    } finally {
      if (current === generation) loading.value = false
    }
  }

  return {
    dialogOpen, formRef, formData, thirdParty, rules, loading, busy, error, canCreate, ...media, handleOk,
  }
}
