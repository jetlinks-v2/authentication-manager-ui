<template>
  <a-card class="resource-panel resource-message-panel" size="small">
    <template #title>{{ t('resourcePage.messageTitle') }}<DocumentHelp code="resources/Dashboard" help-key="dashboard.deviceMessages" /></template>
    <template #extra>
      <div class="resource-message-actions">
        <a-segmented v-model:value="range" :options="ranges" class="ranking-switch" />
        <a-button v-if="target" type="link" size="small" class="action-link" @click="openDevices">
          {{ t('resourceDashboard.IotDevices') }}<RightOutlined class="action-arrow" />
        </a-button>
      </div>
    </template>
    <div v-if="query.loading && !query.data" class="resource-panel-state"><a-spin /></div>
    <ResourceEmpty v-else-if="query.error" class="resource-panel-state" :title="t('resourceDashboard.loadError')">
      <a-button size="small" @click="query.refresh">{{ t('resourceDashboard.retry') }}</a-button>
    </ResourceEmpty>
    <template v-else>
      <div class="resource-trend-total">
        <span class="resource-trend-legend"><i /><span class="resource-trend-range">{{ t(`resourceDashboard.range.${range}`) }}</span><strong>{{ total }}</strong><span>{{ t('resourcePage.messagesUnit') }}</span></span>
        <span class="resource-meta">{{ t(hourly ? 'resourcePage.hourly' : 'resourcePage.daily') }}</span>
      </div>
      <div class="resource-chart"><Echarts :option="option" :library="[BarChart, GridComponent, TooltipComponent]" /></div>
    </template>
  </a-card>
</template>
<script setup lang="ts">
import { toRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { RightOutlined } from '@ant-design/icons-vue'
import { BarChart } from 'echarts/charts'
import { GridComponent, TooltipComponent } from 'echarts/components'
import Echarts from '@jetlinks-web-core/components/Echarts'
import DocumentHelp from '@jetlinks-web-core/components/DocumentHelp'
import ResourceEmpty from '../../../../visDashboard/ResourceCenter/components/ResourceEmpty.vue'
import { useResourceMessage } from '../useResourceMessage'
import type { TimeRange } from '../../../../visDashboard/ResourceCenter/shared'
const props = defineProps<{ scope: string; initialRange?: TimeRange }>()
const { t } = useI18n()
const { query, range, ranges, total, hourly, option, target, openDevices } = useResourceMessage(toRef(props, 'scope'), props.initialRange)
</script>
<style scoped src="../../../../visDashboard/ResourceCenter/components/resourceRanking.css" />
<style scoped lang="less">
.resource-message-panel {
  container: resource-message / inline-size;
}

.resource-message-panel :deep(.ant-card-head-wrapper) {
  flex-wrap: wrap;
  gap: var(--space-2) var(--space-4);
}

.resource-message-panel :deep(.ant-card-extra) {
  max-width: 100%;
  margin-inline-start: auto;
}

.resource-message-actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: var(--space-3);
  min-width: 0;
}

.resource-message-actions :deep(.ant-segmented) {
  min-width: 0;
  max-width: 100%;
  overflow-x: auto;
}

.resource-message-actions :deep(.ant-btn) {
  flex-shrink: 0;
}

.resource-trend-total {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--space-2) var(--space-4);
  color: var(--shell-ink-2);
  font-size: var(--fs-12);
}

.resource-trend-legend {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.resource-trend-total i {
  display: inline-block;
  flex: none;
  width: 10px;
  height: 6px;
  border-radius: 3px;
  background: var(--shell-status-info-ink);
}

.resource-trend-range,
.resource-trend-legend > span {
  color: var(--shell-ink-muted);
}

.resource-trend-total strong {
  color: var(--shell-ink-1);
  font-weight: 600;
  font-size: var(--fs-13);
  font-variant-numeric: tabular-nums;
}

.resource-meta {
  margin-inline-start: auto;
  color: var(--shell-ink-muted);
  font-size: var(--fs-12);
  white-space: nowrap;
}

/* 画布缩放或卡头换行后，图表以正文剩余高度重绘，避免固定最小高度裁切底部。 */
.resource-chart {
  flex: 1;
  min-height: 0;
  overflow: hidden;
}

@container resource-message (max-width: 620px) {
  .resource-message-panel :deep(.ant-card-extra) {
    flex-basis: 100%;
  }

  .resource-message-actions {
    justify-content: space-between;
    gap: var(--space-3);
  }
}
</style>
