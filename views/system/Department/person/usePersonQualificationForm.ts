import dayjs, { type Dayjs } from 'dayjs'
import { computed, reactive, ref } from 'vue'
import type { UploadChangeParam, UploadProps } from 'ant-design-vue'
import { createFileUploadCustomRequest } from '@jetlinks-web-core/components/Upload/utils'
import type {
  PersonQualification, PersonQualificationAttachment, PersonQualificationDraft,
} from '@authentication-manager-ui/api/system/person'

type FileItem = NonNullable<UploadProps['fileList']>[number]

function attachmentFrom(response: unknown, fallbackName: string): PersonQualificationAttachment | undefined {
  if (!response || typeof response !== 'object' || !('result' in response)) return
  if ('success' in response && response.success === false) return
  const result = response.result
  if (!result || typeof result !== 'object' || !('id' in result) || typeof result.id !== 'string' || !result.id) return
  const name = 'name' in result && typeof result.name === 'string' && result.name ? result.name : fallbackName
  return { id: result.id, name }
}

export function usePersonQualificationForm(
  record: PersonQualification | undefined,
  onSubmit: (draft: PersonQualificationDraft) => void,
) {
  const originalStart = record?.validFrom == null ? undefined : dayjs(record.validFrom)
  const originalExpiry = record?.validTo == null ? undefined : dayjs(record.validTo)
  const draft = reactive<{
    name: string; certificateNo: string; type?: string; issuerName?: string; description?: string;
    validFrom?: Dayjs; validTo?: Dayjs;
  }>({
    name: record?.name ?? '',
    certificateNo: record?.certificateNo ?? '',
    ...(record ? {
      type: record.type ?? '',
      issuerName: record.issuerName ?? '',
      description: record.description ?? '',
    } : {}),
    validFrom: originalStart,
    validTo: originalExpiry,
  })
  const files = ref<FileItem[]>((record?.attachments ?? []).map(file => ({
    uid: file.id,
    name: file.name,
    status: 'done',
    response: { result: file },
  })))
  const attachments = computed(() => files.value.flatMap(file => {
    const attachment = file.status === 'done' ? attachmentFrom(file.response, file.name) : undefined
    return attachment ? [attachment] : []
  }))
  const uploading = computed(() => files.value.some(file => file.status === 'uploading'))
  const uploadFailed = computed(() => !uploading.value && files.value.length !== attachments.value.length)
  const permanent = ref(!!record && record.validTo == null)
  const dateError = ref<string>()
  const customRequest = createFileUploadCustomRequest(false)

  function updateFiles({ file, event }: UploadChangeParam) {
    // Concurrent upload callbacks can include stale snapshots of other files. Each event owns only its file.
    const index = files.value.findIndex(item => item.uid === file.uid)
    if (index < 0) {
      if (file.status === 'uploading' && !event) files.value.push(file)
      return
    }
    if (file.status === 'removed') {
      files.value.splice(index, 1)
      return
    }
    if (file.status === 'done' && !attachmentFrom(file.response, file.name)) {
      files.value.splice(index, 1, { ...file, status: 'error' })
      return
    }
    files.value.splice(index, 1, file)
  }

  function changeExpiry(value: Dayjs | string | null | undefined) {
    const next = value ? dayjs(value) : undefined
    // Keep the exact time on legacy certificates when the displayed date is unchanged.
    draft.validTo = next?.isValid() && !originalExpiry?.isSame(next, 'day') ? next.endOf('day') : originalExpiry
    dateError.value = undefined
  }

  function changeStart(value: Dayjs | string | null | undefined) {
    const next = value ? dayjs(value) : undefined
    draft.validFrom = !next ? undefined : next.isValid() && !originalStart?.isSame(next, 'day') ? next.startOf('day') : originalStart
    dateError.value = undefined
  }

  function submit() {
    const validFrom = draft.validFrom?.valueOf()
    const validTo = permanent.value ? undefined : draft.validTo?.valueOf()
    if (!permanent.value && validTo == null) {
      dateError.value = 'expiryRequired'
      return
    }
    if (validFrom != null && validTo != null && validTo < validFrom) {
      dateError.value = 'invalidPeriod'
      return
    }
    if (uploading.value || uploadFailed.value) return

    // Normalize the platform's file response to references. Access URLs and access keys never enter the record.
    const legacy = record ? {
      ...(record.type != null ? { type: draft.type?.trim() ?? '' } : {}),
      ...(record.issuerName != null ? { issuerName: draft.issuerName?.trim() ?? '' } : {}),
      ...(record.description != null ? { description: draft.description?.trim() ?? '' } : {}),
      ...(validFrom != null ? { validFrom } : record.validFrom != null ? { validFrom: undefined } : {}),
    } : {}
    onSubmit({
      name: draft.name.trim(),
      certificateNo: draft.certificateNo.trim(),
      ...legacy,
      ...(validTo != null ? { validTo } : {}),
      attachments: attachments.value,
    })
  }

  return { draft, permanent, files, uploading, uploadFailed, dateError, customRequest, updateFiles, changeStart, changeExpiry, submit }
}
