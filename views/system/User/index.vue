<template>

  <DefineEmptyCreate>
    <j-permission-button
        class="authentication-system-list-page__primary-action"
        :hasPermission="`${permission}:add`"
        type="primary"
        @click="table.openDialog('add')"
        @save="table.refresh()"
    >
        <AIcon type="PlusOutlined"/>
        {{ $t('User.index.673867-0') }}
    </j-permission-button>
  </DefineEmptyCreate>
  <j-page-container>
    <FullPage flex transparentBackground>
      <div class="user-page__toolbar">
        <ResponsiveToolbar>
          <template #search>
            <ConditionFilter
              no-margin
              :columns="visibleColumns"
              target="system-user"
              @change="handleParams"
            />
          </template>
          <template #actions>
            <RegistryComponent code="addTool" is="a-space">
              <EmptyCreateButton />
              <a-dropdown key="batch">
                <a-button>
                  {{ $t('User.index.673867-19') }}
                </a-button>
                <template #overlay>
                  <a-menu>
                    <a-menu-item key="import">
                      <j-permission-button
                        :hasPermission="`${permission}:import`"
                        @click="onImport"
                      >
                        {{ $t('User.index.673867-20') }}
                      </j-permission-button>
                    </a-menu-item>
                    <a-menu-item key="export">
                      <j-permission-button
                        :hasPermission="`${permission}:export`"
                        @click="onExport"
                      >
                        {{ $t('User.index.673867-21') }}
                      </j-permission-button>
                    </a-menu-item>
                    <a-menu-divider />
                    <a-menu-item key="sync">
                      <j-permission-button :hasPermission="`${permission}:add`" @click="onSyncUsers">
                        {{ $t('PreProvision.title') }}
                      </j-permission-button>
                    </a-menu-item>
                  </a-menu>
                </template>
              </a-dropdown>
            </RegistryComponent>
            <a-tooltip :title="$t('ProjectApplication.list.refresh')">
              <a-button type="text" shape="circle" :aria-label="$t('ProjectApplication.list.refresh')" @click="table.refresh">
                <template #icon><AIcon type="ReloadOutlined" /></template>
              </a-button>
            </a-tooltip>
          </template>
        </ResponsiveToolbar>
      </div>

      <a-alert v-if="loadFailed" class="user-page__alert" type="error" show-icon :message="$t('Department.person.usersLoadFailed')">
        <template #action><a-button @click="table.refresh">{{ $t('Department.person.retry') }}</a-button></template>
      </a-alert>

      <div class="user-page__results">
        <j-pro-table :body-style="{ padding: 0, background: 'transparent' }"
            ref="tableRef"
            class="pro-table__no-padding"
            :columns="visibleColumns"
            :request="requestUsers"
            @request-error="loadFailed = true"
            mode="TABLE"
            :params="queryParams"
            :defaultParams="{
                        sorts: [
                            { name: 'createTime', order: 'desc' },
                            { name: 'username', order: 'asc', value: 'admin' },
                        ],
                    }"
        >
          <template #emptyText>
            <div>
              <CloudEmpty v-if="loadedSuccessfully && !loadFailed" :search="queryParams?.terms" :search-name="$t('Department.index.945805-2')">
                <EmptyCreateButton />
              </CloudEmpty>
            </div>
          </template>
          <template #type="slotProps">
            {{ typeOptions.find(i => i.value === slotProps?.typeId)?.label || slotProps.typeId }}
          </template>
          <template #roleList="slotProps">
            <j-ellipsis>
              {{
                slotProps?.roleList
                    ?.map(formatRoleName)
                    .join(',') || $t('comm.table.empty')
              }}
            </j-ellipsis>
          </template>
          <template #username="slotProps">
            <span v-if="slotProps.username" class="user-tag">
              <span class="user-tag__text">
                <j-ellipsis>{{ slotProps.username }}</j-ellipsis>
              </span>
              <a-typography-text
                class="user-tag__copy"
                :copyable="{ text: slotProps.username }"
                @click.stop
              />
            </span>
            <span v-else>{{ $t('comm.table.empty') }}</span>
          </template>
          <!-- 职位列已屏蔽，保留原渲染。
          <template #positions="slotProps">
            <j-ellipsis>
              {{
                slotProps?.positions
                    ?.map((item) => item.name)
                    .join(',') || $t('comm.table.empty')
              }}
            </j-ellipsis>
          </template>
          -->
          <template #status="slotProps">
            <StatusTag :bordered="false" :status="isEnabled(slotProps.status) ? 'success' : 'disabled'">
              {{ slotProps.status?.text ?? $t(isEnabled(slotProps.status) ? 'User.index.673867-1' : 'User.index.673867-2') }}
            </StatusTag>
          </template>
          <template #action="slotProps">
            <TableActions>
              <TableActionsItem common>
                <j-permission-button
                    :hasPermission="`${permission}:update`"
                    type="link"
                    :tooltip="{
                                      title: $t('User.index.673867-3'),
                                  }"
                    size="small"
                    @click="table.openDialog('edit', slotProps)"
                >
                  <AIcon type="EditOutlined"/>
                </j-permission-button>
              </TableActionsItem>
              <TableActionsItem>
                <j-permission-button
                    :hasPermission="`${permission}:action`"
                    type="link"
                    :tooltip="{
                                      title: `${
                                          isEnabled(slotProps.status) ? $t('User.index.673867-2') : $t('User.index.673867-4')
                                      }`,
                                  }"
                    :popConfirm="{
                                      title: $t('User.index.673867-5', [isEnabled(slotProps.status) ? $t('User.index.673867-2') : $t('User.index.673867-4')]),
                                      onConfirm: () =>
                                          table.changeStatus(slotProps),
                                  }"
                >
                  <AIcon
                      :type="
                                          slotProps.status
                                              ? 'StopOutlined'
                                              : 'PlayCircleOutlined'
                                      "
                  />
                  {{ isEnabled(slotProps.status) ? $t('User.index.673867-2') : $t('User.index.673867-4') }}
                </j-permission-button>
              </TableActionsItem>
              <TableActionsItem common>
                <j-permission-button
                    :hasPermission="`${permission}:update`"
                    type="link"
                    :tooltip="{
                                      title: $t('User.index.673867-6'),
                                  }"
                    @click="table.openDialog('reset', slotProps)"
                >
                  <AIcon type="icon-zhongzhimima"/>
                </j-permission-button>
              </TableActionsItem>
              <TableActionsItem>
                <j-permission-button
                    type="link"
                    :hasPermission="`${permission}:delete`"
                    danger
                    :tooltip="{
                                      title: isEnabled(slotProps.status)
                                          ? $t('User.index.673867-7')
                                          : $t('User.index.673867-8'),
                                  }"
                    :popConfirm="{
                                      title: $t('User.index.673867-9'),
                                      onConfirm: () =>
                                          table.clickDel(slotProps.id),
                                  }"
                    :disabled="isEnabled(slotProps.status)"
                >
                  <AIcon type="DeleteOutlined"/>
	                {{$t('User.index.673867-8')}}
                </j-permission-button>
              </TableActionsItem>
            </TableActions>
          </template>
        </j-pro-table>
      </div>
    </FullPage>
  </j-page-container>
  <EditUserDialog
      v-if="dialog.visible"
      :type="dialog.type"
      v-model:visible="dialog.visible"
      :data="dialog.selectItem"
      :hide-contact-fields="hideContactFields"
      @confirm="onUserSaved"
  />
  <BatchImport
    v-if="importData.visible"
    :downloadUrlBuilder="importUserTemplate_api"
    :request="importUser_api"
    :message="$t('User.index.673867-22')"
    @close="importData.visible = false"
    @save="handleImportDone"
  />
