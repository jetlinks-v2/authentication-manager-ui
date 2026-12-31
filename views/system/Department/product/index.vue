<template>
  <DefineEmptyCreate>
    <j-permission-button
      class="ownership-primary"
      :has-permission="`${permission}:assert`"
      type="primary"
      :disabled="!organizationIds?.length"
      @click="requestAssignment((orgId) => { assignmentOrgId = orgId; dialogs.addShow = true })"
    >
      <template #icon><AIcon type="PlusOutlined" /></template>
      {{ $t('Department.organization.allocateProduct') }}
    </j-permission-button>
  </DefineEmptyCreate>

  <div v-bind="$attrs" class="ownership-table-page">
    <div class="ownership-table-page__toolbar">
      <ResponsiveToolbar>
        <template #leading>
          <div class="ownership-table-page__leading">
            <slot name="categories" />
            <OwnershipSegments
              v-model:value="status"
              :label="$t('Department.organization.assignmentStatus')"
              :options="statuses"
            />
          </div>
        </template>

        <template #search>
          <ConditionFilter
            ref="searchRef"
            class="ownership-table-page__search"
            :columns="displayColumns"
            :placeholder="$t('Department.organization.productSearch')"
            target="category-product"
            no-margin
            @change="updateSearch"
          />
        </template>

        <template #actions>
          <div class="ownership-table-page__actions">
            <EmptyCreateButton />
            <a-dropdown :trigger="['click']" placement="bottomRight">
              <a-button>
                {{ $t('Department.organization.batch') }}
                <AIcon type="DownOutlined" />
              </a-button>
              <template #overlay>
                <a-menu @click="handleBatchMenuClick">
                  <a-menu-item key="unbind" :disabled="!canBind || status !== 'assigned' || !batchOwner">
                    <AIcon type="DisconnectOutlined" /> {{ $t('product.index.083446-3') }}
                  </a-menu-item>
                  <a-menu-item key="edit" :disabled="!canAssert || status !== 'assigned' || !batchOwner">
                    <AIcon type="EditOutlined" /> {{ $t('product.index.083446-4') }}
                  </a-menu-item>
                  <a-menu-divider />
                  <a-menu-item key="import" :disabled="!canAssert || !parentId">
                    <AIcon type="ImportOutlined" /> {{ $t('Department.device.398213-0') }}
                  </a-menu-item>
                  <a-menu-item key="export" :disabled="!canAssert || !parentId || status !== 'assigned'">
                    <AIcon type="ExportOutlined" /> {{ $t('Department.device.398213-1') }}
                  </a-menu-item>
                </a-menu>
              </template>
            </a-dropdown>
          </div>
        </template>
      </ResponsiveToolbar>
    </div>

    <div v-if="loadError" class="ownership-table-page__alert">
      <a-alert type="error" show-icon :message="$t('projectWorkbench.common.loadFailed')">
        <template #action>
          <a-button size="small" @click="tableRef?.reload()">{{ $t('Department.person.retry') }}</a-button>
        </template>
      </a-alert>
    </div>

    <div class="ownership-table-page__results">
      <j-pro-table
        ref="tableRef"
        class="pro-table__no-padding"
        flush
        mode="TABLE"
        :body-style="{ padding: 0, background: 'transparent' }"
        :scroll="{ x: 704 }"
        :request="requestPage"
        :params="queryParams"
        :row-selection="{
          selectedRowKeys: tableData._selectedRowKeys,
          onSelect: table.onSelect,
          onSelectAll: table.onSelectAll,
          onSelectNone: table.cancelSelect,
        }"
        :columns="displayColumns"
        @request-error="loadError = true"
      >
        <template #emptyText>
          <div>
            <CloudEmpty
              v-if="loadedSuccessfully && !loadError"
              :search="queryParams?.terms"
              :search-name="$t('Department.index.945805-0')"
            >
              <EmptyCreateButton v-if="!queryParams?.terms?.length" />
            </CloudEmpty>
          </div>
        </template>

        <template #name="row">
          <a-button
            type="link"
            class="ownership-name"
            @click="menuStore.jumpPage('device/Product/Detail', { params: { id: row.id } })"
          >
            {{ row.name }}
          </a-button>
        </template>
        <template #deviceCount="row">
          <span class="ownership-num" :class="{ 'is-zero': row.deviceCount === 0 }">
            {{ row.deviceCount ?? '—' }}
          </span>
        </template>
        <template #organizationLabel="row">{{ row.organizationLabel || '—' }}</template>
        <template #action="slotProps">
          <TableActions v-if="status === 'assigned' && matchingOwner([slotProps], parentId)">
            <TableActionsItem
              v-for="action in table.getActions(slotProps, 'table')"
              :key="action.key"
              :common="action.key === 'edit'"
              :close-on-click="!action.popConfirm"
              v-slot="{ placement }"
            >
              <j-permission-button
                :has-permission="action.permission"
                type="link"
                :tooltip="action.tooltip"
                :aria-label="action.text"
                :pop-confirm="action.popConfirm"
                @click="action.onClick"
              >
                <template #icon><AIcon :type="action.icon" /></template>
                <template v-if="placement === 'more'">{{ action.text }}</template>
              </j-permission-button>
            </TableActionsItem>
          </TableActions>
        </template>
      </j-pro-table>
    </div>

    <div class="dialogs">
      <Assign
        v-if="dialogs.addShow"
        v-model:visible="dialogs.addShow"
        :query-columns="columns"
        :parent-id="assignmentOrgId"
        :all-permission="tableData.permissionList"
        asset-type="product"
        @confirm="table.addConfirm"
        @next="nextAction"
      />
      <EditPermissionDialog
        v-if="dialogs.editShow"
        v-model:visible="dialogs.editShow"
        :ids="dialogs.selectIds"
        :permission-list="dialogs.permissList"
        :parent-id="dialogs.editOrgId"
        :all-permission="tableData.permissionList"
        asset-type="product"
        :default-permission="tableData.defaultPermission"
        @confirm="onRefresh"
      />
      <NextDialog
        v-if="dialogs.nextShow"
        v-model:visible="dialogs.nextShow"
        @confirm="nextConfirm"
      />
      <BatchImport
        v-if="batchImportVisible"
        :download-url-builder="downloadProductAssetsImportTemplate_api"
        :request="(fileUrl: string) => importProductAssets_api(parentId, fileUrl)"
        :message="$t('Department.index.945805-5')"
        @close="batchImportVisible = false"
        @save="handleBatchImport"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, reactive, ref, watch } from 'vue'
