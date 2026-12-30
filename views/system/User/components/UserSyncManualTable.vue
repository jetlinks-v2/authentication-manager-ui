<template>
  <VirtualTable
    class="manual-table"
    :data-source="rows"
    :columns="columns"
    :pagination="false"
    :scroll="{ x: 860, y: 360 }"
    :virtual="{ itemHeight: 62, overscan: 6, threshold: VIRTUAL_SCROLL_THRESHOLD }"
    size="small"
    row-key="key"
    table-layout="fixed"
  >
    <template #bodyCell="{ column, record }">
      <a-button v-if="column.key === 'remove'" type="link" size="small" danger @click="removeRow(record.key)">
        {{ $t('User.index.673867-8') }}
      </a-button>
      <template v-else-if="column.key === 'syncListStatus'">
        <StatusTag
          v-if="record.syncListStatus === SYNC_LIST_ROW_STATUS.inListBound"
          :bordered="false"
          status="success"
          :text="$t('PreProvision.syncListBound')"
        />
        <StatusTag
          v-else-if="record.syncListStatus === SYNC_LIST_ROW_STATUS.inListUnbound"
          :bordered="false"
          status="warning"
          :text="$t('PreProvision.syncListUnbound')"
        />
        <StatusTag
          v-else
          :bordered="false"
          status="default"
          :text="$t('PreProvision.syncListNew')"
        />
        <div v-if="record.boundUsername" class="sub-meta">{{ record.boundUsername }}</div>
      </template>
      <div v-else-if="column.key === 'externalUserId'">
        <a-input
          v-model:value="record.externalUserId"
          :aria-label="$t('PreProvision.externalAccountCol')"
          :placeholder="$t('PreProvision.externalAccountPlaceholder')"
          :status="duplicates.has(record.externalUserId.trim()) ? 'error' : undefined"
        />
        <div v-if="duplicates.has(record.externalUserId.trim())" class="duplicate">
          {{ $t('PreProvision.duplicate') }}
        </div>
      </div>
      <div v-else-if="column.key === 'username'">
        <a-input
          v-model:value="record.username"
          :aria-label="$t('User.index.673867-11')"
          :placeholder="$t('PreProvision.usernameOptionalPlaceholder')"
          @change="syncDisplayName(record)"
        />
      </div>
      <div v-else-if="column.key === 'organizationsText'">
        <a-input
          v-model:value="record.organizationsText"
          :aria-label="$t('PreProvision.importOrganizationsCol')"
          :placeholder="$t('PreProvision.importOrganizationsPlaceholder')"
        />
        <div v-if="record.missingOrganizations?.length" class="missing-tip">
          {{ $t('PreProvision.missingInline', { names: record.missingOrganizations.join($t('PreProvision.listSeparator')) }) }}
        </div>
      </div>
      <div v-else-if="column.key === 'rolesText'">
        <a-input
          v-model:value="record.rolesText"
          :aria-label="$t('PreProvision.importRolesCol')"
          :placeholder="$t('PreProvision.importRolesPlaceholder')"
        />
        <div v-if="record.missingRoles?.length" class="missing-tip">
          {{ $t('PreProvision.missingInline', { names: record.missingRoles.join($t('PreProvision.listSeparator')) }) }}
        </div>
      </div>
    </template>
    <template #emptyText><CloudEmpty type="compact" :description="$t('PreProvision.addRow')" /></template>
  </VirtualTable>
  <a-button block type="dashed" class="add-row" @click="rows.push(emptyUser(++nextKey))">
    <template #icon><AIcon type="PlusOutlined" /></template>
    {{ $t('PreProvision.addRow') }}
  </a-button>
</template>

<script setup lang="ts">
import { computed, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { StatusTag, VirtualTable } from '@jetlinks-web-core/components'
import { SYNC_LIST_ROW_STATUS, VIRTUAL_SCROLL_THRESHOLD } from '../../ThirdPartyLogin/constants'
import { emptyUser, type ManualUser } from '../preProvision'

defineOptions({ name: 'UserSyncManualTable' })

const props = defineProps<{ rows: ManualUser[]; duplicates: Set<string> }>()
let nextKey = Math.max(0, ...props.rows.map(row => row.key))
watch(() => props.rows, rows => {
  nextKey = Math.max(nextKey, ...rows.map(row => row.key))
}, { deep: false })
const { t } = useI18n()
const columns = computed(() => [
  { key: 'externalUserId', title: `* ${t('PreProvision.externalAccountCol')}`, width: 170 },
  { key: 'username', title: t('User.index.673867-11'), width: 150 },
  { key: 'organizationsText', title: t('PreProvision.importOrganizationsCol'), width: 180 },
  { key: 'rolesText', title: t('PreProvision.importRolesCol'), width: 180 },
  { key: 'syncListStatus', title: t('PreProvision.syncListStatusCol'), width: 112 },
  { key: 'remove', title: t('User.index.673867-17'), width: 68, fixed: 'right' as const },
])

function removeRow(key: number) {
  const index = props.rows.findIndex(item => item.key === key)
  if (index >= 0) props.rows.splice(index, 1)
}

function syncDisplayName(record: ManualUser) {
  record.displayName = record.username?.trim() || record.externalUserId?.trim() || ''
}
</script>

<style scoped lang="less">
.duplicate {
  margin-top: 2px;
  color: var(--danger);
  font-size: var(--fs-12);
  line-height: 1.4;
}

.missing-tip {
  margin-top: 2px;
  color: var(--warning);
  font-size: var(--fs-12);
  line-height: 1.4;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sub-meta {
  margin-top: 2px;
  color: var(--text-color-secondary);
  font-size: var(--fs-12);
  line-height: 1.4;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.add-row {
  margin-top: var(--space-3);
}
</style>
