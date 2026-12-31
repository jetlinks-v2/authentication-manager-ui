<template>
  <DefineEmptyCreate>
    <j-permission-button
      class="authentication-system-list-page__primary-action"
      has-permission="system/Department:bind-position"
      type="primary"
      @click="handleAdd"
    >
      <template #icon><AIcon type="PlusOutlined" /></template>
      {{ $t('Department.organization.newPosition') }}
    </j-permission-button>
  </DefineEmptyCreate>

  <div class="department-positions">
    <div class="department-positions__toolbar">
      <ResponsiveToolbar>
        <template #search>
          <ConditionFilter
            class="department-positions__search"
            :columns="columns"
            :placeholder="$t('Department.organization.positionSearch')"
            no-margin
            target="category-position"
            @change="({ filter }) => handleParams(filter)"
          />
        </template>
        <template #actions>
          <EmptyCreateButton />
        </template>
      </ResponsiveToolbar>
    </div>

    <div v-if="loadError" class="department-positions__alert">
      <a-alert type="error" show-icon :message="$t('projectWorkbench.common.loadFailed')">
        <template #action>
          <a-button size="small" @click="tableRef?.reload()">{{ $t('Department.person.retry') }}</a-button>
        </template>
      </a-alert>
    </div>

    <div class="department-positions__results">
      <j-pro-table
        ref="tableRef"
        class="pro-table__no-padding position-table"
        flush
        mode="TABLE"
        :columns="columns.filter((column) => column.key !== 'parentId' && column.key !== 'description')"
        :body-style="{ padding: 0, background: 'transparent' }"
        :scroll="{ x: 760 }"
        :request="requestPage"
        :params="queryParams"
        :default-params="{ sorts: [{ name: 'createTime', order: 'desc' }] }"
        @request-error="loadError = true"
      >
        <template #emptyText>
          <div>
            <CloudEmpty
              v-if="loadedSuccessfully && !loadError"
              :search="queryParams?.terms"
              :search-name="$t('Department.util.780026-9')"
            >
              <EmptyCreateButton v-if="!queryParams?.terms?.length" />
            </CloudEmpty>
          </div>
        </template>
        <template #name="row">
          <a-button type="link" class="position-name" :title="row.name" @click="onJumpPage(row)">
            {{ row.name }}
          </a-button>
          <div class="position-id">
            <span>{{ $t('Department.organization.positionId') }}</span>
            <a-typography-text :content="row.id" :copyable="{ text: row.id }" :ellipsis="{ tooltip: row.id }">{{ row.id }}</a-typography-text>
          </div>
          <div v-if="row.description" class="position-description" :title="row.description">
            {{ row.description }}
          </div>
        </template>
        <template #orgName="row">{{ row.orgName || '—' }}</template>
        <template #roles="slotProps">
          {{ slotProps.roles?.map((item: { name: string }) => item.name).join(', ') || '—' }}
        </template>
        <template #personCount="slotProps">
          <j-permission-button
            type="link"
            class="position-count"
            :class="{ 'is-zero': slotProps.personCount === 0 }"
            :has-permission="personPermissions.view"
            @click="onJumpPage(slotProps)"
          >
            {{ slotProps.personCount ?? '—' }}
          </j-permission-button>
        </template>
        <template #action="slotProps">
          <TableActions>
            <TableActionsItem common>
              <j-permission-button
                type="link"
                :has-permission="`${permission}:update-position`"
                :tooltip="{ title: $t('Tags.index.675027-1') }"
                :aria-label="$t('Tags.index.675027-1')"
                @click="editor = { record: slotProps }"
              >
                <template #icon><AIcon type="EditOutlined" /></template>
              </j-permission-button>
            </TableActionsItem>
            <TableActionsItem separated :close-on-click="false">
              <j-permission-button
                type="link"
                danger
                :has-permission="`${permission}:delete-position`"
                :tooltip="{ title: $t('Tags.index.675027-2') }"
                :aria-label="$t('Tags.index.675027-2')"
                :pop-confirm="{
                  title: $t('Tags.index.675027-3'),
                  okType: 'danger',
                  onConfirm: () => deletePosition(slotProps.id),
                }"
              >
                <template #icon><AIcon type="DeleteOutlined" /></template>
                {{ $t('Tags.index.675027-2') }}
              </j-permission-button>
            </TableActionsItem>
          </TableActions>
        </template>
      </j-pro-table>
    </div>

    <div v-if="parentId" class="department-positions__ancestors">
      <AncestorPositions
        :key="parentId"
        :org-id="parentId"
        :organizations="organizations"
        @saved="handleSaved"
      />
    </div>

    <PositionEditor
      v-if="editor"
      :record="editor.record"
      :parent-id="parentId"
      :organizations="organizations"
      @close="editor = undefined"
      @saved="handleSaved"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, ref, shallowRef } from 'vue'
