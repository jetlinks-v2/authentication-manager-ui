<script setup>
import { createReusableTemplate } from '@vueuse/core'
import { isAxiosError } from 'axios'

import {useI18n} from 'vue-i18n';
import {queryPage, del, queryPositionDetailNoPage} from '@authentication-manager-ui/api/system/positions';
import {useMenuStore} from '@jetlinks-web-core/store';
import { useAuthStore } from '@jetlinks-web-core/store/auth'
import { queryPositionPersonCounts } from '@authentication-manager-ui/api/system/person'
import { personPermissions } from '../person/permissions'
import {onlyMessage} from '@jetlinks-web/utils';
import {queryRole_api} from "@authentication-manager-ui/api/system/user";
import {clearPositionTreeCache, getPositionTree, getSelectedPositionOptions} from "./data";
import PageHeader from '@jetlinks-web-core/components/PageHeader';
import {filterConditionTerms, transformConditionTerms} from '@authentication-manager-ui/views/system/conditionFilterUtils';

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
})

const emits = defineEmits(['changeTabs'])

const columns = [
  {
    title: 'ID',
    dataIndex: 'id',
    key: 'id',
    ellipsis: true,
    search: {
      type: 'string',
    },
  },
  {
    title: $t('components.EditUserDialog.939453-3-1'),
    dataIndex: 'name',
    key: 'name',
    ellipsis: true,
    search: {
      type: 'string',
      first: true,
    },
  },
  {
    title: $t('User.index.673867-13'),
    dataIndex: 'roles',
    key: 'roles',
    ellipsis: true,
    search: {
      type: 'select',
      termFilter: ['not', 'in', 'nin'],
      options: () =>
          new Promise((resolve) => {
            queryRole_api({
              paging: false,
              sorts: [
                {name: 'createTime', order: 'desc'},
                {name: 'id', order: 'desc'},
              ],
            }).then((resp) => {
              resolve(
                  resp.result.map((item) => ({
                    label: item.name,
                    value: item.id,
                  })),
              );
            });
          }),
    },
    scopedSlots: true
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
      options() {
        // const params = props.parentId ? {
        //   terms: [{column: 'orgId', value: props.parentId}],
        //   sorts: [{name: 'createTime', order: 'desc'}],
        //   paging: false
        // } : {sorts: [{name: 'createTime', order: 'desc'}], paging: false}
        // return queryPageNoPage(params).then(resp => {
        //   if (resp.success) {
        //     return resp.result.map(item => {
        //       return {
        //         label: item.name,
        //         value: item.id
        //       }
        //     })
        //   }
        //   return []
        // })
        return getPositionTree()
      },
      optionPanel: {
        loadSelectedOptions: getSelectedPositionOptions,
      },
    },
  },
  {
    title: $t('Department.person.count'),
    dataIndex: 'personCount',
    key: 'personCount',
    scopedSlots: true,
  },
  {
    title: $t('Save.index.551010-24'),
    dataIndex: 'description',
    key: 'description',
    ellipsis: true,
    search: {
      type: 'string',
    },
  },
  {
    title: $t('User.index.673867-17'),
    dataIndex: 'action',
    key: 'action',
    fixed: 'right',
    width: 130,
    scopedSlots: true,
  },
]

// 搜索参数
const queryParams = ref({})
// 表格
const tableRef = ref() // 表格实例
// const _selectedRowKeys = ref([])
const searchRef = ref()


// 刷新列表
const refresh = () => {
  tableRef.value?.reload()
}

//取消选择
// const cancelSelect = () => {
//   _selectedRowKeys.value = []
// }

// 选择
// const onSelect = (record, selected) => {
//   const rowSet = new Set([..._selectedRowKeys.value])
//
//   if (selected) {
//     rowSet.add(record.id)
//   } else {
//     rowSet.delete(record.id)
//   }
//
//   _selectedRowKeys.value = [...rowSet.values()]
// }

