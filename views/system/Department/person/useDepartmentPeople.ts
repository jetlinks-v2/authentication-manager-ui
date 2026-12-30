import { computed, onScopeDispose, ref, watch } from 'vue'
import { isAxiosError } from 'axios'
import { useI18n } from 'vue-i18n'
import { onlyMessage } from '@jetlinks-web-core/utils'
import type { ConditionFilterChangePayload } from '@jetlinks-web-core/components/ConditionFilter'
import { useAuthStore } from '@jetlinks-web-core/store/auth'
import {
  changePersonUsers, queryPersons as requestPersons, queryPersonUserCandidates, queryPersonUsers,
  deletePerson, getPersonDetail, isPersonUserConflict, queryPersonPositions, queryPersonTypes, setPersonDeparted,
  type PersonPosition, type PersonQuery, type PersonRecord, type PersonScope, type PersonType, type PersonUser,
} from '@authentication-manager-ui/api/system/person'
import { personPermissions } from './permissions'
import type { EmploymentFilter } from './personDetailNavigation'

export function useDepartmentPeople(scope: PersonScope, onChanged?: () => void, initialEmployment: EmploymentFilter = 'active') {
  const { t } = useI18n()
  const auth = useAuthStore()
  const viewUserPermissions = [personPermissions.viewUsers, personPermissions.bindUser]
  const canView = computed(() => auth.hasPermission(personPermissions.view))
  const canSave = computed(() => auth.hasPermission(personPermissions.save))
  const canDelete = computed(() => auth.hasPermission(personPermissions.delete))
  const canViewUsers = computed(() => auth.hasPermission(viewUserPermissions))
  const editor = ref<{ person?: PersonRecord }>()
  const userTarget = ref<PersonRecord>()
  const table = ref<{ reload: () => void }>()
  const employment = ref<EmploymentFilter>(initialEmployment)
  const hiddenColumns = ref<string[]>([])
  const selectedIds = ref<string[]>([])
  const params = ref<PersonQuery>({})
  const loadFailed = ref(false)
  const positions = ref<PersonPosition[]>([])
  const positionsFailed = ref(false)
  const personTypes = ref<PersonType[]>()
  const typesFailed = ref(false)
  const typesLoading = ref(false)
  let typesRequest: AbortController | undefined
  const deletingId = ref<string>()
  const loadingEditorId = ref<string>()
  let editorRequest: AbortController | undefined
  let disposed = false
  onScopeDispose(() => {
    disposed = true
    editorRequest?.abort()
    typesRequest?.abort()
  })
  const defaultQuery: PersonQuery = { sorts: [{ name: 'createTime', order: 'desc' }, { name: 'id', order: 'asc' }] }

  const columns = computed(() => [
    { title: t('Department.person.name'), dataIndex: 'name', key: 'name', scopedSlots: true, search: { type: 'string' } },
    { title: t('Department.organization.organization'), dataIndex: 'organizations', key: 'organizations', scopedSlots: true },
    {
      title: t('Department.person.types'), dataIndex: 'types', key: 'types', scopedSlots: true,
      search: {
        type: 'select', defaultTermType: 'in',
        options: personTypes.value?.map(type => ({ value: type.id, label: type.name })) ?? [],
        optionPanel: { multiple: true },
        termOptions: [
          { value: 'in', label: t('Department.person.typesAny'), isArray: true },
          { value: 'all', label: t('Department.person.typesAll'), isArray: true },
          { value: 'isnull', label: t('Department.person.typesNone'), isNullary: true },
        ],
        isBtw: ['all'],
      },
    },
    ...(!scope.positionId ? [{ title: t('Department.organization.positions'), dataIndex: 'positionId', key: 'positionId', scopedSlots: true }] : []),
    { title: t('Department.organization.qualifications'), dataIndex: 'qualificationCount', key: 'qualificationCount', scopedSlots: true },
    { title: t('Department.organization.loginAccount'), dataIndex: 'accounts', key: 'accounts', scopedSlots: true },
    { title: t('Department.person.actions'), dataIndex: 'action', key: 'action', scopedSlots: true, fixed: 'right' as const, width: 120 },
  ])

  function queryPersons(query: PersonQuery, options?: { signal?: AbortSignal }) {
    loadFailed.value = false
    return requestPersons({ ...scope, departed: employment.value === 'departed' }, query, options)
  }

  async function loadTypes() {
    if (!canView.value || disposed) return
    typesRequest?.abort()
    const controller = new AbortController()
    typesRequest = controller
    typesLoading.value = true
    typesFailed.value = false
    try {
      const response = await queryPersonTypes(controller.signal)
      if (controller.signal.aborted) return
      if (!response?.success || !Array.isArray(response.result)) throw new Error('Failed to load person types')
      personTypes.value = response.result
    } catch {
      if (!controller.signal.aborted) typesFailed.value = true
    } finally {
      if (typesRequest === controller) typesLoading.value = false
    }
  }

  watch(canView, allowed => {
    if (allowed) void loadTypes()
    else {
      typesRequest?.abort()
      personTypes.value = undefined
      typesFailed.value = false
    }
  }, { immediate: true })

  watch([() => scope.orgId, canView], async ([orgId, allowed], _, onCleanup) => {
    if (!orgId || !allowed) return
    const controller = new AbortController()
    onCleanup(() => controller.abort())
    try {
      const result = await queryPersonPositions(orgId, controller.signal)
      if (controller.signal.aborted) return
      if (result.success) positions.value = result.result
      else positionsFailed.value = true
    } catch {
      if (!controller.signal.aborted) positionsFailed.value = true
    }
  }, { immediate: true })

  function search({ filter }: ConditionFilterChangePayload) {
    selectedIds.value = []
    params.value = { terms: filter.terms }
  }

  function changeEmployment() {
    selectedIds.value = []
    refresh()
  }

  watch([() => scope.orgId, () => scope.positionId, () => scope.unassigned], () => {
    selectedIds.value = []
  })

  function refresh() {
    table.value?.reload()
  }

  function onSaved() {
    editor.value = undefined
    refresh()
  }

  function newPerson() {
    editorRequest?.abort()
    editor.value = {}
  }

  async function editPerson(person: PersonRecord) {
    if (!canView.value || !canSave.value) return
    editorRequest?.abort()
    const request = new AbortController()
    editorRequest = request
    loadingEditorId.value = person.id
    try {
      const response = await getPersonDetail(person.id, request.signal)
      if (request.signal.aborted) return
      if (!response.success || !response.result) throw new Error('Failed to load person detail')
      const detail = response.result
      editor.value = { person: detail }
    } catch {
      if (!request.signal.aborted) onlyMessage(t('Department.person.detailFailed'), 'error')
    } finally {
      if (editorRequest === request) loadingEditorId.value = undefined
    }
  }

  async function updateEmployment(person: PersonRecord, departed: boolean) {
    if (!canSave.value) return
    try {
      const response = await setPersonDeparted(person.id, departed)
      if (response && !response.success) throw new Error('Employment update failed')
      refresh()
      onChanged?.()
    } catch {
      onlyMessage(t('Department.person.saveFailed'), 'error')
    }
  }

  async function removePerson(person: PersonRecord) {
    if (disposed || !canView.value || !canDelete.value || deletingId.value) return
    deletingId.value = person.id
    const name = person.name
    try {
      const response = await deletePerson(person.id)
      if (disposed) return
      if (response && !response.success) {
        const message = Number(response.status) === 403 ? 'Department.person.deleteForbidden' : 'Department.person.deleteFailed'
        onlyMessage(t(message, { name }), 'error')
        return
      }
      if (editor.value?.person?.id === person.id) editor.value = undefined
      if (userTarget.value?.id === person.id) userTarget.value = undefined
      onlyMessage(t('Department.person.deleted', { name }))
      refresh()
      onChanged?.()
    } catch (error) {
      if (disposed) return
      const message = isAxiosError(error) && error.response?.status === 403
        ? 'Department.person.deleteForbidden' : 'Department.person.deleteFailed'
      onlyMessage(t(message, { name }), 'error')
    } finally {
      deletingId.value = undefined
    }
  }

  watch([canView, canSave, canViewUsers], ([view, save, viewUsers]) => {
    if (!view || !save) {
      editorRequest?.abort()
      editor.value = undefined
    }
    if (!view || !viewUsers) userTarget.value = undefined
  })
  watch([() => scope.orgId, () => scope.positionId], () => {
    editorRequest?.abort()
    editor.value = undefined
  })

  return {
    t, viewUserPermissions, canView, canSave, canDelete, canViewUsers, editor, userTarget,
    deletingId, loadingEditorId, newPerson, editPerson, removePerson,
    table, params, loadFailed, defaultQuery, columns, positions, positionsFailed, queryPersons, search, refresh, onSaved,
    personTypes, typesFailed, typesLoading, loadTypes, employment, updateEmployment,
    hiddenColumns, selectedIds, changeEmployment,
  }
}

