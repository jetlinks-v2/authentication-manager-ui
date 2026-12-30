<script setup>
import { useDepartmentTable } from '../hooks/useDepartmentTable'
import { createReusableTemplate } from '@vueuse/core'
import { isAxiosError } from 'axios'
import {useI18n} from 'vue-i18n';
import {queryPage, del, queryPositionDetailNoPage} from '@authentication-manager-ui/api/system/positions';
import {useMenuStore} from '@jetlinks-web-core/store';
import { useAuthStore } from '@jetlinks-web-core/store/auth'
import { queryPositionPersonCounts } from '@authentication-manager-ui/api/system/person'
import { personPermissions } from '../person/permissions'
import {onlyMessage} from '@jetlinks-web-core/utils';
import {queryRole_api} from "@authentication-manager-ui/api/system/user";
import {clearPositionTreeCache, getPositionTree, getSelectedPositionOptions} from "./data";
import AncestorPositions from './AncestorPositions.vue'
import {filterConditionTerms, transformConditionTerms} from '@authentication-manager-ui/views/system/conditionFilterUtils';
import PositionEditor from './PositionEditor.vue'
import DepartmentToolbar from '../components/DepartmentToolbar.vue'
defineOptions({ name: 'Positions' })
const {t: $t} = useI18n();
const menuStore = useMenuStore();
const permission = 'system/Department'
const auth = useAuthStore()
const canReadPeople = computed(() => auth.hasPermission(personPermissions.view))
const props = defineProps({
  parentId: {
    type: String,
    default: '',
  },
  organizations: { type: Array, default: () => [] },
})
const emits = defineEmits(['changeTabs', 'changed'])
const columns = [
  {
    title: $t('Department.organization.positionName'), dataIndex: 'name', key: 'name',
    ellipsis: true, scopedSlots: true, search: { type: 'string', first: true },
  },
  { title: $t('Department.organization.organization'), dataIndex: 'orgName', key: 'orgName', scopedSlots: true },
  {
    title: $t('User.index.673867-13'), dataIndex: 'roles', key: 'roles', ellipsis: true, scopedSlots: true,
    search: {
      type: 'select', termFilter: ['not', 'in', 'nin'],
      async options() {
        const resp = await queryRole_api({
          paging: false, sorts: [{ name: 'createTime', order: 'desc' }, { name: 'id', order: 'desc' }],
        })
        return resp.result.map(item => ({ label: item.name, value: item.id }))
      },
    },
  },
  {
    title: $t('positions.index.223804-1'), dataIndex: 'parentId', key: 'parentId', ellipsis: true, scopedSlots: true,
    search: {
      type: 'treeSelect', termFilter: ['not', 'in', 'nin'], options: () => getPositionTree(),
      optionPanel: { loadSelectedOptions: getSelectedPositionOptions },
    },
  },
  { title: $t('Department.person.count'), dataIndex: 'personCount', key: 'personCount', scopedSlots: true },
  {
    title: $t('Save.index.551010-24'), dataIndex: 'description', key: 'description',
    ellipsis: true, search: { type: 'string' },
  },
  { title: $t('User.index.673867-17'), dataIndex: 'action', key: 'action', fixed: 'right', width: 130, scopedSlots: true },
]
const queryParams = ref({})
const tableRef = ref()
const refresh = () => tableRef.value?.reload()
const handleQuery = async (params) => {
  const orgId = props.parentId
  const roleEmptyTermTypes = []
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
    const {termType, value, ...rest} = term
    const relationSuffix = {
      not: '$not',
      nin: '$not',
    }[termType || ''] || ''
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
      ...(orgId ? [{
        column: 'orgId',
        termType: 'eq',
        value: orgId,
      }] : []),
    ]
  }
  if (!roleEmptyTermTypes.length) {
    return withPersonCounts(await queryPage(_params), orgId)
  }
  // 现有职位接口不支持角色关联的空值谓词，前端在当前组织的完整职位详情中完成筛选并恢复分页结果。
  return queryPositionDetailNoPage({..._params, paging: false}).then((resp) => {
    if (!resp.success) {
      return resp
    }
    const data = resp.result.filter((item) => roleEmptyTermTypes.every((termType) => {
      const hasRoles = Array.isArray(item.roles) && item.roles.length > 0
      return termType === 'notnull' ? hasRoles : !hasRoles
    }))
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
    }, orgId)
  })
}
async function withPersonCounts(response, orgId) {
  const rows = response.result?.data
  if (!response.success || !canReadPeople.value || !rows?.length) return response
  try {
    const counts = await queryPositionPersonCounts(rows.map(row => row.id))
    if (counts.success) {
      return { ...response, result: { ...response.result,
        data: rows.map(row => ({ ...row, personCount: counts.result[row.id] ?? 0 })),
      } }
    }
  } catch {
    // Keep the position page usable when personnel counts cannot be read.
  }
  return response
}
const handleParams = (e) => { queryParams.value = e }
const onJumpPage = (record) => {
  menuStore.jumpPage('system/Department/positions/Detail', {
    params: {
      id: record.id,
    },
    query: {
      departmentId: record.orgId,
      tab: 'person'
    }
  })
}
const deletePosition = async (id) => {
  // The shared request alert uses a generic message for HTTP 409.
  const res = await del(id, { hiddenError: true }).catch((error) => ({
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
  const message = status === 409 ? 'Department.position.deleteHasPersonnel'
    : status === 422 ? 'Department.position.deleteUsedByInspection'
    : status === 403 ? 'Department.position.deleteForbidden' : 'Department.position.deleteFailed'
  onlyMessage($t(message), 'error')
}
const editor = shallowRef()
const handleAdd = () => { editor.value = {} }
const handleSaved = () => {
  editor.value = undefined
  clearPositionTreeCache()
  refresh()
  emits('changed')
}
const [DefineEmptyCreate, EmptyCreateButton] = createReusableTemplate()
const { loadedSuccessfully, loadError, requestPage } = useDepartmentTable(handleQuery)
</script>
<template>
  <DefineEmptyCreate>
    <j-permission-button
      class="authentication-system-list-page__primary-action"
      hasPermission="system/Department:bind-position"
      type="primary"
      @click="handleAdd"
    >
      <AIcon type="PlusOutlined"/>
      {{ $t('Department.organization.newPosition') }}
    </j-permission-button>
  </DefineEmptyCreate>
  <div class="authentication-system-list-page" :key="parentId">
    <a-alert v-if="loadError" type="error" show-icon :message="$t('projectWorkbench.common.loadFailed')">
      <template #action><a-button @click="tableRef?.reload()">{{ $t('Department.person.retry') }}</a-button></template>
    </a-alert>
    <j-pro-table @request-error="loadError = true"
      ref="tableRef"
      class="pro-table__no-padding position-table"
      :columns="columns.filter(column => column.key !== 'parentId' && column.key !== 'description')"
      :body-style="{ padding: 0, background: 'transparent' }"
      :request="requestPage"
      :params="queryParams"
      :defaultParams="{
          sorts: [{ name: 'createTime', order: 'desc' }],
        }"
      mode="TABLE"
    >
      <template #emptyText>
        <div>
          <CloudEmpty v-if="loadedSuccessfully && !loadError" :search="queryParams?.terms" :search-name="$t('Department.util.780026-9')">
            <EmptyCreateButton />
          </CloudEmpty>
        </div>
      </template>
      <template #headerLeftRender>
        <DepartmentToolbar>
          <ConditionFilter
            class="department-toolbar-search"
            :columns="columns"
            :placeholder="$t('Department.organization.positionSearch')"
            noMargin
            target="category-position"
            @change="({filter}) => handleParams(filter)"
          />
          <template #actions><EmptyCreateButton /></template>
        </DepartmentToolbar>
      </template>
      <template #name="row">
        <a-button type="link" class="position-name" :title="row.name" @click="onJumpPage(row)">{{ row.name }}</a-button>
        <div v-if="row.description" class="position-description" :title="row.description">{{ row.description }}</div>
      </template>
      <template #orgName="row">{{ row.orgName || '-' }}</template>
      <template #roles="slotProps">
        {{ slotProps.roles?.map(item => item.name).join(',') }}
      </template>
      <template #personCount="slotProps">
        <j-permission-button type="link" :has-permission="personPermissions.view" @click="onJumpPage(slotProps)">
          {{ slotProps.personCount ?? '—' }}
        </j-permission-button>
      </template>
      <template #action="slotProps">
        <TableActions>
          <TableActionsItem common>
            <j-permission-button
              type="link"
              :hasPermission="`${permission}:update-position`"
              :tooltip="{ title: $t('Tags.index.675027-1') }"
              @click="editor = { record: slotProps }"
            >
              <AIcon type="EditOutlined"/>
            </j-permission-button>
          </TableActionsItem>
          <TableActionsItem separated :close-on-click="false">
            <j-permission-button
              type="link"
              danger
              :hasPermission="`${permission}:delete-position`"
              :tooltip="{ title: $t('Tags.index.675027-2') }"
              :popConfirm="{
                  title: $t('Tags.index.675027-3'),
                  onConfirm: () => deletePosition(slotProps.id)
                }"
            >
              <AIcon type="DeleteOutlined"/> {{ $t('Tags.index.675027-2') }}
            </j-permission-button>
          </TableActionsItem>
        </TableActions>
      </template>
    </j-pro-table>
    <AncestorPositions v-if="parentId" :key="parentId" :org-id="parentId" :organizations="organizations"
      @saved="handleSaved" />
    <PositionEditor v-if="editor" :record="editor.record" :parent-id="parentId" :organizations="organizations"
      @close="editor = undefined" @saved="handleSaved" />
  </div>
</template>
<style scoped lang="less">
.position-table {
  flex: 1 1 0;
  min-height: 0;
}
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
.position-description { max-width: 100%; color: var(--text-color-secondary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
</style>