// 全选
// const onSelectAll = (selected, _, changeRows) => {
//   const rowSet = new Set([..._selectedRowKeys.value])
//
//   changeRows.forEach((item) => {
//     if (selected) {
//       rowSet.add(item.id)
//     } else {
//       rowSet.delete(item.id)
//     }
//   })
//
//   _selectedRowKeys.value = [...rowSet.values()]
// }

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
      ...terms,
      {
        column: 'orgId',
        termType: 'eq',
        value: orgId,
      }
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

// 搜索
const handleParams = (e) => {
  queryParams.value = e
}

const onJumpPage = (record) => {
  menuStore.jumpPage('system/Department/positions/Detail', {
    params: {
      id: record.id,
    },
    query: {
      departmentId: props.parentId,
      tab: 'person'
    }
  })
}

//跳转职位详情页面
const toPositionDetail = (data) => {
  menuStore.jumpPage('system/Department/positions/Detail', {
    params: {
      id: data.id
    },
    query: {
      departmentId: props.parentId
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
    return
  }
  const status = Number(res?.status)
  const message = status === 409 ? 'Department.position.deleteHasPersonnel'
    : status === 422 ? 'Department.position.deleteUsedByInspection'
    : status === 403 ? 'Department.position.deleteForbidden' : 'Department.position.deleteFailed'
  onlyMessage($t(message), 'error')
}

//新增组织
const handleAdd = () => {
  menuStore.jumpPage('system/Department/positions/Detail', {
    params: {
      id: ':id',
    },
    query: {
      departmentId: props.parentId
    }
  })
}

watch(
    () => props.parentId,
    () => {
      refresh()
      searchRef.value?.reset?.()
    },
)

const [DefineEmptyCreate, EmptyCreateButton] = createReusableTemplate()
</script>

<template>

  <DefineEmptyCreate>
    <j-permission-button
      v-if="parentId"
      class="authentication-system-list-page__primary-action"
      hasPermission="system/Department:bind-position"
      type="primary"
      @click="handleAdd"
    >
      <AIcon type="PlusOutlined"/>
      {{ $t('position.index.252066-2') }}
    </j-permission-button>
  </DefineEmptyCreate>
  <div class="authentication-system-list-page" style="overflow-y: auto;" :key="parentId">
    <j-pro-table
      ref="tableRef"
      class="pro-table__no-padding"
      :columns="columns"
      :request="handleQuery"
      :params="queryParams"
      :defaultParams="{
          sorts: [{ name: 'createTime', order: 'desc' }],
        }"
      mode="TABLE"
      :scroll="{y: 'calc(100vh - 28.125rem)'}"
    >
      <template #emptyText>
        <CloudEmpty :search="queryParams?.terms" :search-name="$t('Department.util.780026-9')">
          <EmptyCreateButton />
        </CloudEmpty>
      </template>
      <template #headerLeftRender>
        <a-flex gap="small">
          <ConditionFilter
            class="authentication-system-list-page__filter"
            :columns="columns"
            noMargin
            target="category-position"
            @change="({filter}) => handleParams(filter)"
            ref="searchRef"
          />
          <EmptyCreateButton v-if="parentId" />
        </a-flex>
      </template>
      <template #roles="slotProps">
        {{ slotProps.roles?.map(item => item.name).join(',') }}
      </template>
      <template #parentId="slotProps">
        {{ slotProps.parentName || $t('comm.table.empty') }}
      </template>
      <template #personCount="slotProps">
        <a v-if="canReadPeople" @click="onJumpPage(slotProps)">{{ slotProps.personCount ?? '—' }}</a>
        <span v-else>—</span>
      </template>
      <template #action="slotProps">
        <j-permission-button
          type="link"
          :hasPermission="`${permission}:update-position`"
          :tooltip="{ title: $t('Tags.index.675027-1') }"
          @click="toPositionDetail(slotProps)"
        >
          <AIcon type="EditOutlined"/>
        </j-permission-button>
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
          <AIcon type="DeleteOutlined"/>
        </j-permission-button>
      </template>
    </j-pro-table>
  </div>
</template>

<style scoped lang="less">

</style>
