<template>

  <DefineEmptyCreate>
    <j-permission-button
        class="authentication-system-list-page__primary-action"
        type="primary"
        :hasPermission="`${permission}:bind-user`"
        @click="addUserDialogVisible = true"
        :disabled="isShow"
    >
        <AIcon type="PlusOutlined"/>
        {{ $t('position.User.473212-0') }}
    </j-permission-button>
  </DefineEmptyCreate>
  <div :key="parentId" class="authentication-system-list-page">
    <FullPage>
      <j-pro-table
          v-if="show"
          ref="tableRef"
          class="pro-table__no-padding"
          :columns="columns"
          :request="handleSearch"
          :params="queryParams"
          :rowSelection="{
          selectedRowKeys: _selectedRowKeys,
          onSelect: onSelect,
          onSelectAll: onSelectAll,
          onSelectNone: cancelSelect,
        }"
          mode="TABLE"
      >
        <template #emptyText>
          <CloudEmpty :search="queryParams?.terms" :search-name="$t('Department.index.945805-2')">
            <EmptyCreateButton />
          </CloudEmpty>
        </template>
        <template #headerLeftRender>
            <a-flex gap="small">

                <ConditionFilter
                    v-if="show"
                    class="authentication-system-list-page__filter"
                    noMargin
                    target="category-user"
                    :columns="columns"
                    @change="handleParams"
                    ref="searchRef"
                />
              <a-space>
                  <EmptyCreateButton />
                <j-permission-button
                    :hasPermission="`${permission}:bind-user`"
                    @click="dialogVisible = true"
                    :disabled="isShow"
                >
                  <AIcon type="PlusOutlined"/>
                  {{ $t('user.index.252066-0') }}
                </j-permission-button>
                <j-permission-button
                    v-if="!props.hidePreImport"
                    :hasPermission="`${permission}:bind-user`"
                    :disabled="isShow"
                    @click="preImportVisible = true"
                >
                  <AIcon type="ImportOutlined"/>
                  {{ preImportLabel }}
                </j-permission-button>
                <j-permission-button
                    :hasPermission="`${permission}:bind`"
                    :popConfirm="{
                    title: !isNoCommunity ? $t('device.index.988419-6') : $t('user.index.252066-1'),
                    onConfirm: () => unBind(),
                  }"
                >
                  <AIcon type="DisconnectOutlined"/>
                  {{ $t('user.index.252066-2') }}
                </j-permission-button>
              </a-space>
            </a-flex>
        </template>
        <!-- 职位列已屏蔽，保留原渲染。
        <template #positions="slotProps">
          {{ slotProps.positions?.filter(item => item.orgId === props.parentId)?.map(item => item.name).join(',') || $t('comm.table.empty') }}
        </template>
        -->
        <template #roleList="slotProps">
	        {{ formatRoleNames(slotProps.roleList) || $t('comm.table.empty') }}
        </template>
        <template #status="slotProps">
          <j-badge-status
              :status="slotProps.status"
              :text="slotProps.status ? $t('user.index.252066-3') : $t('user.index.252066-4')"
              :statusNames="{
              1: 'success',
              0: 'error',
            }"
          ></j-badge-status>
        </template>
        <template #action="slotProps">
          <j-permission-button
              type="link"
              :hasPermission="`${permission}:bind`"
              :popConfirm="{
                title: !isNoCommunity ? $t('device.index.988419-6') : $t('user.index.252066-1'),
                onConfirm: () => unBind(slotProps),
              }"
          >
            <AIcon type="DisconnectOutlined"/>
          </j-permission-button>
        </template>
      </j-pro-table>
    </FullPage>
  </div>
  <AddBindUserDialog
      v-if="dialogVisible"
      :parent-id="props.parentId"
      @save="onSave"
      @close="dialogVisible = false"
  />
  <AddUserDialog
    v-if="addUserDialogVisible"
    v-model:visible="addUserDialogVisible"
    :orgId="parentId"
    type="add"
    @confirm="handleAddUser"
  />
  <PreBindUserImportDialog
    v-if="!props.hidePreImport && preImportVisible && parentId"
    :org-id="parentId"
    @close="preImportVisible = false"
    @save="handlePreImportSaved"
  />
</template>

<script setup lang="ts">
import type { ConditionQueryTerm } from '@authentication-manager-ui/views/system/conditionFilterUtils'

import { createReusableTemplate } from '@vueuse/core'

import AddBindUserDialog from './components/AddBindUserDialog.vue'
import PreBindUserImportDialog from './components/PreBindUserImportDialog.vue'
import {unBindUser_api} from '@authentication-manager-ui/api/system/department'
import AddUserDialog from '../positions/Detail/AddUserDialog.vue'
import {useColumns, requestFun} from '../util'
import {onlyMessage} from '@jetlinks-web/utils'
import {useI18n} from 'vue-i18n';
// import {useRouteQuery} from '@vueuse/router'
import {isNoCommunity} from '@jetlinks-web-core/utils/utils';
import type {ConditionFilterChangePayload} from '@jetlinks-web-core/components/ConditionFilter'
import {transformConditionTerms} from '@authentication-manager-ui/views/system/conditionFilterUtils'

defineOptions({ name: 'user' })
// import PageHeader from '@jetlinks-web-core/components/PageHeader'

const {t: $t} = useI18n();
const {t} = useI18n({
  messages: {
    zh: { preImport: '预导入账号' },
    en: { preImport: 'Pre-import Accounts' },
    ja: { preImport: 'アカウント事前取込' },
  },
})
const preImportLabel = computed(() => t('preImport'))
const permission = 'system/Department'
const formatRoleNames = (roles?: Array<{name: string}> | null) => (roles ?? []).map(role => role.name).join(',')

