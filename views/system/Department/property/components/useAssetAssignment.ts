import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { getDeviceCount, getProductCount } from '@authentication-manager-ui/api/system/department'
import { readDepartmentCount, type CountResponse } from '../../useDepartmentOverview'

export type AssetKind = 'device' | 'product'
export type AssignmentStatus = 'assigned' | 'unassigned'
export type RequestAssignment = (open: (orgId: string) => void) => void

export function ownershipAssetTerm(assetType: AssetKind, organizationIds: string[], status: AssignmentStatus) {
  const value = status === 'assigned'
    ? { assetType, targets: organizationIds.map(id => ({ type: 'org', id })) }
    : { assetType, targetType: 'org', not: true }
  return { column: 'id', termType: 'dim-assets', value }
}

export function useAssetAssignment(kind: AssetKind, props: { assignedCount?: number }) {
  const { t } = useI18n()
  const status = ref<AssignmentStatus>('assigned')
  const unassigned = ref<number>()
  const revision = ref(0)
  const statuses = computed(() => [
    { value: 'assigned' as const, label: t('Department.organization.assignedAssets'), count: props.assignedCount },
    { value: 'unassigned' as const, label: t('Department.organization.unassignedAssets'), count: unassigned.value },
  ])
  watch(revision, (_, __, cleanup) => {
    const controller = new AbortController()
    cleanup(() => controller.abort())
    const count = kind === 'device' ? getDeviceCount : getProductCount
    unassigned.value = undefined
    void count({ terms: [ownershipAssetTerm(kind, [], 'unassigned')] }, { signal: controller.signal, hiddenError: true }).then((response: CountResponse) => {
      if (!controller.signal.aborted) unassigned.value = readDepartmentCount(response)
    }).catch(() => {})
  }, { immediate: true })
  return { status, statuses, refreshUnassigned: () => revision.value++ }
}
