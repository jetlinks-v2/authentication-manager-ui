<template>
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
        <div class="sync-toolbar">
          <a-segmented :value="query.syncStatus" :options="statusOptions" @change="setStatus">
            <template #label="{ payload }">
              {{ payload.label }} <span class="count" :class="{ secondary: payload.count === 0 }">{{ payload.count ?? '—' }}</span>
            </template>
          </a-segmented>
          <ConditionFilter
            v-model="filterTerms"
            class="sync-filter"
            :fields="filterFields"
            :placeholder="t('PreProvision.searchHint')"
            @change="handleFilter"
          />
        </div>
        <a-alert v-if="failures.length" class="failures" type="warning" show-icon>
          <template #message>
            <div v-for="item in failures" :key="item.channelId">
              {{ item.channelName }}: {{ item.error }}
              <j-permission-button type="link" has-permission="system/User:add" :disabled="refreshing" @click="refresh(item.channelId)">
                {{ t('PreProvision.retry') }}
              </j-permission-button>
              <j-permission-button type="link" has-permission="system/ThirdPartyLogin:save" @click="checkConfig(item.channelId)">
                {{ t('PreProvision.checkConfig') }}
              </j-permission-button>
            </div>
          </template>
        </a-alert>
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
              <div v-else-if="column.key === 'source'" class="source-cell">
                <a-avatar :size="26" shape="square" :src="getFileReadUrl(record.channelLogoUrl) || methodIcons[record.channelMethod]" />
                <div class="source-meta">
                  <j-ellipsis>{{ record.channelName }}</j-ellipsis>
                  <a-tag class="method-tag">{{ record.channelMethod === 'oidc' ? 'OIDC' : 'OAuth2' }}</a-tag>
                </div>
              </div>
              <template v-else-if="column.key === 'department'">{{ record.departmentNames?.join(' / ') || '-' }}</template>
              <template v-else-if="column.key === 'role'">{{ externalRoleNames(record as UserSyncSnapshotUser).join(' / ') || '-' }}</template>
              <template v-else-if="column.key === 'contact'">
                <div class="truncate" :title="record.email">{{ record.email || '-' }}</div>
                <div class="secondary truncate" :title="record.telephone">{{ record.telephone || '-' }}</div>
              </template>
              <template v-else-if="column.key === 'status'">
                <j-badge-status
                  :status="record.bound ? 'success' : 'default'"
                  :text="t(record.bound ? 'PreProvision.bound' : 'PreProvision.unbound')"
                />
                <a
                  v-if="record.bound && record.boundUsername"
                  class="account-link"
                  @click="openPlatformUser(record.boundUsername)"
                >
                  <j-ellipsis>{{ record.boundUsername }}</j-ellipsis>
                </a>
              </template>
              <template v-else-if="column.key === 'action'">
                <template v-if="selectable(record as UserSyncSnapshotUser)">
                  <j-permission-button type="link" has-permission="system/User:add" :disabled="refreshing" @click="openConfirm([record as UserSyncSnapshotUser])">
                    {{ t(record.bound ? 'PreProvision.adjustGrants' : 'PreProvision.sync') }}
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
import { useElementSize } from '@vueuse/core'
import { message, type TableColumnsType } from 'ant-design-vue'
import dayjs from 'dayjs'
import { useAuthStore } from '@jetlinks-web-core/store/auth'
import { useMenuStore } from '@jetlinks-web-core/store/menu'
import type { ConditionFieldSchema, ConditionFilterChangePayload, ConditionTerm } from '@jetlinks-web-core/components/ConditionFilter'
import { getFileReadUrl } from '@jetlinks-web-core/api/comm'
import { methodIcons } from '../../ThirdPartyLogin/methodIcons'
import {
  listPreProvisionChannels, queryUserSyncSnapshots, refreshUserSyncSnapshots,
  type UserSyncSnapshotPage, type UserSyncSnapshotQuery, type UserSyncSnapshotUser, type PreProvisionChannel,
} from '@authentication-manager-ui/api/system/thirdPartyUserSync'
import { externalRoleNames, selectable, updateSelection, userSelectionKey } from '../preProvision'
import ManualOrExactSyncDrawer from './ManualOrExactSyncDrawer.vue'
import SyncConfirmDrawer from './SyncConfirmDrawer.vue'

defineOptions({ name: 'SystemUserSync' })
const { t } = useI18n()
const auth = useAuthStore()
const menu = useMenuStore()
const permitted = computed(() => auth.hasPermission('system/User:add'))
const back = () => menu.jumpPage('system/User', {})
const openPlatformUser = (username: string) => menu.jumpPage('system/User', { query: { username } })

