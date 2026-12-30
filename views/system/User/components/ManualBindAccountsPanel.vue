<template>
  <div class="bind-panel">
    <div class="bind-toolbar">
      <a-input
        v-model:value="keyword"
        class="bind-toolbar__search"
        allow-clear
        :placeholder="t('PreProvision.searchPlatformAccount')"
      >
        <template #prefix><AIcon type="SearchOutlined" /></template>
      </a-input>
      <a-checkbox v-model:checked="onlyUnbound" class="bind-toolbar__check">
        {{ t('PreProvision.onlyUnbound') }}
      </a-checkbox>
      <div class="bind-toolbar__actions">
        <a-dropdown :disabled="importing">
          <a-button size="small" :disabled="importing">
            <template #icon><AIcon type="DownloadOutlined" /></template>
            {{ t('PreProvision.downloadTemplate') }}
          </a-button>
          <template #overlay>
            <a-menu>
              <a-menu-item key="xlsx" @click="emit('downloadTemplate', 'xlsx')">Excel (.xlsx)</a-menu-item>
              <a-menu-item key="csv" @click="emit('downloadTemplate', 'csv')">CSV (.csv)</a-menu-item>
            </a-menu>
          </template>
        </a-dropdown>
        <a-button size="small" :loading="importing" :disabled="loading || loadFailed" @click="fileInput?.click()">
          <template #icon><AIcon type="UploadOutlined" /></template>
          {{ t('PreProvision.excelImport') }}
        </a-button>
        <input
          ref="fileInput"
          hidden
          type="file"
          accept=".xlsx,.csv"
          :disabled="importing"
          @change="handleFileChange"
        />
      </div>
    </div>

    <a-alert
      v-if="importNotice"
      show-icon
      closable
      type="info"
      :message="importNotice"
      @close="emit('clearImportNotice')"
    />

    <a-alert v-if="loadFailed" show-icon type="error" :message="t('PreProvision.loadAccountsFailed')">
      <template #action>
        <a-button size="small" @click="emit('retryLoad')">{{ t('ThirdPartyLogin.retry') }}</a-button>
      </template>
    </a-alert>

    <a-table
      v-else
      class="bind-table"
      size="small"
      row-key="id"
      :loading="loading"
      :columns="columns"
      :data-source="filteredAccounts"
      :pagination="pagination"
    >
      <template #emptyText>
        <CloudEmpty type="compact" :description="t('PreProvision.noPlatformAccounts')" />
      </template>
      <template #bodyCell="{ column, record }">
        <template v-if="column.key === 'account'">
          <div class="account-meta">
            <j-ellipsis class="account-meta__name">{{ record.name || record.username }}</j-ellipsis>
            <j-ellipsis class="account-meta__username">{{ record.username }}</j-ellipsis>
          </div>
        </template>
        <template v-else-if="column.key === 'status'">
          <div class="status-cell">
            <StatusTag
              :bordered="false"
              :status="boundMap[record.id] ? 'success' : 'disabled'"
              :text="t(boundMap[record.id] ? 'PreProvision.bound' : 'PreProvision.unbound')"
            />
            <a-popover v-if="otherBindings[record.id]?.length" trigger="hover" placement="bottomLeft">
              <template #content>
                <div class="other-channel-list">
                  <div
                    v-for="item in otherBindings[record.id]"
                    :key="`${item.channelId}::${item.externalUserId}`"
                    class="other-channel-item"
                  >
                    <span class="other-channel-item__name">{{ item.channelName }}</span>
                    <span class="other-channel-item__id">{{ item.externalUserId }}</span>
                  </div>
                </div>
              </template>
              <span class="other-channel-tag">
                {{ otherChannelSummary(record.id) }}
              </span>
            </a-popover>
          </div>
        </template>
        <template v-else-if="column.key === 'externalUserId'">
          <span v-if="boundMap[record.id]" class="bound-id">{{ boundMap[record.id] }}</span>
          <div v-else>
            <a-input
              v-model:value="inputs[record.id]"
              allow-clear
              :aria-label="`${record.name || record.username} ${t('PreProvision.externalId')}`"
              :placeholder="t('PreProvision.externalIdPlaceholder')"
              :status="isDuplicate(record.id) ? 'error' : undefined"
            />
            <div v-if="isDuplicate(record.id)" class="duplicate-tip">{{ t('PreProvision.duplicate') }}</div>
          </div>
        </template>
      </template>
    </a-table>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { StatusTag } from '@jetlinks-web-core/components'
