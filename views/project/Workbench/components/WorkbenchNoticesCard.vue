<template>
  <WorkbenchCard :header="headerConfig" @title-click="emit('open-center')">
    <template #extra>
      <button
        v-if="activeTabCount > 0"
        type="button"
        class="wb2-link-btn"
        :disabled="markingAll"
        @click="emit('mark-all-read')"
      >
        {{ $t('projectWorkbench.notices.markAllRead') }}
      </button>
    </template>

    <WorkbenchStateView
      v-if="section.loading"
      :config="{ mode: 'loading', skeletonRows: 3 }"
    />

    <WorkbenchStateView
      v-else-if="section.error"
      :config="{
        mode: 'error',
        title: $t('projectWorkbench.common.loadFailedTitle'),
        description: section.error,
        actionLabel: $t('projectWorkbench.common.retry'),
      }"
      @retry="emit('retry')"
    />

    <template v-else>
      <div
        v-if="section.data.tabs.length > 1"
        class="wb2-tabs wb2-tabs--sm"
        role="tablist"
        :aria-label="$t('projectWorkbench.notices.tabsAria')"
      >
        <button
          v-for="tab in section.data.tabs"
          :key="tab.key"
          type="button"
          role="tab"
          :aria-selected="activeTab === tab.key"
          @click="emit('change-tab', tab.key)"
        >
          <span>{{ tabLabel(tab.key) }}</span>
          <em v-if="tab.count > 0">{{ formatCapped(tab.count, tab.overflow) }}</em>
        </button>
      </div>

      <WorkbenchStateView
        v-if="!currentItems.length"
        :config="{
          mode: 'ok',
          title: $t('projectWorkbench.notices.emptyTitle'),
        }"
      />

      <div v-else class="wb2-list">
        <WorkbenchListRow
          v-for="item in currentItems"
          :key="item.id"
          :row="toRowModel(item)"
          @click="emit('open-item', item)"
        />
      </div>
    </template>
  </WorkbenchCard>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import WorkbenchCard, { type WorkbenchCardHeaderConfig } from './WorkbenchCard.vue'
import WorkbenchListRow, { type WorkbenchListRowModel } from './WorkbenchListRow.vue'
import WorkbenchStateView from './WorkbenchStateView.vue'
import { formatShortMonthDayTime } from '../services/workbenchHelpers'
import type {
  WorkbenchAsyncSection,
  WorkbenchNoticeItem,
  WorkbenchNoticeSummary,
  WorkbenchNoticeTabKey,
} from '../types'

defineOptions({ name: 'WorkbenchNoticesCard' })

const props = defineProps<{
  section: WorkbenchAsyncSection<WorkbenchNoticeSummary>
  activeTab: WorkbenchNoticeTabKey
  markingAll: boolean
}>()

const emit = defineEmits<{
  'open-center': []
  'open-item': [item: WorkbenchNoticeItem]
  'change-tab': [tab: WorkbenchNoticeTabKey]
  'mark-all-read': []
  retry: []
}>()

const { t: $t } = useI18n()

const formatCapped = (count: number, overflow: boolean): string => (
  overflow ? `${count}+` : String(count)
)

const currentTabSummary = computed(() => (
  props.section.data.tabs.find(tab => tab.key === props.activeTab) || props.section.data.tabs[0]
))

const activeTabCount = computed(() => currentTabSummary.value?.count ?? 0)
const currentItems = computed(() => currentTabSummary.value?.items ?? [])

const headerConfig = computed<WorkbenchCardHeaderConfig>(() => {
  const total = props.section.data.unreadTotal
  return {
    icon: 'BellOutlined',
    title: $t('projectWorkbench.notices.title'),
    count: total > 0 ? formatCapped(total, props.section.data.overflow) : undefined,
    clickable: true,
  }
})

const tabLabel = (key: WorkbenchNoticeTabKey): string => (
  key === 'alarm'
    ? $t('projectWorkbench.notices.tabs.alarm')
    : $t('projectWorkbench.notices.tabs.general')
)

const toRowModel = (item: WorkbenchNoticeItem): WorkbenchListRowModel => {
  const timeText = formatShortMonthDayTime(item.notifyTime)
  return {
    icon: item.isAlarm ? 'AlertOutlined' : 'BellOutlined',
    tone: item.isAlarm ? 'warn' : 'default',
    title: item.title,
    subtitle: [item.category, timeText].filter(Boolean).join(' · '),
  }
}
</script>