</template>

<script setup lang="ts">
import ResponsiveToolbar from '@jetlinks-web-core/components/ResponsiveToolbar'
import type { ConditionQueryTerm } from '@authentication-manager-ui/views/system/conditionFilterUtils'

import { createReusableTemplate } from '@vueuse/core'
import { useRoute } from 'vue-router'
import { useMenuStore } from '@jetlinks-web-core/store/menu'

import EditUserDialog from './components/EditUserDialog.vue';
import {
  getUserType_api,
  getUserList_api,
  changeUserStatus_api,
  deleteUser_api,
  importUserTemplate_api,
  importUser_api,
  exportUser_api,
} from '@authentication-manager-ui/api/system/user';
import { onlyMessage } from '@jetlinks-web-core/utils'
import { downloadFileByUrl } from '@jetlinks-web-core/utils/shared/document'
import {useI18n} from 'vue-i18n';
// 职位列已屏蔽，保留原查询依赖。
// import i18n from "@jetlinks-web-core/locales";
// import {queryPageNoPage} from "@authentication-manager-ui/api/system/positions";
// import {isNoCommunity} from '@jetlinks-web-core/utils/utils';
import type {ConditionFilterChangePayload} from '@jetlinks-web-core/components/ConditionFilter';
import { componentsRegistry } from '@jetlinks-web-core/utils/components-registry';
import {transformConditionTerms} from '@authentication-manager-ui/views/system/conditionFilterUtils';
import { useApplicationRoleSelection } from './useApplicationRoleSelection';

