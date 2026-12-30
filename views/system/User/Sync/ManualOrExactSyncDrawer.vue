<template>
  <JlDrawerShell
    open
    :width="820"
    :title="$t('PreProvision.manualOrExact')"
    :sub="drawerSubtitle"
    :closable="!saving"
    :mask-closable="false"
    @update:open="close"
  >
    <CloudEmpty v-if="!channels.length" :heading="$t('PreProvision.noChannels')" :description="$t('PreProvision.configure')">
      <a-button v-if="canConfigureLogin" type="primary" @click="goConfigure()">
        {{ $t('PreProvision.goConfigureChannels') }}
      </a-button>
    </CloudEmpty>
    <a-spin v-else :spinning="saving">
      <div class="manual-sync-body">
        <div class="channel-bar">
          <div class="channel-bar__header">
            <span class="field-label">{{ $t('PreProvision.source') }}</span>
            <a-button v-if="channel && canConfigureLogin" size="small" :disabled="saving" @click="goConfigure(channel.id)">
              {{ $t(channel.userSync.enabled ? 'PreProvision.directorySettings' : 'PreProvision.enableDirectory') }}
            </a-button>
          </div>
          <a-select
            v-model:value="channelId"
            class="channel-select"
            :disabled="saving || importing"
            :aria-label="$t('PreProvision.source')"
            :placeholder="$t('PreProvision.channel')"
            option-label-prop="label"
          >
            <a-select-option v-for="option in channels" :key="option.id" :value="option.id" :label="option.name">
              <SelectOption :label="option.name" :description="$t(option.userSync.enabled ? 'PreProvision.exact' : 'PreProvision.manual')">
                <template #icon>
                  <span class="channel-option-avatar">
                    <img :src="getFileReadUrl(option.logoUrl) || methodIcons[option.method]" alt="" />
                  </span>
                </template>
              </SelectOption>
            </a-select-option>
          </a-select>
        </div>

        <div v-if="!channel" class="channel-picker">
          <div class="channel-picker__label">{{ $t('PreProvision.quickPickChannel') }}</div>
          <div class="channel-picker__list" role="listbox" :aria-label="$t('PreProvision.quickPickChannel')">
            <div
              v-for="option in channels"
              :key="option.id"
              class="channel-row"
              role="option"
              tabindex="0"
              :aria-selected="channelId === option.id"
              @click="channelId = option.id"
              @keydown.enter.prevent="channelId = option.id"
              @keydown.space.prevent="channelId = option.id"
            >
              <span class="channel-avatar">
                <img :src="getFileReadUrl(option.logoUrl) || methodIcons[option.method]" alt="" />
              </span>
              <div class="channel-row__body">
                <div class="channel-row__title">
                  <j-ellipsis class="channel-row__name">{{ option.name }}</j-ellipsis>
                  <span class="channel-row__protocol">{{ $t(`ThirdPartyLogin.${option.method}`) }}</span>
                </div>
                <div class="channel-row__meta">
                  <span>{{ $t(option.userSync.enabled ? 'PreProvision.exact' : 'PreProvision.manual') }}</span>
                  <span v-if="option.userSync.enabled">
                    · {{ $t('PreProvision.bindingFieldHint', { field: option.userSync.externalIdField || 'id' }) }}
                  </span>
                </div>
              </div>
              <StatusTag
                :bordered="false"
                :status="option.userSync.enabled ? 'success' : 'disabled'"
                :text="$t(option.userSync.enabled ? 'PreProvision.exact' : 'PreProvision.manualMode')"
              />
            </div>
          </div>
        </div>

        <template v-else-if="channel.userSync.enabled">
          <a-input-search
            v-model:value="keyword"
            class="exact-search"
            allow-clear
            :loading="loading"
            :placeholder="$t('PreProvision.exactHint')"
            :enter-button="$t('PreProvision.lookup')"
            @search="lookup"
          />
          <a-alert v-if="notice" show-icon type="warning" :message="notice" />
          <div class="section-block">
            <div class="section-header">
              <span class="section-title">
                {{ $t('PreProvision.pendingList') }}
                <span class="section-count" :class="{ 'is-zero': !selected.length }">{{ selected.length }}</span>
              </span>
              <a-button v-if="selected.length" size="small" @click="selected = []">
                {{ $t('PreProvision.clear') }}
              </a-button>
            </div>
            <a-table :row-key="userSelectionKey" :data-source="selected" :columns="columns" :pagination="false" size="small">
              <template #emptyText>
                <CloudEmpty type="compact" :heading="$t('PreProvision.exactEmptyHeading')" :description="$t('PreProvision.exactEmptyDesc')" />
              </template>
              <template #bodyCell="{ column, index }">
                <a-button v-if="column.key === 'remove'" type="link" danger @click="selected.splice(index, 1)">
                  {{ $t('User.index.673867-8') }}
                </a-button>
              </template>
            </a-table>
          </div>
        </template>

        <template v-else-if="finished">
          <div class="section-block">
            <a-alert
              show-icon
              :type="failedCount ? 'warning' : 'success'"
              :message="$t('PreProvision.summary', { success: results.length - failedCount, failed: failedCount })"
            />
            <a-table row-key="externalUserId" :data-source="results" :pagination="false" size="small" :columns="resultColumns">
              <template #bodyCell="{ column, record }">
                <StatusTag
                  v-if="column.key === 'success'"
                  :bordered="false"
                  :status="record.success ? 'success' : 'error'"
                  :text="$t(record.success ? 'PreProvision.success' : 'PreProvision.failure')"
                />
                <template v-else-if="column.key === 'detail'">
                  {{ record.success ? $t('PreProvision.boundTo', { username: record.username || record.userId }) : record.error }}
                </template>
              </template>
            </a-table>
          </div>
        </template>

        <template v-else>
          <div class="section-block">
            <div class="mode-bar">
              <a-segmented v-model:value="manualMode" :disabled="saving || importing" :options="manualModeOptions" />
              <div v-if="manualMode === 'create'" class="mode-bar__actions">
                <a-dropdown :disabled="importing">
                  <a-button size="small" :disabled="importing">
                    <template #icon><AIcon type="DownloadOutlined" /></template>
                    {{ $t('PreProvision.downloadTemplate') }}
                  </a-button>
                  <template #overlay>
                    <a-menu>
                      <a-menu-item key="xlsx" @click="handleDownloadTemplate('xlsx')">Excel (.xlsx)</a-menu-item>
                      <a-menu-item key="csv" @click="handleDownloadTemplate('csv')">CSV (.csv)</a-menu-item>
                    </a-menu>
                  </template>
                </a-dropdown>
                <a-button size="small" :loading="importing" @click="createFileInput?.click()">
                  <template #icon><AIcon type="UploadOutlined" /></template>
                  {{ $t('PreProvision.excelImport') }}
                </a-button>
                <input
                  ref="createFileInput"
                  hidden
                  type="file"
                  accept=".xlsx,.csv"
                  :disabled="importing"
                  @change="handleCreateFileChange"
                />
              </div>
            </div>

            <ManualBindAccountsPanel
              v-if="manualMode === 'bind_existing'"
              :key="channelId"
              :accounts="accounts"
              :bound-map="boundMap"
              :other-bindings="otherBindings"
              :inputs="bindInputs"
              :duplicates="bindDuplicates"
              :loading="accountsLoading"
              :load-failed="accountsFailed"
              :importing="importing"
              :import-notice="importNotice"
              @retry-load="loadBindData"
              @download-template="handleDownloadTemplate"
              @import-file="handleImportFile"
              @clear-import-notice="importNotice = ''"
            />

            <template v-else>
              <div class="grants-bar">
                <div class="grants-field">
                  <span class="grants-field__label">{{ $t('PreProvision.platformOrg') }}</span>
                  <form-item-org v-model:value="createGrants.orgIdList" :extra-props="multiple" :show-add="false" />
                </div>
                <div class="grants-field">
                  <span class="grants-field__label">{{ $t('PreProvision.platformRole') }}</span>
                  <form-item-role v-model:value="createGrants.roleIdList" :extra-props="multiple" :show-add="false" />
                </div>
              </div>
              <a-alert
                v-if="importNotice"
                show-icon
                closable
                type="info"
                :message="importNotice"
                @close="importNotice = ''"
              />
              <UserSyncManualTable :rows="manual" :duplicates="duplicates" />
            </template>
          </div>
        </template>
      </div>
    </a-spin>
    <template #foot>
      <template v-if="isManualDirect && finished">
        <span class="drawer-foot-hint">
          {{ $t('PreProvision.summary', { success: results.length - failedCount, failed: failedCount }) }}
        </span>
        <a-button v-if="failedCount" @click="retryFailed">{{ $t('PreProvision.retryFailed') }}</a-button>
        <a-button type="primary" @click="close">{{ $t('PreProvision.finish') }}</a-button>
      </template>
      <template v-else-if="isManualDirect">
        <span class="drawer-foot-hint">{{ manualFootHint }}</span>
        <a-button :disabled="saving" @click="close">{{ $t('ThirdPartyLogin.cancel') }}</a-button>
        <j-permission-button
          type="primary"
          :has-permission="THIRD_PARTY_PERMISSION.userAdd"
          :loading="saving"
          :disabled="saving || importing || !manualItems.length"
          @click="submitManual"
        >
          {{ $t(manualMode === PRE_PROVISION_MODE.bindExisting ? 'PreProvision.confirmBind' : 'PreProvision.confirmCreate') }}
        </j-permission-button>
      </template>
      <template v-else>
        <span class="drawer-foot-hint">{{ $t('PreProvision.selected', { count: selected.length }) }}</span>
        <a-button @click="close">{{ $t('ThirdPartyLogin.cancel') }}</a-button>
        <j-permission-button
          type="primary"
          :has-permission="THIRD_PARTY_PERMISSION.userAdd"
          :disabled="loading || !selected.length"
          @click="emit('confirm', selected)"
        >
          {{ $t('PreProvision.next') }}
        </j-permission-button>
      </template>
    </template>
  </JlDrawerShell>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { SelectOption, StatusTag } from '@jetlinks-web-core/components'
