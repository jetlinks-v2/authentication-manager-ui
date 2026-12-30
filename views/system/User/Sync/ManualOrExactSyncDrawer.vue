<template>
  <JlDrawerShell
    open
    :width="920"
    :title="$t('PreProvision.manualOrExact')"
    :sub="drawerSubtitle"
    :closable="!busy"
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
          <span class="field-label">{{ $t('PreProvision.source') }}</span>
          <div class="channel-bar__row">
            <a-select
              v-model:value="channelId"
              class="channel-select"
              :disabled="busy"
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
            <div v-if="channel && (showManualImport || canConfigureLogin)" class="channel-bar__actions">
              <a-dropdown v-if="showManualImport" :disabled="busy">
                <a-button :loading="importing" :disabled="saving">
                  {{ $t('PreProvision.batchImportAction') }}
                  <AIcon type="DownOutlined" />
                </a-button>
                <template #overlay>
                  <a-menu>
                    <a-menu-item key="import" @click="openStreamImportView">
                      <template #icon><AIcon type="UploadOutlined" /></template>
                      {{ $t('PreProvision.excelImport') }}
                    </a-menu-item>
                    <a-menu-divider />
                    <a-menu-item key="xlsx" @click="handleDownloadTemplate('xlsx')">
                      <template #icon><AIcon type="DownloadOutlined" /></template>
                      {{ $t('PreProvision.downloadExcelTemplate') }}
                    </a-menu-item>
                    <a-menu-item key="csv" @click="handleDownloadTemplate('csv')">
                      <template #icon><AIcon type="DownloadOutlined" /></template>
                      {{ $t('PreProvision.downloadCsvTemplate') }}
                    </a-menu-item>
                  </a-menu>
                </template>
              </a-dropdown>
              <a-button v-if="canConfigureLogin" :disabled="busy" @click="goConfigure(channel.id)">
                {{ $t(channel.userSync.enabled ? 'PreProvision.directorySettings' : 'PreProvision.enableDirectory') }}
              </a-button>
            </div>
            <input
              v-if="showManualImport"
              ref="importFileInput"
              hidden
              type="file"
              accept=".xlsx,.csv"
              :disabled="busy"
              @change="handleFileInputChange"
            />
          </div>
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

        <template v-else>
          <div v-if="channel.userSync.enabled" class="entry-mode-bar">
            <a-segmented v-model:value="entryTab" :disabled="saving || importing" :options="entryTabOptions" />
          </div>

          <template v-if="entryTab === 'exact' && channel.userSync.enabled">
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
                <a-button v-if="selected.length" @click="selected = []">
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

          <template v-else>
            <div v-if="bindFinished" class="section-block">
              <a-alert
                show-icon
                :type="bindFailedCount ? 'warning' : 'success'"
                :message="$t('PreProvision.summary', { success: bindResults.length - bindFailedCount, failed: bindFailedCount })"
              />
              <VirtualTable
                row-key="externalUserId"
                :data-source="bindResults"
                :pagination="false"
                :scroll="{ y: 360 }"
                :virtual="{ itemHeight: 44, overscan: 6, threshold: VIRTUAL_SCROLL_THRESHOLD }"
                size="small"
                :columns="bindResultColumns"
              >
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
              </VirtualTable>
            </div>

            <div v-else-if="manualView === 'import'" class="manual-section">
              <div class="section-header">
                <span class="section-title">{{ $t('PreProvision.streamImportTitle') }}</span>
                <a-button :disabled="busy" @click="returnToBindList">
                  {{ $t('PreProvision.backToPlatformAccounts') }}
                </a-button>
              </div>

              <div class="stream-import-card">
                <div class="stream-import-card__tools">
                  <a-button :disabled="busy" @click="importFileInput?.click()">
                    <template #icon><AIcon type="UploadOutlined" /></template>
                    {{ importFile ? $t('PreProvision.reselectImportFile') : $t('PreProvision.selectImportFile') }}
                  </a-button>
                  <span v-if="importFile" class="stream-import-card__filename" :title="importFile.name">
                    {{ importFile.name }}
                  </span>
                  <div class="stream-import-card__templates">
                    <a-button type="link" :disabled="busy" @click="handleDownloadTemplate('xlsx')">
                      {{ $t('PreProvision.downloadExcelTemplate') }}
                    </a-button>
                    <a-button type="link" :disabled="busy" @click="handleDownloadTemplate('csv')">
                      {{ $t('PreProvision.downloadCsvTemplate') }}
                    </a-button>
                  </div>
                </div>

                <div class="stream-import-card__rules">
                  {{ $t('PreProvision.streamImportRuleHint') }}
                </div>

                <div class="stream-import-card__checks">
                  <a-checkbox v-model:checked="autoCreateOrganizations" :disabled="busy">
                    {{ $t('PreProvision.streamAutoCreateOrgs') }}
                  </a-checkbox>
                  <a-checkbox v-model:checked="autoCreateRoles" :disabled="busy">
                    {{ $t('PreProvision.streamAutoCreateRoles') }}
                  </a-checkbox>
                </div>

                <div v-if="importing" class="stream-import-card__progress" aria-live="polite">
                  <template v-if="streamProgress">
                    <div class="stream-import-card__progress-text">
                      {{
                        $t('PreProvision.streamImportProgress', {
                          processed: streamProgress.processed,
                          total: streamProgress.total,
                          success: streamProgress.successCount,
                          failed: streamProgress.errorCount,
                        })
                      }}
                    </div>
                    <a-progress :percent="streamPercent" status="active" />
                  </template>
                  <div v-else class="stream-import-card__progress-text">
                    <a-spin size="small" /> {{ $t('PreProvision.streamImportReading') }}
                  </div>
                </div>

                <a-alert v-if="streamError" type="error" show-icon :message="streamError" />

                <template v-if="streamResult">
                  <a-alert
                    show-icon
                    :type="streamResult.errorCount ? (streamResult.successCount ? 'warning' : 'error') : 'success'"
                    :message="streamResultMessage"
                  >
                    <template v-if="streamResult.detailFile" #action>
                      <a-button type="link" @click="downloadStreamErrorFile">
                        {{ $t('PreProvision.downloadErrorDetailFile') }}
                      </a-button>
                    </template>
                  </a-alert>
                  <div
                    v-if="streamResult.createdOrganizations?.length || streamResult.createdRoles?.length"
                    class="stream-import-card__created"
                  >
                    <span v-if="streamResult.createdOrganizations?.length">
                      {{ $t('PreProvision.streamCreatedOrgs', { count: streamResult.createdOrganizations.length }) }}
                    </span>
                    <span v-if="streamResult.createdRoles?.length">
                      {{ $t('PreProvision.streamCreatedRoles', { count: streamResult.createdRoles.length }) }}
                    </span>
                  </div>
                </template>
              </div>
            </div>

            <div v-else class="manual-section">
              <a-alert show-icon type="info" :message="$t('PreProvision.manualBindGuide')" />
              <ManualBindAccountsPanel
                :key="channelId"
                :accounts="accounts"
                :bound-map="boundMap"
                :other-bindings="otherBindings"
                :inputs="bindInputs"
                :duplicates="bindDuplicates"
                :loading="accountsLoading"
                :load-failed="accountsFailed"
                @retry-load="loadBindData"
              />
            </div>
          </template>
        </template>
      </div>
    </a-spin>
    <template #foot>
      <template v-if="showManualImport && bindFinished">
        <span class="drawer-foot-hint">
          {{ $t('PreProvision.summary', { success: bindResults.length - bindFailedCount, failed: bindFailedCount }) }}
        </span>
        <a-button v-if="bindFailedCount" @click="retryFailedBind">{{ $t('PreProvision.retryFailed') }}</a-button>
        <a-button type="primary" @click="close">{{ $t('PreProvision.finish') }}</a-button>
      </template>
      <template v-else-if="showManualImport && manualView === 'import'">
        <span class="drawer-foot-hint">{{ streamFootHint }}</span>
        <template v-if="streamResult">
          <a-button v-if="streamResult.detailFile" @click="downloadStreamErrorFile">
            {{ $t('PreProvision.downloadErrorDetailFile') }}
          </a-button>
          <a-button :disabled="busy" @click="importFileInput?.click()">
            {{ $t('PreProvision.reselectImportFile') }}
          </a-button>
          <a-button type="primary" :disabled="busy" @click="close">
            {{ $t('PreProvision.finish') }}
          </a-button>
        </template>
        <template v-else>
          <a-button :disabled="busy" @click="close">{{ $t('ThirdPartyLogin.cancel') }}</a-button>
          <j-permission-button
            type="primary"
            :has-permission="THIRD_PARTY_PERMISSION.userAdd"
            :loading="importing"
            :disabled="busy || !importFile"
            @click="startStreamImport"
          >
            {{ $t('PreProvision.startStreamImport') }}
          </j-permission-button>
        </template>
      </template>
      <template v-else-if="showManualImport">
        <span class="drawer-foot-hint">{{ bindFootHint }}</span>
        <a-button :disabled="saving" @click="close">{{ $t('ThirdPartyLogin.cancel') }}</a-button>
        <j-permission-button
          type="primary"
          :has-permission="THIRD_PARTY_PERMISSION.userAdd"
          :loading="saving"
          :disabled="saving || importing || !bindItems.length"
          @click="submitBind"
        >
          {{ $t('PreProvision.confirmBind') }}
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
import { lastValueFrom, Subject, takeUntil, tap } from 'rxjs'
import { SelectOption, StatusTag, VirtualTable } from '@jetlinks-web-core/components'
import { onlyMessage } from '@jetlinks-web-core/utils'
import { downloadFileByUrl } from '@jetlinks-web-core/utils/shared/document'
import { getFileDownloadUrl, getFileReadUrl } from '@jetlinks-web-core/api/comm'
import { useAuthStore } from '@jetlinks-web-core/store/auth'
import { useMenuStore } from '@jetlinks-web-core/store/menu'
import {
  downloadPreProvisionTemplate,
  listChannelBindings,
  listPreProvisionAccounts,
  preProvisionExternalUsers,
  queryUserSyncExternalUsers,
  streamImportManualExternalUsers,
  StreamImportServerError,
  type OtherChannelBinding,
  type PreProvisionAccount,
  type PreProvisionBatchResult,
  type PreProvisionChannel,
  type PreProvisionSheetFormat,
  type PreProvisionUserItem,
  type StreamImportEvent,
  type UserSyncSnapshotUser,
} from '@authentication-manager-ui/api/system/thirdPartyUserSync'
import { downloadFile } from '../../Department/directoryFiles'
import {
  MAX_IMPORT_FILE_BYTES,
  STREAM_IMPORT_STAGE,
  THIRD_PARTY_PERMISSION,
  THIRD_PARTY_ROUTE,
  USER_SYNC_QUERY_MODE,
  VIRTUAL_SCROLL_THRESHOLD,
} from '../../ThirdPartyLogin/constants'
import { methodIcons } from '../../ThirdPartyLogin/methodIcons'
import ManualBindAccountsPanel from '../components/ManualBindAccountsPanel.vue'
import {
  bindDuplicateIds,
  filterManageablePreProvisionAccounts,
  manualBindItems,
  selectable,
  snapshotUser,
  submitPreProvisionChunks,
  userSelectionKey,
  type Grants,
} from '../preProvision'

