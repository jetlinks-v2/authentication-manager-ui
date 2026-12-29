<template>
  <a-card
    size="small"
    class="resource-summary-card" :class="{ interactive: card.interactive }"
    :role="card.interactive ? 'link' : undefined" :tabindex="card.interactive ? 0 : undefined"
    :aria-label="card.label" :aria-busy="loading"
    @click="$emit('open', card)" @keydown.enter.self.prevent="$emit('open', card)" @keydown.space.self.prevent="$emit('open', card)"
  >
    <div class="summary-main">
      <div class="summary-identity">
        <div class="summary-title">{{ card.label }}</div>
        <a-skeleton v-if="loading && card.value === undefined" active :title="false" :paragraph="{ rows: 1, width: '70%' }" />
        <div v-else class="summary-value" :class="{ zero: card.value === 0 }" :title="`${card.valueText} ${card.unit}`">
          <strong>{{ card.valueText }}</strong><span>{{ card.unit }}</span>
        </div>
      </div>
      <span class="summary-icon"><AIcon :type="card.icon" /></span>
    </div>
    <div class="summary-footer">
      <div v-if="card.statuses.length" class="summary-statuses" :class="{ 'summary-statuses--assets': card.id === 'visualization' }">
        <span v-for="status in card.statuses" :key="status.key" class="summary-status" :title="`${status.label} ${status.valueText}`">
          <i v-if="card.id !== 'visualization' && card.id !== 'message' && card.id !== 'aiEvents'" class="status-dot" :class="status.tone" />
          <span class="status-label">{{ status.label }}</span>
          <strong :class="{ 'is-zero': status.value === 0 }">{{ loading && status.value === undefined ? '…' : status.valueText }}</strong>
        </span>
      </div>
    </div>
    <div v-if="!loading && card.hasError" class="summary-error" @click.stop @keydown.stop>
      <a-tooltip :title="card.errorText">
        <a-button type="link" size="small" @click="$emit('retry')">{{ t('resourceDashboard.retry') }}</a-button>
      </a-tooltip>
    </div>
  </a-card>
</template>

<script setup lang="ts">
import type { ResourceSummaryCard } from '../resourceSummary.types'
import type { useResourceSummary } from '../useResourceSummary'
import { useI18n } from 'vue-i18n'

type SummaryView = ReturnType<typeof useResourceSummary>['cards']['value'][number]
// 单张资源卡只渲染共享查询结果；所有卡片共用页面内的一次统计订阅。
defineProps<{ card: SummaryView; loading: boolean; error: boolean }>()
defineEmits<{ open: [card: ResourceSummaryCard]; retry: [] }>()
const { t } = useI18n()
</script>

<style scoped lang="less">
/* 使用资源页专属类名，避免其他业务页的全局 summary-card flex 样式收缩正文。 */
.resource-summary-card {
  container-type: inline-size;
  width: 100%;
  height: 100%;
  overflow: hidden;
  min-width: 0;
  background-color: var(--shell-surface-solid);
  border: 1px solid var(--shell-border);
  border-radius: var(--r-5);
  transition: border-color var(--duration-fast) var(--ease-out), background-color var(--duration-fast) var(--ease-out);
}

.resource-summary-card :deep(.ant-card-body) {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  height: 100%;
  width: 100%;
  min-width: 0;
  box-sizing: border-box;
  padding: var(--space-4);
}

.resource-summary-card.interactive {
  cursor: pointer;
}

.resource-summary-card.interactive:hover {
  border-color: var(--shell-control-border-hover);
}

.resource-summary-card.interactive:hover .summary-icon {
  background-color: var(--shell-accent-sky-bg);
  color: var(--shell-accent-sky-ink);
}

.resource-summary-card.interactive:focus-visible {
  outline: 0;
  border-color: var(--shell-input-focus-border);
  box-shadow: var(--shell-focus-ring);
}

.summary-main {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: var(--space-3);
  min-width: 0;
}

.summary-identity {
  min-width: 0;
  flex: 1;
}

.summary-title {
  color: var(--shell-ink-2);
  font-size: var(--fs-13);
  font-weight: 500;
  line-height: 1.5;
}

.summary-value {
  display: flex;
  align-items: baseline;
  gap: 6px;
  min-width: 0;
  margin-top: var(--space-1);
  white-space: nowrap;
}

.summary-value strong {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  color: var(--shell-ink-1);
  font-size: clamp(var(--fs-24), 2.2cqw, var(--fs-30));
  line-height: var(--fs-36);
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.summary-value span {
  color: var(--shell-ink-muted);
  font-size: var(--fs-12);
}

.summary-value.zero strong {
  color: var(--shell-btn-disabled-ink);
}

.summary-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  flex: 0 0 40px;
  border-radius: var(--r-4);
  background-color: var(--shell-surface-subtle);
  color: var(--shell-ink-2);
  font-size: var(--fs-20);
  transition: background-color var(--duration-fast) var(--ease-out), color var(--duration-fast) var(--ease-out);
}

.summary-footer {
  margin-top: auto;
  padding-top: 10px;
  border-top: 1px solid var(--shell-border);
  min-height: 26px;
}

.summary-statuses {
  display: flex;
  flex-wrap: nowrap;
  align-items: center;
  gap: var(--space-4);
  min-width: 0;
}

.summary-status {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  min-width: 0;
  font-size: var(--fs-12);
  white-space: nowrap;
}

.summary-status strong {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  font-variant-numeric: tabular-nums;
}

.summary-status strong:not(.is-zero) {
  color: var(--shell-ink-1);
  font-weight: 500;
}

.is-zero {
  color: var(--shell-btn-disabled-ink);
  font-weight: 400;
}

.status-label {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  color: var(--shell-ink-muted);
}

.status-dot {
  width: 6px;
  height: 6px;
  border-radius: var(--r-pill);
  background-color: var(--shell-ink-placeholder);
  flex: none;
}

.status-dot.success {
  background-color: var(--shell-status-success-ink);
  box-shadow: 0 0 0 2px var(--shell-status-success-bg);
}

.status-dot.error {
  background-color: var(--shell-status-error-ink);
  box-shadow: 0 0 0 2px var(--shell-status-error-bg);
}

.summary-statuses--assets {
  overflow-x: auto;
}

.summary-statuses--assets .summary-status {
  flex: none;
}

.summary-error {
  text-align: right;
  font-size: var(--fs-12);
}

.summary-error :deep(.ant-btn) {
  padding: 0;
  height: auto;
  font-size: var(--fs-12);
}

@container (max-width: 225px) {
  .summary-main { gap: 6px; }
  .summary-icon { width: 30px; flex-basis: 30px; height: 30px; border-radius: var(--r-3); font-size: var(--fs-17); }
  .summary-statuses { gap: 7px; }
  .summary-status { gap: 3px; font-size: 11px; }
}

@container (max-width: 160px) {
  .summary-icon { display: none; }
  .summary-statuses { flex-direction: column; align-items: flex-start; gap: 3px; }
  .summary-status { width: 100%; }
  .summary-statuses--assets { overflow-x: visible; }
}
</style>
