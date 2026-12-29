<template>
  <component v-if="activeKey" :is="options[activeKey].component" :key="activeKey" :parent-id="departmentId"
    :organizations="organizations"
    v-bind="activeKey === 'space' ? { directory: spaceDirectory } : { requestAssignment, organizationIds, assignedCount: ownershipCounts[activeKey],
      spaceDirectory: activeKey === 'device' && ownershipKinds.includes('space') ? spaceDirectory : undefined }"
    @refresh="emit('refresh')" @refresh-spaces="emit('refreshSpaces')" @open-device-bind="openDeviceBind">
    <template #categories>
      <OwnershipSegments v-model:value="activeKey" :label="$t('Department.organization.ownership')" :options="categories" />
    </template>
  </component>
  <CloudEmpty v-else :description="$t('property.index.675027-4')" />
  <a-modal :maskClosable="false" v-if="pendingAssignment" open :title="$t('Department.organization.choose')"
    :ok-button-props="{ disabled: !targetOrganization }" @ok="confirmAssignment" @cancel="pendingAssignment = undefined">
    <a-tree-select v-model:value="targetOrganization" :tree-data="organizations" tree-default-expand-all
      :field-names="{ label: 'name', value: 'id', children: 'children' }" show-search tree-node-filter-prop="name"
      :placeholder="$t('Department.organization.choose')" style="width: 100%" />
  </a-modal>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { PersonOrganization } from '@authentication-manager-ui/api/system/person'
import type { OwnershipCounts, OwnershipKind } from '../useDepartmentOverview'
import { flattenTree, type SpaceDirectory } from './components/spaceDirectory'
import type { RequestAssignment } from './components/useAssetAssignment'
import OwnershipSegments from './components/OwnershipSegments.vue'

defineOptions({ name: 'property' })

const Product = defineAsyncComponent(() => import('../product/index.vue'))
const Device = defineAsyncComponent(() => import('../device/index.vue'))
const Spaces = defineAsyncComponent(() => import('./components/Spaces.vue'))

const props = defineProps<{ departmentId: string; organizations: PersonOrganization[]; ownershipKinds: OwnershipKind[];
  ownershipCounts: OwnershipCounts; spaceDirectory?: SpaceDirectory }>()
const emit = defineEmits<{ refresh: []; refreshSpaces: [] }>()
const { t } = useI18n()
const activeKey = ref<OwnershipKind>()
const options = {
  space: { label: 'Department.organization.space', component: Spaces },
  device: { label: 'Department.index.945805-1', component: Device },
  product: { label: 'Department.index.945805-0', component: Product },
} as const
const categories = computed(() => props.ownershipKinds.map(value => ({ value, label: t(options[value].label), count: props.ownershipCounts[value] })))
const organizationIds = computed(() => props.departmentId ? [props.departmentId] : flattenTree(props.organizations).map(org => org.id))
const pendingAssignment = shallowRef<(orgId: string) => void>()
const targetOrganization = ref<string>()
const requestAssignment: RequestAssignment = (open) => {
  if (props.departmentId) open(props.departmentId)
  else {
    targetOrganization.value = undefined
    pendingAssignment.value = open
  }
}
function confirmAssignment() {
  const id = targetOrganization.value
  const open = pendingAssignment.value
  if (!id || !open || !organizationIds.value.includes(id)) return
  pendingAssignment.value = undefined
  open(id)
}
function openDeviceBind() {
  if (props.ownershipKinds.includes('device')) activeKey.value = 'device'
}
watch(() => props.ownershipKinds, kinds => {
  if (!activeKey.value || !kinds.includes(activeKey.value)) activeKey.value = kinds[0]
}, { immediate: true })
watch([activeKey, () => props.departmentId], () => { pendingAssignment.value = undefined })
</script>