import { createReusableTemplate } from '@vueuse/core'
import { Modal } from 'ant-design-vue'
import { intersection } from 'lodash-es'
import { useI18n } from 'vue-i18n'
import ResponsiveToolbar from '@jetlinks-web-core/components/ResponsiveToolbar'
import type { ConditionFilterChangePayload, ConditionTerm } from '@jetlinks-web-core/components/ConditionFilter'
import { usePermission } from '@jetlinks-web-core/hooks'
import { useMenuStore } from '@jetlinks-web-core/store'
import { useDepartmentStore } from '@jetlinks-web-core/store/department'
import { downloadFileByUrl } from '@jetlinks-web-core/utils'
import { onlyMessage } from '@jetlinks-web-core/utils/comm'
import {
  getProductOwnershipList,
  getPermissionDict_api,
  unBindDeviceOrProduct_api,
  getBindingsPermission,
  downloadProductAssetsImportTemplate_api,
  importProductAssets_api,
  exportProductAssets_api,
} from '@authentication-manager-ui/api/system/department'
import type { PersonOrganization } from '@authentication-manager-ui/api/system/person'
import { useDepartmentTable } from '../hooks/useDepartmentTable'
import Assign from '../property/components/Assign.vue'
import EditPermissionDialog from '../components/EditPermissionDialog.vue'
import NextDialog from '../components/NextDialog.vue'
import OwnershipSegments from '../property/components/OwnershipSegments.vue'
import { ownershipAssetTerm, useAssetAssignment, type RequestAssignment } from '../property/components/useAssetAssignment'
import { annotateOwnershipRows, matchingOwner, readOrganizationPermissions } from '../property/components/ownershipLabels'