defineOptions({ name: 'ManualOrExactSyncDrawer' })

const props = defineProps<{ channels: PreProvisionChannel[] }>()
const emit = defineEmits<{
  close: []
  confirm: [users: UserSyncSnapshotUser[], initialGrantsByKey?: Record<string, Grants>]
  synced: [keys: string[]]
}>()
const { t } = useI18n()
const auth = useAuthStore()
const menu = useMenuStore()
const canConfigureLogin = computed(() => auth.hasPermission(THIRD_PARTY_PERMISSION.save))

const channelId = ref<string>()
const channel = computed(() => props.channels.find(option => option.id === channelId.value))
const entryTab = ref<'exact' | 'manual'>('manual')
const showManualImport = computed(() => Boolean(channel.value) && !(entryTab.value === 'exact' && channel.value?.userSync.enabled))
const entryTabOptions = computed(() => [
  { value: 'exact', label: t('PreProvision.exact') },
  { value: 'manual', label: t('PreProvision.manualMode') },
])

const drawerSubtitle = computed(() => {
  if (!channel.value) return t('PreProvision.guideDesc')
  if (entryTab.value === 'exact' && channel.value.userSync.enabled) {
    return t('PreProvision.exactBanner', { field: channel.value.userSync.externalIdField || 'id' })
  }
  return t('PreProvision.manualBanner')
})

