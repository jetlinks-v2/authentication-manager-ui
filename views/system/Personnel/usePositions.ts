import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { message, Modal } from 'ant-design-vue'
import { usePermission } from '@jetlinks-web/hooks'
import { positionApi, positionInput, type PersonnelPosition, type PositionInput } from '../../../api/system/personnel'
import { collectPages } from '../../../api/system/personnel'
import { usePersonnelText } from './usePersonnelText'

/** 人员侧栏收集全部可读岗位；变更完成后通知人员列表与绑定候选刷新。 */
export function usePositions(onChanged?: (removedId?: string) => Promise<void>) {
  const { text } = usePersonnelText()
  const { hasPerm: canSave } = usePermission('system/Personnel:positionSave')
  const { hasPerm: canDelete } = usePermission('system/Personnel:positionDelete')
  const rows = ref<PersonnelPosition[]>([]), search = ref('')
  const loading = ref(false), saving = ref(false), error = ref(''), formError = ref(''), draft = ref<PositionInput>()
  const inlineErrors = ref<Record<string, string>>({})
  const nodes = computed(() => rows.value.filter(row => `${row.name} ${row.code}`.toLocaleLowerCase().includes(search.value.trim().toLocaleLowerCase()))
    .map(row => ({ key: row.id, title: row.name, position: row })))
  let sequence = 0, alive = true
  const failure = (reason: unknown) => reason instanceof Error ? reason.message : text('positions.failed')
  async function reload() {
    const current = ++sequence; loading.value = true; error.value = ''
    try {
      const result = await collectPages(index => positionApi.list({ pageIndex: index, pageSize: 100 }))
      if (current === sequence && alive) rows.value = result
    } catch (reason) { if (current === sequence && alive) error.value = failure(reason) }
    finally { if (current === sequence && alive) loading.value = false }
  }
  async function changed(removedId?: string) {
    await reload()
    if (alive) await onChanged?.(removedId)
  }
  function create() { if (canSave.value) { draft.value = positionInput(); formError.value = '' } }
  function close() {
    if (saving.value) return
    if (draft.value && JSON.stringify(draft.value) !== JSON.stringify(positionInput())) {
      Modal.confirm({ title: text('catalog.discardTitle'), content: text('catalog.discardContent'), onOk: () => { draft.value = undefined } })
    } else draft.value = undefined
  }
  async function save() {
    if (!draft.value || saving.value || !canSave.value) return
    saving.value = true; formError.value = ''
    try {
      await positionApi.save('', { ...draft.value, name: draft.value.name.trim() })
      if (alive) { message.success(text('positions.saved', { name: draft.value.name })); draft.value = undefined; await changed() }
    } catch (reason) { if (alive) formError.value = failure(reason) }
    finally { if (alive) saving.value = false }
  }
  async function update(row: PersonnelPosition, patch: Partial<Pick<PositionInput, 'name' | 'description' | 'enabled'>>): Promise<boolean> {
    if (saving.value || !canSave.value || !row.writable) return false
    inlineErrors.value[row.id] = ''
    if (patch.name !== undefined && !patch.name.trim()) { inlineErrors.value[row.id] = text('positions.nameRequired'); return false }
    saving.value = true
    try {
      const next = await positionApi.save(row.id, { ...positionInput(row), ...patch, name: (patch.name ?? row.name).trim() })
      if (!alive) return false
      Object.assign(row, next); message.success(text('positions.saved', { name: next.name })); await changed(); return true
    } catch (reason) { inlineErrors.value[row.id] = failure(reason); message.error(failure(reason)); return false }
    finally { saving.value = false }
  }
  function toggle(row: PersonnelPosition) {
    if (!canSave.value || !row.writable || saving.value) return
    Modal.confirm({ title: text(row.enabled ? 'positions.disableTitle' : 'positions.enableTitle', { name: row.name }),
      content: row.enabled ? text('positions.disableHint') : undefined, onOk: () => update(row, { enabled: !row.enabled }).then(ok => { if (!ok) throw new Error(text('positions.failed')) }) })
  }
  function remove(row: PersonnelPosition) {
    if (!canDelete.value || !row.deletable || saving.value) return
    return Modal.confirm({ title: text('positions.deleteTitle', { name: row.name }), content: text('positions.deleteHint'), okType: 'danger',
      onOk: async () => {
        saving.value = true
        try { await positionApi.remove(row); if (alive) { message.success(text('positions.deleted', { name: row.name })); await changed(row.id) } }
        catch (reason) { error.value = failure(reason); throw reason }
        finally { saving.value = false }
      } })
  }
  onMounted(() => { void reload() })
  onBeforeUnmount(() => { alive = false; sequence++ })
  return { text, canSave, canDelete, search, nodes, rows, loading, saving, error, draft, formError, inlineErrors,
    reload, create, close, save, update, toggle, remove }
}
