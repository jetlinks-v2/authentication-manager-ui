<template>
  <DefineEmptyCreate>
    <j-permission-button
      class="ownership-primary"
      :has-permission="`${permission}:assert`"
      type="primary"
      :disabled="!organizationIds?.length"
      @click="requestAssignment((orgId) => table.clickAdd('handle', orgId))"
    >
      <template #icon><AIcon type="PlusOutlined" /></template>
      {{ $t('Department.organization.allocateDevice') }}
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
            :placeholder="$t('Department.organization.deviceSearch')"
            target="category-device"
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
                    <AIcon type="DisconnectOutlined" /> {{ $t('device.index.988419-3') }}
                  </a-menu-item>
                  <a-menu-item key="edit" :disabled="!canAssert || status !== 'assigned' || !batchOwner">
                    <AIcon type="EditOutlined" /> {{ $t('device.index.988419-4') }}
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
        :scroll="{ x: 784 }"
        :request="requestPage"
        :params="queryParams"
        :row-selection="{
          selectedRowKeys: table._selectedRowKeys.value,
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
              :search-name="$t('Department.index.945805-1')"
            >
              <EmptyCreateButton v-if="!queryParams?.terms?.length" />
            </CloudEmpty>
          </div>
        </template>

        <template #name="row">
          <j-permission-button
            type="link"
            class="ownership-name"
            :has-permission="!!deviceDetailCode"
            :disabled="!row.id"
            @click="openDeviceDetail(row.id)"
          >
            {{ row.name }}
          </j-permission-button>
        </template>
        <template #spaceLabel="row">{{ row.spaceLabel || '—' }}</template>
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
        :all-permission="table.permissionList.value"
        :product-ids="departmentStore.productId"
        asset-type="device"
        @confirm="onRefresh"
      />
      <EditPermissionDialog
        v-if="dialogs.editShow"
        v-model:visible="dialogs.editShow"
        :ids="dialogs.selectIds"
        :permission-list="dialogs.permissList"
        :parent-id="dialogs.editOrgId"
        :all-permission="table.permissionList.value"
        asset-type="device"
        :default-permission="table.defaultPermission"
        @confirm="table.refresh"
      />
      <BatchImport
        v-if="batchImportVisible"
        :download-url-builder="downloadDeviceAssetsImportTemplate_api"
        :request="(fileUrl: string) => importDeviceAssets_api(parentId, fileUrl)"
        :message="$t('Department.index.945805-6')"
        @close="batchImportVisible = false"
        @save="handleBatchImport"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, reactive, ref, watch, watchEffect } from 'vue'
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
  getDeviceList_api,
  getPermissionDict_api,
  unBindDeviceOrProduct_api,
  getDeviceProduct_api,
  getBindingsPermission,
  downloadDeviceAssetsImportTemplate_api,
  importDeviceAssets_api,
  exportDeviceAssets_api,
} from '@authentication-manager-ui/api/system/department'
import type { PersonOrganization } from '@authentication-manager-ui/api/system/person'
import { useDepartmentTable } from '../hooks/useDepartmentTable'
import Assign from '../property/components/Assign.vue'
import EditPermissionDialog from '../components/EditPermissionDialog.vue'
import type { dictType } from '../typings'
import OwnershipSegments from '../property/components/OwnershipSegments.vue'
import { ownershipAssetTerm, useAssetAssignment, type RequestAssignment } from '../property/components/useAssetAssignment'
import type { SpaceDirectory } from '../property/components/spaceDirectory'
import { annotateOwnershipRows, matchingOwner, readOrganizationPermissions } from '../property/components/ownershipLabels'

defineOptions({ name: 'device' })

const { t: $t } = useI18n()
const departmentStore = useDepartmentStore()
const menuStore = useMenuStore()
const permission = 'system/Department'
const { hasPerm: canAssert } = usePermission(`${permission}:assert`)
const { hasPerm: canBind } = usePermission(`${permission}:bind`)

const deviceDetailCodes = ['iot-user-device-list/Detail', 'iot-user/device/list/Detail', 'device/list/Detail', 'device/Instance/Detail'] as const
const deviceDetailCode = computed(() => deviceDetailCodes.find(code => menuStore.hasMenu(code)))
const openDeviceDetail = (id: string) => {
  if (id && deviceDetailCode.value) menuStore.jumpPage(deviceDetailCode.value, { params: { id } })
}

const emits = defineEmits(['update:bindBool', 'refresh'])
const props = defineProps<{
  parentId: string
  bindBool?: boolean
  organizationIds?: string[]
  organizations: PersonOrganization[]
  assignedCount?: number
  spaceDirectory?: SpaceDirectory
  requestAssignment: RequestAssignment
}>()