// Manual platform-account binding state (default view in manual mode)
const manualView = ref<'bind' | 'import'>('bind')
const accounts = ref<PreProvisionAccount[]>([])
const boundMap = ref<Record<string, string>>({})
const otherBindings = ref<Record<string, OtherChannelBinding[]>>({})
const bindInputs = reactive<Record<string, string>>({})
const accountsLoading = ref(false)
const accountsFailed = ref(false)
const boundLoadedChannelId = ref('')
const bindDuplicates = computed(() => bindDuplicateIds(bindInputs, boundMap.value))
const bindItems = computed(() => channel.value
  ? manualBindItems(accounts.value, bindInputs, boundMap.value, bindDuplicates.value)
  : [])
const bindFootHint = computed(() => bindDuplicates.value.size
  ? t('PreProvision.duplicate')
  : t('PreProvision.bindReadyCount', { count: bindItems.value.length }))
const bindFinished = ref(false)
const bindResults = ref<PreProvisionBatchResult[]>([])
const lastSubmittedBindItems = ref<PreProvisionUserItem[]>([])
const bindFailedCount = computed(() => bindResults.value.filter(item => !item.success).length)
const bindResultColumns = computed(() => [
  { dataIndex: 'displayName', title: t('User.index.673867-10'), ellipsis: true },
  { dataIndex: 'externalUserId', title: t('PreProvision.externalId'), ellipsis: true },
  { key: 'success', title: t('User.index.673867-14'), width: 112 },
  { key: 'detail', title: t('PreProvision.detail'), width: '40%' },
])