import { onlyMessage } from '@jetlinks-web-core/utils'
import { getFileReadUrl } from '@jetlinks-web-core/api/comm'
import { useAuthStore } from '@jetlinks-web-core/store/auth'
import { useMenuStore } from '@jetlinks-web-core/store/menu'
import {
  downloadPreProvisionTemplate,
  listChannelBindings,
  listPreProvisionAccounts,
  parsePreProvisionFile,
  preProvisionExternalUsers,
  queryUserSyncExternalUsers,
  type OtherChannelBinding,
  type PreProvisionAccount,
  type PreProvisionBatchResult,
  type PreProvisionChannel,
  type PreProvisionImportMode,
  type PreProvisionSheetFormat,
  type PreProvisionUserItem,
  type UserSyncSnapshotUser,
} from '@authentication-manager-ui/api/system/thirdPartyUserSync'
import { downloadFile } from '../../Department/directoryFiles'
import {
  ERROR_PREVIEW_LIMIT,
  MAX_IMPORT_FILE_BYTES,
  PRE_PROVISION_MODE,
  THIRD_PARTY_PERMISSION,
  THIRD_PARTY_ROUTE,
  USER_SYNC_QUERY_MODE,
} from '../../ThirdPartyLogin/constants'
import { methodIcons } from '../../ThirdPartyLogin/methodIcons'
import ManualBindAccountsPanel from '../components/ManualBindAccountsPanel.vue'
import UserSyncManualTable from '../components/UserSyncManualTable.vue'
import {
  applyParsedBindRows,
  bindDuplicateIds,
  copyGrants,
  duplicateIds,
  emptyUser,
  filterManageablePreProvisionAccounts,
  manualBindItems,
  manualCreateItems,
  mergeParsedCreateRows,
  selectable,
  snapshotUser,
  submitPreProvisionChunks,
  userSelectionKey,
  type Grants,
} from '../preProvision'

