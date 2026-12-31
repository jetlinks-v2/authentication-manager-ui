import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { request } from '@jetlinks-web/core'
import { onlyMessage } from '@jetlinks-web-core/utils'
import type { PersonOrganization } from '@authentication-manager-ui/api/system/person'
import { flattenTree as flat, type SpaceDirectory, type SpaceRow } from './spaceDirectory'

interface SpaceOption { key: string; title: string; disabled: boolean; children?: SpaceOption[] }

export function useSpaceOwnership(props: { parentId: string; organizations: PersonOrganization[]; directory?: SpaceDirectory }, onChanged: () => void) {
  const { t } = useI18n()
  const keyword = ref('')
  const view = ref<'tree' | 'list'>('tree')
  const rows = ref<SpaceRow[]>([])
  const loading = ref(false)
  const failed = ref(false)
  const assigning = ref(false)
  const saving = ref(false)
  const assignFailed = ref(false)
  const selected = ref<string[]>([])
  const destination = ref('')
  const columns = computed(() => [
    { title: t('Department.organization.space'), dataIndex: 'name', key: 'name' },
    { title: t('Department.organization.spaceCategory'), dataIndex: 'spaceKind', key: 'kind' },
    { title: t('Department.index.945805-1'), dataIndex: 'bindCount', key: 'count', width: 84 },
    { title: t('Department.organization.organization'), key: 'organization' },
    { title: t('Department.person.actions'), key: 'action', fixed: 'right' as const, width: 124 },
  ])
  const orgNames = computed(() => new Map(flat(props.organizations).map(org => [org.id, org.name])))
  const scopeIds = computed(() => {
    if (!props.parentId) return [...orgNames.value.keys()]
    const node = flat(props.organizations).find(org => org.id === props.parentId)
    return node ? flat([node]).map(org => org.id) : [props.parentId]
  })
  const ownerNames = (ids: string[]) => ids.map(id => orgNames.value.get(id)).filter(Boolean).join(' / ') || '-'
  const spaceSearch = ref('')
  const availableIds = computed(() => new Set(flat(rows.value)
    .filter(row => !row.direct.includes(destination.value)).map(row => row.id)))
  const canSubmit = computed(() => !saving.value && !loading.value && !failed.value &&
    !!destination.value && (props.parentId ? destination.value === props.parentId : orgNames.value.has(destination.value)) &&
    selected.value.length > 0 && selected.value.every(id => availableIds.value.has(id)))
  const assignOptions = computed(() => {
    const find = spaceSearch.value.trim().toLowerCase()
    const visit = (items: SpaceRow[]): SpaceOption[] => items.flatMap(item => {
      const children = visit(item.children ?? [])
      if (find && !children.length && !item.name.toLowerCase().includes(find)) return []
      return [{ key: item.id, title: item.name, disabled: !availableIds.value.has(item.id),
        children: children.length ? children : undefined }]
    })
    return visit(rows.value)
  })
  const visibleRows = computed(() => {
    const find = keyword.value.trim().toLowerCase()
    const show = (item: SpaceRow) => (!props.parentId || item.owners.some(id => scopeIds.value.includes(id))) &&
      (!find || item.name.toLowerCase().includes(find))
    const prune = (items: SpaceRow[]): SpaceRow[] => items.flatMap(item => {
      const children = prune(item.children ?? [])
      return show(item) || children.length ? [{ ...item, children: children.length ? children : undefined }] : []
    })
    return view.value === 'tree' ? prune(rows.value) : flat(rows.value).filter(show).map(({ children, ...row }) => row)
  })
  let loadRevision = 0
  async function load() {
    const revision = ++loadRevision
    const directory = props.directory
    if (!directory) return
    loading.value = true
    failed.value = false
    try {
      const data = await directory.loadRows()
      if (revision === loadRevision) rows.value = data
    } catch {
      if (revision === loadRevision) {
        rows.value = []
        failed.value = true
      }
    } finally {
      if (revision === loadRevision) loading.value = false
    }
  }

  let initialSpace: string | undefined
  function changeDestination(orgId: string) {
    destination.value = orgId
    selected.value = orgId && initialSpace && availableIds.value.has(initialSpace) ? [initialSpace] : []
    if (orgId) initialSpace = undefined
    spaceSearch.value = ''
    assignFailed.value = false
  }

  function openAssignment(spaceId?: string) {
    initialSpace = spaceId
    changeDestination(props.parentId)
    assigning.value = true
  }

  // Only update the clicked node so filtering never loses hidden selections.
  function checkSpace(_: unknown, { checked, node }: { checked: boolean; node: { key: string | number } }) {
    const id = String(node.key)
    if (!destination.value || saving.value || !availableIds.value.has(id)) return
    const ids = new Set(selected.value)
    if (checked) ids.add(id)
    else ids.delete(id)
    selected.value = [...ids]
  }

  async function assign() {
    if (!canSubmit.value) return
    saving.value = true
    assignFailed.value = false
    try {
      const result = await request.post('/assets/bind/space', [{
        targetType: 'org', targetId: destination.value, assetIdList: selected.value, permission: ['read'],
      }], { hiddenError: true })
      if (result && !result.success) throw new Error('Space assignment failed')
      assigning.value = false
      onChanged()
    } catch {
      assignFailed.value = true
    } finally {
      saving.value = false
    }
  }

  async function unbind(id: string) {
    try {
      const result = await request.post('/assets/unbind/space', [{
        targetType: 'org', targetId: props.parentId, assetIdList: [id],
      }], { hiddenError: true })
      if (result && !result.success) throw new Error('Space unassignment failed')
      onChanged()
    } catch {
      onlyMessage(t('Department.person.saveFailed'), 'error')
    }
  }

  watch(() => props.parentId, () => { assigning.value = false })
  watch(() => props.directory, (_, __, onCleanup) => {
    void load()
    onCleanup(() => { loadRevision++ })
  }, { immediate: true })
  return { t, keyword, view, loading, failed, rows, columns, visibleRows, ownerNames, assigning, saving, assignFailed,
    destination, changeDestination, selected, spaceSearch, assignOptions, checkSpace, canSubmit,
    openAssignment, load, unbind, assign }
}
