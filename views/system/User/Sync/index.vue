<template>
  <DefineChannel v-slot="{ name, method, logo }">
    <span class="source-channel">
      <a-avatar :size="22" shape="square" :src="getFileReadUrl(logo) || methodIcons[method]" />
      <span class="truncate" :title="name">{{ name }}</span>
      <a-tag>{{ method === 'oidc' ? 'OIDC' : 'OAuth2' }}</a-tag>
    </span>
  </DefineChannel>
  <j-page-container>
    <FullPage flex transparent-background :padding="0">
      <a-result v-if="!permitted" status="403" :title="t('PreProvision.denied')">
        <template #extra><a-button @click="back">{{ t('PreProvision.return') }}</a-button></template>
      </a-result>
      <section v-else class="sync-page">
        <header>
          <a-space>
            <a-tooltip :title="t('PreProvision.return')">
              <a-button shape="circle" :aria-label="t('PreProvision.return')" @click="back">
                <AIcon type="ArrowLeftOutlined" />
              </a-button>
            </a-tooltip>
            <h1>{{ t('PreProvision.title') }}</h1>
          </a-space>
          <a-space wrap>
            <span class="secondary">{{ t('PreProvision.lastRefresh') }} {{ lastRefresh }}</span>
            <j-permission-button has-permission="system/User:add" :disabled="!channels.length || refreshing" @click="manual = true">
              {{ t('PreProvision.manualOrExact') }}
            </j-permission-button>
            <j-permission-button has-permission="system/User:add" :loading="refreshing" :disabled="!sources.length" @click="refresh()">
              {{ t('PreProvision.refresh') }}
            </j-permission-button>
          </a-space>
        </header>
        <div v-if="failures.length" class="failures">
          <a-alert v-for="failure in failures" :key="failure.channelId" type="warning" show-icon
            :message="`${failure.channelName}：${failure.error || t('Scim.connectionFailed')}`">
            <template #action>
              <j-permission-button type="link" has-permission="system/User:add" :disabled="refreshing" @click="refresh(failure.channelId)">
                {{ t('PreProvision.retry') }}
              </j-permission-button>
              <j-permission-button type="link" has-permission="system/ThirdPartyLogin:save" :disabled="!canConfigure" @click="configure(failure.channelId)">
                {{ t('PreProvision.checkConfig') }}
              </j-permission-button>
            </template>
          </a-alert>
        </div>
        <ResponsiveToolbar>
          <template #leading>
            <a-segmented :value="query.syncStatus" :options="statusOptions" @change="setStatus">
              <template #label="{ payload }">
                {{ payload.label }} <span class="count" :class="{ secondary: payload.count === 0 }">{{ payload.count ?? '—' }}</span>
              </template>
            </a-segmented>
            <a-select class="channel-filter" :value="query.channelId" allow-clear :placeholder="t('PreProvision.allChannels')"
              :aria-label="t('PreProvision.source')" :dropdown-match-select-width="false" @change="setChannel">
              <a-select-option v-for="source in sources" :key="source.id" :value="source.id">
                <SourceChannel :name="source.name" :method="source.method" :logo="source.logoUrl" />
              </a-select-option>
            </a-select>
            <a-select v-if="page?.groups.length" class="group-filter" v-model:value="query.groupId" allow-clear
              :aria-label="t('PreProvision.department')" :placeholder="t('PreProvision.department')"
              :options="page.groups" :field-names="{ label: 'displayName', value: 'id' }" @change="firstPage" />
            <a-select v-if="page?.roles?.length" class="role-filter" v-model:value="query.roleId" allow-clear
              :aria-label="t('PreProvision.externalRole')" :placeholder="t('PreProvision.externalRole')"
              :options="page.roles" :field-names="{ label: 'displayName', value: 'id' }" @change="firstPage" />
          </template>
          <template #search>
            <a-input-search v-model:value="keyword" allow-clear :placeholder="t('PreProvision.searchHint')" @search="search" />
          </template>
        </ResponsiveToolbar>
        <a-result v-if="loadError" status="error" :title="loadError">
          <template #extra><a-button @click="load(true)">{{ t('PreProvision.retry') }}</a-button></template>
        </a-result>
        <div v-else ref="tableArea" class="table-area">
          <a-table :columns="columns" :data-source="page?.data || []" :row-key="userSelectionKey" :row-selection="rowSelection"
            :pagination="false" :loading="loading" :scroll="{ x: 1392, y: Math.max(160, height - 60) }" table-layout="fixed">
            <template #emptyText>{{ t(sources.length ? 'PreProvision.noMatches' : 'PreProvision.noSources') }}</template>
            <template #bodyCell="{ column, record }">
              <template v-if="column.key === 'user'">
                <div class="identity">
                  <strong class="truncate" :title="record.displayName">{{ record.displayName }}</strong>
                  <j-badge-status :status="record.active ? 'success' : 'error'" :text="t(record.active ? 'PreProvision.active' : 'PreProvision.inactive')" />
                </div>
                <div class="secondary truncate" :title="identity(record.username, record.employeeNumber)">{{ identity(record.username, record.employeeNumber) }}</div>
              </template>
              <SourceChannel v-else-if="column.key === 'source'" :name="record.channelName" :method="record.channelMethod" :logo="record.channelLogoUrl" />
              <template v-else-if="column.key === 'department'">{{ record.departmentNames.join(' / ') || '-' }}</template>
              <template v-else-if="column.key === 'role'">{{ externalRoleNames(record as DirectorySnapshotUser).join(' / ') || '-' }}</template>
              <template v-else-if="column.key === 'contact'">
                <div class="truncate" :title="record.email">{{ record.email || '-' }}</div>
                <div class="secondary truncate" :title="record.telephone">{{ record.telephone || '-' }}</div>
              </template>
              <template v-else-if="column.key === 'status'">
                <span class="truncate" :title="record.boundUsername">
                  {{ record.bound && record.boundUsername ? t('PreProvision.boundTo', { username: record.boundUsername }) : t(record.bound ? 'PreProvision.bound' : 'PreProvision.unbound') }}
                </span>
              </template>
              <template v-else-if="column.key === 'action'">
                <template v-if="selectable(record as DirectorySnapshotUser)">
                  <j-permission-button type="link" has-permission="system/User:add" :disabled="refreshing" @click="openConfirm([record as DirectorySnapshotUser])">
                    {{ t('PreProvision.sync') }}
                  </j-permission-button>
                </template>
                <template v-else>-</template>
              </template>
            </template>
          </a-table>
        </div>
        <CorePagination v-if="page?.total" :current="query.pageIndex + 1" :page-size="query.pageSize" :total="page.total" @change="paginate" />
        <StickyActionBar v-if="selected.length">
          <template #hint>
            {{ t('PreProvision.selection', { count: selected.length, channels: selectedChannelCount }) }}
            <a-button type="link" @click="selected = []">{{ t('PreProvision.clear') }}</a-button>
          </template>
          <j-permission-button type="primary" has-permission="system/User:add" :disabled="refreshing || loading" @click="openConfirm(selected)">
            {{ t('PreProvision.syncToPlatform') }}
          </j-permission-button>
        </StickyActionBar>
        <ManualOrExactSyncDrawer v-if="manual" :channels="channels" @close="manual = false" @confirm="openConfirm" />
        <SyncConfirmDrawer v-if="confirmUsers.length" :channels="channels" :users="confirmUsers" @close="confirmUsers = []" @synced="synced" />
      </section>
    </FullPage>
  </j-page-container>