defineOptions({ name: 'ManualOrExactSyncDrawer' })

const props = defineProps<{ channels: PreProvisionChannel[] }>()
const emit = defineEmits<{ close: []; confirm: [users: UserSyncSnapshotUser[]]; synced: [keys: string[]] }>()
const { t } = useI18n()
const auth = useAuthStore()
const menu = useMenuStore()
const canConfigureLogin = computed(() => auth.hasPermission(THIRD_PARTY_PERMISSION.save))
const multiple = { multiple: true, maxTagCount: 3 }

const channelId = ref<string>()
const channel = computed(() => props.channels.find(option => option.id === channelId.value))
const isManualDirect = computed(() => Boolean(channel.value && !channel.value.userSync.enabled))

const drawerSubtitle = computed(() => {
  if (!channel.value) return t('PreProvision.guideDesc')
  if (channel.value.userSync.enabled) {
    return t('PreProvision.exactBanner', { field: channel.value.userSync.externalIdField || 'id' })
  }
  return t('PreProvision.manualBanner')
})

const manualMode = ref<PreProvisionImportMode>(PRE_PROVISION_MODE.bindExisting)
const manualModeOptions = computed(() => [
  { value: PRE_PROVISION_MODE.bindExisting, label: t('PreProvision.manualBindTab') },
  { value: PRE_PROVISION_MODE.create, label: t('PreProvision.manualCreateTab') },
])

