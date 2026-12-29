<template>

  <DefineEmptyCreate>
    <j-permission-button
        class="ownership-primary"
        :hasPermission="`${permission}:assert`"
        type="primary"
        shape="round"
        :disabled="!organizationIds?.length"
        @click="requestAssignment(orgId => table.clickAdd('handle', orgId))"
    >
        <AIcon type="PlusOutlined"/>
        {{ $t('Department.organization.allocateDevice') }}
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
        mode="TABLE"
        mode-value="TABLE"
        :gridColumn="2"
        :gridColumns="[1, 2, 2]"
        :params="queryParams"
        :rowSelection="{
            selectedRowKeys: table._selectedRowKeys.value,
            onSelect: table.onSelect,
            onSelectAll: table.onSelectAll,
            onSelectNone: table.cancelSelect,
        }"
        :columns="displayColumns"
      >
        <template #emptyText>
          <div>
            <CloudEmpty v-if="loadedSuccessfully && !loadError" :search="queryParams?.terms" :search-name="$t('Department.index.945805-1')">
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
                    :placeholder="$t('Department.organization.deviceSearch')"
                    target="category-device"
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
                            title: $t('device.index.988419-2'),
                            onConfirm: () =>
                              table.clickUnBind(),
                          }"
                        >
                          <AIcon
                            type="DisconnectOutlined"
                          />
                          {{ $t('device.index.988419-3') }}
                        </j-permission-button>
                      </a-menu-item>
                      <a-menu-item>
                        <j-permission-button
                          :hasPermission="`${permission}:assert`"
                          :disabled="status !== 'assigned' || !batchOwner"
                          @click="table.clickEdit()"
                        >
                          <AIcon
                            type="EditOutlined"
                          />
                          {{ $t('device.index.988419-4') }}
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
          <a-button type="link" class="ownership-name" @click="openDeviceDetail(row.id)">{{ row.name }}</a-button>
        </template>
        <template #spaceLabel="row">{{ row.spaceLabel || '-' }}</template>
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
        :all-permission="table.permissionList.value"
        :productIds="departmentStore.productId"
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
        :defaultPermission="table.defaultPermission"
        @confirm="table.refresh"
      />
      <BatchImport
        v-if="batchImportVisible"
        :downloadUrlBuilder="downloadDeviceAssetsImportTemplate_api"
        :request="(fileUrl: string) => importDeviceAssets_api(parentId, fileUrl)"
        @close="batchImportVisible = false"
        @save="handleBatchImport"
        :message="$t('Department.index.945805-6')"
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
import {onlyMessage} from '@jetlinks-web-core/utils/comm';
import {
  getDeviceList_api,
  getPermissionDict_api,
  unBindDeviceOrProduct_api,
  getDeviceProduct_api,
  getBindingsPermission,
  downloadDeviceAssetsImportTemplate_api,
  importDeviceAssets_api, exportProductAssets_api, exportDeviceAssets_api
} from '@authentication-manager-ui/api/system/department';
import {intersection} from 'lodash-es';

import type {dictType} from '../typings';
import {useDepartmentStore} from '@jetlinks-web-core/store/department';
import { useI18n } from 'vue-i18n';
import { downloadFileByUrl } from '@jetlinks-web-core/utils';
import { watch } from 'vue'
import { useMenuStore } from '@jetlinks-web-core/store'
import type { PersonOrganization } from '@authentication-manager-ui/api/system/person'
import DepartmentToolbar from '../components/DepartmentToolbar.vue'
import OwnershipSegments from '../property/components/OwnershipSegments.vue'
import { ownershipAssetTerm, useAssetAssignment, type RequestAssignment } from '../property/components/useAssetAssignment'
import type { SpaceDirectory } from '../property/components/spaceDirectory'
import { annotateOwnershipRows, matchingOwner, readOrganizationPermissions } from '../property/components/ownershipLabels'

defineOptions({ name: 'device' })