export function usePersonUsers(person: PersonRecord, onChanged: () => void) {
  const { t } = useI18n()
  const auth = useAuthStore()
  const canUnbind = computed(() => auth.hasPermission(personPermissions.bindUser))
  const canBind = computed(() => !person.departed && canUnbind.value)
  const showCandidates = ref(false)
  const loadFailed = ref(false)
  const saving = ref(false)
  const selectedUserIds = ref<string[]>([])
  const writeError = ref<string>()
  const params = ref<PersonQuery>({})
  const table = ref<{ reload: () => void }>()
  const defaultQuery: PersonQuery = { sorts: [{ name: 'username', order: 'asc' }, { name: 'id', order: 'asc' }] }
  let disposed = false
  onScopeDispose(() => { disposed = true })

  const columns = computed(() => [
    { title: t('Department.person.accountName'), dataIndex: 'name', key: 'name', ellipsis: true, search: { type: 'string' } },
    { title: t('Department.person.username'), dataIndex: 'username', key: 'username', ellipsis: true, search: { type: 'string' } },
    ...(showCandidates.value ? [{
      title: t('Department.person.userAssociationStatus'), dataIndex: 'linked', key: 'linked', scopedSlots: true,
    }] : []),
  ])

  const rowSelection = computed(() => {
    if (!(showCandidates.value ? canBind.value : canUnbind.value)) return undefined
    return {
      selectedRowKeys: selectedUserIds.value,
      preserveSelectedRowKeys: true,
      onChange: (keys: (string | number)[]) => { selectedUserIds.value = keys.map(String) },
      getCheckboxProps: (user: PersonUser) => ({ disabled: saving.value || loadFailed.value || (showCandidates.value && user.linked) }),
    }
  })

  function loadUsers(query: PersonQuery, options?: { signal?: AbortSignal }) {
    loadFailed.value = false
    return showCandidates.value
      ? queryPersonUserCandidates(query, options)
      : queryPersonUsers(person.id, query, options)
  }

  function search({ filter }: ConditionFilterChangePayload) {
    selectedUserIds.value = []
    params.value = { terms: filter.terms }
  }

  function browse(candidates: boolean) {
    loadFailed.value = false
    writeError.value = undefined
    selectedUserIds.value = []
    params.value = {}
    showCandidates.value = candidates
  }

  async function changeUsers(bind: boolean) {
    if (disposed || !(bind ? canBind.value : canUnbind.value) || loadFailed.value
      || saving.value || bind !== showCandidates.value || !selectedUserIds.value.length) return
    const ids = [...selectedUserIds.value]
    saving.value = true
    writeError.value = undefined
    try {
      const result = await changePersonUsers(person.id, ids, bind)
      if (disposed) return
      if (result !== 'success') {
        writeError.value = result === 'conflict' ? 'Department.person.userConflict'
          : bind ? 'Department.person.bindFailed' : 'Department.person.unbindFailed'
        return
      }
      onlyMessage(t(bind ? 'Department.person.batchBound' : 'Department.person.batchUnbound', { count: ids.length }))
      selectedUserIds.value = []
      if (showCandidates.value) browse(false)
      else table.value?.reload()
      onChanged()
    } finally {
      saving.value = false
    }
  }

  watch(canBind, (allowed) => {
    if (!allowed && showCandidates.value) browse(false)
  })

  return {
    t, canBind, canUnbind, showCandidates, loadFailed, saving, selectedUserIds, rowSelection, writeError, params, table,
    defaultQuery, columns, loadUsers, search, browse, changeUsers,
  }
}