// Manual bind existing accounts state
const accounts = ref<PreProvisionAccount[]>([])
const boundMap = ref<Record<string, string>>({})
const otherBindings = ref<Record<string, OtherChannelBinding[]>>({})
const bindInputs = reactive<Record<string, string>>({})
const accountsLoading = ref(false)
const accountsFailed = ref(false)
const bindDuplicates = computed(() => bindDuplicateIds(bindInputs, boundMap.value))

// Manual create accounts state
const manual = ref([emptyUser(0)])
const createGrants = reactive<Grants>({ orgIdList: [], roleIdList: [] })
const duplicates = computed(() => duplicateIds(manual.value))
const createFileInput = ref<HTMLInputElement>()

// Import & submit state
const importing = ref(false)
const importNotice = ref('')
const saving = ref(false)
const finished = ref(false)
const results = ref<PreProvisionBatchResult[]>([])
const lastSubmittedItems = ref<PreProvisionUserItem[]>([])

const manualItems = computed(() => {
  const source = channel.value
  if (!source || source.userSync.enabled) return []
  return manualMode.value === 'bind_existing'
    ? manualBindItems(accounts.value, bindInputs, boundMap.value, bindDuplicates.value)
    : manualCreateItems(manual.value, source, createGrants, duplicates.value)
})

const manualFootHint = computed(() => {
  if (manualMode.value === 'bind_existing') {
    return bindDuplicates.value.size
      ? t('PreProvision.duplicate')
      : t('PreProvision.bindReadyCount', { count: manualItems.value.length })
  }
  return duplicates.value.size
    ? t('PreProvision.duplicate')
    : t('PreProvision.createReadyCount', { count: manualItems.value.length })
})

const failedCount = computed(() => results.value.filter(item => !item.success).length)
const resultColumns = computed(() => [
  { dataIndex: 'displayName', title: t('User.index.673867-10'), ellipsis: true },
  { dataIndex: 'externalUserId', title: t('PreProvision.externalId'), ellipsis: true },
  { key: 'success', title: t('User.index.673867-14'), width: 112 },
  { key: 'detail', title: t('PreProvision.detail'), width: '40%' },
])

// Exact lookup state
const selected = ref<UserSyncSnapshotUser[]>([])
const columns = computed(() => [
  { dataIndex: 'displayName', title: t('User.index.673867-10'), ellipsis: true },
  { dataIndex: 'externalUserId', title: t('PreProvision.externalId'), ellipsis: true },
  { dataIndex: 'username', title: t('User.index.673867-11'), ellipsis: true },
  { dataIndex: 'email', title: t('User.index.673867-16'), ellipsis: true },
  { key: 'remove', title: t('User.index.673867-17'), width: 80 },
])
const keyword = ref('')
const loading = ref(false)
const notice = ref('')
let version = 0
let bindLoadVersion = 0
let importVersion = 0

