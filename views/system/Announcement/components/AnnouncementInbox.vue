<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue'
import dayjs from 'dayjs'
import ResponsiveToolbar from '@jetlinks-web-core/components/ResponsiveToolbar'
import globalI18n from '@jetlinks-web-core/locales'
import { useUserStore } from '@jetlinks-web-core/store/user'
import { useRouterParams } from '@jetlinks-web-core/hooks'
import { onlyMessage } from '@jetlinks-web-core/utils'
import {
  changeAnnouncementReadState,
  markAllAnnouncementsRead,
  queryAnnouncementInbox,
  parseSystemBulletinDetail as parseDetail,
  SYSTEM_BULLETIN_PROVIDER,
} from '../api'
import NotificationDetail from './NotificationDetail.vue'
import { subscribeAnnouncementReadChanges } from '../localReadStore'
import { resolveBulletinTypeIcon } from '../bulletinTypeIcon'
import { resolveAnnouncementText } from '../announcementI18n'

defineOptions({ name: 'AnnouncementInbox' })

const columns = computed(() => [
  {
    title: globalI18n.global.t('Announcement.inbox.message'),
    dataIndex: 'title',
    key: 'announcementTitle',
    ellipsis: true,
    scopedSlots: true,
    width: '22%',
  },
  {
    title: globalI18n.global.t('Announcement.inbox.summary'),
    dataIndex: 'summary',
    key: 'announcementSummary',
    scopedSlots: true,
  },
  {
    title: globalI18n.global.t('Announcement.inbox.publishTime'),
    dataIndex: 'notifyTime',
    key: 'notifyTime',
    scopedSlots: true,
    width: '12rem',
  },
  {
    title: globalI18n.global.t('Announcement.inbox.state'),
    dataIndex: 'state',
    key: 'state',
    scopedSlots: true,
    width: '8.125rem',
  },
  {
    title: globalI18n.global.t('Announcement.inbox.action'),
    dataIndex: 'action',
    key: 'action',
    scopedSlots: true,
    fixed: 'right',
    width: '7rem',
  },
])
const loadedSuccessfully = ref(false)
const loadError = ref(false)

async function loadInbox(params: Parameters<typeof queryAnnouncementInbox>[0], { signal }: { signal: AbortSignal }) {
  loadError.value = false
  loadedSuccessfully.value = false
  const response = await queryAnnouncementInbox(params)
  if (!signal.aborted) loadedSuccessfully.value = response.success
  return response
}

const tableRef = ref()
const detailVisible = ref(false)
const detailRecord = ref<Record<string, any>>({})
const user = useUserStore()
const routerParams = useRouterParams()

/** 公告标题优先使用发布快照，旧通知缺少快照时再回退通用通知字段。 */
const getNotificationTitle = (record: Record<string, any>) => {
  const detail = parseDetail(record)
  return resolveAnnouncementText(detail, 'title')
    || String(record.title || record.topicName || record.message || '').trim()
}

/** 公告摘要只显示独立内容，避免旧数据把标题重复渲染为摘要。 */
const getNotificationSummary = (record: Record<string, any>) => {
  const detail = parseDetail(record)
  const title = getNotificationTitle(record)
  const summary = resolveAnnouncementText(detail, 'summary')
    || String(record.summary || record.message || '').trim()
  return summary && summary !== title ? summary : ''
}

const incomingNotification = computed(() => {
  const message = user.messageInfo?.topicProvider === SYSTEM_BULLETIN_PROVIDER
    ? user.messageInfo
    : routerParams.params.value?.row
  return message?.topicProvider === SYSTEM_BULLETIN_PROVIDER ? message : undefined
})

const reload = () => tableRef.value?.reload?.()
onUnmounted(subscribeAnnouncementReadChanges(reload))

const markRead = async (record: Record<string, any>) => {
  const response = await changeAnnouncementReadState('_read', [record.id])
  if (response.status === 200) {
    onlyMessage(globalI18n.global.t('Permission.index.473829-18'))
    reload()
    user.updateAlarm()
  }
}

const readPage = async () => {
  const ids = (tableRef.value?.dataSource || [])
    .filter((item: any) => item.state?.value === 'unread')
    .map((item: any) => item.id)
  if (!ids.length) return

  const response = await changeAnnouncementReadState('_read', ids)
  if (response.status === 200) {
    onlyMessage(globalI18n.global.t('Permission.index.473829-18'))
    reload()
    user.updateAlarm()
  }
}

const readAll = async () => {
  const response = await markAllAnnouncementsRead()
  if (response.status === 200) {
    onlyMessage(globalI18n.global.t('Permission.index.473829-18'))
    reload()
    user.updateAlarm()
  }
}

