import { computed, ref, shallowRef, watch, type Ref } from 'vue'
import { usePermission } from '@jetlinks-web/hooks'
import { useMenuStore } from '@jetlinks-web-core/store'
import { queryPersons, type PersonOrganization } from '@authentication-manager-ui/api/system/person'
import { queryPage } from '@authentication-manager-ui/api/system/positions'
import { getDeviceCount, getProductCount } from '@authentication-manager-ui/api/system/department'
import { personPermissions } from './person/permissions'
import { createSpaceDirectory, flattenTree, type SpaceDirectory } from './property/components/spaceDirectory'

export type DepartmentTabKey = 'position' | 'person' | 'property'
export type OwnershipKind = 'space' | 'device' | 'product'
export type OwnershipCounts = Partial<Record<OwnershipKind, number>>
export type EmploymentCounts = Partial<Record<'active' | 'departed', number>>
export interface DepartmentScope {
  id: string; title: string; unassigned: boolean; ids: string[]; size: number
}

const ownershipMenus: Record<OwnershipKind, string> = {
  space: 'space/AreaManagement', device: 'iot-user-device-list', product: 'device/Product',
}

export type CountResponse = { success: boolean; result?: number | { total?: number } }

export function readDepartmentCount(response: CountResponse): number | undefined {
  const raw = typeof response.result === 'object' ? response.result?.total : response.result
  return response.success && typeof raw === 'number' && Number.isFinite(raw) && raw >= 0 ? raw : undefined
}

export function sumOwnershipCounts(kinds: OwnershipKind[], counts: OwnershipCounts): number | undefined {
  if (!kinds.length || kinds.some(kind => counts[kind] === undefined)) return undefined
  return kinds.reduce((sum, kind) => sum + (counts[kind] ?? 0), 0)
}

export function useDepartmentOverview(
  scope: Ref<DepartmentScope>, organizations: Ref<PersonOrganization[]>, tabs: Readonly<Ref<{ key: DepartmentTabKey }[]>>,
) {
  const { hasPerm: canViewPeople } = usePermission(personPermissions.view)
  const menuStore = useMenuStore()
  const employmentCounts = ref<EmploymentCounts>({})
  const positionCount = ref<number>()
  const ownershipCounts = ref<OwnershipCounts>({})
  const peopleRevision = ref(0)
  const positionRevision = ref(0)
  const assetsRevision = ref(0)
  const spaceRevision = ref(0)
  const scopeKey = computed(() => JSON.stringify([scope.value.id, scope.value.unassigned, scope.value.ids]))
  const ownershipKinds = computed(() => (Object.keys(ownershipMenus) as OwnershipKind[])
    .filter(kind => menuStore.hasMenu(ownershipMenus[kind])))
  const showPositions = computed(() => !scope.value.unassigned && tabs.value.some(tab => tab.key === 'position'))
  const showOwnership = computed(() => !scope.value.unassigned && tabs.value.some(tab => tab.key === 'property'))

  watch([scopeKey, canViewPeople, peopleRevision], (_, __, cleanup) => {
    employmentCounts.value = {}
    if (!canViewPeople.value) return
    const { id: orgId, ids, unassigned } = scope.value
    const controller = new AbortController()
    cleanup(() => controller.abort())
    for (const key of ['active', 'departed'] as const) {
      void queryPersons({ orgId, organizationIds: ids, unassigned, departed: key === 'departed' }, { pageSize: 1 }, { signal: controller.signal })
        .then(result => {
          if (!controller.signal.aborted) employmentCounts.value[key] = readDepartmentCount(result)
        }).catch(() => {})
    }
  }, { immediate: true })

  watch([() => scope.value.id, showPositions, positionRevision], (_, __, cleanup) => {
    positionCount.value = undefined
    if (!showPositions.value) return
    const id = scope.value.id
    const controller = new AbortController()
    cleanup(() => controller.abort())
    void queryPage({ pageSize: 1, terms: id ? [{ column: 'orgId', termType: 'eq', value: id }] : [] },
      { hiddenError: true, signal: controller.signal }).then((result: CountResponse) => {
      if (!controller.signal.aborted) positionCount.value = readDepartmentCount(result)
    }).catch(() => {})
  }, { immediate: true })

  const spaceDirectory = shallowRef<SpaceDirectory>()
  watch([organizations, spaceRevision], (_, __, cleanup) => {
    const controller = new AbortController()
    cleanup(() => controller.abort())
    spaceDirectory.value = createSpaceDirectory(organizations.value, controller.signal)
  }, { immediate: true })

  watch([scopeKey, ownershipKinds, showOwnership, organizations, assetsRevision], (_, __, cleanup) => {
    const controller = new AbortController()
    cleanup(() => controller.abort())
    ownershipCounts.value.device = ownershipCounts.value.product = undefined
    if (!showOwnership.value) return
    const ids = scope.value.id ? [scope.value.id] : flattenTree(organizations.value).map(org => org.id)
    for (const [kind, getCount] of [['device', getDeviceCount], ['product', getProductCount]] as const) {
      if (!ownershipKinds.value.includes(kind) || !ids.length) continue
      const terms = [{ column: 'id', termType: 'dim-assets', value: { assetType: kind, targets: ids.map(id => ({ type: 'org', id })) } }]
      void getCount({ terms }, { hiddenError: true, signal: controller.signal }).then((result: CountResponse) => {
        if (!controller.signal.aborted) ownershipCounts.value[kind] = readDepartmentCount(result)
      }).catch(() => {})
    }
  }, { immediate: true })

  watch([scopeKey, ownershipKinds, showOwnership, spaceDirectory], (_, __, cleanup) => {
    let current = true
    cleanup(() => { current = false })
    ownershipCounts.value.space = undefined
    if (!showOwnership.value || !ownershipKinds.value.includes('space')) return
    const ids = scope.value.id ? scope.value.ids : undefined
    void spaceDirectory.value?.count(ids).then(count => {
      if (current) ownershipCounts.value.space = count
    }).catch(() => {})
  }, { immediate: true })

  const tabCounts = computed(() => ({ person: employmentCounts.value.active, position: positionCount.value,
    property: sumOwnershipCounts(ownershipKinds.value, ownershipCounts.value) }))
  return { tabCounts, employmentCounts, ownershipCounts, ownershipKinds, spaceDirectory,
    refreshPeople: () => peopleRevision.value++, refreshPositions: () => positionRevision.value++,
    refreshAssets: () => assetsRevision.value++, refreshSpaces: () => spaceRevision.value++ }
}