function resetBindInputs() {
  for (const key of Object.keys(bindInputs)) delete bindInputs[key]
}

function goConfigure(id?: string) {
  if (saving.value) return
  emit('close')
  if (id) {
    menu.jumpPage(THIRD_PARTY_ROUTE.save, { query: { id, tab: 'userSync' } })
  } else {
    menu.jumpPage(THIRD_PARTY_ROUTE.list, {})
  }
}

function close() {
  if (!saving.value) emit('close')
}

async function loadBindData() {
  const source = channel.value
  if (!source || source.userSync.enabled) return
  const req = ++bindLoadVersion
  accountsLoading.value = true
  accountsFailed.value = false
  try {
    const [accountList, bindings] = await Promise.all([
      accounts.value.length ? Promise.resolve(accounts.value) : listPreProvisionAccounts().then(filterManageablePreProvisionAccounts),
      listChannelBindings(source.id),
    ])
    if (req !== bindLoadVersion) return
    accounts.value = accountList
    boundMap.value = bindings.current
    otherBindings.value = bindings.others
  } catch {
    if (req === bindLoadVersion) accountsFailed.value = true
  } finally {
    if (req === bindLoadVersion) accountsLoading.value = false
  }
}

watch(channelId, () => {
  bindLoadVersion++
  accountsLoading.value = false
  accountsFailed.value = false
  importVersion++
  importing.value = false
  keyword.value = ''
  selected.value = []
  manual.value = [emptyUser(0)]
  manualMode.value = 'bind_existing'
  resetBindInputs()
  boundMap.value = {}
  otherBindings.value = {}
  importNotice.value = ''
  finished.value = false
  results.value = []
  lastSubmittedItems.value = []
  const source = channel.value
  if (source && !source.userSync.enabled) {
    Object.assign(createGrants, copyGrants(source))
    void loadBindData()
  } else {
    createGrants.orgIdList = []
    createGrants.roleIdList = []
  }
})

watch(manualMode, mode => {
  importVersion++
  importing.value = false
  importNotice.value = ''
  if (mode === 'bind_existing' && channel.value && !channel.value.userSync.enabled && !accounts.value.length && !accountsLoading.value) {
    void loadBindData()
  }
})

watch([channelId, keyword], () => {
  version++
  loading.value = false
  notice.value = ''
}, { flush: 'sync' })

onBeforeUnmount(() => {
  version++
  bindLoadVersion++
  importVersion++
})

async function handleDownloadTemplate(format: PreProvisionSheetFormat) {
  const source = channel.value
  if (!source || importing.value) return
  try {
    const blob = await downloadPreProvisionTemplate(source.id, format, manualMode.value)
    const name = manualMode.value === PRE_PROVISION_MODE.create
      ? `pre-provision-create-template.${format}`
      : `pre-provision-bind-template.${format}`
    downloadFile(blob, name)
  } catch {
    onlyMessage(t('PreProvision.downloadTemplateFailed'), 'error')
  }
}

function handleCreateFileChange(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (file) void handleImportFile(file)
}