const { status, statuses, refreshUnassigned } = useAssetAssignment('device', props)
const assignmentOrgId = ref('')

const columns = [
  {
    title: 'ID',
    dataIndex: 'id',
    key: 'id',
    ellipsis: true,
    fixed: 'left' as const,
    search: { type: 'string' },
  },
  {
    title: $t('device.index.988419-7'),
    dataIndex: 'name',
    key: 'name',
    ellipsis: true,
    search: { type: 'string', first: true },
  },
  {
    title: $t('device.index.988419-8'),
    dataIndex: 'productName',
    key: 'productName',
    ellipsis: true,
    search: {
      rename: 'productId',
      type: 'select',
      options: () =>
        new Promise((resolve) => {
          const params = {
            paging: false,
            'sorts[0].name': 'createTime',
            'sorts[0].order': 'desc',
          }
          getDeviceProduct_api(params).then((resp: any) => {
            const result = resp.result.map((item: any) => ({
              label: item.name,
              value: item.id,
            }))
            resolve(result)
          })
        }),
    },
  },
  {
    title: $t('device.index.988419-5'),
    dataIndex: 'permission',
    key: 'permission',
    ellipsis: true,
    width: 300,
    scopedSlots: true,
  },
  {
    title: $t('device.index.988419-9'),
    dataIndex: 'registryTime',
    key: 'registryTime',
    ellipsis: true,
    scopedSlots: true,
    width: 200,
    search: { type: 'date' },
  },
  {
    title: $t('device.index.988419-10'),
    dataIndex: 'state',
    key: 'state',
    ellipsis: true,
    search: {
      type: 'select',
      options: [
        { label: $t('device.index.988419-11'), value: 'notActive' },
        { label: $t('device.index.988419-12'), value: 'offline' },
        { label: $t('device.index.988419-13'), value: 'online' },
      ],
    },
    scopedSlots: true,
    width: 130,
  },
  {
    title: $t('product.index.083446-7'),
    dataIndex: 'describe',
    key: 'describe',
    ellipsis: true,
    search: { type: 'string' },
  },
  {
    title: $t('device.index.988419-14'),
    dataIndex: 'action',
    key: 'action',
    fixed: 'right' as const,
    width: 110,
    scopedSlots: true,
  },
]

const queryParams = ref<{ terms?: ConditionTerm[] }>({})
function updateSearch({ filter }: ConditionFilterChangePayload) {
  queryParams.value = { ...filter }
}

const displayColumns = [
  { ...columns[1], title: $t('Department.index.945805-1'), scopedSlots: true },
  columns[2],
  { title: $t('Department.organization.deviceSpace'), key: 'spaceLabel', scopedSlots: true, ellipsis: true },
  { title: $t('Department.organization.ownerOrg'), key: 'organizationLabel', scopedSlots: true, ellipsis: true },
  { ...columns.at(-1)!, width: 120, fixed: 'right' as const },
]

const batchImportVisible = ref(false)
const tableRef = ref()
const searchRef = ref()

const batchOwner = computed(() => {
  const keys = table._selectedRowKeys.value
  return keys.length ? matchingOwner(table.selectedRows, props.parentId) : undefined
})