import { createReusableTemplate } from '@vueuse/core'
import { isAxiosError } from 'axios'
import { useI18n } from 'vue-i18n'
import ResponsiveToolbar from '@jetlinks-web-core/components/ResponsiveToolbar'
import { useMenuStore } from '@jetlinks-web-core/store'
import { useAuthStore } from '@jetlinks-web-core/store/auth'
import { onlyMessage } from '@jetlinks-web-core/utils'
import { queryPage, del, queryPositionDetailNoPage, type PositionRecord } from '@authentication-manager-ui/api/system/positions'
import { queryPositionPersonCounts, type PersonOrganization } from '@authentication-manager-ui/api/system/person'
import { queryRole_api } from '@authentication-manager-ui/api/system/user'
import { filterConditionTerms, transformConditionTerms } from '@authentication-manager-ui/views/system/conditionFilterUtils'
import { useDepartmentTable } from '../hooks/useDepartmentTable'
import { personPermissions } from '../person/permissions'
import { clearPositionTreeCache, getPositionTree, getSelectedPositionOptions } from './data'
import AncestorPositions from './AncestorPositions.vue'
import PositionEditor from './PositionEditor.vue'

defineOptions({ name: 'Positions' })

const { t: $t } = useI18n()
const menuStore = useMenuStore()
const permission = 'system/Department'
const auth = useAuthStore()
const canReadPeople = computed(() => auth.hasPermission(personPermissions.view))

const props = withDefaults(
  defineProps<{
    parentId?: string
    organizations?: PersonOrganization[]
  }>(),
  {
    parentId: '',
    organizations: () => [],
  },
)

const emits = defineEmits<{ changeTabs: []; changed: [] }>()

const columns = [
  {
    title: $t('Department.organization.positionName'),
    dataIndex: 'name',
    key: 'name',
    ellipsis: true,
    scopedSlots: true,
    search: { type: 'string', first: true },
  },
  { title: $t('Department.organization.organization'), dataIndex: 'orgName', key: 'orgName', scopedSlots: true },
  {
    title: $t('User.index.673867-13'),
    dataIndex: 'roles',
    key: 'roles',
    ellipsis: true,
    scopedSlots: true,
    search: {
      type: 'select',
      termFilter: ['not', 'in', 'nin'],
      async options() {
        const resp: any = await queryRole_api({
          paging: false,
          sorts: [{ name: 'createTime', order: 'desc' }, { name: 'id', order: 'desc' }],
        })
        return resp.result.map((item: { name: string; id: string }) => ({ label: item.name, value: item.id }))
      },
    },
  },
  {
    title: $t('positions.index.223804-1'),
    dataIndex: 'parentId',
    key: 'parentId',
    ellipsis: true,
    scopedSlots: true,
    search: {
      type: 'treeSelect',
      termFilter: ['not', 'in', 'nin'],
      options: () => getPositionTree(),
      optionPanel: { loadSelectedOptions: getSelectedPositionOptions },
    },
  },
  { title: $t('Department.person.count'), dataIndex: 'personCount', key: 'personCount', scopedSlots: true, width: 100 },
  {
    title: $t('Save.index.551010-24'),
    dataIndex: 'description',
    key: 'description',
    ellipsis: true,
    search: { type: 'string' },
  },
  { title: $t('User.index.673867-17'), dataIndex: 'action', key: 'action', fixed: 'right' as const, width: 110, scopedSlots: true },
]

const queryParams = ref<{ terms?: any[] }>({})
const tableRef = ref<{ reload: () => void }>()
const refresh = () => tableRef.value?.reload()

const handleQuery = async (params: Record<string, any>) => {
  const orgId = props.parentId
  const roleEmptyTermTypes: string[] = []
  const serverTerms = filterConditionTerms(params.terms, (term) => {
    if (term.column === 'roles' && ['isnull', 'notnull'].includes(term.termType)) {
      roleEmptyTermTypes.push(term.termType)
      return false
    }
    return true
  })
  const terms = transformConditionTerms(serverTerms, (term) => {
    if (term.column !== 'roles') {
      return term
    }
    // 已选角色继续使用原有关联查询；空值条件在详情数据加载后按 roles 数组筛选。
    const { termType, value, ...rest } = term
    const relationSuffix = ({ not: '$not', nin: '$not' } as Record<string, string>)[termType || ''] || ''
    return {
      ...rest,
      column: `id$position-role$position${relationSuffix}`,
      value: Array.isArray(value) ? value : value ? [value] : [],
    }
  })
  const _params = {
    ...params,
    terms: [
      ...(terms.length ? [{ terms }] : []),
      ...(orgId ? [{ column: 'orgId', termType: 'eq', value: orgId }] : []),
    ],
  }
  if (!roleEmptyTermTypes.length) {
    return withPersonCounts(await queryPage(_params))
  }
  // 现有职位接口不支持角色关联的空值谓词，前端在当前组织的完整职位详情中完成筛选并恢复分页结果。
  return queryPositionDetailNoPage({..._params, paging: false}).then((resp: any) => {
    if (!resp.success) {
      return resp
    }
    const data = resp.result.filter((item: any) =>
      roleEmptyTermTypes.every((termType) => {
        const hasRoles = Array.isArray(item.roles) && item.roles.length > 0
        return termType === 'notnull' ? hasRoles : !hasRoles
      }),
    )
    const pageIndex = Number(params.pageIndex) || 0
    const pageSize = Number(params.pageSize) || 12
    const offset = pageIndex * pageSize
    return withPersonCounts({
      ...resp,
      result: {
        data: data.slice(offset, offset + pageSize),
        pageIndex,
        pageSize,
        total: data.length,
      },
    })
  })
}

