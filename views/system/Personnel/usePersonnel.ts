import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { usePersonnelText } from './usePersonnelText'
import { useRoute, useRouter } from 'vue-router'
import { usePermission } from '@jetlinks-web/hooks'
import { message } from 'ant-design-vue'
import { cloneTerms, decodeConditionFilterQuery, encodeConditionFilterQuery, buildOutputTerms,
  type ConditionFilterField, type ConditionFilterTerm, type ConditionFilterChangePayload } from '@jetlinks-web-core/components/ConditionFilter'
import { personnelApi, type PersonnelInput, type PersonnelRecord, type PersonnelUser } from '../../../api/system/personnel'
import { usePersonnelPositions } from './usePersonnelPositions'
import { usePositions } from './usePositions'
import { ALL_POSITIONS, selectedPosition, withPosition } from './personnelPositionFilter'

/** 人员列表与绑定表单各自持有请求序号，翻页/搜索/关闭后不接收陈旧响应。 */
export function usePersonnel() {
  const { text, locale } = usePersonnelText(), route = useRoute(), router = useRouter()
  const { hasPerm: canSave } = usePermission('system/Personnel:personnelSave')
  const positions = usePersonnelPositions(text)
  const directory = usePositions(async removedId => {
    if (removedId && selected.value === removedId) choosePosition(ALL_POSITIONS)
    else await reload()
    if (open.value) positions.open(editing.value)
  })
  const fields = computed<ConditionFilterField[]>(() => [
    { dataIndex: 'name', title: text('personnel.name'), search: { type: 'string', routeAlias: 'n', defaultTermType: 'like', termTypeOptions: ['like', 'eq'] } },
    { dataIndex: 'userName', title: text('personnel.user'), search: { type: 'string', routeAlias: 'u', defaultTermType: 'like', termTypeOptions: ['like', 'eq'] } },
    { dataIndex: 'positionId', title: text('positions.position'), search: { type: 'select', routeAlias: 'p', defaultTermType: 'eq', termTypeOptions: ['eq', 'isnull', 'notnull'],
      options: directory.rows.value.map(row => ({ value: row.id, label: row.name + (row.enabled ? '' : ` (${text('status.disabled')})`) })), optionPanel: { multiple: false } } },
  ])
  const terms = ref<ConditionFilterTerm[]>(decodeConditionFilterQuery(route.query.personnelQ, fields.value))
  const submitted = ref(cloneTerms(terms.value, { stripKey: true }))
  const selected = computed(() => selectedPosition(terms.value))
  const records = ref<PersonnelRecord[]>([]), total = ref(0), page = ref(1), pageSize = ref(10)
  const loading = ref(false), error = ref(''), saving = ref(false), open = ref(false), editing = ref<PersonnelRecord>()
  const form = reactive<PersonnelInput>({ name: '', userId: '' })
  const formError = ref(''), nameErrors = reactive<Record<string, string>>({}), renaming = ref('')
  const userRows = ref<PersonnelUser[]>([]), userLoading = ref(false), userError = ref(''), userPage = ref(0), userTotal = ref(0)
  const userKeyword = ref(''), selectedUser = ref<PersonnelUser>()
  const options = computed(() => [...new Map([...(selectedUser.value ? [selectedUser.value] : []), ...userRows.value]
    .map(user => [user.id, { value: user.id, label: user.username ? `${user.name} · ${user.username}` : user.name }])).values()])
  let listSequence = 0, userSequence = 0, userTimer: ReturnType<typeof setTimeout> | undefined
  const errorText = (reason: unknown) => reason instanceof Error ? reason.message : text('errors.unexpected')
  async function reload() {
    const current = ++listSequence
    loading.value = true; error.value = ''
    try {
      const result = await personnelApi.list({ pageIndex: page.value - 1, pageSize: pageSize.value,
        terms: buildOutputTerms(submitted.value, fields.value) })
      if (current === listSequence) { records.value = result.data; total.value = result.total }
    } catch (reason) { if (current === listSequence) error.value = errorText(reason) }
    finally { if (current === listSequence) loading.value = false }
  }
  function applyConditions(_payload?: ConditionFilterChangePayload) {
    submitted.value = cloneTerms(terms.value, { stripKey: true }); page.value = 1
    const personnelQ = encodeConditionFilterQuery(submitted.value, fields.value)
    void router.replace({ query: { ...route.query, personnelQ: personnelQ || undefined } })
    void reload()
  }
  function choosePosition(id: string) {
    terms.value = withPosition(terms.value, id)
    applyConditions()
  }
  async function refresh() {
    await Promise.all([directory.reload(), reload()])
    if (open.value) positions.open(editing.value)
  }
  watch(() => route.query.personnelQ, value => {
    if ((value || '') === encodeConditionFilterQuery(submitted.value, fields.value)) return
    terms.value = decodeConditionFilterQuery(value, fields.value); submitted.value = cloneTerms(terms.value, { stripKey: true })
    page.value = 1; void reload()
  })
  function changePage(value: number, size: number) { page.value = value; pageSize.value = size; void reload() }
  async function loadUsers(append = false) {
    const current = ++userSequence, index = append ? userPage.value + 1 : 0
    userLoading.value = true; userError.value = ''
    try {
      const result = await personnelApi.users({ pageIndex: index, pageSize: 20,
        terms: userKeyword.value ? [{ column: 'name', termType: 'like', value: `%${userKeyword.value}%` }] : [],
        sorts: [{ name: 'name', order: 'asc' }, { name: 'id', order: 'asc' }] })
      if (current === userSequence) { userRows.value = append ? [...userRows.value, ...result.data] : result.data; userPage.value = index; userTotal.value = result.total }
    } catch (reason) { if (current === userSequence) userError.value = errorText(reason) }
    finally { if (current === userSequence) userLoading.value = false }
  }
  function searchUsers(value: string) {
    userKeyword.value = value; userRows.value = []; userTotal.value = 0
    ++userSequence; clearTimeout(userTimer)
    userTimer = setTimeout(() => { void loadUsers() }, 250)
  }
  function scrollUsers(event: UIEvent) {
    const target = event.target as HTMLElement
    if (target.scrollHeight - target.scrollTop - target.clientHeight < 32 && !userLoading.value && userRows.value.length < userTotal.value) void loadUsers(true)
  }
  function selectUser(value: string) {
    selectedUser.value = userRows.value.find(user => user.id === value) || selectedUser.value
  }
  function edit(person?: PersonnelRecord) {
    editing.value = person; form.name = person?.name || ''; form.userId = person?.userId || ''
    // 快捷新建只带入当前可读且启用的岗位；停用岗位仍允许查看原人员。
    const defaultPosition = directory.rows.value.find(row => row.id === selected.value && row.enabled)
    form.positionId = person ? person.positionId || null : defaultPosition?.id || null
    positions.open(person)
    selectedUser.value = person ? { id: person.userId, name: person.userName, username: person.userAccount } : undefined
    formError.value = ''; userRows.value = []; userKeyword.value = ''; userTotal.value = 0
    open.value = true; void loadUsers()
  }
  function close() {
    if (saving.value) return
    open.value = false; ++userSequence; clearTimeout(userTimer); userLoading.value = false; positions.close()
  }
  async function save() {
    if (saving.value || !canSave.value) return
    saving.value = true; formError.value = ''
    const input = { name: form.name.trim(), userId: form.userId, positionId: form.positionId || null }
    try {
      if (editing.value) await personnelApi.update(editing.value.id, input)
      else await personnelApi.create(input)
      message.success(text('personnel.saved', { name: input.name })); open.value = false
      ++userSequence; clearTimeout(userTimer); positions.close(); void reload()
    } catch (reason) { formError.value = errorText(reason) }
    finally { saving.value = false }
  }
  async function rename(person: PersonnelRecord, value: string) {
    if (!canSave.value || !person.writable || renaming.value) return false
    const name = value.trim(); nameErrors[person.id] = ''
    if (!name) { nameErrors[person.id] = text('personnel.nameRequired'); return false }
    renaming.value = person.id
    try { await personnelApi.rename(person.id, name); person.name = name; message.success(text('personnel.saved', { name })); return true }
    catch (reason) { nameErrors[person.id] = errorText(reason); return false }
    finally { renaming.value = '' }
  }
  const date = (value: number) => Number.isFinite(value) && value > 0 ? new Intl.DateTimeFormat(locale.value, { dateStyle: 'medium', timeStyle: 'short' }).format(value) : text('common.notRecorded')
  onMounted(() => { void reload() })
  onBeforeUnmount(() => { ++listSequence; ++userSequence; clearTimeout(userTimer) })
  return { text, fields, terms, records, total, page, pageSize, loading, error, saving, open, editing, form, formError,
    canSave, options, userLoading, userError, userRows, userTotal, nameErrors, renaming, date, positions, directory, selected,
    reload, refresh, applyConditions, choosePosition, changePage, loadUsers, searchUsers, scrollUsers, selectUser, edit, close, save, rename }
}
