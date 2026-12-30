<template>

  <DefineEmptyCreate>
    <j-permission-button
        class="ownership-primary"
        :hasPermission="`${permission}:assert`"
        type="primary"
        shape="round"
        :disabled="!organizationIds?.length"
        @click="requestAssignment(orgId => { assignmentOrgId = orgId; dialogs.addShow = true })"
    >
        <AIcon type="PlusOutlined"/>
        {{ $t('Department.organization.allocateProduct') }}
    </j-permission-button>
  </DefineEmptyCreate>
  <div v-bind="$attrs" class="product-container">
      <a-alert v-if="loadError" type="error" show-icon :message="$t('projectWorkbench.common.loadFailed')">
        <template #action><a-button @click="tableRef?.reload()">{{ $t('Department.person.retry') }}</a-button></template>
      </a-alert>
      <j-pro-table @request-error="loadError = true"
          ref="tableRef"
          class="pro-table__no-padding"
          :body-style="{ padding: 0, background: 'transparent' }"
          :request="requestPage"
          :gridColumn="2"
          :gridColumns="[1, 2, 2]"
          mode="TABLE"
          mode-value="TABLE"
          :params="queryParams"
          :rowSelection="{
            selectedRowKeys: tableData._selectedRowKeys,
            onSelect: table.onSelect,
            onSelectAll: table.onSelectAll,
            onSelectNone: table.cancelSelect
          }"
          :columns="displayColumns"
      >
        <template #emptyText>
          <div>
            <CloudEmpty v-if="loadedSuccessfully && !loadError" :search="queryParams?.terms" :search-name="$t('Department.index.945805-0')">
            </CloudEmpty>
          </div>
        </template>
        <template #headerLeftRender>
            <DepartmentToolbar>
                <slot name="categories" />
                <OwnershipSegments v-model:value="status" :label="$t('Department.organization.assignmentStatus')" :options="statuses" />
                <ConditionFilter
                    class="department-toolbar-search"
                    :columns="displayColumns"
                    :placeholder="$t('Department.organization.productSearch')"
                    target="category-product"
                    noMargin
                    @change="updateSearch"
                    ref="searchRef"
                />
              <template #actions>
                <EmptyCreateButton />
              <a-dropdown :trigger="['click']">
                  <a-button shape="round">{{ $t('Department.organization.batch') }} <AIcon type="DownOutlined" /></a-button>
                  <template #overlay>
                    <a-menu>
                      <a-menu-item>
                        <j-permission-button
                            :hasPermission="`${permission}:bind`"
                            :disabled="status !== 'assigned' || !batchOwner"
                            :popConfirm="{
                                                    title: $t('product.index.083446-2'),
                                                    onConfirm: () =>
                                                        table.clickUnBind(),
                                                }"
                        >
                          <AIcon
                              type="DisconnectOutlined"
                          />
                          {{ $t('product.index.083446-3') }}
                        </j-permission-button>
                      </a-menu-item>
                      <a-menu-item>
                        <j-permission-button
                            :hasPermission="`${permission}:assert`"
                            :disabled="status !== 'assigned' || !batchOwner"
                            @click="() => table.clickEdit()"
                        >
                          <AIcon
                              type="EditOutlined"
                          />
                          {{ $t('product.index.083446-4') }}
                        </j-permission-button>
                      </a-menu-item>
                      <a-menu-item>
                        <j-permission-button
                            :hasPermission="`${permission}:assert`"
                            :disabled="!parentId"
                            @click="batchImportVisible = true"
                        >
                          <AIcon type="ImportOutlined"/>
                          {{ $t('Department.device.398213-0') }}
                        </j-permission-button>
                      </a-menu-item>
                      <a-menu-item>
                        <j-permission-button
                            :hasPermission="`${permission}:assert`"
                            :disabled="!parentId || status !== 'assigned'"
                            @click="handleBatchExport"
                        >
                          <AIcon type="ExportOutlined"/>
                          {{ $t('Department.device.398213-1') }}
                        </j-permission-button>
                      </a-menu-item>
                    </a-menu>
                  </template>
              </a-dropdown>
              </template>
            </DepartmentToolbar>
        </template>

        <template #name="row">
          <a-button type="link" class="ownership-name" @click="menuStore.jumpPage('device/Product/Detail', { params: { id: row.id } })">{{ row.name }}</a-button>
        </template>
        <template #deviceCount="row">{{ row.deviceCount ?? '-' }}</template>
        <template #organizationLabel="row">{{ row.organizationLabel || '-' }}</template>
        <template #action="slotProps">
          <TableActions v-if="status === 'assigned' && matchingOwner([slotProps], parentId)">
            <TableActionsItem v-for="action in table.getActions(slotProps, 'table')" :key="action.key"
              :common="action.key === 'edit'" :close-on-click="!action.popConfirm" v-slot="{ placement }">
              <j-permission-button :has-permission="action.permission" type="link" :tooltip="action.tooltip"
                :aria-label="action.text" :pop-confirm="action.popConfirm" @click="action.onClick">
                <template #icon><AIcon :type="action.icon" /></template>
                <template v-if="placement === 'more'">{{ action.text }}</template>
              </j-permission-button>
            </TableActionsItem>
          </TableActions>
        </template>
      </j-pro-table>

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
          :defaultPermission="tableData.defaultPermission"
          @confirm="onRefresh"
      />
      <NextDialog
          v-if="dialogs.nextShow"
          v-model:visible="dialogs.nextShow"
          @confirm="nextConfirm"
      />
      <BatchImport
          v-if="batchImportVisible"
          :downloadUrlBuilder="downloadProductAssetsImportTemplate_api"
          :request="(fileUrl: string) => importProductAssets_api(parentId, fileUrl)"
          @close="batchImportVisible = false"
          @save="handleBatchImport"
          :message="$t('Department.index.945805-5')"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { useDepartmentTable } from '../hooks/useDepartmentTable'