// Streaming external account import state
const importFileInput = ref<HTMLInputElement>()
const importFile = ref<File>()
const importing = ref(false)
const saving = ref(false)
const busy = computed(() => saving.value || importing.value)
const autoCreateOrganizations = ref(false)
const autoCreateRoles = ref(false)
const streamProgress = ref<StreamImportEvent>()
const streamResult = ref<StreamImportEvent>()
const streamError = ref('')
const disposed = new Subject<void>()
let unmounted = false

const streamPercent = computed(() => {
  if (!streamProgress.value?.total) return 0
  return Math.min(100, Math.round((streamProgress.value.processed / streamProgress.value.total) * 100))
})

const streamResultMessage = computed(() => {
  const result = streamResult.value
  if (!result) return ''
  if (!result.errorCount) {
    return t('PreProvision.streamImportAllSuccess', { success: result.successCount })
  }
  return t(result.detailFile ? 'PreProvision.streamImportPartial' : 'PreProvision.streamImportPartialNoFile', {
    success: result.successCount,
    failed: result.errorCount,
  })
})

const streamFootHint = computed(() => {
  if (importing.value && streamProgress.value) {
    return t('PreProvision.streamImportProgress', {
      processed: streamProgress.value.processed,
      total: streamProgress.value.total,
      success: streamProgress.value.successCount,
      failed: streamProgress.value.errorCount,
    })
  }
  if (streamResult.value) {
    return t('PreProvision.summary', {
      success: streamResult.value.successCount,
      failed: streamResult.value.errorCount,
    })
  }
  return importFile.value
    ? t('PreProvision.streamFileSelected', { name: importFile.value.name })
    : t('PreProvision.streamSelectFileHint')
})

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

function resetStreamImport(resetOptions = true) {
  importFile.value = undefined
  streamProgress.value = undefined
  streamResult.value = undefined
  streamError.value = ''
  if (resetOptions) {
    autoCreateOrganizations.value = false
    autoCreateRoles.value = false
  }
}

function openStreamImportView() {
  if (busy.value) return
  bindFinished.value = false
  if (manualView.value === 'import') {
    importFileInput.value?.click()
    return
  }
  manualView.value = 'import'
}

function returnToBindList() {
  if (busy.value) return
  manualView.value = 'bind'
  resetStreamImport()
  if (channel.value && !accounts.value.length && !accountsLoading.value) {
    void loadBindData()
  }
}

async function loadBindData() {
  const source = channel.value
  if (!source) return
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
    boundLoadedChannelId.value = source.id
  } catch {
    if (req === bindLoadVersion) accountsFailed.value = true
  } finally {
    if (req === bindLoadVersion) accountsLoading.value = false
  }
}

function goConfigure(id?: string) {
  if (busy.value) return
  emit('close')
  if (id) {
    menu.jumpPage(THIRD_PARTY_ROUTE.save, { query: { id, tab: 'userSync' } })
  } else {
    menu.jumpPage(THIRD_PARTY_ROUTE.list, {})
  }
}

function close() {
  if (!busy.value) emit('close')
}