const { t: $t } = useI18n();
const departmentStore = useDepartmentStore();
const menuStore = useMenuStore()
const deviceDetailCodes = ['iot-user-device-list/Detail', 'iot-user/device/list/Detail', 'device/Instance/Detail'] as const
const openDeviceDetail = (id: string) => {
  const code = deviceDetailCodes.find((candidate) => menuStore.getMenu(candidate)) || deviceDetailCodes[0]
  menuStore.jumpPage(code, { params: { id } })
}

const permission = 'system/Department';

const emits = defineEmits(['update:bindBool', 'refresh']);
const props = defineProps<{
  parentId: string;
  bindBool?: boolean;
  organizationIds?: string[];
  organizations: PersonOrganization[];
  assignedCount?: number;
  spaceDirectory?: SpaceDirectory;
  requestAssignment: RequestAssignment;
}>();
const { status, statuses, refreshUnassigned } = useAssetAssignment('device', props)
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
  },
  {
    title: $t('device.index.988419-7'),
    dataIndex: 'name',
    key: 'name',
    ellipsis: true,
    search: {
      type: 'string',
      first: true,
    },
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
          };
          getDeviceProduct_api(params).then((resp: any) => {
            const result = resp.result.map((item: any) => ({
              label: item.name,
              value: item.id,
            }));
            resolve(result);
          });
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
    search: {
      type: 'date',
    },
  },
  {
    title: $t('device.index.988419-10'),
    dataIndex: 'state',
    key: 'state',
    ellipsis: true,
    search: {
      type: 'select',
      options: [
        {label: $t('device.index.988419-11'), value: 'notActive'},
        {label: $t('device.index.988419-12'), value: 'offline'},
        {label: $t('device.index.988419-13'), value: 'online'},
      ],
    },
    scopedSlots: true,
    width: 130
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
    title: $t('device.index.988419-14'),
    dataIndex: 'action',
    key: 'action',
    fixed: 'right',
    width: 150,
    scopedSlots: true,
  },
];
const queryParams = ref<{ terms?: ConditionTerm[] }>({});
function updateSearch({ filter }: ConditionFilterChangePayload) {
  queryParams.value = { ...filter }
}
const displayColumns = [
  { ...columns[1], title: $t('Department.index.945805-1'), scopedSlots: true }, columns[2],
  { title: $t('Department.organization.deviceSpace'), key: 'spaceLabel', scopedSlots: true, ellipsis: true },
  { title: $t('Department.organization.ownerOrg'), key: 'organizationLabel', scopedSlots: true, ellipsis: true },
  { ...columns.at(-1), width: 68, fixed: undefined },
]

