import { computed, nextTick, onActivated, onDeactivated, onScopeDispose, reactive, ref, watch } from 'vue'
import type { FormInstance } from 'ant-design-vue'
import { useI18n } from 'vue-i18n'
import { onlyMessage } from '@jetlinks-web-core/utils'
import { useAuthStore } from '@jetlinks-web-core/store/auth'
import { useMenuStore } from '@jetlinks-web-core/store/menu'
import { applicationMenu, hasApplicationEditPermission } from '../applicationPermissions'
import { useProjectApplication } from '../useProjectApplication'
import type { ApplicationTemplate, ProjectApplication, ProjectApplicationDraft } from '../types'
import { useTemplatePreview } from './useTemplatePreview'

interface ApplicationCreateOptions {
  open: () => boolean
  embedded: () => boolean
  onOpenChange: (open: boolean) => void
  onCreated: (application: ProjectApplication) => void
}

const isHandledRequestError = (error: unknown) => {
  if (!error || typeof error !== 'object') return false
  const record = error as { isAxiosError?: unknown; response?: unknown; code?: unknown; message?: unknown }
  if (record.isAxiosError === true || record.response !== undefined) return true
  const message = typeof record.message === 'string' ? record.message : ''
  const code = typeof record.code === 'string' ? record.code : ''
  return code === 'verify_canceled' || message === 'verify_canceled' || message.includes('verify_canceled')
}

