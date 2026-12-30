<template>
  <div class="department-spaces">
    <div class="department-spaces__toolbar">
      <ResponsiveToolbar>
        <template #leading>
          <div class="department-spaces__leading">
            <slot name="categories" />
            <OwnershipSegments
              v-model:value="view"
              :label="t('Department.organization.space')"
              :options="viewOptions"
            />
          </div>
        </template>

        <template #search>
          <a-input
            v-model:value="keyword"
            class="department-spaces__search"
            allow-clear
            :placeholder="t('Department.organization.spaceSearch')"
          >
            <template #prefix><AIcon type="SearchOutlined" /></template>
          </a-input>
        </template>

        <template #actions>
          <j-permission-button
            class="ownership-primary"
            type="primary"
            has-permission="system/Department:assert"
            :disabled="!organizations.length"
            @click="openAssignment()"
          >
            <template #icon><AIcon type="PlusOutlined" /></template>
            {{ t('Department.organization.allocateSpace') }}
          </j-permission-button>
        </template>
      </ResponsiveToolbar>
    </div>

    <div v-if="failed" class="department-spaces__alert">
      <a-alert type="error" show-icon :message="t('projectWorkbench.common.loadFailed')">
        <template #action>
          <a-button size="small" @click="load">{{ t('Department.person.retry') }}</a-button>
        </template>
      </a-alert>
    </div>

    <div v-else-if="loading && !visibleRows.length" class="department-spaces__skeleton">
      <a-skeleton active :paragraph="{ rows: 6 }" />
    </div>

    <div v-else class="department-spaces__results">
      <div class="space-table">
        <a-table
          :key="view"
          row-key="id"
          size="middle"
          :columns="columns"
          :pagination="false"
          :loading="loading"
          :data-source="pagedRows"
          :scroll="{ x: 640 }"
        >
          <template #bodyCell="{ column, record }">
            <template v-if="column.key === 'count'">
              <span class="department-spaces__num" :class="{ 'is-zero': record.bindCount === 0 }">
                {{ record.bindCount ?? '—' }}
              </span>
            </template>
            <template v-else-if="column.key === 'organization'">
              {{ ownerNames(record.owners) }}
              <a-tag v-if="!record.direct.length && record.owners.length">
                {{ t('Department.organization.inherit') }}
              </a-tag>
            </template>
            <TableActions v-else-if="column.key === 'action'">
              <TableActionsItem v-if="!record.direct.includes(parentId)" common>
                <j-permission-button
                  type="link"
                  has-permission="system/Department:assert"
                  @click="openAssignment(record.id)"
                >
                  {{ t('Department.organization.allocateSpace') }}
                </j-permission-button>
              </TableActionsItem>
              <TableActionsItem v-else common>
                <j-permission-button
                  type="link"
                  has-permission="system/Department:bind"
                  :pop-confirm="{ title: t('Department.organization.unbind'), onConfirm: () => unbind(record.id) }"
                >
                  {{ t('Department.organization.unbind') }}
                </j-permission-button>
              </TableActionsItem>
            </TableActions>
          </template>
        </a-table>
      </div>

      <div v-if="visibleRows.length > 0" class="department-spaces__pagination">
        <CorePagination
          v-model:current="currentPage"
          v-model:page-size="pageSize"
          :total="visibleRows.length"
        />
      </div>
    </div>

    <a-modal
      v-if="assigning"
      open
      :mask-closable="false"
      :title="t('Department.organization.allocateSpace')"
      width="min(560px, calc(100vw - 48px))"
      :confirm-loading="saving"
      :ok-button-props="{ disabled: !canSubmit }"
      @ok="assign"
      @cancel="!saving && (assigning = false)"
    >
      <a-alert v-if="assignFailed" type="error" show-icon :message="t('Department.person.saveFailed')" />
      <a-form layout="vertical">
        <a-form-item v-if="!parentId" :label="t('Department.organization.organization')" required>
          <a-tree-select
            :value="destination || undefined"
            :tree-data="organizations"
            tree-default-expand-all
            :field-names="{ label: 'name', value: 'id', children: 'children' }"
            show-search
            tree-node-filter-prop="name"
            :placeholder="t('Department.organization.choose')"
            :disabled="saving"
            @change="changeDestination"
          />
        </a-form-item>
        <a-form-item :label="`${t('Department.organization.chooseSpaces')} (${selected.length})`" required>
          <a-input
            v-model:value="spaceSearch"
            allow-clear
            :disabled="!destination || saving"
            :placeholder="t('Department.organization.spaceSearch')"
          >
            <template #prefix><AIcon type="SearchOutlined" /></template>
          </a-input>
          <template v-if="destination">
            <a-skeleton v-if="loading" active :paragraph="{ rows: 4 }" />
            <div v-else class="assignment-tree">
              <a-alert v-if="failed" type="error" show-icon :message="t('projectWorkbench.common.loadFailed')">
                <template #action>
                  <a-button size="small" @click="load">{{ t('Department.person.retry') }}</a-button>
                </template>
              </a-alert>
              <AutoTree
                v-else-if="assignOptions.length"
                :key="spaceSearch"
                :tree-data="assignOptions"
                checkable
                check-strictly
                default-expand-all
                :selectable="false"
                :disabled="saving"
                :checked-keys="selected"
                @check="checkSpace"
              />
              <a-empty v-else-if="!loading" />
            </div>
          </template>
        </a-form-item>
      </a-form>
    </a-modal>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { CorePagination } from '@jetlinks-web-core/components'
