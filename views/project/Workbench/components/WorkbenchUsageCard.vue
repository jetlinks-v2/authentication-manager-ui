<template>
  <WorkbenchCard :header="headerConfig" @title-click="emit('open-usage')">
    <template #extra>
      <button type="button" class="wb2-link-btn" @click="emit('open-usage')">
        {{ $t('projectWorkbench.usage.manageAction') }}
      </button>
    </template>

    <WorkbenchStateView
      v-if="section.loading"
      :config="{ mode: 'loading', skeletonRows: 4 }"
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

    <WorkbenchStateView
      v-else-if="!section.data.items.length"
      :config="{
        mode: 'empty',
        icon: 'DashboardOutlined',
        title: $t('projectWorkbench.usage.emptyTitle'),
      }"
    />

    <div v-else class="wb2-usage">
      <div v-for="item in section.data.items" :key="item.id" class="wb2-usage__row">
        <div class="wb2-usage__line">
          <span>{{ item.label }}</span>
          <b>{{ formatMetricValue(item) }}</b>
        </div>
        <span v-if="!item.unlimited" class="wb2-usage__bar">
          <i :style="{ width: `${item.percent}%`, background: barColor(item.status) }" />
        </span>
      </div>
    </div>
  </WorkbenchCard>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import WorkbenchCard, { type WorkbenchCardHeaderConfig } from './WorkbenchCard.vue'
import WorkbenchStateView from './WorkbenchStateView.vue'
import type {
  WorkbenchAsyncSection,
  WorkbenchQuotaItem,
  WorkbenchUsageSummary,
} from '../types'

defineOptions({ name: 'WorkbenchUsageCard' })

defineProps<{
  section: WorkbenchAsyncSection<WorkbenchUsageSummary>
}>()

const emit = defineEmits<{
  'open-usage': []
  retry: []
}>()

const { t: $t } = useI18n()

const headerConfig = computed<WorkbenchCardHeaderConfig>(() => ({
  icon: 'DashboardOutlined',
  title: $t('projectWorkbench.usage.title'),
  clickable: true,
}))

const formatNumber = (value: number): string => (
  value % 1 ? String(Math.round(value * 10) / 10) : Math.round(value).toLocaleString('en-US')
)

const formatMetricValue = (item: WorkbenchQuotaItem): string => {
  const unitSuffix = item.unit ? ` ${item.unit}` : ''
  if (item.unlimited) {
    return `${formatNumber(item.usage)}${unitSuffix} · ${$t('projectWorkbench.usage.unlimited')}`
  }
  const limitText = item.limit !== null ? formatNumber(item.limit) : '—'
  return `${formatNumber(item.usage)} / ${limitText}${unitSuffix}`
}

const barColor = (status: WorkbenchQuotaItem['status']): string => (
  status === 'out'
    ? 'var(--jet-theme-error, #cf1322)'
    : status === 'near'
      ? 'var(--jet-theme-warning, #d48806)'
      : 'var(--jet-theme-primary, #1677ff)'
)
</script>
