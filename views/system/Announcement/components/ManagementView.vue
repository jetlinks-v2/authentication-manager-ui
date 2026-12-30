<template>
  <DefineEmptyCreate>
    <j-permission-button
      class="authentication-system-list-page__primary-action"
      has-permission="system/Announcement:add"
      type="primary"
      @click="$emit('create')"
    >
      <AIcon type="PlusOutlined" />
      {{ $t('Announcement.action.create') }}
    </j-permission-button>
  </DefineEmptyCreate>

  <FullPage v-bind="$attrs" :flex="true" class="announcement-list-page">
    <AnnouncementListFilters @change="applyFilters">
      <template #actions>
        <EmptyCreateButton />
        <a-tooltip :title="$t('ProjectApplication.list.refresh')">
          <a-button type="text" shape="circle" :aria-label="$t('ProjectApplication.list.refresh')" @click="reload">
            <template #icon><AIcon type="ReloadOutlined" /></template>
          </a-button>
        </a-tooltip>
      </template>
    </AnnouncementListFilters>
    <a-alert v-if="loadError" type="error" show-icon :message="$t('projectWorkbench.common.loadFailed')">
      <template #action><a-button size="small" @click="reload">{{ $t('AccountCenter.retry') }}</a-button></template>
    </a-alert>
    <div class="announcement-list-page__table-panel">
      <j-pro-table
        ref="tableRef"
        class="pro-table__no-padding announcement-list-page__table"
        :columns="columns"
        :request="loadAnnouncements"
        :params="queryParams"
        mode="TABLE"
        :default-params="{ sorts: [{ name: 'createTime', order: 'desc' }] }"
        :body-style="{ padding: 0, background: 'transparent' }"
        :scroll="{ x: 1182, y: 'calc(100% - 3.75rem)' }"
        @request-error="onRequestError"
      >
        <template #emptyText>
          <div>
            <CloudEmpty v-if="loadedSuccessfully && !loadError" :search="queryParams.terms" :search-name="$t('Announcement.inbox.title')">
              <EmptyCreateButton v-if="!queryParams.terms.length" />
            </CloudEmpty>
          </div>
        </template>

        <template #announcementTitle="record">
          <div class="announcement-title-cell">
            <j-ellipsis
              class="announcement-title-cell__title"
              :tooltip="{ placement: 'topLeft' }"
            >
              {{ record.title }}
            </j-ellipsis>
            <j-ellipsis
              :line-clamp="1"
              :tooltip="{ placement: 'topLeft' }"
              class="announcement-title-cell__summary"
            >
              {{ record.summary || $t('comm.table.empty') }}
            </j-ellipsis>
          </div>
        </template>
        <template #state="record">
          <StatusTag
            :bordered="false"
            :status="record?.state === 'published' ? 'success' : 'disabled'"
            :text="resolveStateLabel(record)"
          />
        </template>
        <template #type="record">
          {{ record.typeText || record.type || $t('comm.table.empty-2') }}
        </template>
        <template #popup="record">
          {{ $t(record.popup ? 'Announcement.value.yes' : 'Announcement.value.no') }}
        </template>
        <template #createTime="record">
          <span class="announcement-time">{{ record.createTime || $t('comm.table.empty-2') }}</span>
        </template>
        <template #deployTime="record">
          <span class="announcement-time">{{ record.deployTime || $t('comm.table.empty-2') }}</span>
        </template>
        <template #action="record">
          <!-- 后端只允许修改和删除未发布公告，行内动作按公告生命周期收口。 -->
          <TableActions>
            <TableActionsItem v-if="record.state === 'published'" common>
              <j-permission-button
                has-permission="system/Announcement:view"
                type="link"
                :tooltip="{ title: $t('Announcement.action.view') }"
                :aria-label="$t('Announcement.action.view')"
                @click="$emit('inspect', record)"
              >
                <template #icon><AIcon type="EyeOutlined" /></template>
              </j-permission-button>
            </TableActionsItem>
            <TableActionsItem v-if="record.state === 'unpublished'" common>
              <j-permission-button
                has-permission="system/Announcement:edit"
                type="link"
                :tooltip="{ title: $t('Announcement.action.edit') }"
                :aria-label="$t('Announcement.action.edit')"
                @click="$emit('edit', record)"
              >
                <template #icon><AIcon type="EditOutlined" /></template>
              </j-permission-button>
            </TableActionsItem>
            <TableActionsItem v-if="record.state === 'unpublished'" :close-on-click="false">
              <j-permission-button
                has-permission="system/Announcement:publish"
                type="text"
                :pop-confirm="{
                  title: $t('Announcement.confirm.publish'),
                  onConfirm: () => $emit('publish', record),
                }"
              >
                <template #icon><AIcon type="SendOutlined" /></template>
                {{ $t('Announcement.action.publish') }}
              </j-permission-button>
            </TableActionsItem>
            <TableActionsItem v-if="record.state === 'published'" :close-on-click="false">
              <j-permission-button
                has-permission="system/Announcement:withdraw"
                type="text"
                :pop-confirm="{
                  title: $t('Announcement.confirm.withdraw'),
                  onConfirm: () => $emit('withdraw', record),
                }"
              >
                <template #icon><AIcon type="RollbackOutlined" /></template>
                {{ $t('Announcement.action.withdraw') }}
              </j-permission-button>
            </TableActionsItem>
            <TableActionsItem v-if="record.state === 'unpublished'" separated :close-on-click="false">
              <j-permission-button
                has-permission="system/Announcement:delete"
                type="text"
                danger
                :pop-confirm="{
                  title: $t('Announcement.confirm.delete'),
                  onConfirm: () => $emit('remove', record),
                }"
              >
                <template #icon><AIcon type="DeleteOutlined" /></template>
                {{ $t('Announcement.action.delete') }}
              </j-permission-button>
            </TableActionsItem>
          </TableActions>
        </template>
      </j-pro-table>
    </div>
  </FullPage>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { createReusableTemplate } from '@vueuse/core'