import ResponsiveToolbar from '@jetlinks-web-core/components/ResponsiveToolbar'
import type { PersonOrganization } from '@authentication-manager-ui/api/system/person'
import { useSpaceOwnership } from './useSpaceOwnership'
import type { SpaceDirectory } from './spaceDirectory'
import OwnershipSegments from './OwnershipSegments.vue'

defineOptions({ name: 'DepartmentSpaces' })

const props = defineProps<{
  parentId: string
  organizations: PersonOrganization[]
  directory?: SpaceDirectory
}>()
const emit = defineEmits<{ refreshSpaces: [] }>()

const {
  t,
  keyword,
  view,
  loading,
  failed,
  columns,
  visibleRows,
  ownerNames,
  assigning,
  saving,
  assignFailed,
  destination,
  changeDestination,
  selected,
  spaceSearch,
  assignOptions,
  checkSpace,
  canSubmit,
  openAssignment,
  load,
  unbind,
  assign,
} = useSpaceOwnership(props, () => emit('refreshSpaces'))

const viewOptions = computed(() => [
  { value: 'tree' as const, label: t('Department.organization.tree') },
  { value: 'list' as const, label: t('Department.organization.list') },
])

const currentPage = ref(1)
const pageSize = ref(12)

watch([keyword, view, () => props.parentId], () => {
  currentPage.value = 1
})

watch(
  () => visibleRows.value.length,
  (total) => {
    const maxPage = Math.max(1, Math.ceil(total / pageSize.value))
    if (currentPage.value > maxPage) {
      currentPage.value = maxPage
    }
  },
)

const pagedRows = computed(() => {
  const start = (currentPage.value - 1) * pageSize.value
  return visibleRows.value.slice(start, start + pageSize.value)
})
</script>

<style lang="less" scoped>
.department-spaces {
  display: flex;
  flex-direction: column;
  flex: 1 1 0;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
}

.department-spaces__toolbar {
  flex: none;
  padding: var(--space-4) var(--space-5) var(--space-3);
}

.department-spaces__leading {
  display: inline-flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--space-2);
}

.department-spaces__search {
  width: min(100%, 24rem);
  min-width: 12rem;
}

.department-spaces__alert,
.department-spaces__skeleton {
  flex: none;
  padding: 0 var(--space-5) var(--space-3);
}

.department-spaces__results {
  display: flex;
  flex-direction: column;
  flex: 1 1 0;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
  padding: 0 var(--space-5) var(--space-3);
}

.space-table {
  flex: 1 1 0;
  min-height: 0;
  overflow: auto;
  overscroll-behavior: contain;
}

.department-spaces__pagination {
  display: flex;
  justify-content: flex-end;
  flex: none;
  padding-top: var(--space-3);
}

.department-spaces__num {
  font-variant-numeric: tabular-nums;
}

.department-spaces__num.is-zero {
  color: var(--shell-btn-disabled-ink);
}

.assignment-tree {
  margin-top: var(--space-3);
  max-height: min(40vh, 22rem);
  overflow: auto;
  overscroll-behavior: contain;
}
</style>
