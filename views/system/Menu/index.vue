<template>

  <DefineEmptyCreate>
    <j-permission-button
      class="authentication-system-list-page__primary-action"
      type="primary"
      :hasPermission="`${permission}:add`"
      @click="toDetails({})"
    >
      <AIcon type="PlusOutlined" />{{ $t('Menu.index.599742-0') }}
    </j-permission-button>
  </DefineEmptyCreate>
  <FullPage flex transparentBackground class="menu-list">
    <ResponsiveToolbar>
      <template #search>
        <ConditionFilter :columns="columns" @change="handleSearch" />
      </template>
      <template #actions>
        <EmptyCreateButton />
        <j-permission-button
          has-permission="system/Menu:update"
          :disabled="!isSuperAdmin"
          @click="menuStore.jumpPage('system/Menu/Setting')"
        >
          {{ $t('Menu.index.599742-17') }}
        </j-permission-button>
      </template>
    </ResponsiveToolbar>
    <a-alert v-if="failed" type="error" show-icon :message="$t('MenuSetting.loadFailed')">
      <template #action><a-button size="small" @click="reload">{{ $t('AccountCenter.retry') }}</a-button></template>
    </a-alert>
    <!-- 仅按一级菜单分页，子菜单交给表格原生展开。 -->
    <j-pro-table
      v-model:expandedRowKeys="expandedRowKeys"
      class="menu-list__table"
      :columns="columns"
      :data-source="rows"
      :loading="loading"
      :body-style="{ padding: 0, background: 'transparent' }"
      :scroll="{ x: 1160 }"
      mode="TABLE"
      no-pagination
    >
      <template #emptyText>
        <div>
          <CloudEmpty v-if="!loading && !failed" :search="queryParams.terms" :search-name="$t('ProjectApplication.role.menu')">
            <EmptyCreateButton v-if="!queryParams.terms.length" />
          </CloudEmpty>
        </div>
      </template>
      <template #createTime="row">
        <span class="menu-number" v-time-format="'YYYY-MM-DD HH:mm:ss'">{{ row.createTime }}</span>
      </template>
      <template #sortIndex="row">
        <span class="menu-number">{{ row.sortIndex ?? $t('comm.table.empty') }}</span>
      </template>
      <template #name="row">{{ row.i18nName || row.name }}</template>
      <template #action="row">
        <TableActions>
          <TableActionsItem common>
            <j-permission-button
              type="link"
              :has-permission="`${permission}:update`"
              :tooltip="{ title: $t('Menu.index.599742-1') }"
              @click="toDetails(row)"
            >
              <AIcon type="EditOutlined" />
            </j-permission-button>
          </TableActionsItem>
          <TableActionsItem>
            <j-permission-button
              type="text"
              :has-permission="`${permission}:add`"
              :tooltip="{ title: row.level >= 3 ? $t('Setting.index.113436-9') : $t('Menu.index.599742-2') }"
              :disabled="row.level >= 3"
              @click="addChildren(row)"
            >
              <template #icon><AIcon type="PlusCircleOutlined" /></template>
              {{ $t('Menu.index.599742-2') }}
            </j-permission-button>
          </TableActionsItem>
          <TableActionsItem separated :close-on-click="false">
            <j-permission-button
              type="text"
              :has-permission="`${permission}:delete`"
              danger
              :pop-confirm="{ title: $t('Menu.index.599742-4'), onConfirm: () => clickDel(row) }"
            >
              <template #icon><AIcon type="DeleteOutlined" /></template>
              {{ $t('Menu.index.599742-3') }}
            </j-permission-button>
          </TableActionsItem>
        </TableActions>
      </template>
    </j-pro-table>
    <CorePagination v-if="total" :current="current" :page-size="pageSize" :total="total" @change="changePage" />
  </FullPage>
</template>

<script setup lang="ts">
import { createReusableTemplate } from '@vueuse/core'

