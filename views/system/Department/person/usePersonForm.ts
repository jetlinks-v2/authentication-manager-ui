import { computed, onScopeDispose, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import type { FormInstance } from 'ant-design-vue'
import { onlyMessage } from '@jetlinks-web-core/utils'
import { useAuthStore } from '@jetlinks-web-core/store/auth'
import {
  createPerson, isPersonUserConflict, personPositionIds, personPositionName, queryEligiblePersonPositions,
  searchPersonUserCandidates, updatePersonProfile, type PersonDraft, type PersonOrganization,
  type PersonPosition, type PersonRecord, type PersonScope, type PersonType,
} from '@authentication-manager-ui/api/system/person'
import { getTreeData_api } from '@authentication-manager-ui/api/system/department'
import { personPermissions } from './permissions'
import { candidatePageSize } from './usePersonCandidateOptions'

export function usePersonForm(
  person: PersonRecord | undefined, scope: PersonScope & { positions: PersonPosition[] }, onSaved: () => void,
  getTypes: () => PersonType[] | undefined,
) {
  const { t } = useI18n()
  const auth = useAuthStore()
  const form = ref<FormInstance>()
  const saving = ref(false)
  const saveError = ref<string>()
  const canBind = computed(() => auth.hasPermission(personPermissions.bindUser))
  const canCreateAccount = computed(() => canBind.value && auth.hasPermission('system/User:add'))
  const canCreatePosition = computed(() => auth.hasPermission('system/Department:bind-position'))
  const accountMode = ref<'none' | 'new' | 'existing'>('none')
  const account = reactive({ username: '', password: '' })
  const initialPositionIds = person ? personPositionIds(person) : scope.positionId ? [scope.positionId] : []
  const initialTypes = [...(person?.types ?? [])]
  const initialTypeIds = initialTypes.filter(type => type.writable !== false).map(type => type.id)
  const initialOrgIds = person ? (person.organizations ?? []).map(org => org.id) : scope.orgId ? [scope.orgId] : []
  const draft = reactive<PersonDraft & { organizationIds: string[]; positionIds: string[]; userIds: string[]; typeIds: string[] }>({
    name: person?.name ?? '',
    telephone: person?.telephone ?? '',
    email: person?.email ?? '',
    description: person?.description ?? '',
    organizationIds: [...initialOrgIds],
    positionIds: [...initialPositionIds],
    userIds: [],
    typeIds: [...initialTypeIds],
  })
  const availableTypeIds = computed(() => new Set(getTypes()?.map(type => type.id)))
  const historicalTypes = computed(() => initialTypes.filter(type => type.writable === false ||
    (type.writable === undefined && getTypes() && !availableTypeIds.value.has(type.id))))
  const selectedTypeIds = computed({
    get: () => draft.typeIds.filter(id => availableTypeIds.value.has(id)),
    set: (ids: string[]) => { draft.typeIds = ids },
  })
  watch(canBind, allowed => {
    if (!allowed) accountMode.value = 'none'
  }, { flush: 'sync' })
  watch(accountMode, mode => {
    if (mode !== 'existing') draft.userIds = []
    if (mode !== 'new') {
      account.username = ''
      account.password = ''
    }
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

  const organizationTree = ref<PersonOrganization[]>([])
  const organizationNames = new Map<string, string>()
  const organizationLoading = ref(true)
  const organizationLoadFailed = ref(false)
  const visiblePositions = ref<PersonPosition[]>(person?.positions ?? scope.positions)
  const loadingPositions = ref(false)
  const positionLoadFailed = ref(false)
  const organizationRequest = new AbortController()
  void getTreeData_api({ paging: false }, { signal: organizationRequest.signal, hiddenError: true })
    .then((response: { success: boolean; result: PersonOrganization[] }) => {
      if (organizationRequest.signal.aborted) return
      if (!response.success || !Array.isArray(response.result)) throw new Error('Organization query failed')
      const visit = (items: PersonOrganization[], parent = '') => {
        for (const org of items) {
          const label = parent ? `${parent} / ${org.name}` : org.name
          organizationNames.set(org.id, label)
          visit(org.children ?? [], label)
        }
      }
      organizationTree.value = response.result
      visit(response.result)
    }).catch(() => {
      if (!organizationRequest.signal.aborted) organizationLoadFailed.value = true
    }).finally(() => {
      if (!organizationRequest.signal.aborted) organizationLoading.value = false
    })
  const removedPositions = ref(0)
  const createdPosition = ref<string>()
  watch([() => [...draft.organizationIds], createdPosition], ([ids, newId], previous, onCleanup) => {
    const controller = new AbortController()
    onCleanup(() => controller.abort())
    positionLoadFailed.value = false
    if (!ids.length) {
      if (previous?.[0]?.length) {
        removedPositions.value = draft.positionIds.length
        draft.positionIds = []
      }
      visiblePositions.value = []
      loadingPositions.value = false
      return
    }
    loadingPositions.value = true
    void queryEligiblePersonPositions(ids, controller.signal).then(response => {
      if (!response.success) throw new Error('Eligible position query failed')
      if (controller.signal.aborted) return
      const oldIds = previous?.[0]
      const changed = oldIds && (oldIds.length !== ids.length || oldIds.some(id => !ids.includes(id)))
      if (changed) {
        const allowed = new Set(response.result.map(position => position.id))
        const next = draft.positionIds.filter(id => allowed.has(id))
        removedPositions.value = draft.positionIds.length - next.length
        draft.positionIds = next
      }
      visiblePositions.value = changed ? response.result : [...new Map(
        [...visiblePositions.value, ...response.result].map(position => [position.id, position]),
      ).values()]
      if (newId && newId !== previous?.[1] && response.result.some(position => position.id === newId) && !draft.positionIds.includes(newId)) {
        draft.positionIds = [...draft.positionIds, newId]
      }
    }).catch(() => {
      if (!controller.signal.aborted) positionLoadFailed.value = true
    }).finally(() => {
      if (!controller.signal.aborted) loadingPositions.value = false
    })
  }, { immediate: true, flush: 'sync' })
  const positionOptions = computed(() => visiblePositions.value.map(position => ({
    value: position.id,
    label: personPositionName({ ...position, orgName: position.orgName ?? organizationNames.get(position.orgId ?? '') }),
  })))
  let disposed = false
  onScopeDispose(() => {
    disposed = true
    organizationRequest.abort()
    account.password = ''
  })

  const trim = (value: string) => value.trim()

  async function confirm() {
    if (!form.value || saving.value) return
    saving.value = true
    try {
      await form.value.validate()
    } catch {
      saving.value = false
      return
    }
    await submitLocked()
  }

  async function submit() {
    if (saving.value) return
    saving.value = true
    await submitLocked()
  }

  async function submitLocked() {
    if (disposed || !auth.hasPermission(personPermissions.save) || (!person && !draft.organizationIds.length)) {
      saving.value = false
      return
    }
    if (loadingPositions.value || (positionLoadFailed.value &&
      (!person || initialOrgIds.some(id => !draft.organizationIds.includes(id))))) {
      saving.value = false
      return
    }
    if (accountMode.value === 'new' && (!canCreateAccount.value || !account.username.trim() || !account.password)) {
      saving.value = false
      return
    }
    const data = {
      name: trim(draft.name),
      telephone: trim(draft.telephone),
      email: trim(draft.email),
      description: person?.description ?? trim(draft.description),
    }
    saveError.value = undefined
    try {
      const positionIds = [...draft.positionIds]
      const changed = initialPositionIds.length !== positionIds.length || initialPositionIds.some(id => !positionIds.includes(id))
      const orgChanged = initialOrgIds.length !== draft.organizationIds.length || initialOrgIds.some(id => !draft.organizationIds.includes(id))
      const original = initialTypeIds.filter(id => availableTypeIds.value.has(id))
      const selected = selectedTypeIds.value
      const typesChanged = original.length !== selected.length || original.some(id => !selected.includes(id))
      const typeIds = typesChanged ? [...selected] : undefined
      // Prefer the server snapshot, even if a provider was withdrawn while the editor was open.
      const expectedTypeIds = typesChanged && person ? initialTypes
        .filter(type => type.writable ?? availableTypeIds.value.has(type.id)).map(type => type.id) : undefined
      const response = person
        ? { success: await updatePersonProfile(person.id, data, orgChanged ? [...draft.organizationIds] : undefined,
            changed ? positionIds : undefined, typeIds, expectedTypeIds), result: undefined, status: undefined }
        : await createPerson(positionIds, data, canBind.value && accountMode.value === 'existing' ? [...draft.userIds] : [], typeIds,
            [...draft.organizationIds], accountMode.value === 'new' ? { username: account.username.trim(), password: account.password } : undefined)
      if (disposed) return
      if (response?.success === 'conflict') {
        saveError.value = 'Department.person.profileConflict'
        return
      }
      if (!response?.success) {
        saveError.value = !person && Number(response?.status) === 409
          ? 'Department.person.createUserConflict' : 'Department.person.saveFailed'
        return
      }
      onlyMessage(t('Department.person.saved', { name: data.name }))
      onSaved()
    } catch (error) {
      if (!disposed) saveError.value = isPersonUserConflict(error)
        ? person ? 'Department.person.profileConflict' : 'Department.person.createUserConflict'
        : 'Department.person.saveFailed'
    } finally {
      saving.value = false
    }
  }

  return {
    t, form, saving, saveError, canBind, draft, trim, confirm, submit, findUsers,
    positionOptions, loadingPositions, positionLoadFailed, organizationLoading, organizationLoadFailed, removedPositions,
    canCreateAccount, canCreatePosition, accountMode, account, organizationTree, createdPosition, selectedTypeIds, historicalTypes,
  }
}