const channels = shallowRef<PreProvisionChannel[]>([])
const sources = computed(() => channels.value.filter(({ userSync }) => userSync.enabled && userSync.queryMode === 'list_and_search'))
const query = reactive<UserSyncSnapshotQuery>({ syncStatus: 'all', pageIndex: 0, pageSize: 12 })
const filterTerms = ref<ConditionTerm[]>([])
const page = shallowRef<UserSyncSnapshotPage>()
const failures = computed(() => page.value?.channelStatuses?.filter(status => status.status === 'failed') ?? [])
const sourceKey = computed(() => sources.value.map(source => `${source.id}:${source.name}`).join('\n'))
const groupKey = computed(() => (page.value?.groups ?? []).map(group => `${group.id}:${group.displayName}`).join('\n'))
const roleKey = computed(() => (page.value?.roles ?? []).map(role => `${role.id}:${role.displayName}`).join('\n'))
const filterFields = computed<ConditionFieldSchema[]>(() => {
  const fields: ConditionFieldSchema[] = [
    {
      dataIndex: 'keyword',
      title: t('PreProvision.user'),
      search: { type: 'string', first: true, defaultTermType: 'like', termTypeOptions: ['like'] },
    },
  ]
  if (sourceKey.value) {
    fields.push({
      dataIndex: 'channelId',
      title: t('PreProvision.source'),
      search: {
        type: 'select',
        defaultTermType: 'eq',
        termTypeOptions: ['eq'],
        options: () => Promise.resolve(sources.value.map(source => ({ label: source.name, value: source.id }))),
      },
    })
  }
  if (groupKey.value) {
    fields.push({
      dataIndex: 'groupId',
      title: t('PreProvision.department'),
      search: {
        type: 'select',
        defaultTermType: 'eq',
        termTypeOptions: ['eq'],
        options: () => Promise.resolve((page.value?.groups ?? []).map(group => ({ label: group.displayName, value: group.id }))),
      },
    })
  }
  if (roleKey.value) {
    fields.push({
      dataIndex: 'roleId',
      title: t('PreProvision.externalRole'),
      search: {
        type: 'select',
        defaultTermType: 'eq',
        termTypeOptions: ['eq'],
        options: () => Promise.resolve((page.value?.roles ?? []).map(role => ({ label: role.displayName, value: role.id }))),
      },
    })
  }
  return fields
})
const lastRefresh = computed(() => page.value?.lastSyncedAt ? dayjs(page.value.lastSyncedAt).format('YYYY-MM-DD HH:mm:ss') : '—')
const statusOptions = computed(() => (['all', 'unbound', 'bound'] as const).map(value => ({
  value, payload: { label: t(`PreProvision.${value}`), count: page.value?.counts[value] },
})))
const tableArea = ref<HTMLElement>()
const { height } = useElementSize(tableArea)
const columns = computed<TableColumnsType<UserSyncSnapshotUser>>(() => [
  { key: 'user', title: t('PreProvision.user'), fixed: 'left', width: 210 },
  { key: 'source', title: t('PreProvision.source'), width: 196 },
  { dataIndex: 'externalUserId', title: t('PreProvision.externalId'), ellipsis: true, width: 140 },
  { key: 'department', title: t('PreProvision.department'), ellipsis: true, width: 146 },
  { key: 'role', className: 'external-role', title: t('PreProvision.externalRole'), ellipsis: true, width: 146 },
  { key: 'contact', title: t('PreProvision.contact'), width: 180 },
  { key: 'status', title: t('PreProvision.syncStatus'), width: 224 },
  { key: 'action', title: t('PreProvision.action'), fixed: 'right', width: 100 },
])
const identity = (username: string, employeeNumber: string) => [username, employeeNumber].filter(Boolean).join(' · ')
const selected = shallowRef<UserSyncSnapshotUser[]>([])
const selectedChannelCount = computed(() => new Set(selected.value.map(user => user.channelId)).size)
const manual = ref(false)
const confirmUsers = shallowRef<UserSyncSnapshotUser[]>([])
const rowSelection = computed(() => ({
  fixed: true, columnWidth: 52, preserveSelectedRowKeys: true,
  selectedRowKeys: selected.value.map(userSelectionKey),
  getCheckboxProps: (user: UserSyncSnapshotUser) => ({ disabled: !selectable(user) || refreshing.value }),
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
function stripFilterColumns(columns: string[]) {
  if (!filterTerms.value.length) return
  const drop = new Set(columns)
  const pruned = filterTerms.value.filter(term => !term.column || !drop.has(term.column))
  if (pruned.length !== filterTerms.value.length) filterTerms.value = pruned
}

watch([active, permitted], ([visible, allowed]) => {
  revision++
  selected.value = []
  confirmUsers.value = []
  manual.value = false
  page.value = undefined
  channels.value = []
  filterTerms.value = []
  query.keyword = query.channelId = query.groupId = query.roleId = undefined
  query.syncStatus = 'all'
  query.pageIndex = 0
  refreshing.value = false
  if (visible && allowed) void load(true)
}, { immediate: true })

async function load(initialize = false) {
  const request = ++revision
  refreshing.value = false
  loading.value = true
  loadError.value = ''
  try {
    if (initialize) {
      const result = await listPreProvisionChannels()
      if (request !== revision) return
      channels.value = result
      if (query.channelId && !sources.value.some(source => source.id === query.channelId)) {
        query.channelId = query.groupId = query.roleId = undefined
        stripFilterColumns(['channelId', 'groupId', 'roleId'])
      }
    }
    const result = await queryUserSyncSnapshots({ ...query })
    if (request !== revision) return
    if (query.roleId && !result.roles?.some(role => role.id === query.roleId)) {
      query.roleId = undefined
      stripFilterColumns(['roleId'])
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
function collectTerms(terms: ConditionTerm[] = []): ConditionTerm[] {
  return terms.flatMap(term => Array.isArray(term.terms) ? collectTerms(term.terms) : [term])
}
function handleFilter({ filter }: ConditionFilterChangePayload) {
  const previousChannel = query.channelId
  let nextKeyword: string | undefined
  let nextChannel: string | undefined
  let nextGroup: string | undefined
  let nextRole: string | undefined
  for (const term of collectTerms(filter.terms)) {
    const raw = Array.isArray(term.value) ? term.value[0] : term.value
    const value = typeof raw === 'string' ? raw.replace(/^%+|%+$/g, '').trim() : ''
    if (!value) continue
    if (term.column === 'keyword') nextKeyword = value
    else if (term.column === 'channelId') nextChannel = value
    else if (term.column === 'groupId') nextGroup = value
    else if (term.column === 'roleId') nextRole = value
  }
  const channelChanged = nextChannel !== previousChannel
  query.keyword = nextKeyword
  query.channelId = nextChannel
  query.groupId = channelChanged ? undefined : nextGroup
  query.roleId = channelChanged ? undefined : nextRole
  if (channelChanged) stripFilterColumns(['groupId', 'roleId'])
  firstPage()
}
function paginate(current: number, size: number) {
  query.pageIndex = current - 1
  query.pageSize = size
  void load()
}
function checkConfig(id: string) {
  if (auth.hasPermission('system/ThirdPartyLogin:save')) menu.jumpPage('system/ThirdPartyLogin/Save', { query: { id, tab: 'userSync' } })
}
async function refresh(channelId?: string) {
  if (!permitted.value || refreshing.value) return
  const request = ++revision
  refreshing.value = true
  loading.value = false
  try {
    const params = { ...query, pageIndex: 0 }
    const result = await refreshUserSyncSnapshots(channelId ? { ...params, channelIds: [channelId] } : params)
    if (request !== revision) return
    const target = channelId ?? query.channelId
    selected.value = target ? selected.value.filter(user => user.channelId !== target) : []
    const failed = result.channelStatuses.filter(status => status.status === 'failed')
    if (failed.length) message.warning(t('PreProvision.refreshFailed'))
    let next = result
    if (channelId && !query.channelId && sources.value.length > 1) {
      const remaining = failures.value.filter(status => status.channelId !== channelId)
      if (failed.length && page.value) {
        page.value = { ...page.value, channelStatuses: page.value.channelStatuses.map(status =>
          status.channelId === channelId ? failed[0] : status) }
        return
      }
      next = await queryUserSyncSnapshots(params)
      if (request !== revision) return
      next.channelStatuses = next.channelStatuses.map(status =>
        remaining.find(item => item.channelId === status.channelId) ?? status)
    }
    query.pageIndex = 0
    page.value = next
    loadError.value = ''
    tableArea.value?.scrollTo(0, 0)
  } catch {
    if (request === revision) message.error(t('PreProvision.refreshFailed'))
  } finally {
    if (request === revision) refreshing.value = false
  }
}
function openConfirm(users: UserSyncSnapshotUser[]) {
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
.sync-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: var(--space-3);
}
.sync-filter {
  flex: 1 1 20rem;
  min-width: 16rem;
}
.source-channel { max-width: 22rem; }
.source-channel > :not(.truncate) { flex: none; }
.source-cell { display: flex; align-items: center; gap: var(--space-2); min-width: 0; }
.source-cell > :first-child { flex: none; }
.source-meta { min-width: 0; flex: 1; display: flex; flex-direction: column; align-items: flex-start; gap: 2px; }
.method-tag { margin: 0; line-height: 18px; font-size: var(--fs-12); }
.account-link { display: block; font-size: var(--fs-12); }
.truncate { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.table-area { flex: 1; min-height: 14rem; overflow: auto; }
</style>
