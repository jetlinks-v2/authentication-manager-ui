import { computed, onScopeDispose, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useMenuStore } from '@jetlinks-web-core/store/menu'
import { useAuthStore } from '@jetlinks-web-core/store/auth'
import { onlyMessage } from '@jetlinks-web-core/utils'
import { componentsRegistry } from '@jetlinks-web-core/utils/components-registry'
import type { StatusTagStatus } from '@jetlinks-web-core/components'
import {
  buildQueryFilter,
  decodeConditionFilterQuery,
  encodeConditionFilterQuery,
  type ConditionFilterChangePayload,
  type ConditionFilterField,
  type ConditionTerm,
} from '@jetlinks-web-core/components/ConditionFilter'
import {
  deleteApplicationTemplate,
  queryApplicationTemplates,
  updateApplicationTemplateStatus,
  type BusinessApplicationTemplate,
} from '@authentication-manager-ui/api/application-center/applicationTemplate'

type ConfirmTone = 'info' | 'warn' | 'danger'

interface ProTableRequestContext {
  signal?: AbortSignal
}

const isCancellationError = (error: unknown, signal?: AbortSignal) => {
  const candidate = error as { name?: string; code?: string } | null
  return Boolean(
    signal?.aborted
    || candidate?.name === 'AbortError'
    || candidate?.name === 'CanceledError'
    || candidate?.code === 'ERR_CANCELED',
  )
}

const normalizeState = (value: unknown): string => {
  if (typeof value === 'string') return value.trim()
  if (value && typeof value === 'object') {
    const item = value as Record<string, unknown>
    return String(item.value ?? '').trim()
  }
  return ''
}

const responseErrorMessage = (response: unknown, fallback: string) => {
  if (response && typeof response === 'object' && 'message' in response) {
    const message = String((response as { message?: unknown }).message || '').trim()
    if (message) return message
  }
  return fallback
}

