import { computed, onScopeDispose, ref, watch } from 'vue'
import { isAxiosError } from 'axios'
import { useI18n } from 'vue-i18n'
import { onlyMessage } from '@jetlinks-web/utils'
import type { ConditionFilterChangePayload } from '@jetlinks-web-core/components/ConditionFilter'
import { useAuthStore } from '@jetlinks-web-core/store/auth'
import {
  changePersonUsers, queryPersons as requestPersons, queryPersonUserCandidates, queryPersonUsers,
  deletePerson, getPersonDetail, isPersonUserConflict, queryPersonPositions, personPositionIds,
  type PersonPosition, type PersonQuery, type PersonRecord, type PersonScope, type PersonUser,
} from '@authentication-manager-ui/api/system/person'
import { personPermissions } from './permissions'

export function useDepartmentPeople(scope: PersonScope) {
  const { t } = useI18n()
  const auth = useAuthStore()
  const viewUserPermissions = [personPermissions.viewUsers, personPermissions.bindUser]
  const canView = computed(() => auth.hasPermission(personPermissions.view))
  const canSave = computed(() => auth.hasPermission(personPermissions.save))
  const canDelete = computed(() => auth.hasPermission(personPermissions.delete))
  const canViewUsers = computed(() => auth.hasPermission(viewUserPermissions))
  const editor = ref<{ person?: PersonRecord }>()
  const userTarget = ref<PersonRecord>()
  const qualificationTarget = ref<PersonRecord>()
  const table = ref<{ reload: () => void }>()
  const params = ref<PersonQuery>({})
  const loadFailed = ref(false)
  const positions = ref<PersonPosition[]>([])
  const positionsFailed = ref(false)
  const deletingId = ref<string>()
  const loadingEditorId = ref<string>()
  let editorRequest: AbortController | undefined
  let disposed = false
  onScopeDispose(() => {
    disposed = true
    editorRequest?.abort()
  })
  const defaultQuery: PersonQuery = { sorts: [{ name: 'createTime', order: 'desc' }, { name: 'id', order: 'asc' }] }

  const columns = computed(() => [
    { title: t('Department.person.name'), dataIndex: 'name', key: 'name', ellipsis: true, search: { type: 'string' } },
    ...(!scope.positionId ? [{ title: t('Department.person.position'), dataIndex: 'positionId', key: 'positionId', scopedSlots: true }] : []),
    { title: t('Department.person.telephone'), dataIndex: 'telephone', key: 'telephone', ellipsis: true, search: { type: 'string' } },
    { title: t('Department.person.email'), dataIndex: 'email', key: 'email', ellipsis: true, search: { type: 'string' } },
    { title: t('Department.person.description'), dataIndex: 'description', key: 'description', ellipsis: true },
    { title: t('Department.person.actions'), dataIndex: 'action', key: 'action', scopedSlots: true, width: '11rem' },
  ])

  function queryPersons(query: PersonQuery, options?: { signal?: AbortSignal }) {
    loadFailed.value = false
    return requestPersons(scope, query, options)
  }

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
    params.value = { terms: filter.terms }
  }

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
      // Editing from an organization changes that organization's assignments only.
      editor.value = { person: { ...detail, positionIds: detail.positions
        .filter(position => (position.orgId ?? detail.organization?.id) === scope.orgId)
        .map(position => position.id) } }
    } catch {
      if (!request.signal.aborted) onlyMessage(t('Department.person.detailFailed'), 'error')
    } finally {
      if (editorRequest === request) loadingEditorId.value = undefined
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
      if (qualificationTarget.value?.id === person.id) qualificationTarget.value = undefined
      onlyMessage(t('Department.person.deleted', { name }))
      refresh()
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
    if (!view) qualificationTarget.value = undefined
  })
  watch([() => scope.orgId, () => scope.positionId], () => {
    editorRequest?.abort()
    editor.value = undefined
    qualificationTarget.value = undefined
  })

  return {
    t, viewUserPermissions, canView, canSave, canDelete, canViewUsers, editor, userTarget, qualificationTarget,
    deletingId, loadingEditorId, newPerson, editPerson, removePerson,
    table, params, loadFailed, defaultQuery, columns, positions, positionsFailed, queryPersons, search, refresh, onSaved,
  }
}

export function usePersonUsers(person: PersonRecord) {
  const { t } = useI18n()
  const auth = useAuthStore()
  const canUnbind = computed(() => auth.hasPermission(personPermissions.bindUser))
  const positionId = computed(() => personPositionIds(person)[0])
  const canBind = computed(() => Boolean(positionId.value) && canUnbind.value)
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