defineOptions({ name: 'product' })

const { t: $t } = useI18n()
const permission = 'system/Department'
const deviceMenuCode = 'iot-user-device-list'
const { hasPerm: canAssert } = usePermission(`${permission}:assert`)
const { hasPerm: canBind } = usePermission(`${permission}:bind`)

const departmentStore = useDepartmentStore()
const menuStore = useMenuStore()
const emits = defineEmits(['openDeviceBind', 'refresh'])
const props = defineProps<{
  parentId: string
  organizationIds?: string[]
  organizations: PersonOrganization[]
  assignedCount?: number
  requestAssignment: RequestAssignment
}>()

const { status, statuses, refreshUnassigned } = useAssetAssignment('product', props)
const assignmentOrgId = ref('')

const columns = [
  {
    title: 'ID',
    dataIndex: 'id',
    key: 'id',
    ellipsis: true,
    fixed: 'left' as const,
    search: { type: 'string' },
    width: 120,
  },
  {
    title: $t('product.index.083446-6'),
    dataIndex: 'name',
    key: 'name',
    ellipsis: true,
    search: { type: 'string', first: true },
  },
  {
    title: $t('product.index.083446-5'),
    dataIndex: 'permission',
    key: 'permission',
    ellipsis: true,
    scopedSlots: true,
    width: 300,
  },
  {
    title: $t('product.index.083446-7'),
    dataIndex: 'describe',
    key: 'describe',
    ellipsis: true,
    search: { type: 'string' },
  },
  {
    title: $t('product.index.083446-8'),
    dataIndex: 'state',
    key: 'state',
    ellipsis: true,
    width: 130,
    search: {
      type: 'select',
      options: [
        { label: $t('product.index.083446-9'), value: 1 },
        { label: $t('product.index.083446-10'), value: 0 },
      ],
    },
    scopedSlots: true,
  },
  {
    title: $t('product.index.083446-11'),
    dataIndex: 'action',
    key: 'action',
    fixed: 'right' as const,
    width: 100,
    scopedSlots: true,
  },
]

const displayColumns = [
  { ...columns[1], title: $t('Department.index.945805-0'), scopedSlots: true },
  { title: $t('Department.index.945805-1'), key: 'deviceCount', scopedSlots: true, width: 120 },
  { title: $t('Department.organization.ownerOrg'), key: 'organizationLabel', scopedSlots: true, ellipsis: true },
  { ...columns.at(-1)!, width: 120, fixed: 'right' as const },
]

const queryParams = ref<{ terms?: ConditionTerm[] }>({})
function updateSearch({ filter }: ConditionFilterChangePayload) {
  queryParams.value = { ...filter }
}

const batchImportVisible = ref(false)
const tableRef = ref()
const searchRef = ref()
const tableData = reactive({
  _selectedRowKeys: [] as string[],
  selectedRows: [] as any[],
  permissionList: [] as any[],
  defaultPermission: [] as string[],
})