import { delMenu } from '@authentication-manager-ui/api/system/menu'
import { useMenuStore } from '@jetlinks-web-core/store/menu'
import { onlyMessage } from '@jetlinks-web-core/utils'
import ResponsiveToolbar from '@jetlinks-web-core/components/ResponsiveToolbar'
import { FullPage } from '@jetlinks-web-core/layout'
import CorePagination from '@jetlinks-web-core/components/CorePagination'
import { useMenuRootPage } from './useMenuRootPage'
import { useI18n } from 'vue-i18n';
import { useUserStore } from '@jetlinks-web-core/store/user';
import { storeToRefs } from 'pinia'
import type {ConditionFilterChangePayload} from '@jetlinks-web-core/components/ConditionFilter'

defineOptions({ name: 'Menu' })

const { t: $t } = useI18n();
const permission = 'system/Menu'

const menuStore = useMenuStore()

const { isSuperAdmin } = storeToRefs(useUserStore());

const columns = computed(() => [
  {
    title: $t('Menu.index.599742-5'),
    dataIndex: 'code',
    key: 'code',
    ellipsis: true,
    fixed: 'left',
    search: {
      type: 'string',
      componentProps: {
        placeholder: $t('Menu.index.599742-6'),
      },
    },
    width: 300,
  },
  {
    title: $t('Menu.index.599742-7'),
    dataIndex: 'name',
    key: 'name',
    scopedSlots: true,
    ellipsis: true,
    search: {
      type: 'string',
      componentProps: {
        placeholder: $t('Menu.index.599742-8'),
      },
    },
  },
  {
    title: $t('Menu.index.599742-9'),
    dataIndex: 'url',
    key: 'url',
    ellipsis: true,
    search: {
      type: 'string',
      componentProps: {
        placeholder: $t('Menu.index.599742-10'),
      },
    },
  },
  {
    title: $t('Menu.index.599742-11'),
    dataIndex: 'sortIndex',
    key: 'sortIndex',
    scopedSlots: true,
    ellipsis: true,
    search: {
      type: 'number',
      componentProps: {
        placeholder: $t('Menu.index.599742-12'),
      },
    },
    width: 80,
  },
  {
    title: $t('Menu.index.599742-13'),
    dataIndex: 'describe',
    key: 'describe',
    ellipsis: true,
    columnEmpty: $t('comm.table.empty')
  },
  {
    title: $t('Menu.index.599742-14'),
    dataIndex: 'createTime',
    key: 'createTime',
    search: {
      type: 'date',
    },
    width: 200,
    scopedSlots: true,

  },
  {
    title: $t('Menu.index.599742-15'),
    dataIndex: 'action',
    key: 'action',
    fixed: 'right',
    scopedSlots: true,
    width: 140,
  },
])
const queryParams = ref<ConditionFilterChangePayload['filter']>({ terms: [] })
const { rows, total, current, pageSize, changePage, nextSortIndex, loading, failed, reload } = useMenuRootPage(queryParams)
const expandedRowKeys = ref<string[]>([])
const handleSearch = ({filter}: ConditionFilterChangePayload) => {
  queryParams.value = filter
  if (!filter.terms.length) {
    expandedRowKeys.value = []
  }
}

const addChildren = (row: any) => {
  const sortIndex = Math.max(0, ...(row.children ?? []).map((child: { sortIndex?: number }) =>
    child.sortIndex === 9999 ? 0 : child.sortIndex ?? 0))
  menuStore.jumpPage('system/Menu/Detail', {
    params: {
      id: ':id',
    },
    query: {
      pid: row.id,
      basePath: row.url || '',
      sortIndex: sortIndex + 1,
    },
  })
}
// 跳转至详情页
const toDetails = (row: any) => {
  menuStore.jumpPage('system/Menu/Detail', {
    params: {
      id: row.id || ':id',
    },
    query: {
      pid: row.parentId,
      basePath: row.url || '',
      sortIndex: nextSortIndex.value,
    },
  })
}
// 删除
const clickDel = (row: any) => {
  delMenu(row.id).then((resp: any) => {
    if (resp.status === 200) {
      void reload()
      onlyMessage($t('Menu.index.599742-16'))
    }
  })
}

const [DefineEmptyCreate, EmptyCreateButton] = createReusableTemplate()
</script>

<style scoped lang="less">
.menu-list {
  gap: var(--space-4);

  &__table {
    flex: 1 1 0;
    min-height: 0;
    min-width: 0;
    overflow: hidden;
  }
}

.menu-number {
  font-variant-numeric: tabular-nums;
}
</style>