const view = async (record: Record<string, any>) => {
  detailRecord.value = record
  detailVisible.value = true
  if (record.state?.value === 'unread') {
    await changeAnnouncementReadState('_read', [record.id])
    reload()
    user.updateAlarm()
  }
}

watch(() => incomingNotification.value?.id, () => {
  if (incomingNotification.value) view(incomingNotification.value)
}, { immediate: true })
watch(globalI18n.global.locale, reload)

onUnmounted(() => {
  if (user.messageInfo?.topicProvider === SYSTEM_BULLETIN_PROVIDER) {
    user.messageInfo = {}
  }
  if (routerParams.params.value?.row?.topicProvider === SYSTEM_BULLETIN_PROVIDER) {
    routerParams.clear?.()
  }
})
</script>

<template>
  <div class="announcement-inbox">
    <ResponsiveToolbar>
      <template #actions>
        <a-button @click="readPage">
          {{ $t('Announcement.inbox.readPage') }}
        </a-button>
        <a-button @click="readAll">
          {{ $t('Announcement.inbox.readAll') }}
        </a-button>
      </template>
    </ResponsiveToolbar>

    <a-alert v-if="loadError" type="error" show-icon :message="$t('projectWorkbench.common.loadFailed')">
      <template #action><a-button size="small" @click="reload">{{ $t('AccountCenter.retry') }}</a-button></template>
    </a-alert>
    <j-pro-table
      ref="tableRef"
      :columns="columns"
      :request="loadInbox"
      :scroll="{ x: 840 }"
      @request-error="loadError = true"
      :default-params="{ sorts: [{ name: 'notifyTime', order: 'desc' }] }"
      :body-style="{ padding: 0, background: 'transparent' }"
      mode="TABLE"
      style="flex: 1; min-height: 0"
    >
      <template #emptyText>
        <div><CloudEmpty v-if="loadedSuccessfully && !loadError" :search-name="$t('Announcement.inbox.title')" /></div>
      </template>
      <template #announcementTitle="record">
        <div class="announcement-title-cell">
          <AIcon :type="resolveBulletinTypeIcon(parseDetail(record)?.type)" />
          <j-ellipsis>{{ getNotificationTitle(record) || $t('comm.table.empty') }}</j-ellipsis>
        </div>
      </template>
      <template #announcementSummary="record">
        <j-ellipsis
          :line-clamp="1"
          :tooltip="{ placement: 'topLeft' }"
          class="announcement-summary-cell"
        >
          {{ getNotificationSummary(record) || $t('comm.table.empty') }}
        </j-ellipsis>
      </template>
      <template #notifyTime="record">
        <time class="announcement-time">{{ record.notifyTime != null ? dayjs(record.notifyTime).format('YYYY-MM-DD HH:mm:ss') : $t('comm.table.empty-2') }}</time>
      </template>
      <template #state="record">
        <StatusTag
          :bordered="false"
          :status="record.state?.value === 'unread' ? 'processing' : 'default'"
          :text="record.state?.text"
        />
      </template>
      <template #action="record">
        <TableActions>
          <TableActionsItem common>
            <a-button type="link" :aria-label="$t('Announcement.inbox.view')" :title="$t('Announcement.inbox.view')" @click="view(record)">
              <template #icon><AIcon type="EyeOutlined" /></template>
            </a-button>
          </TableActionsItem>
          <TableActionsItem v-if="record.state?.value === 'unread'">
            <a-button type="text" @click="markRead(record)">
              <template #icon><AIcon type="CheckCircleOutlined" /></template>
              {{ $t('Announcement.inbox.markRead') }}
            </a-button>
          </TableActionsItem>
        </TableActions>
      </template>
    </j-pro-table>

    <a-modal
      v-model:open="detailVisible"
      :title="getNotificationTitle(detailRecord) || $t('Announcement.inbox.detailTitle')"
      width="min(820px, calc(100vw - 48px))"
      :footer="null"
      destroy-on-close
    >
      <NotificationDetail v-if="detailVisible" :data="detailRecord" />
    </a-modal>
  </div>
</template>

<style scoped lang="less">
.announcement-inbox {
  display: flex;
  height: 100%;
  min-height: 0;
  flex-direction: column;
  gap: var(--space-4);
}

.announcement-summary-cell {
  width: 100%;
  min-width: 0;
  white-space: normal;
  color: var(--text-color-secondary);
}
.announcement-time {
  font-variant-numeric: tabular-nums;
}

.announcement-title-cell {
  font-size: var(--fs-14);
  font-weight: 500;
  display: flex;
  align-items: center;
  gap: var(--space-2);

  :deep(.anticon) {
    flex: none;
    color: var(--text-color-secondary);
    font-size: var(--fs-14);
  }
}
</style>