const table = {
  init: () => {
    table.getPermissionDict()
    watch(
      () => props.parentId,
      () => {
        const hadTerms = Boolean(queryParams.value.terms?.length)
        table.cancelSelect()
        if (hadTerms) {
          queryParams.value = {}
          searchRef.value?.reset?.()
        } else {
          table.refresh()
        }
      },
    )
  },

  getActions: (data: Partial<Record<string, any>>, _type: 'card' | 'table') => {
    if (!data) return []
    return [
      {
        permission: `${permission}:assert`,
        text: $t('product.index.083446-12'),
        key: 'edit',
        tooltip: { title: $t('product.index.083446-12') },
        icon: 'EditOutlined',
        onClick: () => table.clickEdit(data),
      },
      {
        permission: `${permission}:bind`,
        text: $t('product.index.083446-13'),
        key: 'unbind',
        tooltip: { title: $t('product.index.083446-13') },
        popConfirm: {
          title: $t('product.index.083446-14'),
          onConfirm: () => table.clickUnBind(data),
        },
        icon: 'DisconnectOutlined',
      },
    ]
  },

  getPermissionDict: () => {
    getPermissionDict_api().then((resp: any) => {
      tableData.permissionList = resp.result
    })
  },

  cancelSelect: () => {
    tableData._selectedRowKeys = []
    tableData.selectedRows = []
  },

  onSelect: (record: any, selected: boolean) => {
    const arr = [...tableData._selectedRowKeys]
    const index = arr.findIndex((item) => item === record?.id)
    if (selected) {
      if (index === -1) {
        tableData._selectedRowKeys.push(record.id)
        tableData.selectedRows.push(record)
      }
    } else if (index > -1) {
      tableData._selectedRowKeys.splice(index, 1)
      tableData.selectedRows.splice(index, 1)
    }
  },

  onSelectAll: (selected: boolean, _: any[], changeRows: any[]) => {
    if (selected) {
      changeRows.forEach((row: any) => {
        if (!tableData._selectedRowKeys.includes(row.id)) {
          tableData._selectedRowKeys.push(row.id)
          tableData.selectedRows.push(row)
        }
      })
    } else {
      const removed = new Set(changeRows.map((item: any) => item.id))
      tableData.selectedRows = tableData.selectedRows.filter((row: any) => !removed.has(row?.id))
      tableData._selectedRowKeys = tableData.selectedRows.map((row: any) => row.id)
    }
  },

  requestFun: async (oParams: any) => {
    const currentStatus = status.value
    const ids = props.organizationIds ?? []
    const orgs = props.organizations
    const orgId = props.parentId
    if (currentStatus === 'assigned' && !ids.length) return { success: true, result: { data: [], total: 0 } }
    const response = await getProductOwnershipList({
      ...oParams,
      terms: [
        ...(oParams.terms?.length ? [{ terms: oParams.terms }] : []),
        ownershipAssetTerm('product', ids, currentStatus),
      ],
    })
    return currentStatus === 'assigned' ? annotateOwnershipRows(response, 'product', orgs, orgId) : response
  },

  queryPermissionList: async (ids: string[]) => {
    const resp: any = await getBindingsPermission('product', ids)
    if (resp.status === 200) {
      const arr = resp.result.map((item: any) => item?.permissionInfoList?.map((i: any) => i?.id))
      return intersection(...arr)
    }
    return []
  },

  clickEdit: async (row?: any) => {
    const ids = row ? [row.id] : [...tableData._selectedRowKeys]
    const orgId = matchingOwner(row ? [row] : tableData.selectedRows, props.parentId)
    if (!orgId || ids.length < 1) return onlyMessage($t('product.index.083446-15'), 'warning')
    const permissions = await readOrganizationPermissions('product', ids, orgId)
    if (!ids.every((id) => permissions.get(id)?.length)) return
    tableData.defaultPermission = intersection(...ids.map((id) => permissions.get(id) ?? []))
    const result = await table.queryPermissionList(ids)
    dialogs.selectIds = ids
    dialogs.editOrgId = orgId
    dialogs.permissList = result as string[]
    dialogs.editShow = true
  },

  clickUnBind: async (row?: any) => {
    const ids = row ? [row.id] : [...tableData._selectedRowKeys]
    const orgId = matchingOwner(row ? [row] : tableData.selectedRows, props.parentId)
    if (!orgId || ids.length < 1) return onlyMessage($t('product.index.083446-16'), 'warning')
    const params = [
      {
        targetType: 'org',
        targetId: orgId,
        assetType: 'product',
        assetIdList: ids,
      },
    ]
    try {
      const resp: any = await unBindDeviceOrProduct_api('product', params)
      if (resp && resp.success === false) {
        onlyMessage($t('Department.organization.unbindFailed'), 'error')
        return
      }
      tableData._selectedRowKeys = []
      onlyMessage($t('product.index.083446-17'))
      onRefresh()
    } catch {
      onlyMessage($t('Department.organization.unbindFailed'), 'error')
    }
  },

  refresh: () => {
    nextTick(() => {
      tableRef.value?.reload()
      table.cancelSelect()
    })
  },

  addConfirm: () => {
    onRefresh()
    if (props.parentId && menuStore.hasMenu(deviceMenuCode)) {
      dialogs.nextShow = true
    }
  },
}

