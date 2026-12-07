import { computed, onBeforeUnmount, ref } from 'vue'
import { positionApi, type PersonnelPosition, type PersonnelRecord } from '../../../api/system/personnel'

/** 下拉候选按服务端分页加载；当前停用关联独立保留，失败不伪装成无岗位。 */
export function usePersonnelPositions(text: (key: string) => string) {
  const rows = ref<PersonnelPosition[]>([]), loading = ref(false), error = ref(''), total = ref(0), page = ref(0)
  const keyword = ref(''), current = ref<PersonnelRecord>()
  let sequence = 0, timer: ReturnType<typeof setTimeout> | undefined
  const options = computed(() => {
    const values = rows.value.map(row => ({ value: row.id, label: row.name, disabled: false }))
    const selected = current.value
    if (selected?.positionId && !values.some(row => row.value === selected.positionId)) values.unshift({
      value: selected.positionId,
      label: selected.positionName ? selected.positionName + (selected.positionEnabled === false ? ` (${text('status.disabled')})` : '') : text('positions.unavailable'),
      disabled: true,
    })
    return values
  })
  async function load(append = false) {
    const token = ++sequence, index = append ? page.value + 1 : 0
    loading.value = true; error.value = ''
    try {
      const result = await positionApi.candidates({ pageIndex: index, pageSize: 20,
        terms: keyword.value ? [{ column: 'name', termType: 'like', value: `%${keyword.value}%` }] : [] })
      if (token === sequence) { rows.value = append ? [...rows.value, ...result.data] : result.data; total.value = result.total; page.value = index }
    } catch (reason) { if (token === sequence) error.value = reason instanceof Error ? reason.message : text('positions.failed') }
    finally { if (token === sequence) loading.value = false }
  }
  function search(value: string) {
    keyword.value = value; rows.value = []; total.value = 0; ++sequence; clearTimeout(timer)
    timer = setTimeout(() => { void load() }, 250)
  }
  function scroll(event: UIEvent) {
    const element = event.target as HTMLElement
    if (element.scrollHeight - element.scrollTop - element.clientHeight < 32 && !loading.value && rows.value.length < total.value) void load(true)
  }
  function open(person?: PersonnelRecord) { current.value = person; keyword.value = ''; rows.value = []; total.value = 0; void load() }
  function close() { ++sequence; clearTimeout(timer); loading.value = false }
  onBeforeUnmount(close)
  return { options, loading, error, load, search, scroll, open, close }
}