import type { ConditionFilterChangePayload, ConditionTerm } from '@jetlinks-web-core/components/ConditionFilter'

import { createReusableTemplate } from '@vueuse/core'

import Assign from '../property/components/Assign.vue';
import EditPermissionDialog from '../components/EditPermissionDialog.vue';
import NextDialog from '../components/NextDialog.vue';
import {onlyMessage} from '@jetlinks-web-core/utils/comm';
import {
  getProductOwnershipList,
  getPermissionDict_api,
  unBindDeviceOrProduct_api,
  getBindingsPermission,
  downloadProductAssetsImportTemplate_api,
  importProductAssets_api,
  exportProductAssets_api,
} from '@authentication-manager-ui/api/system/department';
import {intersection} from 'lodash-es';
import {useDepartmentStore} from '@jetlinks-web-core/store/department';
import {useI18n} from 'vue-i18n';
import {downloadFileByUrl} from '@jetlinks-web-core/utils';
import {useMenuStore} from "@jetlinks-web-core/store";
import type { PersonOrganization } from '@authentication-manager-ui/api/system/person'
import DepartmentToolbar from '../components/DepartmentToolbar.vue'
import OwnershipSegments from '../property/components/OwnershipSegments.vue'
import { ownershipAssetTerm, useAssetAssignment, type RequestAssignment } from '../property/components/useAssetAssignment'
import { annotateOwnershipRows, matchingOwner, readOrganizationPermissions } from '../property/components/ownershipLabels'

defineOptions({ name: 'product' })

const {t: $t} = useI18n();
const permission = 'system/Department';
const deviceMenuCode = 'iot-user-device-list';

const departmentStore = useDepartmentStore();
const emits = defineEmits(['openDeviceBind', 'refresh']);
const props = defineProps<{
  parentId: string;
  organizationIds?: string[];
  organizations: PersonOrganization[];
  assignedCount?: number;
  requestAssignment: RequestAssignment;
}>();
const { status, statuses, refreshUnassigned } = useAssetAssignment('product', props)
const assignmentOrgId = ref('')