defineOptions({ name: 'UserMange' })

const {t: $t} = useI18n();
const route = useRoute();
const permission = 'system/User';
const menu = useMenuStore();
const onSyncUsers = () => menu.jumpPage('system/User/Sync', {});
const hideContactFields = componentsRegistry.getRegistry(`${permission}:user-fields`)
  .some(item => item.mode === 'hide' && item.target === 'contact');
const { formatRoleName, loadRoleOptions, getRoleOptions } = useApplicationRoleSelection();
const refreshRoleOptions = () => {
  void loadRoleOptions().catch(() => {
    onlyMessage($t('components.EditUserDialog.939453-39'), 'warning');
  });
};

const isEnabled = (status: number | { value: number }) =>
  Number(typeof status === 'object' ? status?.value : status) === 1
const loadedSuccessfully = ref(false)
const loadFailed = ref(false)
async function requestUsers(params: Record<string, unknown>, { signal }: { signal: AbortSignal }) {
  loadedSuccessfully.value = false
  loadFailed.value = false
  const response = await getUserList_api(params)
  if (!signal.aborted) loadedSuccessfully.value = !!response?.success
  return response
}
const typeOptions = ref<{ value: string; label: string }[]>([])
const importData = reactive({
  visible: false
})

const columns = [
  {
    title: $t('User.index.673867-10'),
    dataIndex: 'name',
    key: 'name',
    width: 140,
    ellipsis: true,
    search: {
      type: 'string',
    },
  },
  {
    title: $t('User.index.673867-11'),
    dataIndex: 'username',
    key: 'username',
    width: 280,
    scopedSlots: true,
    search: {
      type: 'string',
    },
  },
  {
    title: $t('User.index.673867-12'),
    dataIndex: 'type',
    key: 'type',
    width: 110,
    ellipsis: true,
    search: {
      type: 'select',
      options: () =>
          new Promise((resolve) => {
            resolve(typeOptions.value);
          }),
    },
    scopedSlots: true,
  },
  {
    title: $t('User.index.673867-13'),
    dataIndex: 'roleList',
    key: 'roleList',
    search: {
      type: 'select',
      options: getRoleOptions,
    },
    scopedSlots: true,
  },
  {
    title: $t('User.index.673867-14'),
    dataIndex: 'status',
    key: 'status',
    width: 90,
    ellipsis: true,
    search: {
      rename: 'status',
      type: 'select',
      options: [
        {
          label: $t('User.index.673867-1'),
          value: 1,
        },
        {
          label: $t('User.index.673867-2'),
          value: 0,
        },
      ],
    },
    scopedSlots: true,
  },
  {
    title: $t('User.index.673867-15'),
    dataIndex: 'telephone',
    key: 'telephone',
    width: 135,
    ellipsis: true,
    search: {
      type: 'string',
    },
    columnEmpty: $t('comm.table.empty')
  },
  {
    title: $t('User.index.673867-16'),
    dataIndex: 'email',
    key: 'email',
    ellipsis: true,
    search: {
      type: 'string',
    },
    columnEmpty: $t('comm.table.empty')
  },
  {
    title: $t('User.index.673867-17'),
    dataIndex: 'action',
    key: 'action',
    fixed: 'right',
    width: 100,
    scopedSlots: true,
  },
];

const visibleColumns = hideContactFields
  ? columns.filter(({ key }) => key !== 'telephone' && key !== 'email')
  : columns;

/* 职位列及筛选已屏蔽，保留原配置。
if (isNoCommunity) {
  columns.splice(4, 0, {
    title: i18n.global.t('Department.util.780026-9'),
    dataIndex: 'positions',
    key: 'positions',
    width: 150,
    search: {
      type: 'select',
      // componentProps: {
      //   placeholder: i18n.global.t('Department.util.780026-3'),
      // },
      options() {
        return queryPageNoPage({ paging: false, sorts: [{name: 'createTime', order: 'desc'}]}).then(resp => {
          if (resp.success) {
            return resp.result.map(item => {
              return {
                label: item.name,
                value: item.id
              }
            })
          }
          return []
        })
      }
    },
    scopedSlots: true,
  } as any)
}
*/
const queryParams = ref<{ terms?: ConditionQueryTerm[] }>({});

watch(() => route.query.username, (value) => {
  const username = typeof value === 'string' ? value.trim() : '';
  if (username) {
    queryParams.value = { terms: [{ column: 'username', termType: 'eq', value: username }] };
  }
}, { immediate: true });

