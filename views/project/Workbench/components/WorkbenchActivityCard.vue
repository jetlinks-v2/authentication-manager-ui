<template>
  <WorkbenchCard :header="headerConfig" @hide="emit('hide')">
    <template #extra>
      <span class="wb2-subtle-meta">{{ $t('projectWorkbench.activity.range30d') }}</span>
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
      v-else-if="section.data.total <= 0"
      :config="{
        mode: 'empty',
        icon: 'LineChartOutlined',
        title: $t('projectWorkbench.activity.emptyTitle'),
        description: $t('projectWorkbench.activity.emptyDesc'),
      }"
    />

    <template v-else>
      <div class="wb2-activity__big">
        <b>{{ formatCount(section.data.total) }}</b>
        <small>
          {{ $t('projectWorkbench.activity.alarmSummary', { today: formatCount(section.data.today) }) }}
        </small>
      </div>

      <svg
        class="wb2-bars"
        width="100%"
        :height="CHART_HEIGHT + 22"
        :viewBox="`0 0 ${CHART_WIDTH} ${CHART_HEIGHT + 22}`"
        preserveAspectRatio="none"
        role="img"
        :aria-label="$t('projectWorkbench.activity.chartAria')"
      >
        <line x1="0" :y1="CHART_HEIGHT" :x2="CHART_WIDTH" :y2="CHART_HEIGHT" stroke="#eff0f1" />
        <g v-for="bar in bars" :key="bar.dateKey">
          <title>{{ bar.tooltip }}</title>
          <rect
            :x="bar.x"
            :y="bar.y"
            :width="bar.w"
            :height="bar.h"
            rx="3"
            :fill="bar.count > 0 ? '#4096ff' : '#eff0f1'"
          />
        </g>
        <text x="0" :y="CHART_HEIGHT + 16" font-size="11" fill="#8f959e">
          {{ $t('projectWorkbench.activity.axisStart') }}
        </text>
        <text :x="CHART_WIDTH" :y="CHART_HEIGHT + 16" font-size="11" fill="#8f959e" text-anchor="end">
          {{ $t('projectWorkbench.activity.axisToday') }}
        </text>
      </svg>
    </template>
  </WorkbenchCard>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import WorkbenchCard, { type WorkbenchCardHeaderConfig } from './WorkbenchCard.vue'
import WorkbenchStateView from './WorkbenchStateView.vue'
import type {
  WorkbenchActivitySummary,
  WorkbenchAsyncSection,
} from '../types'

defineOptions({ name: 'WorkbenchActivityCard' })

const CHART_WIDTH = 860
const CHART_HEIGHT = 120
const BAR_GAP = 6

const props = defineProps<{
  section: WorkbenchAsyncSection<WorkbenchActivitySummary>
}>()

const emit = defineEmits<{
  hide: []
  retry: []
}>()

const { t: $t } = useI18n()

const headerConfig = computed<WorkbenchCardHeaderConfig>(() => ({
  icon: 'LineChartOutlined',
  title: $t('projectWorkbench.activity.title'),
  hideable: true,
  hideLabel: $t('projectWorkbench.common.hideBlock', { name: $t('projectWorkbench.blocks.activity') }),
}))

const formatCount = (value: number): string => Math.round(value).toLocaleString('en-US')

const bars = computed(() => {
  const list = props.section.data.days
  const max = Math.max(1, ...list.map(item => item.count))
  const count = Math.max(1, list.length)
  const barWidth = (CHART_WIDTH - (count - 1) * BAR_GAP) / count

  return list.map((item, index) => {
    const height = item.count > 0
      ? Math.max(4, Math.round((item.count / max) * (CHART_HEIGHT - 6)))
      : 1
    return {
      dateKey: item.dateKey,
      count: item.count,
      x: (index * (barWidth + BAR_GAP)).toFixed(1),
      y: CHART_HEIGHT - height,
      w: barWidth.toFixed(1),
      h: height,
      tooltip: `${item.label}: ${item.count}`,
    }
  })
})
</script>