watch(channelId, () => {
  bindLoadVersion++
  accountsLoading.value = false
  accountsFailed.value = false
  importVersion++
  importing.value = false
  keyword.value = ''
  selected.value = []
  manualView.value = 'bind'
  resetBindInputs()
  boundMap.value = {}
  otherBindings.value = {}
  boundLoadedChannelId.value = ''
  bindFinished.value = false
  bindResults.value = []
  lastSubmittedBindItems.value = []
  resetStreamImport()
  entryTab.value = channel.value?.userSync.enabled ? 'exact' : 'manual'
  if (channel.value && !channel.value.userSync.enabled) {
    void loadBindData()
  }
})

watch(entryTab, tab => {
  if (tab === 'manual' && channel.value && boundLoadedChannelId.value !== channel.value.id && !accountsLoading.value) {
    void loadBindData()
  }
})

watch([channelId, keyword], () => {
  version++
  loading.value = false
  notice.value = ''
}, { flush: 'sync' })

onBeforeUnmount(() => {
  unmounted = true
  disposed.next()
  disposed.complete()
  version++
  bindLoadVersion++
  importVersion++
})

async function handleDownloadTemplate(format: PreProvisionSheetFormat) {
  const source = channel.value
  if (!source || busy.value) return
  try {
    const blob = await downloadPreProvisionTemplate(source.id, format)
    downloadFile(blob, `third-party-accounts-template.${format}`)
  } catch {
    onlyMessage(t('PreProvision.downloadTemplateFailed'), 'error')
  }
}

function handleFileInputChange(event: Event) {
  const input = event.target as HTMLInputElement
  const picked = input.files?.[0]
  input.value = ''
  if (!picked) return
  if (!/\.(xlsx|csv)$/i.test(picked.name) || !picked.size || picked.size > MAX_IMPORT_FILE_BYTES) {
    onlyMessage(t('PreProvision.invalidImportFile'), 'error')
    return
  }
  importFile.value = picked
  streamProgress.value = undefined
  streamResult.value = undefined
  streamError.value = ''
  bindFinished.value = false
  manualView.value = 'import'
}

function downloadStreamErrorFile() {
  const fileUrl = streamResult.value?.detailFile
  if (!fileUrl) return
  const resolved = getFileDownloadUrl(fileUrl) || fileUrl
  const pathPart = fileUrl.split('?')[0]
  const rawName = pathPart.split('/').pop() || ''
  const extMatch = (rawName || importFile.value?.name || '').match(/\.(xlsx|csv)$/i)
  const ext = extMatch ? extMatch[1].toLowerCase() : 'xlsx'
  downloadFileByUrl(resolved, `third-party-accounts-errors.${ext}`)
}

async function startStreamImport() {
  const source = channel.value
  const picked = importFile.value
  if (!source || !picked || busy.value) return
  if (!auth.hasPermission(THIRD_PARTY_PERMISSION.userAdd)) {
    onlyMessage(t('PreProvision.denied'), 'error')
    return
  }
  const req = ++importVersion
  let partialSuccessCount = 0
  importing.value = true
  streamProgress.value = undefined
  streamResult.value = undefined
  streamError.value = ''
  try {
    const finalEvent = await lastValueFrom(
      streamImportManualExternalUsers(source.id, picked, {
        autoCreateOrganizations: autoCreateOrganizations.value,
        autoCreateRoles: autoCreateRoles.value,
      }).pipe(
        takeUntil(disposed),
        tap(event => {
          if (req === importVersion) {
            partialSuccessCount = Math.max(partialSuccessCount, event.successCount)
            streamProgress.value = event
          }
        }),
      ),
    )
    if (unmounted || req !== importVersion || channel.value?.id !== source.id) return
    if (finalEvent.stage !== STREAM_IMPORT_STAGE.complete) {
      throw new Error('Incomplete import stream')
    }
    streamResult.value = finalEvent
    if (finalEvent.successCount > 0) {
      emit('synced', [])
    }
  } catch (error) {
    if (unmounted || req !== importVersion) return
    if (partialSuccessCount > 0) {
      emit('synced', [])
    }
    if (error instanceof StreamImportServerError) {
      streamError.value = error.message
        || (error.status === 403 ? t('PreProvision.denied') : t('PreProvision.importParseFailed'))
    } else {
      streamError.value = t('PreProvision.importParseFailed')
    }
  } finally {
    if (req === importVersion) {
      importing.value = false
      streamProgress.value = undefined
    }
  }
}