async function handleImportFile(file: File) {
  const source = channel.value
  const mode = manualMode.value
  if (!source || importing.value) return
  if (mode === PRE_PROVISION_MODE.bindExisting && (accountsLoading.value || accountsFailed.value)) return
  if (!/\.(xlsx|csv)$/i.test(file.name) || !file.size || file.size > MAX_IMPORT_FILE_BYTES) {
    onlyMessage(t('PreProvision.invalidImportFile'), 'error')
    return
  }
  const req = ++importVersion
  importing.value = true
  importNotice.value = ''
  try {
    const parsed = await parsePreProvisionFile(source.id, file, mode)
    if (req !== importVersion || channel.value?.id !== source.id || manualMode.value !== mode) return
    if (!parsed.rows.length) {
      onlyMessage(t('PreProvision.importEmpty'), 'warning')
      return
    }
    if (mode === PRE_PROVISION_MODE.bindExisting) {
      const summary = applyParsedBindRows(parsed.rows, accounts.value, boundMap.value, bindInputs)
      const parts = [t('PreProvision.importBindMatched', { count: summary.matched })]
      if (summary.alreadyBound) parts.push(t('PreProvision.importAlreadyBound', { count: summary.alreadyBound }))
      if (summary.notFound.length) {
        const preview = summary.notFound.slice(0, ERROR_PREVIEW_LIMIT).join(t('PreProvision.listSeparator'))
        parts.push(t('PreProvision.importNotFound', {
          count: summary.notFound.length,
          names: summary.notFound.length > ERROR_PREVIEW_LIMIT ? `${preview}...` : preview,
        }))
      }
      importNotice.value = parts.join(t('PreProvision.semicolonSeparator'))
    } else {
      const maxKey = Math.max(0, ...manual.value.map(row => row.key))
      const merged = mergeParsedCreateRows(manual.value, parsed.rows, maxKey)
      manual.value = merged.rows
      importNotice.value = t('PreProvision.importCreateLoaded', { count: parsed.rows.length })
    }
  } catch {
    if (req === importVersion) onlyMessage(t('PreProvision.importParseFailed'), 'error')
  } finally {
    if (req === importVersion) importing.value = false
  }
}

async function submitManual() {
  const source = channel.value
  const items = manualItems.value
  if (!source || saving.value || !items.length) return
  if (!auth.hasPermission(THIRD_PARTY_PERMISSION.userAdd)) {
    onlyMessage(t('PreProvision.denied'), 'error')
    return
  }
  saving.value = true
  lastSubmittedItems.value = items
  try {
    const response = await submitPreProvisionChunks(source.id, items, preProvisionExternalUsers)
    const byId = new Map(response.map(item => [item.externalUserId, item]))
    const successKeys: string[] = []
    results.value = items.map(item => {
      const hit = byId.get(item.externalUserId)
      if (hit?.success) {
        successKeys.push(userSelectionKey({ channelId: source.id, externalUserId: item.externalUserId }))
        if (item.mode === 'bind_existing' && item.targetUserId) {
          boundMap.value = { ...boundMap.value, [item.targetUserId]: item.externalUserId }
          delete bindInputs[item.targetUserId]
        }
      }
      return hit ?? {
        externalUserId: item.externalUserId,
        displayName: item.name || item.externalUserId,
        success: false,
        error: t('PreProvision.submitError'),
      }
    })
    if (manualMode.value === 'create' && successKeys.length) {
      accounts.value = []
    }
    finished.value = true
    if (successKeys.length) emit('synced', successKeys)
  } finally {
    saving.value = false
  }
}

function retryFailed() {
  const failedIds = new Set(results.value.filter(item => !item.success).map(item => item.externalUserId))
  if (manualMode.value === 'create') {
    const failedRows = manual.value.filter(row => failedIds.has(row.externalUserId.trim()))
    manual.value = failedRows.length ? failedRows : [emptyUser(0)]
  } else {
    const failedUserIds = new Set(
      lastSubmittedItems.value
        .filter(item => failedIds.has(item.externalUserId) && item.targetUserId)
        .map(item => item.targetUserId as string),
    )
    for (const userId of Object.keys(bindInputs)) {
      if (!failedUserIds.has(userId)) delete bindInputs[userId]
    }
  }
  finished.value = false
  results.value = []
}

