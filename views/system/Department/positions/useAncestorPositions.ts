import { computed, ref, shallowRef, watch } from 'vue'
import { queryPositionDetailNoPage, queryPageNoPage } from '@authentication-manager-ui/api/system/positions'
import { queryPersons, type PersonOrganization, type PersonRecord } from '@authentication-manager-ui/api/system/person'

export interface AncestorPosition {
  id: string
  orgId: string
  orgName?: string
  name: string
  description?: string
  roles?: { id: string; name: string }[]
}

export interface OrganizationScope {
  orgId: string
  organizations: PersonOrganization[]
}

// Use the unfiltered tree, never the current search results or the position hierarchy.
export function organizationPath(scope: OrganizationScope) {
  const visible = new Map<string, PersonOrganization>()
  function collect(nodes: PersonOrganization[], parentId?: string) {
    for (const org of nodes) {
      visible.set(org.id, { ...org, parentId: org.parentId || parentId })
      collect(org.children ?? [], org.id)
    }
  }
  collect(scope.organizations)
  const ids: string[] = []
  const seen = new Set([scope.orgId])
  let id = visible.get(scope.orgId)?.parentId
  while (id && !seen.has(id)) {
    ids.push(id)
    seen.add(id)
    id = visible.get(id)?.parentId
  }
  return { ids, visible }
}

export function organizationDisplayPath(scope: OrganizationScope, name: string) {
  const { ids, visible } = organizationPath(scope)
  const parents = ids.reverse().map(id => visible.get(id)?.name).filter(Boolean)
  return [...parents, name].join('/')
}

export function useAncestorPositions(scope: OrganizationScope) {
  const path = computed(() => organizationPath(scope))
  const positions = shallowRef<AncestorPosition[]>([])
  const selectedId = ref<string>()
  const selected = computed(() => positions.value.find(row => row.id === selectedId.value))
  const visibleOwner = computed(() => !!selected.value && path.value.visible.has(selected.value.orgId))
  const failed = ref(false)
  const revision = ref(0)
  const reload = () => revision.value++
  watch([path, revision], async ([{ ids, visible }], previous, cleanup) => {
    let stale = false
    cleanup(() => { stale = true })
    if (previous[0] !== path.value) {
      selectedId.value = undefined
      positions.value = []
    }
    failed.value = false
    if (!ids.length) return
    try {
      const response = await queryPositionDetailNoPage({
        paging: false, terms: [{ column: 'orgId', termType: 'in', value: ids }],
        sorts: [{ name: 'createTime', order: 'desc' }, { name: 'id', order: 'desc' }],
      })
      if (stale) return
      if (!response?.success || !Array.isArray(response.result)) throw new Error('Position query failed')
      const unique = new Map<string, AncestorPosition>()
      for (const row of response.result as AncestorPosition[]) {
        if (ids.includes(row.orgId) && row.id && !unique.has(row.id)) {
          unique.set(row.id, { ...row, orgName: visible.get(row.orgId)?.name || row.orgName })
        }
      }
      positions.value = [...unique.values()].sort((a, b) => ids.indexOf(a.orgId) - ids.indexOf(b.orgId))
    } catch {
      if (!stale) failed.value = true
    }
  }, { immediate: true })
  return { positions, selected, selectedId, visibleOwner, failed, reload }
}

export function usePositionPeople(positionId: string, canRead: () => boolean) {
  const createdAt = ref<number>()
  // PositionDetail omits createTime. Fetch just this position's creation metadata.
  void queryPageNoPage({ paging: false, includes: ['id', 'createTime'], terms: [{ column: 'id', value: positionId }] })
    .then((response: { success: boolean; result?: { id: string; createTime?: number }[] }) => {
      if (response?.success) createdAt.value = response.result?.find(row => row.id === positionId)?.createTime
    }).catch(() => { createdAt.value = undefined })

  const page = ref(1)
  const pageSize = 10
  const people = shallowRef<PersonRecord[]>([])
  const total = ref<number>()
  const loading = ref(false)
  const failed = ref(false)
  const revision = ref(0)
  watch([page, canRead, revision], async ([current, allowed], _, cleanup) => {
    people.value = []
    failed.value = false
    loading.value = allowed
    if (!allowed) {
      total.value = undefined
      return
    }
    const controller = new AbortController()
    cleanup(() => controller.abort())
    try {
      const { result } = await queryPersons({ positionId }, {
        pageIndex: current - 1, pageSize, sorts: [{ name: 'id', order: 'asc' }],
      }, { signal: controller.signal })
      if (controller.signal.aborted) return
      people.value = result.data
      total.value = result.total
    } catch {
      if (!controller.signal.aborted) failed.value = true
    } finally {
      if (!controller.signal.aborted) loading.value = false
    }
  }, { immediate: true })
  return { createdAt, people, total, page, pageSize, failed, loading, retry: () => revision.value++ }
}
