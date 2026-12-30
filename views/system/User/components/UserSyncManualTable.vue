<template>
  <a-table :data-source="rows" :columns="columns" :pagination="false" size="small" row-key="key">
    <template #bodyCell="{ column, record, index }">
      <a-button v-if="column.key === 'remove'" type="link" danger @click="rows.splice(index, 1)">
        {{ $t('User.index.673867-8') }}
      </a-button>
      <div v-else-if="typeof column.key === 'string'">
        <a-input
          v-model:value="record[column.key]"
          :aria-label="String(column.title)"
          :placeholder="placeholderOf(column.key, String(column.title))"
          :status="column.key === 'externalUserId' && duplicates.has(record.externalUserId.trim()) ? 'error' : undefined"
        />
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
import { computed, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { emptyUser, type ManualUser } from '../preProvision'

defineOptions({ name: 'UserSyncManualTable' })

const props = defineProps<{ rows: ManualUser[]; duplicates: Set<string> }>()
let nextKey = Math.max(0, ...props.rows.map(row => row.key))
watch(() => props.rows, rows => {
  nextKey = Math.max(nextKey, ...rows.map(row => row.key))
}, { deep: false })
const { t } = useI18n()
const columns = computed(() => [
  { key: 'externalUserId', title: `* ${t('PreProvision.externalId')}`, width: 240 },
  { key: 'displayName', title: `* ${t('User.index.673867-10')}`, width: 180 },
  { key: 'username', title: t('User.index.673867-11'), width: 200 },
  { key: 'remove', title: t('User.index.673867-17'), width: 76 },
])

function placeholderOf(key: string, title: string) {
  if (key === 'externalUserId') return t('PreProvision.externalIdPlaceholder')
  if (key === 'username') return t('PreProvision.usernameOptionalPlaceholder')
  return title.replace(/^\*\s*/, '')
}
</script>

<style scoped lang="less">
.duplicate { color: var(--danger); font-size: var(--fs-12); }
.add-row { margin-top: var(--space-3); }
</style>