async function lookup() {
  const source = channel.value
  const term = keyword.value.trim()
  if (!source?.userSync.enabled || !term || loading.value) return
  const request = ++version
  loading.value = true
  notice.value = ''
  try {
    const { data, total } = await queryUserSyncExternalUsers(source.id, {
      keyword: term, pageIndex: 0, pageSize: 1, queryMode: USER_SYNC_QUERY_MODE.exactLookup, externalIdField: source.userSync.externalIdField,
    })
    if (request !== version) return
    const [user] = data
    if (total !== 1 || !user) notice.value = t('PreProvision.noMatches')
    else if (user.bound) notice.value = user.boundUsername || user.boundUserId
      ? t('PreProvision.boundTo', { username: user.boundUsername || user.boundUserId }) : t('Scim.alreadyBound')
    else if (!user.active) notice.value = t('PreProvision.inactiveHint')
    else if (!selectable(user)) notice.value = t('Scim.invalidEntry')
    else if (selected.value.some(row => row.externalUserId.trim() === user.externalUserId.trim())) notice.value = t('PreProvision.duplicate')
    else {
      selected.value.push(snapshotUser(user, source))
      keyword.value = ''
    }
  } catch {
    if (request === version) notice.value = t('PreProvision.queryError')
  } finally {
    if (request === version) loading.value = false
  }
}
</script>

<style scoped lang="less">
.manual-sync-body {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  padding: var(--space-1) var(--space-2);
}

.drawer-foot-hint {
  margin-right: auto;
  color: var(--text-color-secondary);
  font-size: var(--fs-12);
  font-variant-numeric: tabular-nums;
}

.channel-bar {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}

.channel-bar__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
}

.field-label {
  color: var(--ink-1);
  font-size: var(--fs-13);
  font-weight: 500;
}

.channel-select {
  width: 100%;
}

.channel-option-avatar,
.channel-avatar {
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: var(--r-2);
  border: 1px solid var(--line);
  background: var(--bg);
  overflow: hidden;
}

.channel-option-avatar {
  width: 28px;
  height: 28px;

  img {
    width: 16px;
    height: 16px;
    object-fit: contain;
  }
}

.channel-avatar {
  width: 36px;
  height: 36px;

  img {
    width: 20px;
    height: 20px;
    object-fit: contain;
  }
}

.channel-picker {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  padding-top: var(--space-2);
  border-top: 1px solid var(--line);
}

.channel-picker__label {
  color: var(--text-color-secondary);
  font-size: var(--fs-12);
  font-weight: 500;
}

.channel-picker__list {
  display: flex;
  flex-direction: column;
}

.channel-row {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  min-width: 0;
  padding: var(--space-3) var(--space-2);
  border-bottom: 1px solid var(--line);
  border-radius: var(--r-2);
  background: var(--bg);
  cursor: pointer;
  transition: background-color var(--duration-fast) ease;

  &:last-child {
    border-bottom: 0;
  }

  &:hover {
    background: var(--bg-hover);
  }

  &:focus-visible {
    outline: 2px solid var(--ink-1);
    outline-offset: -2px;
  }
}

.channel-row__body {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.channel-row__title {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  min-width: 0;
}

.channel-row__name {
  min-width: 0;
  color: var(--ink-1);
  font-size: var(--fs-14);
  font-weight: 500;
}

.channel-row__protocol {
  flex: none;
  color: var(--text-color-secondary);
  font-size: var(--fs-12);
  font-family: var(--font-mono);
}

.channel-row__meta {
  color: var(--text-color-secondary);
  font-size: var(--fs-12);
  line-height: 1.5;
}

.section-block {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  padding-top: var(--space-3);
  border-top: 1px solid var(--line);
}

.section-header,
.mode-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
}

.mode-bar__actions {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
}

.grants-bar {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-3);
  padding: var(--space-2) var(--space-3);
  border-radius: var(--r-2);
  background: var(--bg-hover);
}

.grants-field {
  flex: 1 1 240px;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: var(--space-2);

  > :deep(.directory-field) {
    flex: 1;
    min-width: 0;
  }

  :deep(.directory-field .ant-select) {
    width: 100%;
  }
}

.grants-field__label {
  flex: none;
  color: var(--text-color-secondary);
  font-size: var(--fs-12);
  white-space: nowrap;
}

.section-title {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
  color: var(--ink-1);
  font-size: var(--fs-14);
  font-weight: 600;
}

.section-count {
  color: var(--text-color-secondary);
  font-size: var(--fs-12);
  font-weight: 500;
  font-variant-numeric: tabular-nums;

  &.is-zero {
    color: var(--text-color-disabled);
  }
}
</style>