const onRefresh = () => {
  emits('refresh', true)
  refreshUnassigned()
  table.refresh()
}

const batchOwner = computed(() => matchingOwner(tableData.selectedRows, props.parentId))

table.init()
watch(status, table.refresh)

const dialogs = reactive({
  selectIds: [] as string[],
  editOrgId: '',
  permissList: [] as string[],
  addShow: false,
  editShow: false,
  nextShow: false,
})

const handleBatchImport = () => {
  onRefresh()
}

const handleBatchExport = () => {
  exportProductAssets_api({
    filter: {
      paging: false,
      terms: [
        ...(queryParams.value?.terms || []),
        {
          column: 'id',
          termType: 'dim-assets',
          value: {
            assetType: 'product',
            targets: [{ type: 'org', id: props.parentId }],
          },
        },
      ],
    },
  }).then((resp: any) => {
    const blob = new Blob([resp], { type: 'xlsx' })
    const url = URL.createObjectURL(blob)
    downloadFileByUrl(url, $t('Department.organization.productAssets'), 'xlsx')
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  })
}

function handleBatchMenuClick({ key }: { key: string | number }) {
  if (key === 'unbind' && canBind.value && status.value === 'assigned' && batchOwner.value) {
    Modal.confirm({
      title: $t('product.index.083446-2'),
      onOk: () => table.clickUnBind(),
    })
  } else if (key === 'edit' && canAssert.value && status.value === 'assigned' && batchOwner.value) {
    void table.clickEdit()
  } else if (key === 'import' && canAssert.value && props.parentId) {
    batchImportVisible.value = true
  } else if (key === 'export' && canAssert.value && props.parentId && status.value === 'assigned') {
    handleBatchExport()
  }
}

watch(
  () => dialogs.addShow,
  (val: boolean) => {
    if (!val) tableData.selectedRows = []
  },
)

const temporary = ref()
const nextAction = (data: any) => {
  temporary.value = data
}
const nextConfirm = () => {
  departmentStore.setProductId(temporary.value)
  emits('openDeviceBind', temporary.value)
}

const [DefineEmptyCreate, EmptyCreateButton] = createReusableTemplate()
const { loadedSuccessfully, loadError, requestPage } = useDepartmentTable(table.requestFun)
</script>

<style lang="less" scoped>
.ownership-table-page {
  display: flex;
  flex-direction: column;
  flex: 1 1 0;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
}

.ownership-table-page__toolbar {
  flex: none;
  padding: var(--space-4) var(--space-5) var(--space-3);
}

.ownership-table-page__leading {
  display: inline-flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--space-2);
}

.ownership-table-page__search {
  flex: 1 1 16rem;
  min-width: 0;
  max-width: min(100%, 32rem);
}

.ownership-table-page__actions {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
}

.ownership-table-page__alert {
  flex: none;
  padding: 0 var(--space-5) var(--space-3);
}

.ownership-table-page__results {
  --jtable-flush-inset: var(--space-5);
  display: flex;
  flex-direction: column;
  flex: 1 1 0;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
  padding: 0 0 var(--space-3);
}

.ownership-name {
  padding: 0;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
}

.ownership-num {
  font-variant-numeric: tabular-nums;
}

.ownership-num.is-zero {
  color: var(--shell-btn-disabled-ink);
}
</style>
