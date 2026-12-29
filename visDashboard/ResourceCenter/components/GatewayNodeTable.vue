<template>
  <a-table class="gateway-node-table" size="small" row-key="id" table-layout="fixed" :data-source="rows" :columns="columns"
    :pagination="false" :scroll="{ x: 600 }">
    <template #bodyCell="{ column, record }">
      <template v-if="column.key === 'state'">
        <a-badge :status="record.stateBadge" :text="record.stateText" />
      </template>
      <div v-else-if="column.key === 'name'" class="node-identity">
        <a-button v-if="interactive" type="link" class="node-name" :title="record.name" @click="emit('select', record as GatewayTableRow)">{{ record.name }}</a-button>
        <span v-else class="node-name" :title="record.name">{{ record.name }}</span>
        <span v-if="record.productName" class="node-model" :title="record.productName">{{ record.productName }}</span>
      </div>
      <span v-else-if="!record.online" class="node-last-report">{{ record.lastReportText }}</span>
      <span v-else-if="column.key === 'cpu' || column.key === 'memory' || column.key === 'disk' || column.key === 'queue'"
        class="node-value" :class="{ 'is-missing': !record.metrics[column.key] }">{{ record.values[column.key] }}</span>
    </template>
  </a-table>
</template>

<script setup lang="ts">
import type { GatewayTableColumn, GatewayTableRow } from '../hooks/useGatewayStatus'

// 表格仅展示hook准备的状态和列合并规则，详情跳转由父级hook执行。
defineProps<{ rows: GatewayTableRow[]; columns: GatewayTableColumn[]; interactive: boolean }>()
const emit = defineEmits<{ select: [row: GatewayTableRow] }>()
</script>

<style scoped lang="less">
/* 标题和概览保留在滚动区外，表格占用卡片剩余高度。 */
.gateway-node-table {
  flex: 1;
  min-width: 0;
  min-height: 0;
  overflow: auto;
}

.gateway-node-table :deep(.ant-table) {
  font-size: var(--fs-12);
  background-color: transparent;
}

.gateway-node-table :deep(.ant-table-thead > tr > th) {
  color: var(--shell-ink-muted);
  font-weight: 400;
  background-color: transparent;
  white-space: nowrap;
}

.gateway-node-table :deep(.ant-table-tbody > tr > td) {
  padding-block: var(--space-3);
}

.gateway-node-table :deep(.ant-badge) {
  white-space: nowrap;
}

.gateway-node-table :deep(.ant-badge-status-text) {
  margin-inline-start: 5px;
  font-size: var(--fs-12);
}

.node-identity {
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: var(--space-1);
}

.node-name {
  display: block;
  max-width: 100%;
  height: auto;
  padding: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  text-align: left;
  font-size: var(--fs-13);
  color: var(--shell-ink-1);
}

.node-model {
  display: block;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--shell-ink-muted);
  font-size: 11px;
}

.node-value {
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  color: var(--shell-ink-1);
}

.node-last-report,
.is-missing {
  color: var(--shell-ink-muted);
  font-size: var(--fs-12);
}
</style>