const columns = [
  {
    title: 'ID',
    dataIndex: 'id',
    key: 'id',
    ellipsis: true,
    fixed: 'left',
    search: {
      type: 'string',
    },
    width: 120
  },
  {
    title: $t('product.index.083446-6'),
    dataIndex: 'name',
    key: 'name',
    ellipsis: true,
    search: {
      type: 'string',
      first: true,
    },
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
    search: {
      type: 'string'
    }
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
        {
          label: $t('product.index.083446-9'),
          value: 1,
        },
        {
          label: $t('product.index.083446-10'),
          value: 0,
        },
      ],
    },
    scopedSlots: true,
  },
  {
    title: $t('product.index.083446-11'),
    dataIndex: 'action',
    key: 'action',
    fixed: 'right',
    width: 100,
    scopedSlots: true,
  },
];
const displayColumns = [
  { ...columns[1], title: $t('Department.index.945805-0'), scopedSlots: true },
  { title: $t('Department.index.945805-1'), key: 'deviceCount', scopedSlots: true, width: 120 },
  { title: $t('Department.organization.ownerOrg'), key: 'organizationLabel', scopedSlots: true, ellipsis: true },
  { ...columns.at(-1), width: 68, fixed: undefined },
]
const queryParams = ref<{ terms?: ConditionTerm[] }>({});
function updateSearch({ filter }: ConditionFilterChangePayload) {
  queryParams.value = { ...filter }
}
const menuStore = useMenuStore();
const batchImportVisible = ref(false);
const tableRef = ref();
const searchRef = ref();
const tableData = reactive({
  _selectedRowKeys: [] as string[],
  selectedRows: [] as any[],
  permissionList: [] as any[],
  defaultPermission: [] as string[]
});

const table = {
  init: () => {
    table.getPermissionDict();
    watch(
        () => props.parentId,
        () => {
          table.refresh();
          searchRef.value?.reset?.()
        },
    );
  },

  getActions: (
      data: Partial<Record<string, any>>,
      type: 'card' | 'table',
  ) => {
    if (!data) return [];
    else
      return [
        {
          permission: `${permission}:assert`,
          text: $t('product.index.083446-12'),
          key: 'edit',
          tooltip: {title: $t('product.index.083446-12')},
          icon: 'EditOutlined',
          onClick: () => table.clickEdit(data),
        },
        {
          permission: `${permission}:bind`,
          text: $t('product.index.083446-13'),
          key: 'unbind',
          tooltip: {title: $t('product.index.083446-13')},
          popConfirm: {
            title: $t('product.index.083446-14'),
            onConfirm: () => table.clickUnBind(data),
          },
          icon: 'DisconnectOutlined',
        },
      ];
  },

  // 获取权限数据字典
  getPermissionDict: () => {
    getPermissionDict_api().then((resp: any) => {
      tableData.permissionList = resp.result;
    });
  },
  // 取消全选
  cancelSelect: () => {
    tableData._selectedRowKeys = [];
    tableData.selectedRows = [];
  },
  onSelect: (record: any, selected: boolean) => {
    const arr = [...tableData._selectedRowKeys]
    const _index = arr.findIndex(item => item === record?.id)
    if (selected) {
      if (!(_index > -1)) {
        tableData._selectedRowKeys.push(record.id)
        tableData.selectedRows.push(record)
      }
    } else {
      if (_index > -1) { // 去掉数据
        tableData._selectedRowKeys.splice(_index, 1)
        tableData.selectedRows.splice(_index, 1)
      }
    }
  },
  onSelectAll: (selected: boolean, _: any[], changeRows: any) => {
    if (selected) {
      changeRows.map((i: any) => {
        if (!tableData._selectedRowKeys.includes(i.id)) {
          tableData._selectedRowKeys.push(i.id)
          tableData.selectedRows.push(i)
        }
      })
    } else {
      const arr = changeRows.map((item: any) => item.id)
      const _arr: string[] = [];
      const _ids: string[] = [];
      [...tableData.selectedRows].map((i: any) => {
        if (!arr.includes(i?.id)) {
          _arr.push(i)
          _ids.push(i.id)
        }
      })
      tableData._selectedRowKeys = _ids
      tableData.selectedRows = _arr
    }
  },
  // 获取并整理数据
  requestFun: async (oParams: any) => {
    const currentStatus = status.value
    const ids = props.organizationIds ?? []
    const orgs = props.organizations
    const orgId = props.parentId
    if (currentStatus === 'assigned' && !ids.length) return { success: true, result: { data: [], total: 0 } }
    const response = await getProductOwnershipList({ ...oParams, terms: [
      ...(oParams.terms?.length ? [{ terms: oParams.terms }] : []), ownershipAssetTerm('product', ids, currentStatus),
    ] })
    return currentStatus === 'assigned' ? annotateOwnershipRows(response, 'product', orgs, orgId) : response
  },
  queryPermissionList: async (ids: string[]) => {
    const resp: any = await getBindingsPermission('product', ids)
    if (resp.status === 200) {
      const arr = resp.result.map((item: any) => {
        return item?.permissionInfoList?.map((i: any) => i?.id)
      })
      return intersection(...arr)
    }
    return []
  },
  clickEdit: async (row?: any) => {
    const ids = row ? [row.id] : [...tableData._selectedRowKeys];
    const orgId = matchingOwner(row ? [row] : tableData.selectedRows, props.parentId)
    if (!orgId || ids.length < 1) return onlyMessage($t('product.index.083446-15'), 'warning');
    const permissions = await readOrganizationPermissions('product', ids, orgId)
    if (!ids.every(id => permissions.get(id)?.length)) return
    tableData.defaultPermission = intersection(...ids.map(id => permissions.get(id) ?? []))
    const _result = await table.queryPermissionList(ids)
    dialogs.selectIds = ids;
    dialogs.editOrgId = orgId
    dialogs.permissList = _result as string[];
    dialogs.editShow = true;
  },
  clickUnBind: (row?: any) => {
    const ids = row ? [row.id] : [...tableData._selectedRowKeys];
    const orgId = matchingOwner(row ? [row] : tableData.selectedRows, props.parentId)
    if (!orgId || ids.length < 1) return onlyMessage($t('product.index.083446-16'), 'warning');
    const params = [
      {
        targetType: 'org',
        targetId: orgId,
        assetType: 'product',
        assetIdList: ids,
      },
    ];
    const response = unBindDeviceOrProduct_api('product', params)
    response.then(() => {
      tableData._selectedRowKeys = [];
      onlyMessage($t('product.index.083446-17'));
      onRefresh()
    });
    return response
  },
  refresh: () => {
    nextTick(() => {
      tableRef.value.reload();
      table.cancelSelect()
    });
  },
  addConfirm: () => {
    onRefresh()
    if (props.parentId && menuStore.hasMenu(deviceMenuCode)) {
      dialogs.nextShow = true;
    }
  },
};