</template>

<script setup lang="ts">
import { computed, onActivated, onBeforeUnmount, onDeactivated, reactive, ref, shallowRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { createReusableTemplate, useElementSize } from '@vueuse/core'
import { message, type TableColumnsType } from 'ant-design-vue'
import dayjs from 'dayjs'
import { useAuthStore } from '@jetlinks-web-core/store/auth'
import { useMenuStore } from '@jetlinks-web-core/store/menu'
import { getFileReadUrl } from '@jetlinks-web-core/api/comm'
import { methodIcons } from '../../ThirdPartyLogin/methodIcons'
import ResponsiveToolbar from '@jetlinks-web-core/components/ResponsiveToolbar'
import {
  listPreProvisionChannels, queryDirectorySnapshots, refreshDirectorySnapshots,
  type DirectorySnapshotPage, type DirectorySnapshotQuery, type DirectorySnapshotUser, type PreProvisionChannel,
} from '@authentication-manager-ui/api/system/thirdPartyDirectory'
import { externalRoleNames, selectable, updateSelection, userSelectionKey } from '../preProvision'
import ManualOrExactSyncDrawer from './ManualOrExactSyncDrawer.vue'
import SyncConfirmDrawer from './SyncConfirmDrawer.vue'

defineOptions({ name: 'SystemUserSync' })
const { t } = useI18n()
const auth = useAuthStore()
const menu = useMenuStore()
const permitted = computed(() => auth.hasPermission('system/User:add'))
const canConfigure = computed(() => auth.hasPermission('system/ThirdPartyLogin:save'))
const back = () => menu.jumpPage('system/User', {})
function configure(id: string) {
  if (canConfigure.value) menu.jumpPage('system/ThirdPartyLogin/Save', { query: { id } })
}

const [DefineChannel, SourceChannel] = createReusableTemplate<{ name: string; method: PreProvisionChannel['method']; logo?: string }>()
const channels = shallowRef<PreProvisionChannel[]>([])
const sources = computed(() => channels.value.filter(({ directory }) => directory.enabled && directory.scim2.queryMode === 'list_and_search'))
const query = reactive<DirectorySnapshotQuery>({ syncStatus: 'all', pageIndex: 0, pageSize: 12 })
const keyword = ref('')
const page = shallowRef<DirectorySnapshotPage>()
const failures = computed(() => page.value?.channelStatuses.filter(item => item.status === 'failed') ?? [])
const lastRefresh = computed(() => page.value?.lastSyncedAt ? dayjs(page.value.lastSyncedAt).format('YYYY-MM-DD HH:mm:ss') : '—')
const statusOptions = computed(() => (['all', 'unbound', 'bound'] as const).map(value => ({
  value, payload: { label: t(`PreProvision.${value}`), count: page.value?.counts[value] },
})))
const tableArea = ref<HTMLElement>()
const { height } = useElementSize(tableArea)
const columns = computed<TableColumnsType<DirectorySnapshotUser>>(() => [
  { key: 'user', title: t('PreProvision.user'), fixed: 'left', width: 210 },
  { key: 'source', title: t('PreProvision.source'), width: 214 },
  { dataIndex: 'externalUserId', title: t('PreProvision.externalId'), ellipsis: true, width: 156 },
  { key: 'department', title: t('PreProvision.department'), ellipsis: true, width: 146 },
  { key: 'role', className: 'external-role', title: t('PreProvision.externalRole'), ellipsis: true, width: 146 },
  { key: 'contact', title: t('PreProvision.contact'), width: 192 },
  { key: 'status', title: t('PreProvision.syncStatus'), width: 176 },
  { key: 'action', title: t('PreProvision.action'), fixed: 'right', width: 100 },
])
const identity = (username: string, employeeNumber: string) => [username, employeeNumber].filter(Boolean).join(' · ')
const selected = shallowRef<DirectorySnapshotUser[]>([])
const selectedChannelCount = computed(() => new Set(selected.value.map(user => user.channelId)).size)
const manual = ref(false)
const confirmUsers = shallowRef<DirectorySnapshotUser[]>([])
const rowSelection = computed(() => ({
  fixed: true, columnWidth: 52, preserveSelectedRowKeys: true,
  selectedRowKeys: selected.value.map(userSelectionKey),
  getCheckboxProps: (user: DirectorySnapshotUser) => ({ disabled: !selectable(user) || refreshing.value }),
  onChange(keys: (number | string)[]) {
    selected.value = updateSelection(selected.value, page.value?.data ?? [], keys)
  },
}))

const loading = ref(false)
const refreshing = ref(false)
const loadError = ref('')
const active = ref(true)
let revision = 0
onActivated(() => { active.value = true })
onDeactivated(() => { active.value = false })
onBeforeUnmount(() => { revision++ })
watch([active, permitted], ([visible, allowed]) => {
  revision++
  selected.value = []
  confirmUsers.value = []
  manual.value = false
  page.value = undefined
  channels.value = []
  refreshing.value = false
  if (visible && allowed) void load(true)
}, { immediate: true })

async function load(initialize = false) {
  const request = ++revision
  loading.value = true
  loadError.value = ''
  try {
    if (initialize) {
      const result = await listPreProvisionChannels()
      if (request !== revision) return
      channels.value = result
      if (!sources.value.some(source => source.id === query.channelId)) query.channelId = query.groupId = query.roleId = undefined
    }
    const result = await queryDirectorySnapshots({ ...query })
    if (request !== revision) return
    if (query.roleId && !result.roles?.some(role => role.id === query.roleId)) {
      query.roleId = undefined
      return firstPage()
    }
    if (query.pageIndex && query.pageIndex * query.pageSize >= result.total) return firstPage()
    page.value = result
    tableArea.value?.scrollTo(0, 0)
  } catch {
    if (request !== revision) return
    page.value = undefined
    loadError.value = t(initialize && !channels.value.length ? 'PreProvision.loadFailed' : 'PreProvision.queryError')
  } finally {
    if (request === revision) loading.value = false
  }
}

function firstPage() {
  query.pageIndex = 0
  void load()
}
function setStatus(value: string | number) {
  if (value !== 'bound' && value !== 'unbound' && value !== 'all') return
  query.syncStatus = value
  firstPage()
}
function setChannel(id: unknown) {
  query.channelId = typeof id === 'string' ? id : undefined
  query.groupId = undefined
  query.roleId = undefined
  firstPage()
}
function search(value: string) {
  query.keyword = value.trim() || undefined
  firstPage()
}
function paginate(current: number, size: number) {
  query.pageIndex = current - 1
  query.pageSize = size
  void load()
}
async function refresh(channelId?: string) {
  if (!permitted.value || refreshing.value) return
  refreshing.value = true
  try {
    await refreshDirectorySnapshots(channelId ? [channelId] : undefined)
    if (!active.value || !permitted.value) return
    selected.value = channelId ? selected.value.filter(user => user.channelId !== channelId) : []
    firstPage()
  } catch {
    message.error(t('PreProvision.refreshFailed'))
  } finally {
    refreshing.value = false
  }
}
function openConfirm(users: DirectorySnapshotUser[]) {
  if (!permitted.value) return
  manual.value = false
  confirmUsers.value = users
}
function synced(keys: string[]) {
  const success = new Set(keys)
  selected.value = selected.value.filter(user => !success.has(userSelectionKey(user)))
  void load()
}
</script>

<style scoped lang="less">
.sync-page {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  gap: var(--space-3);
  overflow: auto;
}
header, .identity, .source-channel {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  white-space: nowrap;
}
header { justify-content: space-between; flex-wrap: wrap; }
h1 { font-size: var(--fs-20); font-weight: 600; margin: 0; }
.secondary { color: var(--text-color-secondary); font-size: var(--fs-12); }
.count { font-variant-numeric: tabular-nums; }
.failures { max-height: 9rem; overflow: auto; flex: none; }
.channel-filter { width: 16rem; }
.group-filter, .role-filter { width: 11rem; }
.source-channel { max-width: 22rem; }
.source-channel > :not(.truncate) { flex: none; }
.truncate { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.table-area { flex: 1; min-height: 14rem; overflow: auto; }
</style>
