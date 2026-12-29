<template>
  <DepartmentToolbar class="space-ownership-toolbar">
    <slot name="categories" />
    <OwnershipSegments v-model:value="view" :label="t('Department.organization.space')" :options="viewOptions" />
    <a-input-search v-model:value="keyword" class="department-toolbar-search" allow-clear :placeholder="t('Department.organization.spaceSearch')" />
    <template #actions>
      <j-permission-button class="ownership-primary" type="primary" shape="round" has-permission="system/Department:assert"
        :disabled="!organizations.length" @click="openAssignment()">
        <AIcon type="PlusOutlined" /> {{ t('Department.organization.allocateSpace') }}
      </j-permission-button>
    </template>
  </DepartmentToolbar>
  <a-alert v-if="failed" type="error" show-icon :message="t('projectWorkbench.common.loadFailed')">
    <template #action><a-button size="small" @click="load">{{ t('Department.person.retry') }}</a-button></template>
  </a-alert>
  <a-skeleton v-else-if="loading && !visibleRows.length" active :paragraph="{ rows: 6 }" />
  <div v-else class="space-table">
    <a-table :key="view" row-key="id" size="middle" :columns="columns" :pagination="{ pageSize: 12 }"
      :loading="loading" :data-source="visibleRows" :scroll="{ x: 510 }">
      <template #bodyCell="{ column, record }">
        <template v-if="column.key === 'organization'">
          {{ ownerNames(record.owners) }}
          <a-tag v-if="!record.direct.length && record.owners.length">{{ t('Department.organization.inherit') }}</a-tag>
        </template>
        <TableActions v-else-if="column.key === 'action'">
          <TableActionsItem v-if="!record.direct.includes(parentId)" common>
            <j-permission-button type="link" has-permission="system/Department:assert" @click="openAssignment(record.id)">
              {{ t('Department.organization.allocateSpace') }}
            </j-permission-button>
          </TableActionsItem>
          <TableActionsItem v-else common>
            <j-permission-button type="link" has-permission="system/Department:bind"
              :pop-confirm="{ title: t('Department.organization.unbind'), onConfirm: () => unbind(record.id) }">
              {{ t('Department.organization.unbind') }}
            </j-permission-button>
          </TableActionsItem>
        </TableActions>
      </template>
    </a-table>
  </div>
  <a-modal :maskClosable="false" v-if="assigning" open :title="t('Department.organization.allocateSpace')"
    :confirm-loading="saving" :ok-button-props="{ disabled: !canSubmit }" @ok="assign"
    @cancel="!saving && (assigning = false)">
    <a-alert v-if="assignFailed" type="error" show-icon :message="t('Department.person.saveFailed')" />
    <a-form layout="vertical">
      <a-form-item v-if="!parentId" :label="t('Department.organization.organization')" required>
        <a-tree-select :value="destination || undefined" :tree-data="organizations" tree-default-expand-all
          :field-names="{ label: 'name', value: 'id', children: 'children' }" show-search tree-node-filter-prop="name"
          :placeholder="t('Department.organization.choose')" :disabled="saving" @change="changeDestination" />
      </a-form-item>
      <a-form-item :label="t('Department.organization.chooseSpaces') + ' (' + selected.length + ')'" required>
        <a-input-search v-model:value="spaceSearch" allow-clear :disabled="!destination || saving"
          :placeholder="t('Department.organization.spaceSearch')" />
        <template v-if="destination">
          <a-skeleton v-if="loading" active :paragraph="{ rows: 4 }" />
          <div v-else class="assignment-tree">
            <a-alert v-if="failed" type="error" show-icon :message="t('projectWorkbench.common.loadFailed')">
              <template #action><a-button size="small" @click="load">{{ t('Department.person.retry') }}</a-button></template>
            </a-alert>
            <a-tree v-else-if="assignOptions.length" :key="spaceSearch" :tree-data="assignOptions"
              checkable check-strictly default-expand-all :selectable="false" :disabled="saving"
              :checked-keys="selected" @check="checkSpace" />
            <a-empty v-else-if="!loading" />
          </div>
        </template>
      </a-form-item>
    </a-form>
  </a-modal>
</template>

<script setup lang="ts">
import { useSpaceOwnership } from './useSpaceOwnership'
import type { PersonOrganization } from '@authentication-manager-ui/api/system/person'
import type { SpaceDirectory } from './spaceDirectory'
import DepartmentToolbar from '../../components/DepartmentToolbar.vue'
import OwnershipSegments from './OwnershipSegments.vue'

const props = defineProps<{ parentId: string; organizations: PersonOrganization[]; directory?: SpaceDirectory }>()
const emit = defineEmits<{ refreshSpaces: [] }>()
const { t, keyword, view, loading, failed, columns, visibleRows, ownerNames, assigning, saving, assignFailed,
  destination, changeDestination, selected, spaceSearch, assignOptions, checkSpace, canSubmit,
  openAssignment, load, unbind, assign } = useSpaceOwnership(props, () => emit('refreshSpaces'))
const viewOptions = computed(() => [
  { value: 'tree' as const, label: t('Department.organization.tree') },
  { value: 'list' as const, label: t('Department.organization.list') },
])
</script>

<style lang="less" scoped>
.space-table { flex: 1; min-height: 0; overflow: auto; overscroll-behavior: contain; }
.space-ownership-toolbar { margin-bottom: .75rem; }
.assignment-tree { margin-top: .75rem; max-height: min(40vh, 22rem); overflow: auto; overscroll-behavior: contain; }
</style>
