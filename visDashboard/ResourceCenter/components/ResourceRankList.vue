<template>
  <div class="resource-rank-list">
    <button v-for="row in rows" :key="row.id" type="button" class="resource-rank-row"
      :disabled="!interactive || !row.detailAvailable" @click="emit('select', row)">
      <span class="rank" :class="`rank-${row.rank}`">{{ row.rank > 0 ? row.rank : '—' }}</span>
      <span class="identity">
        <span v-if="row.caption" class="caption">{{ row.caption }}</span>
        <JEllipsis class="name" :tooltip="{ title: row.tooltip }">{{ row.label }}</JEllipsis>
      </span>
      <span class="track" :class="{ 'track--empty': row.rank === 0 }">
        <span :style="{ width: `${row.width}%` }" />
      </span>
      <span class="value" :class="{ 'value--inactive': row.online === false }" :style="{ color: row.color }">{{ row.text }}</span>
      <RightOutlined v-if="interactive && row.detailAvailable" class="row-arrow" />
    </button>
  </div>
</template>
<script setup lang="ts" generic="Row extends ResourceRankRow">
import { Ellipsis as JEllipsis } from '@jetlinks-web/components'
import { RightOutlined } from '@ant-design/icons-vue'
import type { ResourceRankRow } from './resourceRank'
defineProps<{ rows: Row[]; interactive: boolean }>()
const emit = defineEmits<{ select: [row: Row] }>()
</script>
<style scoped lang="less">
.resource-rank-list {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-height: 0;
  overflow: auto;
}

/* 名称与条形按比例分享剩余宽度；数值列统一宽度，避免长数值改变各行条形的比较尺度。 */
.resource-rank-row {
  display: grid;
  grid-template-columns: 20px minmax(0, 2fr) minmax(0, 3fr) 72px 12px;
  align-items: center;
  gap: 10px;
  width: 100%;
  min-height: 40px;
  padding: var(--space-1) var(--space-2);
  border: 0;
  border-radius: var(--r-3);
  background-color: transparent;
  color: var(--shell-ink-1);
  font: inherit;
  text-align: left;
  cursor: pointer;
  flex-shrink: 0;
  transition: background-color var(--duration-fast) var(--ease-out);
}

.resource-rank-row:hover:not(:disabled) {
  background-color: var(--shell-surface-subtle);
}

.resource-rank-row:hover:not(:disabled) :deep(.name),
.resource-rank-row:hover:not(:disabled) .row-arrow {
  color: var(--shell-accent-sky-ink);
}

.resource-rank-row:hover:not(:disabled) .row-arrow {
  transform: translateX(2px);
}

.resource-rank-row:disabled {
  cursor: default;
}

.resource-rank-row:focus-visible {
  outline: 0;
  box-shadow: var(--shell-focus-ring);
}

.rank {
  display: grid;
  place-items: center;
  width: 20px;
  height: 20px;
  border-radius: var(--r-pill);
  background-color: var(--shell-control-bg);
  color: var(--shell-ink-muted);
  font-size: 11px;
  font-weight: 600;
  line-height: 1;
  flex-shrink: 0;
}

.rank-1,
.rank-2,
.rank-3 {
  background-color: var(--shell-accent-sky-bg);
  color: var(--shell-status-info-text);
}

.rank-0 {
  background-color: var(--shell-surface-subtle);
  color: var(--shell-ink-placeholder);
  font-weight: 500;
}

.identity {
  display: flex;
  flex-direction: column;
  min-width: 0;
  gap: 1px;
  line-height: 14px;
}

.caption {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--shell-ink-muted);
  font-size: 11px;
  line-height: 15px;
}

/* Ellipsis 的文本节点由 Tooltip 插槽生成，需从本地父节点命中其字体样式。 */
.identity :deep(.name) {
  font-family: inherit;
  font-size: var(--fs-13);
  font-weight: 500;
  line-height: 17px;
  color: var(--shell-ink-1);
  transition: color var(--duration-fast) var(--ease-out);
}

.track {
  height: 8px;
  border-radius: var(--r-pill);
  overflow: hidden;
  background-color: var(--shell-surface-subtle);
}

.track--empty {
  background-color: transparent;
}

.track > span {
  display: block;
  height: 100%;
  border-radius: inherit;
  background-color: var(--rank-bar-color, var(--shell-status-info-ink));
}

.value {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  font-size: var(--fs-12);
  text-align: right;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  color: var(--shell-ink-1);
}

/* 状态色由业务 hook 提供，非在线既可能是离线，也可能是禁用。 */
.value--inactive {
  font-weight: 500;
}

.row-arrow {
  font-size: 11px;
  color: var(--shell-ink-placeholder);
  transition: color var(--duration-fast) var(--ease-out), transform var(--duration-fast) var(--ease-out);
}
</style>