async function runBindSubmission(items: PreProvisionUserItem[]) {
  const source = channel.value
  if (!source || saving.value || !items.length) return
  if (!auth.hasPermission(THIRD_PARTY_PERMISSION.userAdd)) {
    onlyMessage(t('PreProvision.denied'), 'error')
    return
  }
  saving.value = true
  try {
    const response = await submitPreProvisionChunks(source.id, items, preProvisionExternalUsers)
    if (unmounted) return
    const byId = new Map(response.map(item => [item.externalUserId, item]))
    const normalized = items.map(item => byId.get(item.externalUserId) ?? {
      externalUserId: item.externalUserId,
      displayName: item.name || item.externalUserId,
      success: false,
      error: t('PreProvision.submitError'),
    })
    lastSubmittedBindItems.value = items
    bindResults.value = normalized
    const succeededKeys = normalized
      .filter(item => item.success)
      .map(item => userSelectionKey({ channelId: source.id, externalUserId: item.externalUserId }))
    if (succeededKeys.length) {
      const succeededSet = new Set(normalized.filter(item => item.success).map(item => item.externalUserId))
      for (const item of items) {
        if (item.targetUserId && succeededSet.has(item.externalUserId)) {
          boundMap.value[item.targetUserId] = item.externalUserId
          delete bindInputs[item.targetUserId]
        }
      }
      emit('synced', succeededKeys)
    }
    if (normalized.every(item => item.success)) {
      onlyMessage(t('PreProvision.summary', { success: normalized.length, failed: 0 }))
      emit('close')
    } else {
      bindFinished.value = true
    }
  } catch {
    if (!unmounted) onlyMessage(t('PreProvision.submitError'), 'error')
  } finally {
    if (!unmounted) saving.value = false
  }
}

async function submitBind() {
  await runBindSubmission(bindItems.value)
}

async function retryFailedBind() {
  const failedIds = new Set(bindResults.value.filter(item => !item.success).map(item => item.externalUserId))
  const retryItems = lastSubmittedBindItems.value.filter(item => failedIds.has(item.externalUserId))
  if (retryItems.length) await runBindSubmission(retryItems)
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

.field-label {
  color: var(--text-color);
  font-size: var(--fs-13);
  font-weight: 500;
  line-height: 1.4;
}

.channel-bar__row {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  min-width: 0;
}

.channel-select {
  flex: 1;
  min-width: 0;
}

.channel-bar__actions {
  flex: none;
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
  white-space: nowrap;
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
  border-radius: var(--r-3);
  background: var(--bg);
  cursor: pointer;
  transition: background-color var(--duration-fast) var(--ease-out);

  &:last-child {
    border-bottom: 0;
  }

  &:hover {
    background: var(--bg-hover);
  }

  &:focus-visible {
    outline: 2px solid var(--primary-color);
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
  color: var(--text-color);
  font-size: var(--fs-14);
  font-weight: 500;
  line-height: 1.4;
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

.entry-mode-bar {
  display: flex;
  align-items: center;
}

.manual-section {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.section-block {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  padding-top: var(--space-3);
  border-top: 1px solid var(--line);
}

.section-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
  flex-wrap: wrap;
}

.section-title {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
  color: var(--text-color);
  font-size: var(--fs-14);
  font-weight: 600;
  line-height: 1.4;
}

.section-count {
  font-size: var(--fs-12);
  font-variant-numeric: tabular-nums;
  color: var(--text-color-secondary);
}

.stream-import-card {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  padding: var(--space-4);
  border: 1px solid var(--line);
  border-radius: var(--r-4);
  background: var(--bg);
}

.stream-import-card__tools {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--space-3);
}

.stream-import-card__filename {
  flex: 1;
  min-width: 120px;
  color: var(--text-color);
  font-size: var(--fs-13);
  line-height: 1.4;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.stream-import-card__templates {
  display: inline-flex;
  align-items: center;
  gap: var(--space-1);
  margin-left: auto;
}

.stream-import-card__rules {
  color: var(--text-color-secondary);
  font-size: var(--fs-13);
  line-height: 1.6;
}

.stream-import-card__checks {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-4);
}

.stream-import-card__progress {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
}

.stream-import-card__progress-text {
  color: var(--text-color);
  font-size: var(--fs-13);
  font-variant-numeric: tabular-nums;
}

.stream-import-card__created {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-4);
  color: var(--text-color-secondary);
  font-size: var(--fs-12);
}
</style>