const onRefresh = () => {
  emits('refresh', true);
  refreshUnassigned()
  table.refresh()
}
const batchOwner = computed(() => matchingOwner(tableData.selectedRows, props.parentId))

table.init();
watch(status, table.refresh)

const dialogs = reactive({
  selectIds: [] as string[],
  editOrgId: '',
  permissList: [] as string[],
  addShow: false,
  editShow: false,
  nextShow: false,
});

//批量导入
const handleBatchImport = () => {
  onRefresh()
}

//批量导出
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
            targets: [
              {
                type: 'org',
                id: props.parentId,
              },
            ],
          },
        },
      ],
    }
  }).then((resp: any) => {
    const blob = new Blob([resp], {type: 'xlsx'});
    const url = URL.createObjectURL(blob);
    downloadFileByUrl(url, $t('Department.organization.productAssets'), 'xlsx');
  })
}

watch(
    () => props.parentId,
    () => {
      tableData._selectedRowKeys = [];
      tableData.selectedRows = [];
    },
);

watch(
    () => dialogs.addShow,
    (val: boolean) => {
      if (!val) tableData.selectedRows = [];
    },
);
let Temporary: any = ref();

const nextAction = (data: any) => {
  Temporary.value = data
}
const nextConfirm = () => {
  departmentStore.setProductId(Temporary.value);
  emits('openDeviceBind', Temporary.value)
}

const [DefineEmptyCreate, EmptyCreateButton] = createReusableTemplate()
const { loadedSuccessfully, loadError, requestPage } = useDepartmentTable(table.requestFun)
</script>

<style lang="less" scoped>
.product-container {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: 0;
  min-width: 0;
}
.ownership-name { padding: 0; max-width: 100%; overflow: hidden; text-overflow: ellipsis; }
</style>