const batchImportVisible = ref(false);
const tableRef = ref();
const searchRef = ref();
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
          text: $t('device.index.988419-15'),
          permission: `${permission}:assert`,
          key: 'edit',
          tooltip: {title: $t('device.index.988419-15')},
          icon: 'EditOutlined',
          onClick: () => table.clickEdit(data),
        },
        {
          text: $t('device.index.988419-16'),
          permission: `${permission}:bind`,
          key: 'unbind',
          tooltip: {title: $t('device.index.988419-16')},
          popConfirm: {
            title: $t('device.index.988419-6'),
            onConfirm: () => table.clickUnBind(data),
          },
          icon: 'DisconnectOutlined',
        },
      ];
  },
  // 获取权限数据字典
  getPermissionDict: () => {
    getPermissionDict_api().then((resp: any) => {
      table.permissionList.value = resp.result;
    });
  },
  // 取消全选
  cancelSelect: () => {
    table._selectedRowKeys.value = [];
    table.selectedRows = [];
  },
  onSelect: (record: any, selected: boolean) => {
    const arr = [...table._selectedRowKeys.value]
    const _index = arr.findIndex(item => item === record?.id)
    if (selected) {
      if (!(_index > -1)) {
        table._selectedRowKeys.value.push(record.id)
        table.selectedRows.push(record)
      }
    } else {
      if (_index > -1) { // 去掉数据
        table._selectedRowKeys.value.splice(_index, 1)
        table.selectedRows.splice(_index, 1)
      }
    }
  },
  onSelectAll: (selected: boolean, _: any[], changeRows: any) => {
    if (selected) {
      changeRows.map((i: any) => {
        if (!table._selectedRowKeys.value.includes(i.id)) {
          table._selectedRowKeys.value.push(i.id)
          table.selectedRows.push(i)
        }
      })
    } else {
      const arr = changeRows.map((item: any) => item.id)
      const _arr: string[] = [];
      const _ids: string[] = [];
      [...table.selectedRows].map((i: any) => {
        if (!arr.includes(i?.id)) {
          _arr.push(i)
          _ids.push(i.id)
        }
      })
      table._selectedRowKeys.value = _ids
      table.selectedRows = _arr
    }
  },
  requestFun: async (oParams: any) => {
    const currentStatus = status.value
    const ids = props.organizationIds ?? []
    const orgs = props.organizations
    const orgId = props.parentId
    const directory = props.spaceDirectory
    if (currentStatus === 'assigned' && !ids.length) return { success: true, result: { data: [], total: 0 } }
    const response = await getDeviceList_api({ ...oParams, terms: [
      ...(oParams.terms?.length ? [{ terms: oParams.terms }] : []), ownershipAssetTerm('device', ids, currentStatus),
    ] })
    return annotateOwnershipRows(response, 'device', currentStatus === 'assigned' ? orgs : [],
      currentStatus === 'assigned' ? orgId : undefined, directory)
  },
  clickAdd: (type?: string, orgId = props.parentId) => {
    if (!orgId) return
    // 设备资产分配弹窗操作类型: type = 'handle': 手动点击资产分配按钮, !type产品资产分配后, 自动弹出设备资产分配
    departmentStore.setType(type);
    assignmentOrgId.value = orgId
    dialogs.addShow = true;
  },
  queryPermissionList: async (ids: string[]) => {
    const resp: any = await getBindingsPermission('device', ids)
    if (resp.status === 200) {
      const arr = resp.result.map((item: any) => {
        return item?.permissionInfoList?.map((i: any) => i?.id)
      })
      return intersection(...arr)
    }
    return []
  },
  clickEdit: async (row?: any) => {
    const ids = row ? [row.id] : [...table._selectedRowKeys.value];
    const orgId = matchingOwner(row ? [row] : table.selectedRows, props.parentId)
    if (!orgId || ids.length < 1) return onlyMessage($t('device.index.988419-17'), 'warning');

    const permissions = await readOrganizationPermissions('device', ids, orgId)
    if (!ids.every(id => permissions.get(id)?.length)) return
    table.defaultPermission = intersection(...ids.map(id => permissions.get(id) ?? []))

    const _result = await table.queryPermissionList(ids)
    dialogs.selectIds = ids;
    dialogs.editOrgId = orgId
    dialogs.permissList = _result as string[];
    dialogs.editShow = true;
  },
  clickUnBind: (row?: any) => {
    const ids = row ? [row.id] : [...table._selectedRowKeys.value];
    const orgId = matchingOwner(row ? [row] : table.selectedRows, props.parentId)
    if (!orgId || ids.length < 1) return onlyMessage($t('device.index.988419-18'), 'warning');
    const params = [
      {
        targetType: 'org',
        targetId: orgId,
        assetType: 'device',
        assetIdList: ids,
      },
    ];
    const response = unBindDeviceOrProduct_api('device', params)
    response.then(() => {
      onlyMessage($t('device.index.988419-19'));
      onRefresh()
    });
    return response
  },
  refresh: () => {
    nextTick(() => {
      tableRef.value?.reload();
      table.cancelSelect()
    });
  },
};

const dialogs = reactive({
  selectIds: [] as string[],
  editOrgId: '',
  permissList: [] as string[],
  addShow: false,
  editShow: false,
});

const onRefresh = () => {
  emits('refresh', false);
  refreshUnassigned()
  table.refresh()
}

table.init();
watch(status, table.refresh)

//批量导入
const handleBatchImport = () => {
  onRefresh()
}

//批量导出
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
    downloadFileByUrl(url, $t('Department.organization.deviceAssets'), 'xlsx');
  })
}
watchEffect(() => {
  props.bindBool && table.clickAdd();
  emits('update:bindBool', false);
});

watch(() => departmentStore.productId, (newVal) => {
  if (newVal?.length && props.parentId) table.clickAdd()
}, {
  immediate: true,
  deep: true,
})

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