export const useApplicationCreate = (options: ApplicationCreateOptions) => {
  const { t: $t } = useI18n()
  const menuStore = useMenuStore()
  const authStore = useAuthStore()
  const store = useProjectApplication()
  const formRef = ref<FormInstance>()
  const submitting = ref(false)
  const templatesLoading = ref(false)
  const templatesError = ref(false)
  const templates = ref<ApplicationTemplate[]>([])
  const keyword = ref('')
  const form = reactive<ProjectApplicationDraft>({ name: '', description: '', templateId: '' })
  const iconTypes = ['image/jpeg', 'image/png']
  const iconUploadBorderStyle = {
    border: '1px dashed var(--line-strong)',
    borderRadius: 'var(--r-5)',
  }
  const iconCropperProps = {
    fixedNumber: [1, 1],
    autoCropWidth: 256,
    autoCropHeight: 256,
  }

  const active = ref(true)
  const requestedOpen = computed(() => !options.embedded() || options.open())
  const dialogOpen = computed(() => active.value && requestedOpen.value)
  const templatePreview = useTemplatePreview(() => dialogOpen.value)
  const { preview, closePreview } = templatePreview
  let session = 0
  const isCurrent = (version: number) => version === session && dialogOpen.value
  const canCreate = computed(() => authStore.hasPermission(`${applicationMenu}:add`))

  const visibleTemplates = computed(() => {
    const search = keyword.value.trim().toLowerCase()
    if (!search) return templates.value
    return templates.value.filter(item =>
      item.name.toLowerCase().includes(search) || item.description.toLowerCase().includes(search))
  })
  const templateCounts = computed(() => {
    const disabled = visibleTemplates.value.filter(item => item.disabled).length
    return { enabled: visibleTemplates.value.length - disabled, disabled }
  })
  // 关键词仅影响候选列表，不清除已选择的模板。
  const selectedTemplate = computed(() => templates.value.find(item => item.id === form.templateId && !item.disabled))
  const canSubmit = computed(() => !!form.name.trim() && !!selectedTemplate.value && canCreate.value)
  const statusText = computed(() => {
    if (preview.template) return $t('ProjectApplication.create.previewing', { name: preview.template.name })
    if (templatesError.value) return $t('ProjectApplication.create.retryHint')
    if (templatesLoading.value) return $t('ProjectApplication.create.loading')
    if (!form.name.trim()) return $t(selectedTemplate.value
      ? 'ProjectApplication.create.nameRequired' : 'ProjectApplication.create.nameAndTemplateRequired')
    if (!selectedTemplate.value) return $t('ProjectApplication.create.templateRequired')
    return $t('ProjectApplication.create.selected', { name: selectedTemplate.value.name })
  })

  const rules = computed(() => ({
    name: [
      { required: true, whitespace: true, message: $t('ProjectApplication.create.nameRequired') },
      { max: 30, message: $t('ProjectApplication.create.nameLength') },
    ],
    templateId: [{ required: true, message: $t('ProjectApplication.create.templateRequired') }],
  }))

  const loadTemplates = async () => {
    if (!dialogOpen.value || templatesLoading.value) return
    const version = session
    templatesLoading.value = true
    templatesError.value = false
    try {
      const values = await store.fetchTemplates()
      if (isCurrent(version)) templates.value = values.filter(item => item.provider === 'third-party')
    } catch {
      if (isCurrent(version)) templatesError.value = true
    } finally {
      if (isCurrent(version)) templatesLoading.value = false
    }
  }

  watch(requestedOpen, open => {
    const version = ++session
    submitting.value = false
    templatesLoading.value = false
    if (!open) return
    templates.value = []
    keyword.value = ''
    Object.assign(form, { name: '', description: '', templateId: '', icon: undefined })
    void nextTick(() => {
      if (isCurrent(version)) formRef.value?.clearValidate()
    })
    void loadTemplates()
  }, { immediate: true, flush: 'sync' })

  onDeactivated(() => {
    if (options.embedded() && options.open()) {
      closeDialog()
      active.value = false
      return
    }
    ++session
    submitting.value = false
    templatesLoading.value = false
    active.value = false
  })
  onActivated(() => {
    active.value = true
    if (requestedOpen.value && !templates.value.length && !templatesLoading.value && !templatesError.value) {
      void loadTemplates()
    }
  })
  onScopeDispose(() => {
    ++session
    active.value = false
  })

  const closeDialog = () => {
    ++session
    if (options.embedded()) options.onOpenChange(false)
    else menuStore.jumpPage(applicationMenu, {})
  }

  const cancelDialog = () => {
    if (preview.template) closePreview()
    else closeDialog()
  }

  const selectPreview = () => {
    if (!preview.template || !dialogOpen.value || preview.template.disabled) return
    form.templateId = preview.template.id
    closePreview()
  }

  const submit = async () => {
    if (!dialogOpen.value || preview.template || submitting.value || !canSubmit.value || templatesLoading.value || templatesError.value) return
    const version = session
    submitting.value = true
    try {
      try {
        await formRef.value?.validate()
      } catch {
        return
      }
      if (!isCurrent(version) || !canSubmit.value || !authStore.hasPermission(`${applicationMenu}:add`)) return
      const application = await store.createApplication({
        ...form,
        name: form.name.trim(),
        description: form.description.trim(),
      }, selectedTemplate.value)
      if (!isCurrent(version)) return
      onlyMessage($t('ProjectApplication.create.success', { name: application.name }))
      options.onCreated(application)
      if (!options.embedded() && hasApplicationEditPermission()) {
        menuStore.jumpPage(`${applicationMenu}/Detail`, { params: { id: application.id } })
      } else closeDialog()
    } catch (error) {
      // Axios 网络/HTTP 异常由全局请求拦截器提示，verify_canceled 为用户主动取消二次验证，均不重复弹错。
      if (isCurrent(version) && !isHandledRequestError(error)) {
        onlyMessage((error instanceof Error && error.message) || $t('ProjectApplication.create.failed'), 'error')
      }
    } finally {
      if (isCurrent(version)) submitting.value = false
    }
  }

  return {
    ...templatePreview,
    templates,
    visibleTemplates,
    templateCounts,
    keyword,
    formRef,
    submitting,
    templatesLoading,
    templatesError,
    loadTemplates,
    form,
    iconTypes,
    iconUploadBorderStyle,
    iconCropperProps,
    dialogOpen,
    canCreate,
    canSubmit,
    statusText,
    rules,
    cancelDialog,
    selectPreview,
    submit,
  }
}