export const useApplicationTemplateList = () => {
  const { t: $t } = useI18n()
  const route = useRoute()
  const router = useRouter()
  const menuStore = useMenuStore()
  const authStore = useAuthStore()
  const permission = 'application-center/Template'
  const canEdit = computed(() => authStore.hasPermission(`${permission}:update`))
  const canToggleStatus = computed(() => authStore.hasPermission(`${permission}:action`))
  const canDelete = computed(() => authStore.hasPermission(`${permission}:delete`))
  const tableRef = ref<Record<string, any>>({})
  const createDialogOpen = ref(false)
  const loadedSuccessfully = ref(false)
  const loadError = ref(false)
  const failedOnFirstPage = ref(false)
  let requestSeq = 0
  let disposed = false

  const thirdPartyApplicationEnabled = !componentsRegistry
    .getRegistry('application-center/Template:application-types')
    .some(item => item.mode === 'hide' && item.target === 'third-party')

  const stateOptions = computed(() => [
    { label: $t('ApplicationTemplate.common.enabled'), value: 'enabled' },
    { label: $t('ApplicationTemplate.common.disabled'), value: 'disabled' },
  ])
  const allProviderOptions = computed(() => [
    { label: $t('ProjectApplication.create.businessApplication'), value: 'official' },
    { label: $t('ProjectApplication.create.thirdPartyApplication'), value: 'third-party' },
  ])
  const visibleProviderOptions = computed(() => (
    thirdPartyApplicationEnabled
      ? allProviderOptions.value
      : allProviderOptions.value.filter(option => option.value !== 'third-party')
  ))

  // 与详情保持一致，未标记类型的历史模板按业务应用展示。
  const getProviderLabel = (provider?: string) =>
    allProviderOptions.value.find(option => option.value === (provider || 'official'))?.label || provider

  const getDisplayName = (row: Partial<BusinessApplicationTemplate>) =>
    String(row.i18nName || row.name || $t('comm.table.empty'))

  const getStateStatus = (value: unknown): StatusTagStatus => {
    const normalized = normalizeState(value)
    if (normalized === 'enabled') return 'success'
    if (normalized === 'disabled') return 'disabled'
    return 'default'
  }

  const getStateText = (value: unknown): string => {
    if (value && typeof value === 'object') {
      const text = String((value as Record<string, unknown>).text || '').trim()
      if (text) return text
    }
    const normalized = normalizeState(value)
    if (normalized === 'enabled') return $t('ApplicationTemplate.common.enabled')
    if (normalized === 'disabled') return $t('ApplicationTemplate.common.disabled')
    return normalized || $t('comm.table.empty')
  }

  // 列宽采用 rem 单位随根字号（16px/18px/28px）等比缩放，保障日文长标签与 4K 宽屏均不溢出或失衡。
  const columns = computed(() => [
    {
      title: $t('ApplicationTemplate.list.identity'),
      dataIndex: 'name',
      key: 'name',
      width: '22rem',
      ellipsis: true,
      scopedSlots: true,
    },
    {
      title: $t('ProjectApplication.create.applicationKind'),
      dataIndex: 'provider',
      key: 'provider',
      width: '12rem',
      ellipsis: true,
      scopedSlots: true,
    },
    {
      title: $t('ApplicationTemplate.field.description'),
      dataIndex: 'description',
      key: 'description',
      ellipsis: true,
      scopedSlots: true,
    },
    {
      title: $t('ApplicationTemplate.field.state'),
      dataIndex: 'state',
      key: 'state',
      width: '8.5rem',
      scopedSlots: true,
    },
    {
      title: $t('ApplicationTemplate.common.action'),
      dataIndex: 'action',
      key: 'action',
      width: '7rem',
      fixed: 'right' as const,
      scopedSlots: true,
    },
  ])

  const filterFields = computed<ConditionFilterField[]>(() => [
    {
      title: $t('ApplicationTemplate.field.name'),
      dataIndex: 'name',
      search: {
        type: 'string',
        defaultTermType: 'like',
        componentProps: { placeholder: $t('ApplicationTemplate.field.namePlaceholder') },
      },
    },
    {
      title: $t('ApplicationTemplate.field.code'),
      dataIndex: 'code',
      search: {
        type: 'string',
        defaultTermType: 'like',
        componentProps: { placeholder: $t('ApplicationTemplate.field.codePlaceholder') },
      },
    },
    {
      title: $t('ApplicationTemplate.field.state'),
      dataIndex: 'state',
      search: {
        type: 'select',
        options: stateOptions.value,
      },
    },
    {
      title: $t('ProjectApplication.create.applicationKind'),
      dataIndex: 'provider',
      search: {
        type: 'select',
        defaultTermType: 'in',
        options: visibleProviderOptions.value,
      },
    },
  ])

  const initialTerms = decodeConditionFilterQuery(route?.query?.q, filterFields.value)
  const filterDraft = ref<ConditionTerm[]>(initialTerms)
  const queryParams = ref<ConditionFilterChangePayload['filter']>({
    terms: buildQueryFilter(initialTerms, filterFields.value).terms || [],
  })
  // 记录最近一次与路由同步的编码值，仅在外部路由变化（如前进/后退）时才回填草稿，避免打断在编输入。
  let lastSyncedQuery = typeof route?.query?.q === 'string'
    ? route.query.q
    : (encodeConditionFilterQuery(initialTerms, filterFields.value) || '')

  if (route?.query) {
    watch(
      () => route.query.q,
      nextQuery => {
        const nextEncoded = typeof nextQuery === 'string' ? nextQuery : ''
        if (nextEncoded === lastSyncedQuery) return
        lastSyncedQuery = nextEncoded
        const decoded = decodeConditionFilterQuery(nextQuery, filterFields.value)
        filterDraft.value = decoded
        queryParams.value = { terms: buildQueryFilter(decoded, filterFields.value).terms || [] }
      },
    )
  }

  onScopeDispose(() => {
    disposed = true
    requestSeq++
  })

  const defaultParams = {
    sorts: [
      { name: 'sortIndex', order: 'asc' },
      { name: 'createTime', order: 'desc' },
    ],
  }

  const refresh = () => tableRef.value?.reload?.()

  const requestTable = async (
    params: Record<string, unknown>,
    context?: ProTableRequestContext,
  ) => {
    const seq = ++requestSeq
    loadError.value = false
    const isFirstPage = Number(params?.pageIndex || 0) === 0
    try {
      const response = await queryApplicationTemplates(
        params,
        context?.signal ? { signal: context.signal } : undefined,
      )
      if (disposed || seq !== requestSeq || context?.signal?.aborted) {
        return response
      }
      if (!response?.success) {
        loadError.value = true
        failedOnFirstPage.value = isFirstPage
        return response
      }
      loadedSuccessfully.value = true
      failedOnFirstPage.value = false
      return response
    } catch (error) {
      if (!disposed && seq === requestSeq && !isCancellationError(error, context?.signal)) {
        loadError.value = true
        failedOnFirstPage.value = isFirstPage
      }
      throw error
    }
  }

  const handleRequestError = () => {
    if (!disposed) loadError.value = true
  }

  const retry = () => {
    loadError.value = false
    if (failedOnFirstPage.value) {
      queryParams.value = { terms: [...(queryParams.value.terms || [])] }
      return
    }
    refresh()
  }

  // 名称与编辑按钮共用入口，点击时复核授权，避免撤销权限后继续打开编辑详情。
  const viewDetail = (row: { id: string }) => {
    if (!canEdit.value) return
    menuStore.jumpPage('application-center/Template/Save', { query: { id: row.id } })
  }

  const confirmDialog = reactive({
    open: false,
    tone: 'info' as ConfirmTone,
    title: '',
    message: '',
    confirmText: '',
    submitting: false,
  })
  let pendingConfirmAction: (() => Promise<void>) | null = null

  const closeConfirm = () => {
    if (confirmDialog.submitting) return
    confirmDialog.open = false
    pendingConfirmAction = null
  }

  const submitConfirm = async () => {
    if (confirmDialog.submitting || !pendingConfirmAction) return
    confirmDialog.submitting = true
    try {
      await pendingConfirmAction()
      if (!disposed) {
        confirmDialog.open = false
        pendingConfirmAction = null
      }
    } catch (error) {
      if (!disposed) {
        onlyMessage(
          error instanceof Error ? error.message || $t('ApplicationTemplate.message.saveFailed') : $t('ApplicationTemplate.message.saveFailed'),
          'error',
        )
      }
    } finally {
      if (!disposed) confirmDialog.submitting = false
    }
  }

  const changeStatus = (row: Record<string, any>, checked: boolean) => {
    if (!canToggleStatus.value || confirmDialog.submitting) return
    const actionLabel = $t(checked ? 'ApplicationTemplate.common.enable' : 'ApplicationTemplate.common.disable')
    const displayName = getDisplayName(row)
    confirmDialog.tone = 'info'
    confirmDialog.title = actionLabel
    confirmDialog.message = $t('ApplicationTemplate.message.confirmChangeStatusNamed', {
      action: actionLabel,
      name: displayName,
    })
    confirmDialog.confirmText = $t('ApplicationTemplate.common.confirm')
    pendingConfirmAction = async () => {
      if (!canToggleStatus.value) return
      row._statusLoading = true
      try {
        const response = await updateApplicationTemplateStatus(row.id, checked ? 'enabled' : 'disabled')
        if (disposed) return
        if (response?.success === false) {
          onlyMessage(responseErrorMessage(response, $t('ApplicationTemplate.message.saveFailed')), 'error')
          return
        }
        row.state = checked ? 'enabled' : 'disabled'
        onlyMessage($t('ApplicationTemplate.message.success'))
        refresh()
      } finally {
        row._statusLoading = false
      }
    }
    confirmDialog.open = true
  }

  const clickDel = (target: string | Partial<BusinessApplicationTemplate>) => {
    if (!canDelete.value || confirmDialog.submitting) return
    const id = typeof target === 'string' ? target : String(target.id || '')
    if (!id) return
    const displayName = typeof target === 'string' ? '' : getDisplayName(target)
    confirmDialog.tone = 'danger'
    confirmDialog.title = $t('ApplicationTemplate.message.deleteTitle')
    confirmDialog.message = displayName
      ? $t('ApplicationTemplate.message.confirmDeleteNamed', { name: displayName })
      : $t('ApplicationTemplate.message.confirmDelete')
    confirmDialog.confirmText = $t('ApplicationTemplate.common.delete')
    pendingConfirmAction = async () => {
      if (!canDelete.value) return
      const response = await deleteApplicationTemplate(id)
      if (disposed) return
      if (response?.success === false) {
        onlyMessage(responseErrorMessage(response, $t('ApplicationTemplate.message.saveFailed')), 'error')
        return
      }
      onlyMessage($t('ApplicationTemplate.message.success'))
      refresh()
    }
    confirmDialog.open = true
  }

  const copyCode = async (code?: string) => {
    const value = String(code || '').trim()
    if (!value) return
    try {
      if (!navigator?.clipboard?.writeText) throw new Error('clipboard unavailable')
      await navigator.clipboard.writeText(value)
      onlyMessage($t('ApplicationTemplate.message.copyCodeSuccess'))
    } catch {
      onlyMessage($t('ApplicationTemplate.message.copyCodeFailed'), 'error')
    }
  }

  const table = {
    openCreateDialog: () => { createDialogOpen.value = true },
    viewDetail,
    handleCreated: (id: string) => {
      createDialogOpen.value = false
      refresh()
      viewDetail({ id })
    },
    // 不把 @change 已转义/加 % 的查询条件回写到 v-model 草稿，仅同步查询体并编码原始草稿到路由 q。
    handleSearch: ({ filter }: ConditionFilterChangePayload) => {
      queryParams.value = { terms: filter.terms }
      if (router?.replace && route?.query) {
        const encoded = encodeConditionFilterQuery(filterDraft.value, filterFields.value) || ''
        if (encoded !== lastSyncedQuery) {
          lastSyncedQuery = encoded
          const nextQuery = { ...route.query }
          if (encoded) nextQuery.q = encoded
          else delete nextQuery.q
          void router.replace({ query: nextQuery })
        }
      }
    },
    handleRequestError,
    retry,
    changeStatus,
    clickDel,
    copyCode,
    refresh,
    closeConfirm,
    submitConfirm,
  }

  return {
    permission,
    canEdit,
    tableRef,
    createDialogOpen,
    loadedSuccessfully,
    loadError,
    filterDraft,
    queryParams,
    columns,
    filterFields,
    defaultParams,
    confirmDialog,
    requestTable,
    getDisplayName,
    getProviderLabel,
    getStateStatus,
    getStateText,
    normalizeState,
    table,
  }
}
