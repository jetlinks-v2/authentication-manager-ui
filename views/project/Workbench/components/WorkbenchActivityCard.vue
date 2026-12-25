<template>
  <WorkbenchCard :header="headerConfig" class="wb2-activity-card" @hide="emit('hide')">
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

    <div v-else class="wb2-activity">
      <div class="wb2-activity__summary">
        <div class="wb2-activity__big">
          <b>{{ formatCount(section.data.total) }}</b>
          <small>{{ $t('projectWorkbench.activity.totalLabel') }}</small>
        </div>

        <dl class="wb2-activity__stats">
          <div class="wb2-activity__stat">
            <dt>{{ $t('projectWorkbench.activity.todayLabel') }}</dt>
            <dd>{{ formatCount(section.data.today) }}</dd>
          </div>
          <div v-if="peakDay" class="wb2-activity__stat">
            <dt>
              {{ $t('projectWorkbench.activity.peakLabel') }}
              <span class="wb2-activity__stat-date" :title="peakDay.dateKey">
                {{ peakDay.label || peakDay.dateKey }}
              </span>
            </dt>
            <dd>{{ formatCount(peakDay.count) }}</dd>
          </div>
        </dl>
      </div>

      <div
        class="wb2-activity__chart"
        role="img"
        :aria-label="$t('projectWorkbench.activity.chartAria')"
      >
        <Echarts :option="chartOption" />
      </div>
    </div>
  </WorkbenchCard>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import Echarts from '@jetlinks-web-core/components/Echarts'
import WorkbenchCard, { type WorkbenchCardHeaderConfig } from './WorkbenchCard.vue'
import WorkbenchStateView from './WorkbenchStateView.vue'
import type {
  WorkbenchActivityBucket,
  WorkbenchActivitySummary,
  WorkbenchAsyncSection,
} from '../types'

defineOptions({ name: 'WorkbenchActivityCard' })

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

const peakDay = computed<WorkbenchActivityBucket | null>(() => {
  let best: WorkbenchActivityBucket | null = null
  for (const item of props.section.data.days) {
    if (item.count > 0 && (!best || item.count >= best.count)) {
      best = item
    }
  }
  return best
})

const chartOption = computed(() => {
  const days = props.section.data.days
  const today = $t('projectWorkbench.activity.axisToday')
  const styles = typeof window === 'undefined' ? undefined : window.getComputedStyle(document.documentElement)
  const color = (name: string) => styles?.getPropertyValue(name).trim() || undefined
  const splitColor = color('--line-strong')
  const secondaryTextColor = color('--text-color-secondary')

  return {
    animationDuration: 300,
    grid: {
      top: 10,
      right: 18,
      bottom: 8,
      left: 4,
      containLabel: true,
    },
    tooltip: {
      trigger: 'axis',
      renderMode: 'richText',
      confine: true,
      backgroundColor: color('--shell-surface-solid'),
      borderColor: splitColor,
      borderWidth: 1,
      padding: [8, 12],
      textStyle: {
        color: color('--text-color'),
        fontSize: 12,
        lineHeight: 18,
      },
      axisPointer: {
        type: 'shadow',
        // 主题背景色不透明，高亮带必须绘制在柱体下方。
        z: 1,
        shadowStyle: {
          color: color('--shell-control-bg'),
        },
      },
      formatter: (params: unknown) => {
        const list = Array.isArray(params) ? params : [params]
        const first = list[0] as { dataIndex?: number } | undefined
        const idx = typeof first?.dataIndex === 'number' ? first.dataIndex : -1
        const bucket = days[idx]
        if (!bucket) return ''
        const dateText = bucket.dateKey || bucket.label
        const heading = idx === days.length - 1 ? `${dateText} · ${today}` : dateText
        const countText = $t('projectWorkbench.activity.tooltipCount', {
          count: formatCount(bucket.count),
        })
        return `${heading}\n${countText}`
      },
    },
    xAxis: {
      type: 'category',
      data: days.map(item => item.label || item.dateKey),
      axisLine: {
        show: true,
        lineStyle: { color: splitColor },
      },
      axisTick: { show: false },
      axisLabel: {
        color: secondaryTextColor,
        fontSize: 12,
        margin: 8,
        interval: 4,
        hideOverlap: true,
        showMinLabel: true,
        showMaxLabel: true,
      },
    },
    yAxis: {
      type: 'value',
      min: 0,
      minInterval: 1,
      splitNumber: 3,
      axisLine: { show: false },
      axisTick: { show: false },
      axisLabel: {
        color: secondaryTextColor,
        fontSize: 12,
        margin: 8,
        formatter: (value: number) => formatCount(value),
      },
      splitLine: {
        show: true,
        lineStyle: {
          color: splitColor,
          type: 'dashed',
          width: 1,
        },
      },
    },
    series: [
      {
        type: 'bar',
        z: 2,
        data: days.map(item => (item.count > 0 ? item.count : null)),
        barMaxWidth: 16,
        barCategoryGap: '34%',
        barMinHeight: 3,
        itemStyle: {
          color: color('--primary-color'),
          borderRadius: [4, 4, 0, 0],
        },
        emphasis: {
          itemStyle: {
            opacity: 0.85,
          },
        },
      },
    ],
  }
})
</script>