import { useI18n } from 'vue-i18n'
import type { ConditionTerm } from '@jetlinks-web-core/components/ConditionFilter'
import { FullPage } from '@jetlinks-web-core/layout'
import { queryAnnouncements } from '../api'
import type { AnnouncementRecord, AnnouncementState } from '../types'
import { resolveAnnouncementStateLabel } from '../announcementI18n'
import AnnouncementListFilters from './AnnouncementListFilters.vue'

defineEmits<{
  (event: 'create'): void
  (event: 'edit', record: AnnouncementRecord): void
  (event: 'inspect', record: AnnouncementRecord): void
  (event: 'publish', record: AnnouncementRecord): void
  (event: 'withdraw', record: AnnouncementRecord): void
  (event: 'remove', record: AnnouncementRecord): void
}>()

const { t: $t, locale } = useI18n()
const tableRef = ref<{ reload: () => void }>()
type Filters = { terms: ConditionTerm[]; state: 'all' | AnnouncementState }
const filters = ref<Filters>({ terms: [], state: 'all' })
const loadedSuccessfully = ref(false)
const loadError = ref(false)
async function loadAnnouncements(params: Parameters<typeof queryAnnouncements>[0], { signal }: { signal: AbortSignal }) {
  loadError.value = false
  loadedSuccessfully.value = false
  const response = await queryAnnouncements(params)
  if (!signal.aborted) loadedSuccessfully.value = response.success
  return response
}

function onRequestError() {
  loadError.value = true
}

function reload() {
  tableRef.value?.reload()
}

// 每个关键字同时匹配标题或摘要，保留复合筛选的分组关系。
function expandKeyword(term: ConditionTerm): ConditionTerm {
  if (term.terms) return { type: term.type, terms: term.terms.map(expandKeyword) }
  const value = `%${String(term.value ?? '').trim().replace(/^%|%$/g, '')}%`
  return {
    type: term.type,
    terms: [
      { column: 'title', termType: 'like', value },
      { column: 'summary', termType: 'like', value, type: 'or' },
    ],
  }
}

const queryParams = computed(() => {
  const terms = filters.value.terms.map(expandKeyword)
  if (filters.value.state !== 'all') {
    terms.push({ column: 'state', termType: 'eq', value: filters.value.state })
  }
  return { terms }
})

const resolveStateLabel = (record?: AnnouncementRecord) =>
  record?.stateText || resolveAnnouncementStateLabel(record?.state) || ''

const columns = computed(() => [
  {
    title: $t('Announcement.column.title'),
    dataIndex: 'title',
    key: 'announcementTitle',
    fixed: 'left',
    width: 360,
    scopedSlots: true,
  },
  {
    title: $t('Announcement.column.type'),
    dataIndex: 'type',
    key: 'type',
    width: 130,
    scopedSlots: true,
  },
  {
    title: $t('Announcement.column.state'),
    dataIndex: 'state',
    key: 'state',
    width: 130,
    scopedSlots: true,
  },
  {
    title: $t('Announcement.column.popup'),
    dataIndex: 'popup',
    key: 'popup',
    width: 110,
    scopedSlots: true,
  },
  {
    title: $t('Announcement.column.createTime'),
    dataIndex: 'createTime',
    key: 'createTime',
    width: 170,
    scopedSlots: true,
  },
  {
    title: $t('Announcement.column.publishTime'),
    dataIndex: 'deployTime',
    key: 'deployTime',
    width: 170,
    scopedSlots: true,
  },
  {
    title: $t('Announcement.column.action'),
    key: 'action',
    fixed: 'right',
    align: 'right',
    className: 'announcement-action-column',
    width: 112,
    scopedSlots: true,
  },
])

function applyFilters(value: Filters) {
  filters.value = value
}
watch(locale, reload)
defineExpose({ reload })

const [DefineEmptyCreate, EmptyCreateButton] = createReusableTemplate()
</script>

<style scoped lang="less">
.announcement-list-page {
  gap: var(--space-4);
  overflow: hidden;
}

.announcement-list-page__table-panel {
  display: flex;
  flex: 1 1 0;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
}

.announcement-list-page__table {
  min-height: 0;
  flex: 1;
}

.announcement-title-cell {
  min-width: 0;
}

:deep(.announcement-title-cell__title) {
  width: fit-content;
  max-width: 100%;
  color: var(--text-color);
  font-size: var(--fs-14);
  font-weight: 500;
  line-height: var(--lh-snug);
}

:deep(.announcement-title-cell__summary) {
  margin-top: var(--space-1);
  color: var(--text-color-secondary);
  font-weight: 400;
}

.announcement-time {
  font-variant-numeric: tabular-nums;
}

:deep(.announcement-action-column) {
  text-align: right;
}
</style>