import type {
  OtherChannelBinding, PreProvisionAccount, PreProvisionSheetFormat,
} from '@authentication-manager-ui/api/system/thirdPartyUserSync'
import { MANUAL_BIND_PAGE_SIZE } from '../../ThirdPartyLogin/constants'

defineOptions({ name: 'ManualBindAccountsPanel' })

const props = defineProps<{
  accounts: PreProvisionAccount[]
  boundMap: Record<string, string>
  otherBindings: Record<string, OtherChannelBinding[]>
  inputs: Record<string, string>
  duplicates: Set<string>
  loading: boolean
  loadFailed: boolean
  importing: boolean
  importNotice: string
}>()

const emit = defineEmits<{
  retryLoad: []
  downloadTemplate: [format: PreProvisionSheetFormat]
  importFile: [file: File]
  clearImportNotice: []
}>()

const { t } = useI18n()
const keyword = ref('')
const onlyUnbound = ref(false)
const fileInput = ref<HTMLInputElement>()

const columns = computed(() => [
  { key: 'account', title: t('PreProvision.platformAccountCol'), width: 200 },
  { key: 'status', title: t('PreProvision.binding'), width: 170 },
  { key: 'externalUserId', title: t('PreProvision.externalId') },
])

const filteredAccounts = computed(() => {
  const term = keyword.value.trim().toLowerCase()
  return props.accounts
    .filter(account => {
      if (onlyUnbound.value && props.boundMap[account.id]) return false
      if (!term) return true
      const boundId = props.boundMap[account.id] || ''
      const inputId = props.inputs[account.id] || ''
      const otherText = (props.otherBindings[account.id] ?? [])
        .flatMap(item => [item.channelName, item.externalUserId])
      return [account.name, account.username, boundId, inputId, ...otherText]
        .some(value => value?.toLowerCase().includes(term))
    })
    .sort((left, right) => {
      const leftBound = Boolean(props.boundMap[left.id])
      const rightBound = Boolean(props.boundMap[right.id])
      if (leftBound !== rightBound) return leftBound ? 1 : -1
      return (left.username || '').localeCompare(right.username || '')
    })
})

const pagination = computed(() => ({
  pageSize: MANUAL_BIND_PAGE_SIZE,
  size: 'small' as const,
  hideOnSinglePage: true,
  showSizeChanger: false,
}))

function otherChannelSummary(userId: string) {
  const list = props.otherBindings[userId] ?? []
  if (list.length === 1) return t('PreProvision.boundOtherSingle', { channel: list[0].channelName })
  return t('PreProvision.boundOtherMultiple', { count: list.length })
}

function isDuplicate(userId: string) {
  const value = props.inputs[userId]?.trim()
  return Boolean(value && props.duplicates.has(value))
}

function handleFileChange(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (file) emit('importFile', file)
}
</script>

<style scoped lang="less">
.bind-panel {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.bind-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2);
}

.bind-toolbar__search {
  flex: 1 1 200px;
  min-width: 180px;
}

.bind-toolbar__check {
  flex: none;
  margin-inline-start: 0;
}

.bind-toolbar__actions {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
  margin-left: auto;
}

.account-meta {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.account-meta__name {
  color: var(--ink-1);
  font-size: var(--fs-13);
  font-weight: 500;
}

.account-meta__username {
  color: var(--text-color-secondary);
  font-size: var(--fs-12);
  font-family: var(--font-mono);
}

.status-cell {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: var(--space-1);
}

.other-channel-tag {
  display: inline-block;
  max-width: 100%;
  padding: 1px var(--space-1);
  border-radius: var(--r-1);
  background: var(--bg-hover);
  color: var(--text-color-secondary);
  font-size: var(--fs-12);
  line-height: 18px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  cursor: help;
}

.other-channel-list {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  min-width: 220px;
  max-width: 320px;
}

.other-channel-item {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding-bottom: var(--space-2);
  border-bottom: 1px solid var(--line);

  &:last-child {
    padding-bottom: 0;
    border-bottom: 0;
  }
}

.other-channel-item__name {
  color: var(--ink-1);
  font-size: var(--fs-12);
  font-weight: 500;
  line-height: 1.4;
}

.other-channel-item__id {
  color: var(--text-color-secondary);
  font-size: var(--fs-12);
  font-family: var(--font-mono);
  line-height: 1.4;
  word-break: break-all;
}

.bound-id {
  display: inline-block;
  color: var(--text-color-secondary);
  font-size: var(--fs-12);
  font-family: var(--font-mono);
  word-break: break-all;
}

.duplicate-tip {
  margin-top: 2px;
  color: var(--danger);
  font-size: var(--fs-12);
}
</style>