const tableRef = ref<Record<string, any>>({}); // 表格实例
const table = {
  // 打开编辑弹窗
  openDialog: (type: modalType, row?: any) => {
    dialog.selectItem = {...(row || {})};
    dialog.type = type;
    dialog.visible = true;
  },
  changeStatus: ({id, status}: any) => {
    const params = {
      status: isEnabled(status) ? 0 : 1,
      id,
    };
    changeUserStatus_api(params).then((response: { success?: boolean; status?: number }) => {
      if (!(response?.success ?? response?.status === 200)) return
      onlyMessage($t('User.index.673867-18'));
      table.refresh();
    });
  },
  // 删除
  clickDel: (id: string) => {
    deleteUser_api(id).then((response: { success?: boolean; status?: number }) => {
      if (!(response?.success ?? response?.status === 200)) return
      onlyMessage($t('User.index.673867-18'));
      table.refresh();
    });
  },
  // 刷新列表
  refresh: () => {
    tableRef.value.reload();
  },
};

const dialog = reactive({
  selectItem: {},
  visible: false,
  type: '' as modalType,
});

const onUserSaved = () => {
  table.refresh();
  // 编辑期间可能从角色入口新建角色，刷新目录后列表才能补齐其应用名称。
  refreshRoleOptions();
};

type dictType = {
  id: string;
  name: string;
};
type modalType = '' | 'add' | 'edit' | 'reset';

const handleParams = ({filter}: ConditionFilterChangePayload) => {
  queryParams.value = {
    terms: transformConditionTerms(filter.terms, (term) => {
      if (['telephone', 'email'].includes(term.column || '')) {
        // 电话和邮箱属于用户详情，按后端关联查询结构提交。
        const {type, ...detailTerm} = term;
        return {
          type,
          column: 'id$user-detail',
          value: [detailTerm],
        };
      }

      if (term.column === 'type' && term.value === 'other') {
        // “其他”同时匹配显式 other、空值和 null，并限制在独立 OR 条件组内。
        const {type, ...baseTerm} = term;
        return {
          type,
          terms: [
            baseTerm,
            {
              ...baseTerm,
              type: 'or',
              termType: 'isnull',
              value: 1,
            },
            {
              ...baseTerm,
              type: 'or',
              termType: 'empty',
              value: 1,
            },
          ],
        };
      }

      if (term.column === 'roleList' /* || term.column === 'positions' */) {
        // 角色和职位通过关联列查询，排除条件由列名的 $not 后缀表达。
        const {termType, ...rest} = term;
        const relation = term.column === 'roleList' ? 'role' : 'position';
        const suffix = ['eq', 'in'].includes(termType || '') ? '' : '$not';
        return {
          ...rest,
          column: `id$in-dimension$${relation}${suffix}`,
        };
      }

      return term;
    }),
  };
};

const onImport = () => {
  importData.visible = true;
}

const onExport = async () => {
  const res = await exportUser_api()
  if(res) {
    const blob = new Blob([res], { type: 'xlsx' });
    const url = URL.createObjectURL(blob);
    downloadFileByUrl(url, $t('User.index.673867-23'), 'xlsx')
  }
}

//导入用户完成
const handleImportDone = () => {
  tableRef.value?.reload();
}

onMounted(() => {
  // 详情只带角色 ID/名称，加载目录后列表与筛选使用同一应用角色名称。
  refreshRoleOptions();
  getUserType_api().then((resp: { success: boolean; result?: dictType[] }) => {
    if (resp.success) {
      typeOptions.value = (resp.result || []).map((item: dictType) => ({
        label: item.name,
        value: item.id,
      }))
    }
  })
})

const [DefineEmptyCreate, EmptyCreateButton] = createReusableTemplate()
</script>

<style lang="less" scoped>
.user-page__toolbar {
  flex: none;
  padding: var(--space-4) var(--space-6) var(--space-3);
}

.user-page__alert {
  flex: none;
  margin: 0 var(--space-6) var(--space-3);
}

.user-page__results {
  flex: 1 1 0;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
  padding: 0 var(--space-6) var(--space-4);
}

.user-tag {
  max-width: 100%;
  color: var(--shell-status-info-text);
  background: var(--shell-status-info-bg);
  border-radius: var(--r-2);
  padding: 0.125rem 0.5rem;
  font-family: var(--font-mono);
  font-size: var(--fs-12);
  line-height: 1.4;
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  vertical-align: middle;
}

.user-tag__text {
  min-width: 0;
  flex: 1 1 auto;
}

.user-tag__copy {
  flex: none;
  display: inline-flex;
  align-items: center;
  line-height: 1;

  :deep(.ant-typography-copy) {
    margin-inline-start: 0;
  }
}
</style>
