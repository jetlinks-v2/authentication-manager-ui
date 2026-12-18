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
  const draft = reactive({
    name: record?.name ?? '',
    type: record?.type ?? '',
    certificateNo: record?.certificateNo ?? '',
    issuerName: record?.issuerName ?? '',
    description: record?.description ?? '',
    validFrom: record?.validFrom == null ? undefined : dayjs(record.validFrom),
    validTo: record?.validTo == null ? undefined : dayjs(record.validTo),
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
  const permanent = ref(false)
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

  function changeDate(field: 'validFrom' | 'validTo', value: Dayjs | string | null | undefined) {
    // A null in the generic update is ignored. Keep pre-existing dates until a clear operation is supported.
    const previous = record?.[field]
    const next = value ? dayjs(value) : undefined
    draft[field] = next?.isValid() ? next : previous == null ? undefined : dayjs(previous)
    dateError.value = undefined
  }

  function submit() {
    const validFrom = draft.validFrom?.valueOf()
    if (!record && !permanent.value && !draft.validTo) {
      dateError.value = 'expiryRequired'
      return
    }
    const validTo = record ? draft.validTo?.valueOf() : draft.validTo?.endOf('day').valueOf()
    if (validFrom != null && validTo != null && validTo < validFrom) {
      dateError.value = 'invalidPeriod'
      return
    }
    if (uploading.value || uploadFailed.value) return

    // Normalize the platform's file response to references. Access URLs and access keys never enter the record.
    onSubmit({
      name: draft.name.trim(),
      certificateNo: draft.certificateNo.trim(),
      ...(record ? {
        type: draft.type.trim(), issuerName: draft.issuerName.trim(), description: draft.description.trim(), validFrom,
      } : {}),
      ...(!permanent.value && validTo != null ? { validTo } : {}),
      attachments: attachments.value,
    })
  }

  return { draft, permanent, files, uploading, uploadFailed, dateError, customRequest, updateFiles, changeDate, submit }
}