const props = defineProps({
  hidePreImport: {
    type: Boolean,
    default: false,
  },
  parentId: {
    type: String,
    default: '',
  },
  positionId: {
    type: String,
    default: ''
  }
})

const isShow = computed(() => {
  return !props.parentId
})
const show = ref(true)
// 职位筛选路由联动已屏蔽，保留原查询参数。
// const search = useRouteQuery('q')
// const searchTarget = useRouteQuery('target')

// 搜索参数
const queryParams = ref<{ terms?: ConditionQueryTerm[] }>({})
const dialogVisible = ref(false)
const addUserDialogVisible = ref(false)
const preImportVisible = ref(false)

// 表格
const tableRef = ref<any>() // 表格实例
const searchRef = ref<any>() // 表格实例
const _selectedRowKeys = ref<string[]>([])

const columns = ref(useColumns(props.parentId))

// 刷新列表
const refresh = () => {
  tableRef.value?.reload()
}

const handlePreImportSaved = () => refresh()

const onSave = () => {
  dialogVisible.value = false
  refresh()
}
//取消选择
const cancelSelect = () => {
  _selectedRowKeys.value = []
}

// 选择
const onSelect = (record: any, selected: boolean) => {
  const arr = [..._selectedRowKeys.value]
  const _index = arr.findIndex((item) => item === record?.id)
  if (selected) {
    if (!(_index > -1)) {
      _selectedRowKeys.value.push(record.id)
    }
  } else {
    if (_index > -1) {
      // 去掉数据
      _selectedRowKeys.value.splice(_index, 1)
    }
  }
}

// 全选
const onSelectAll = (selected: boolean, _: any[], changeRows: any) => {
  if (selected) {
    changeRows.map((i: any) => {
      if (!_selectedRowKeys.value.includes(i.id)) {
        _selectedRowKeys.value.push(i.id)
      }
    })
  } else {
    const arr = changeRows.map((item: any) => item.id)
    const _ids: string[] = []
    _selectedRowKeys.value.map((i: any) => {
      if (!arr.includes(i)) {
        _ids.push(i)
      }
    })
    _selectedRowKeys.value = _ids
  }
}

// 搜索
const handleParams = ({filter}: ConditionFilterChangePayload) => {
  queryParams.value = {
    terms: transformConditionTerms(filter.terms, (term) => {
      /* 职位筛选已屏蔽，保留原转换逻辑。
      if (term.column !== 'positions') {
        return term
      }

      // UserDimensionTerm 用 $any 表示任意职位存在，用 $not$any 表示职位不存在。
      const {termType, ...rest} = term
      const relationSuffix = {
        isnull: '$not$any',
        notnull: '$any',
        not: '$not',
        nin: '$not',
      }[termType || ''] || ''

      return {
        ...rest,
        column: `id$in-dimension$position${relationSuffix}`,
      }
      */
      if (term.column !== 'roleList') {
        return term
      }

      // UserDimensionTerm 用 $any 表示存在角色绑定，用 $not$any 表示没有角色绑定。
      const {termType, ...rest} = term
      const relationSuffix = {
        isnull: '$not$any',
        notnull: '$any',
        not: '$not',
        nin: '$not',
      }[termType || ''] || ''

      return {
        ...rest,
        column: `id$in-dimension$role${relationSuffix}`,
      }
    }),
  }
}

const handleAddUser = () => {
  addUserDialogVisible.value = false;
  refresh()
}

// 保留职位关联形成的组织成员范围，避免隐藏职位入口后遗漏已有用户。
const handleSearch = (oParams: any) =>
    requestFun(props.parentId, oParams, [
        {
          terms: isNoCommunity ? [
              {
                  terms: [
                      {
                          "column": "id$in-org-user$org",
                          "value": [
                              props.parentId
                          ]
                      },
                  ],
              },
              {
                  type: 'or',
                  terms: [
                      {
                          "column": "id$in-org-user$position",
                          "value": [
                              props.parentId
                          ]
                      }
                  ]
              }
          ] : [
            {
              terms: [
                  {
                      "column": "id$in-org-user$org",
                      "value": [
                          props.parentId
                      ]
                  },
              ],
            }
          ]
        }
    ])

// 取消绑定
const unBind = (row?: any) => {
  const ids = row ? [row.id] : _selectedRowKeys.value
  if (ids.length < 1) return onlyMessage($t('user.index.252066-5'), 'warning')

  unBindUser_api(props.parentId, ids).then((resp: { success: boolean }) => {
    if (resp.success) {
      onlyMessage($t('user.index.252066-6'))
      refresh()
      _selectedRowKeys.value = []
    }
  })
}

/* 职位筛选路由联动已屏蔽，保留原处理函数及监听。
const handleRouteQuery = (v) => {
  const terms = [
    {
      terms: [{
        column: 'positions',
        termType: 'eq',
        value: v
      }, null, null],
    },
    {
      terms: [null, null, null],
    }
  ]

  if (v) {
    search.value = encodeURI(JSON.stringify({terms}))
    searchTarget.value = 'category-user'
    setTimeout(() => {
      show.value = true
    })
  } else {
    show.value = true
  }

}

watch(() => props.positionId, (v) => {
  handleRouteQuery(v)
}, {immediate: true})
*/

watch(
    () => props.parentId,
    () => {
      refresh()
      columns.value = useColumns(props.parentId)
      searchRef.value?.reset?.()
    },
)

const [DefineEmptyCreate, EmptyCreateButton] = createReusableTemplate()
</script>
