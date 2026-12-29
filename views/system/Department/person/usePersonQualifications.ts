import dayjs from 'dayjs'
import { computed, onScopeDispose, ref, watch } from 'vue'
import { isAxiosError } from 'axios'
import { useI18n } from 'vue-i18n'
import { onlyMessage } from '@jetlinks-web-core/utils'
import { useAuthStore } from '@jetlinks-web-core/store/auth'
import {
  createPersonQualification, deletePersonQualification, queryPersonQualifications,
  readPersonQualificationAttachment, updatePersonQualification,
  type PersonQualification, type PersonQualificationDraft,
} from '@authentication-manager-ui/api/system/person'
import { personPermissions } from './permissions'

type WriteResponse = { success?: boolean; status?: number | string; result?: unknown }

export function usePersonQualifications(personId: string, readOnly: () => boolean = () => false) {
  const { t } = useI18n()
  const auth = useAuthStore()
  const canSave = computed(() => !readOnly() && auth.hasPermission(personPermissions.save))
  const canDelete = computed(() => !readOnly() && auth.hasPermission(personPermissions.delete))
  const records = ref<PersonQualification[]>([])
  const page = ref(1)
  const pageSize = 8
  const total = ref(0)
  const revision = ref(0)
  const loading = ref(true)
  const loadError = ref<string>()
  const writeError = ref<string>()
  const editor = ref<{ record?: PersonQualification }>()
  const writing = ref(false)
  let disposed = false
  onScopeDispose(() => { disposed = true })

  function text(key: string, values: Record<string, string | number> = {}) {
    return t('Department.person.qualification.' + key, values)
  }

  watch([page, revision], async ([currentPage], _, onCleanup) => {
    const controller = new AbortController()
    onCleanup(() => controller.abort())
    loading.value = true
    loadError.value = undefined
    try {
      const response = await queryPersonQualifications(personId, currentPage - 1, pageSize, controller.signal)
      if (controller.signal.aborted) return
      if (!response?.success || !response.result) {
        loadError.value = Number(response?.status) === 403 ? 'loadForbidden' : 'loadFailed'
        return
      }
      const lastPage = Math.max(1, Math.ceil(response.result.total / pageSize))
      if (currentPage > lastPage) {
        page.value = lastPage
        return
      }
      records.value = response.result.data
      total.value = response.result.total
    } catch (error) {
      if (!controller.signal.aborted) {
        loadError.value = isAxiosError(error) && error.response?.status === 403 ? 'loadForbidden' : 'loadFailed'
      }
    } finally {
      if (!controller.signal.aborted) loading.value = false
    }
  }, { immediate: true })

  function retry() {
    revision.value += 1
  }

  function changePage(value: number) {
    details.value = undefined
    page.value = value
  }

  const details = ref<PersonQualification>()
  const attachmentPage = ref(1)
  const attachment = computed(() => details.value?.attachments?.[attachmentPage.value - 1])
  const imageUrl = ref<string>()
  const previewFailed = ref(false)

  function openDetails(record: PersonQualification) {
    attachmentPage.value = 1
    details.value = record
  }

  watch(attachment, async (file, _, onCleanup) => {
    previewFailed.value = false
    if (!file) return
    const controller = new AbortController()
    onCleanup(() => {
      controller.abort()
      if (imageUrl.value) URL.revokeObjectURL(imageUrl.value)
      imageUrl.value = undefined
    })
    try {
      const blob = await readPersonQualificationAttachment(file.id, controller.signal)
      if (!controller.signal.aborted) imageUrl.value = URL.createObjectURL(blob)
    } catch {
      if (!controller.signal.aborted) previewFailed.value = true
    }
  })

  function openEditor(record?: PersonQualification) {
    if (!canSave.value || writing.value) return
    writeError.value = undefined
    editor.value = { record }
  }

  const names = ref<string[]>([])
  watch(editor, async (current, _, onCleanup) => {
    if (!current) return
    const unique = new Set(records.value.map(item => item.name))
    names.value = [...unique]
    if (total.value <= records.value.length) return
    const controller = new AbortController()
    onCleanup(() => controller.abort())
    try {
      for (let index = 0; index * pageSize < total.value; index++) {
        if (index === page.value - 1) continue
        const result = await queryPersonQualifications(personId, index, pageSize, controller.signal)
        if (controller.signal.aborted || !result.success || !result.result?.data.length) break
        result.result.data.forEach(item => unique.add(item.name))
        names.value = [...unique]
      }
    } catch {
      // Suggestions are optional. Manual entry remains available.
    }
  })

  function closeEditor() {
    if (writing.value) return
    editor.value = undefined
    writeError.value = undefined
  }

  async function write(request: () => Promise<WriteResponse | undefined>, name: string, message: string) {
    if (writing.value) return false
    writing.value = true
    writeError.value = undefined
    try {
      const response = await request()
      if (disposed) return false
      if (!response?.success || response.result === false) {
        writeError.value = Number(response?.status) === 403 ? 'writeForbidden' : 'writeFailed'
        return false
      }
      onlyMessage(text(message, { name }))
      return true
    } catch (error) {
      if (!disposed) {
        writeError.value = isAxiosError(error) && error.response?.status === 403 ? 'writeForbidden' : 'writeFailed'
      }
      return false
    } finally {
      if (!disposed) writing.value = false
    }
  }

  async function save(draft: PersonQualificationDraft) {
    if (!canSave.value || !editor.value) return
    const record = editor.value.record
    const saved = await write(
      () => record ? updatePersonQualification(record.id, draft) : createPersonQualification(personId, draft),
      draft.name,
      'saved',
    )
    if (!saved || disposed) return
    editor.value = undefined
    if (!record) changePage(1)
    retry()
  }

  async function changeRecord(record: PersonQualification, action: 'void' | 'delete') {
    const deleting = action === 'delete'
    if (deleting ? !canDelete.value : !canSave.value || record.state === 'void') return
    const saved = await write(
      () => deleting ? deletePersonQualification(record.id) : updatePersonQualification(record.id, { state: 'void' }),
      record.name,
      deleting ? 'deleted' : 'voided',
    )
    if (!saved || disposed) return
    if (deleting && details.value?.id === record.id) details.value = undefined
    retry()
  }

  watch(canSave, allowed => { if (!allowed) closeEditor() })

  function status(record: PersonQualification) {
    if (record.state === 'void') return { label: text('void'), color: undefined }

    // Expiration describes the current validity period. The persisted state stays normal until explicitly voided.
    const now = Date.now()
    if (record.validTo != null && record.validTo < now) return { label: text('expired'), color: 'red' }
    if (record.validFrom != null && record.validFrom > now) return { label: text('upcoming'), color: 'gold' }
    return { label: text('normal'), color: 'green' }
  }

  function validity(record: PersonQualification) {
    const from = record.validFrom == null ? undefined : dayjs(record.validFrom).format('YYYY-MM-DD HH:mm')
    const to = record.validTo == null ? undefined : dayjs(record.validTo).format('YYYY-MM-DD HH:mm')
    if (from && to) return text('period', { from, to })
    if (from) return text('periodFrom', { from })
    if (to) return text('periodTo', { to })
    return text('permanent')
  }

  return {
    text, canSave, canDelete, names, records, page, pageSize, total, loading, loadError, writeError,
    editor, writing, retry, changePage, openEditor, closeEditor, save, changeRecord, status, validity,
    openDetails, details, attachmentPage, attachment, imageUrl, previewFailed,
  }
}
