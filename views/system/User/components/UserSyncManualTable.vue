<template>
  <a-table :data-source="rows" :columns="columns" :pagination="false" size="small" row-key="key" :scroll="{ x: 800 }">
    <template #bodyCell="{ column, record, index }">
      <a-button v-if="column.key === 'remove'" type="link" danger @click="rows.splice(index, 1)">
        {{ $t('User.index.673867-8') }}
      </a-button>
      <div v-else-if="typeof column.key === 'string'">
        <a-input v-model:value="record[column.key]" :aria-label="String(column.title)" :placeholder="String(column.title)"
          :status="column.key === 'externalUserId' && duplicates.has(record.externalUserId.trim()) ? 'error' : undefined" />
        <div v-if="column.key === 'externalUserId' && duplicates.has(record.externalUserId.trim())" class="duplicate">
          {{ $t('PreProvision.duplicate') }}
        </div>
      </div>
    </template>
    <template #emptyText><CloudEmpty type="compact" :description="$t('PreProvision.addRow')" /></template>
  </a-table>
  <a-button block type="dashed" class="add-row" @click="rows.push(emptyUser(++nextKey))">
    <template #icon><AIcon type="PlusOutlined" /></template>
    {{ $t('PreProvision.addRow') }}
  </a-button>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { emptyUser, type ManualUser } from '../preProvision'

const props = defineProps<{ rows: ManualUser[]; duplicates: Set<string> }>()
let nextKey = Math.max(0, ...props.rows.map(row => row.key))
const { t } = useI18n()
const columns = computed(() => [
  { key: 'externalUserId', title: `* ${t('PreProvision.externalId')}`, width: 174 },
  { key: 'displayName', title: `* ${t('User.index.673867-10')}`, width: 120 },
  { key: 'username', title: t('User.index.673867-11'), width: 138 },
  { key: 'email', title: t('User.index.673867-16'), width: 168 },
  { key: 'telephone', title: t('User.index.673867-15'), width: 140 },
  { key: 'remove', title: t('User.index.673867-17'), width: 84 },
])
</script>

<style scoped lang="less">
.duplicate { color: var(--danger); font-size: var(--fs-12); }
.add-row { margin-top: var(--space-3); }
</style>