const table = {
  _selectedRowKeys: ref<string[]>([]),
  selectedRows: [] as any[],
  permissionList: ref<dictType>([]),
  defaultPermission: [] as string[],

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
        text: $t('device.index.988419-15'),
        permission: `${permission}:assert`,
        key: 'edit',
        tooltip: { title: $t('device.index.988419-15') },
        icon: 'EditOutlined',
        onClick: () => table.clickEdit(data),
      },
      {
        text: $t('device.index.988419-16'),
        permission: `${permission}:bind`,
        key: 'unbind',
        tooltip: { title: $t('device.index.988419-16') },
        popConfirm: {
          title: $t('device.index.988419-6'),
          onConfirm: () => table.clickUnBind(data),
        },
        icon: 'DisconnectOutlined',
      },
    ]
  },

  getPermissionDict: () => {
    getPermissionDict_api().then((resp: any) => {
      table.permissionList.value = resp.result
    })
  },

  cancelSelect: () => {
    table._selectedRowKeys.value = []
    table.selectedRows = []
  },

  onSelect: (record: any, selected: boolean) => {
    const arr = [...table._selectedRowKeys.value]
    const index = arr.findIndex((item) => item === record?.id)
    if (selected) {
      if (index === -1) {
        table._selectedRowKeys.value.push(record.id)
        table.selectedRows.push(record)
      }
    } else if (index > -1) {
      table._selectedRowKeys.value.splice(index, 1)
      table.selectedRows.splice(index, 1)
    }
  },

  onSelectAll: (selected: boolean, _: any[], changeRows: any[]) => {
    if (selected) {
      changeRows.forEach((row: any) => {
        if (!table._selectedRowKeys.value.includes(row.id)) {
          table._selectedRowKeys.value.push(row.id)
          table.selectedRows.push(row)
        }
      })
    } else {
      const removed = new Set(changeRows.map((item: any) => item.id))
      table.selectedRows = table.selectedRows.filter((row: any) => !removed.has(row?.id))
      table._selectedRowKeys.value = table.selectedRows.map((row: any) => row.id)
    }
  },

  requestFun: async (oParams: any) => {
    const currentStatus = status.value
    const ids = props.organizationIds ?? []
    const orgs = props.organizations
    const orgId = props.parentId
    const directory = props.spaceDirectory
    if (currentStatus === 'assigned' && !ids.length) return { success: true, result: { data: [], total: 0 } }
    const response = await getDeviceList_api({
      ...oParams,
      terms: [
        ...(oParams.terms?.length ? [{ terms: oParams.terms }] : []),
        ownershipAssetTerm('device', ids, currentStatus),
      ],
    })
    return annotateOwnershipRows(
      response,
      'device',
      currentStatus === 'assigned' ? orgs : [],
      currentStatus === 'assigned' ? orgId : undefined,
      directory,
    )
  },

  clickAdd: (type?: string, orgId = props.parentId) => {
    if (!orgId) return
    departmentStore.setType(type)
    assignmentOrgId.value = orgId
    dialogs.addShow = true
  },

  queryPermissionList: async (ids: string[]) => {
    const resp: any = await getBindingsPermission('device', ids)
    if (resp.status === 200) {
      const arr = resp.result.map((item: any) => item?.permissionInfoList?.map((i: any) => i?.id))
      return intersection(...arr)
    }
    return []
  },

  clickEdit: async (row?: any) => {
    const ids = row ? [row.id] : [...table._selectedRowKeys.value]
    const orgId = matchingOwner(row ? [row] : table.selectedRows, props.parentId)
    if (!orgId || ids.length < 1) return onlyMessage($t('device.index.988419-17'), 'warning')

    const permissions = await readOrganizationPermissions('device', ids, orgId)
    if (!ids.every((id) => permissions.get(id)?.length)) return
    table.defaultPermission = intersection(...ids.map((id) => permissions.get(id) ?? []))

    const result = await table.queryPermissionList(ids)
    dialogs.selectIds = ids
    dialogs.editOrgId = orgId
    dialogs.permissList = result as string[]
    dialogs.editShow = true
  },

  clickUnBind: async (row?: any) => {
    const ids = row ? [row.id] : [...table._selectedRowKeys.value]
    const orgId = matchingOwner(row ? [row] : table.selectedRows, props.parentId)
    if (!orgId || ids.length < 1) return onlyMessage($t('device.index.988419-18'), 'warning')
    const params = [
      {
        targetType: 'org',
        targetId: orgId,
        assetType: 'device',
        assetIdList: ids,
      },
    ]
    try {
      const resp: any = await unBindDeviceOrProduct_api('device', params)
      if (resp && resp.success === false) {
        onlyMessage($t('Department.organization.unbindFailed'), 'error')
        return
      }
      onlyMessage($t('device.index.988419-19'))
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
}

const dialogs = reactive({
  selectIds: [] as string[],
  editOrgId: '',
  permissList: [] as string[],
  addShow: false,
  editShow: false,
})

const onRefresh = () => {
  emits('refresh', false)
  refreshUnassigned()
  table.refresh()
}

table.init()
watch(status, table.refresh)

const handleBatchImport = () => {
  onRefresh()
}

const handleBatchExport = () => {
  exportDeviceAssets_api({
    filter: {
      paging: false,
      terms: [
        ...(queryParams.value?.terms || []),
        {
          column: 'id',
          termType: 'dim-assets',
          value: {
            assetType: 'device',
            targets: [{ type: 'org', id: props.parentId }],
          },
        },
      ],
    },
  }).then((resp: any) => {
    const blob = new Blob([resp], { type: 'xlsx' })
    const url = URL.createObjectURL(blob)
    downloadFileByUrl(url, $t('Department.organization.deviceAssets'), 'xlsx')
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  })
}

function handleBatchMenuClick({ key }: { key: string | number }) {
  if (key === 'unbind' && canBind.value && status.value === 'assigned' && batchOwner.value) {
    Modal.confirm({
      title: $t('device.index.988419-2'),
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

watchEffect(() => {
  if (props.bindBool) {
    table.clickAdd()
    emits('update:bindBool', false)
  }
})

watch(
  () => departmentStore.productId,
  (newVal) => {
    if (newVal?.length && props.parentId) table.clickAdd()
  },
  { immediate: true, deep: true },
)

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
</style>
