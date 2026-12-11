import { computed, onScopeDispose, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import type { FormInstance } from 'ant-design-vue'
import { onlyMessage } from '@jetlinks-web/utils'
import { useAuthStore } from '@jetlinks-web-core/store/auth'
import {
  createPerson, isPersonUserConflict, personPositionIds, personPositionName, queryVisiblePersonPositions,
  searchPersonUserCandidates, updateOrgPerson, type PersonDraft, type PersonPosition, type PersonRecord, type PersonScope,
} from '@authentication-manager-ui/api/system/person'
import { personPermissions } from './permissions'
import { candidatePageSize } from './usePersonCandidateOptions'

export function usePersonForm(
  person: PersonRecord | undefined, scope: PersonScope & { positions: PersonPosition[] }, onSaved: () => void,
) {
  const { t } = useI18n()
  const auth = useAuthStore()
  const form = ref<FormInstance>()
  const saving = ref(false)
  const saveError = ref<string>()
  const canBind = computed(() => auth.hasPermission(personPermissions.bindUser))
  const initialPositionIds = person ? personPositionIds(person) : scope.positionId ? [scope.positionId] : []
  const draft = reactive<PersonDraft & { positionIds: string[]; userIds: string[] }>({
    name: person?.name ?? '',
    telephone: person?.telephone ?? '',
    email: person?.email ?? '',
    description: person?.description ?? '',
    positionIds: [...initialPositionIds],
    userIds: [],
  })
  watch(canBind, allowed => {
    if (!allowed) draft.userIds = []
  }, { flush: 'sync' })
  watch(() => draft.userIds, () => { saveError.value = undefined })

  async function findUsers(keyword: string, pageIndex: number) {
    if (!canBind.value) return { data: [], total: 0 }
    const { result } = await searchPersonUserCandidates(keyword, pageIndex, candidatePageSize)
    return {
      total: result.total,
      data: result.data.map(user => {
        const label = user.name ? `${user.name} (${user.username})` : user.username
        return {
          value: user.id, disabled: user.linked,
          label: user.linked ? t('Department.person.linkedOption', { name: label }) : label,
        }
      }),
    }
  }

  const visiblePositions = ref<PersonPosition[]>()
  const loadingPositions = ref(false)
  const positionLoadFailed = ref(false)
  const positionRequest = new AbortController()
  if (!person) {
    loadingPositions.value = true
    void queryVisiblePersonPositions(positionRequest.signal).then(response => {
      if (!response.success) throw new Error('Failed to load visible positions')
      if (!positionRequest.signal.aborted) visiblePositions.value = response.result
    }).catch(() => {
      if (!positionRequest.signal.aborted) positionLoadFailed.value = true
    }).finally(() => {
      if (!positionRequest.signal.aborted) loadingPositions.value = false
    })
  }
  const positionOptions = computed(() => (visiblePositions.value ?? scope.positions).map(position => ({
    value: position.id,
    label: personPositionName(position),
    disabled: !person && scope.positionId === position.id,
  })))
  let disposed = false
  onScopeDispose(() => {
    disposed = true
    positionRequest.abort()
  })

  const trim = (value: string) => value.trim()

  async function confirm() {
    if (!form.value || saving.value) return
    try {
      await form.value.validate()
    } catch {
      return
    }
    await submit()
  }

  async function submit() {
    if (saving.value || disposed || !auth.hasPermission(personPermissions.save) || !draft.positionIds.length) return
    const data = {
      name: trim(draft.name),
      telephone: trim(draft.telephone),
      email: trim(draft.email),
      description: trim(draft.description),
    }
    saving.value = true
    saveError.value = undefined
    try {
      const positionIds = [...draft.positionIds]
      const changed = initialPositionIds.length !== positionIds.length || initialPositionIds.some(id => !positionIds.includes(id))
      const response = person
        ? { success: await updateOrgPerson(scope.orgId, person.id, changed ? positionIds : undefined, data), result: undefined, status: undefined }
        : await createPerson(positionIds, data, canBind.value ? [...draft.userIds] : [])
      if (disposed) return
      if (!response?.success) {
        saveError.value = !person && Number(response?.status) === 409
          ? 'Department.person.createUserConflict' : 'Department.person.saveFailed'
        return
      }
      onlyMessage(t('Department.person.saved', { name: data.name }))
      onSaved()
    } catch (error) {
      if (!disposed) saveError.value = !person && isPersonUserConflict(error)
        ? 'Department.person.createUserConflict' : 'Department.person.saveFailed'
    } finally {
      saving.value = false
    }
  }

  return {
    t, form, saving, saveError, canBind, draft, trim, confirm, submit, findUsers,
    positionOptions, loadingPositions, positionLoadFailed,
  }
}