async function withPersonCounts(response: any) {
  const rows = response.result?.data
  if (!response.success || !canReadPeople.value || !rows?.length) return response
  try {
    const counts = await queryPositionPersonCounts(rows.map((row: { id: string }) => row.id))
    if (counts.success) {
      return {
        ...response,
        result: {
          ...response.result,
          data: rows.map((row: { id: string }) => ({ ...row, personCount: counts.result[row.id] ?? 0 })),
        },
      }
    }
  } catch {
    // Keep the position page usable when personnel counts cannot be read.
  }
  return response
}

const handleParams = (filter: { terms?: any[] }) => {
  queryParams.value = filter
}

const onJumpPage = (record: { id: string; orgId?: string }) => {
  menuStore.jumpPage('system/Department/positions/Detail', {
    params: { id: record.id },
    query: { departmentId: record.orgId, tab: 'person' },
  })
}

const deletePosition = async (id: string) => {
  // The shared request alert uses a generic message for HTTP 409.
  const res: any = await del(id, { hiddenError: true }).catch((error) => ({
    status: isAxiosError(error) ? error.response?.status : undefined,
  }))
  if (res?.success) {
    clearPositionTreeCache()
    onlyMessage($t('Tags.index.675027-4'))
    tableRef.value?.reload()
    emits('changed')
    return
  }
  const status = Number(res?.status)
  const message =
    status === 409
      ? 'Department.position.deleteHasPersonnel'
      : status === 422
        ? 'Department.position.deleteUsedByInspection'
        : status === 403
          ? 'Department.position.deleteForbidden'
          : 'Department.position.deleteFailed'
  onlyMessage($t(message), 'error')
}

const editor = shallowRef<{ record?: PositionRecord }>()
const handleAdd = () => {
  editor.value = {}
}
const handleSaved = () => {
  editor.value = undefined
  clearPositionTreeCache()
  refresh()
  emits('changed')
}

const [DefineEmptyCreate, EmptyCreateButton] = createReusableTemplate()
const { loadedSuccessfully, loadError, requestPage } = useDepartmentTable(handleQuery)
</script>

<style scoped lang="less">
.department-positions {
  display: flex;
  flex-direction: column;
  flex: 1 1 0;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
}

.department-positions__toolbar {
  flex: none;
  padding: var(--space-4) var(--space-5) var(--space-3);
}

.department-positions__alert {
  flex: none;
  padding: 0 var(--space-5) var(--space-3);
}

.department-positions__search {
  flex: 1 1 18rem;
  min-width: 0;
  max-width: min(100%, 34rem);
}

.department-positions__results {
  --jtable-flush-inset: var(--space-5);
  display: flex;
  flex-direction: column;
  flex: 1 1 0;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
  padding: 0 0 var(--space-3);
}

.department-positions__ancestors {
  flex: none;
  padding: 0 var(--space-5) var(--space-3);
}

.position-table {
  flex: 1 1 0;
  min-height: 0;
}

.position-id {
  display: flex;
  align-items: center;
  gap: var(--space-1);
  font-size: var(--fs-12);
  color: var(--text-color-secondary);
}
.position-id > :first-child { white-space: nowrap; }
.position-id :deep(.ant-typography) { min-width: 0; color: inherit; font-size: inherit; }
.position-name {
  display: block;
  max-width: 100%;
  padding: 0;
  height: auto;
  text-align: start;
}

.position-name :deep(> span) {
  display: block;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.position-description {
  max-width: 100%;
  color: var(--shell-ink-muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.position-count {
  padding-inline: 0;
  font-variant-numeric: tabular-nums;
}

.position-count.is-zero {
  color: var(--shell-btn-disabled-ink);
}
</style>
