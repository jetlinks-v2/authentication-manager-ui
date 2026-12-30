<template>
  <j-page-container>
    <FullPage flex transparent-background>
      <a-result v-if="!permitted" status="403" :title="t('PreProvision.denied')">
        <template #extra><a-button @click="back">{{ t('PreProvision.return') }}</a-button></template>
      </a-result>
      <section v-else class="sync-page">
        <div class="sync-page__header">
          <a-tooltip :title="t('PreProvision.return')">
            <a-button type="text" :aria-label="t('PreProvision.return')" @click="back">
              <template #icon><AIcon type="ArrowLeftOutlined" /></template>
            </a-button>
          </a-tooltip>
          <h1>{{ t('PreProvision.title') }}</h1>
          <span class="secondary sync-refresh-time">{{ t('PreProvision.lastRefresh') }} {{ lastRefresh }}</span>
        </div>
        <ResponsiveToolbar class="sync-toolbar" :stack-below="0">
          <template #leading>
            <a-segmented :value="query.syncStatus" :options="statusOptions" @change="setStatus">
              <template #label="{ payload }">
                <span class="sync-segmented__item">
                  <span>{{ payload.label }}</span>
                  <span class="count" :class="{ secondary: payload.count === 0 }">{{ payload.count ?? '—' }}</span>
                </span>
              </template>
            </a-segmented>
          </template>
          <template #search>
            <ConditionFilter
              v-model="filterTerms"
              no-margin
              :fields="filterFields"
              :placeholder="t('PreProvision.searchHint')"
              @change="handleFilter"
            />
          </template>
          <template #actions>
            <j-permission-button
              type="primary"
              :has-permission="THIRD_PARTY_PERMISSION.userAdd"
              :disabled="!channels.length || refreshing"
              @click="manual = true"
            >
              <template #icon><AIcon type="PlusOutlined" /></template>
              {{ t('PreProvision.manualOrExact') }}
            </j-permission-button>
            <j-permission-button
              :has-permission="THIRD_PARTY_PERMISSION.userAdd"
              :loading="refreshing"
              :disabled="!sources.length"
              @click="refresh()"
            >
              <template #icon><AIcon type="ReloadOutlined" /></template>
              {{ t('PreProvision.refresh') }}
            </j-permission-button>
          </template>
        </ResponsiveToolbar>
        <a-result v-if="loadError" status="error" :title="loadError">
          <template #extra><a-button @click="load(true)">{{ t('PreProvision.retry') }}</a-button></template>
        </a-result>
        <div v-else ref="tableArea" class="table-area">
          <a-table :columns="columns" :data-source="page?.data || []" :row-key="userSelectionKey" :row-selection="rowSelection"
            :pagination="false" :loading="loading" :scroll="{ x: 1474, y: Math.max(160, height - 60) }" table-layout="fixed">
            <template #emptyText>
              <CloudEmpty v-if="sources.length" type="compact" :description="t('PreProvision.noMatches')" />
              <CloudEmpty v-else-if="!channels.length" type="compact" :heading="t('PreProvision.noChannels')" :description="t('PreProvision.configure')">
                <a-button v-if="canConfigureLogin" type="primary" @click="goThirdPartyLogin">
                  {{ t('PreProvision.goConfigureChannels') }}
                </a-button>
              </CloudEmpty>
              <CloudEmpty v-else type="compact" :heading="t('PreProvision.noSourcesHeading')" :description="t('PreProvision.noSources')">
                <j-permission-button type="primary" :has-permission="THIRD_PARTY_PERMISSION.userAdd" :disabled="refreshing" @click="manual = true">
                  {{ t('PreProvision.startManualOrExact') }}
                </j-permission-button>
              </CloudEmpty>
            </template>
            <template #bodyCell="{ column, record }">
              <template v-if="column.key === 'user'">
                <div class="identity">
                  <strong class="truncate" :title="record.displayName">{{ record.displayName }}</strong>
                  <StatusTag :bordered="false" :status="record.active ? 'success' : 'error'" :text="t(record.active ? 'PreProvision.active' : 'PreProvision.inactive')" />
                </div>
                <div class="secondary truncate" :title="identity(record.username, record.employeeNumber)">{{ identity(record.username, record.employeeNumber) }}</div>
              </template>
              <div v-else-if="column.key === 'source'" class="source-cell">
                <span class="source-avatar">
                  <img :src="getFileReadUrl(record.channelLogoUrl) || methodIcons[record.channelMethod as PreProvisionChannel['method']]" alt="" />
                </span>
                <div class="source-meta">
                  <j-ellipsis>{{ record.channelName }}</j-ellipsis>
                  <a-tag class="method-tag">{{ t(`ThirdPartyLogin.${record.channelMethod}`) }}</a-tag>
                </div>
              </div>
              <template v-else-if="column.key === 'department'">{{ record.departmentNames?.join(' / ') || '-' }}</template>
              <template v-else-if="column.key === 'role'">{{ externalRoleNames(record as UserSyncSnapshotUser).join(' / ') || '-' }}</template>
              <template v-else-if="column.key === 'contact'">
                <div class="truncate" :title="record.email">{{ record.email || '-' }}</div>
                <div class="secondary truncate" :title="record.telephone">{{ record.telephone || '-' }}</div>
              </template>
              <template v-else-if="column.key === 'status'">
                <StatusTag
                  :bordered="false"
                  :status="record.bound ? 'success' : 'default'"
                  :text="t(record.bound ? 'PreProvision.bound' : 'PreProvision.unbound')"
                />
                <a-popover
                  v-if="record.bound && (record.boundUsername || record.boundUserId)"
                  trigger="click"
                  placement="left"
                  @open-change="(open: boolean) => open && loadBoundUserDetail(record.boundUserId)"
                >
                  <template #content>
                    <div class="account-popover">
                      <a-skeleton v-if="record.boundUserId && boundUserLoading[record.boundUserId]" active :title="false" :paragraph="{ rows: 4 }" />
                      <div v-else-if="record.boundUserId && boundUserError[record.boundUserId]" class="account-popover__error">
                        <span>{{ t('PreProvision.loadFailed') }}</span>
                        <a-button size="small" @click="loadBoundUserDetail(record.boundUserId, true)">
                          {{ t('ThirdPartyLogin.retry') }}
                        </a-button>
                      </div>
                      <template v-else>
                        <div class="account-popover__head">
                          <strong class="account-popover__name">
                            {{ boundUserDetail(record.boundUserId)?.name || record.displayName || record.boundUsername }}
                          </strong>
                          <StatusTag
                            v-if="boundUserDetail(record.boundUserId)?.status !== undefined"
                            :bordered="false"
                            :status="isBoundUserEnabled(boundUserDetail(record.boundUserId)?.status) ? 'success' : 'disabled'"
                            :text="boundUserStatusText(boundUserDetail(record.boundUserId)?.status)"
                          />
                        </div>
                        <dl class="account-popover__list">
                          <div class="account-popover__row">
                            <dt>{{ t('User.index.673867-11') }}</dt>
                            <dd>{{ boundUserDetail(record.boundUserId)?.username || record.boundUsername || '-' }}</dd>
                          </div>
                          <div class="account-popover__row">
                            <dt>{{ t('PreProvision.platformOrg') }}</dt>
                            <dd>{{ formatNamedList(boundUserDetail(record.boundUserId)?.orgList) }}</dd>
                          </div>
                          <div class="account-popover__row">
                            <dt>{{ t('PreProvision.platformRole') }}</dt>
                            <dd>{{ formatNamedList(boundUserDetail(record.boundUserId)?.roleList) }}</dd>
                          </div>
                          <div class="account-popover__row">
                            <dt>{{ t('User.index.673867-16') }}</dt>
                            <dd>{{ boundUserDetail(record.boundUserId)?.email || '-' }}</dd>
                          </div>
                          <div class="account-popover__row">
                            <dt>{{ t('User.index.673867-15') }}</dt>
                            <dd>{{ boundUserDetail(record.boundUserId)?.telephone || '-' }}</dd>
                          </div>
                        </dl>
                      </template>
                    </div>
                  </template>
                  <button type="button" class="account-link">
                    <j-ellipsis>{{ record.boundUsername || record.boundUserId }}</j-ellipsis>
                  </button>
                </a-popover>
              </template>
              <template v-else-if="column.key === 'action'">
                <div v-if="selectable(record as UserSyncSnapshotUser) || unbindable(record as UserSyncSnapshotUser)" class="row-actions">
                  <j-permission-button
                    v-if="selectable(record as UserSyncSnapshotUser)"
                    size="small"
                    :has-permission="THIRD_PARTY_PERMISSION.userAdd"
                    :disabled="refreshing || unbinding"
                    @click="openConfirm([record as UserSyncSnapshotUser])"
                  >
                    {{ t(record.bound ? 'PreProvision.adjustGrants' : 'PreProvision.sync') }}
                  </j-permission-button>
                  <j-permission-button
                    v-if="unbindable(record as UserSyncSnapshotUser)"
                    type="link"
                    size="small"
                    danger
                    :has-permission="THIRD_PARTY_PERMISSION.userAdd"
                    :disabled="refreshing || unbinding"
                    @click="openUnbind([record as UserSyncSnapshotUser])"
                  >
                    {{ t('PreProvision.unbind') }}
                  </j-permission-button>
                </div>
                <template v-else>-</template>
              </template>
            </template>
          </a-table>
        </div>
        <CorePagination v-if="page?.total" :current="query.pageIndex + 1" :page-size="query.pageSize" :total="page.total" @change="paginate" />
        <StickyActionBar v-if="selected.length">
          <template #hint>
            <span class="selection-hint">
              {{ t('PreProvision.selection', { count: selected.length, channels: selectedChannelCount }) }}
              <a-button size="small" @click="selected = []">{{ t('PreProvision.clear') }}</a-button>
            </span>
          </template>
          <j-permission-button
            v-if="selectedUnbindable.length"
            danger
            :has-permission="THIRD_PARTY_PERMISSION.userAdd"
            :disabled="refreshing || loading || unbinding"
            @click="openUnbind(selectedUnbindable)"
          >
            {{ t('PreProvision.batchUnbind') }} ({{ selectedUnbindable.length }})
          </j-permission-button>
          <j-permission-button
            v-if="selectedSyncable.length"
            type="primary"
            :has-permission="THIRD_PARTY_PERMISSION.userAdd"
            :disabled="refreshing || loading || unbinding"
            @click="openConfirm(selectedSyncable)"
          >
            {{ t('PreProvision.syncToPlatform') }}
          </j-permission-button>
        </StickyActionBar>
        <ManualOrExactSyncDrawer v-if="manual" :channels="channels" @close="manual = false" @confirm="openConfirm" @synced="synced" />
        <SyncConfirmDrawer v-if="confirmUsers.length" :channels="channels" :users="confirmUsers" @close="confirmUsers = []" @synced="synced" />
        <a-modal
          :open="unbindTargets.length > 0"
          :width="480"
          :title="unbindModalTitle"
          :mask-closable="false"
          :closable="!unbinding"
          :confirm-loading="unbinding"
          :ok-text="t('PreProvision.unbindConfirmOk')"
          :ok-button-props="{ danger: true }"
          :cancel-text="t('ThirdPartyLogin.cancel')"
          @ok="confirmUnbind"
          @cancel="closeUnbind"
        >
          <div class="unbind-modal">
            <p class="unbind-modal__desc">{{ t('PreProvision.unbindConfirmDesc') }}</p>
            <ul class="unbind-modal__list">
              <li v-for="item in unbindTargets.slice(0, UNBIND_PREVIEW_LIMIT)" :key="userSelectionKey(item)" class="unbind-modal__item">
                <span class="unbind-modal__name">{{ item.displayName || item.externalUserId }}</span>
                <span class="unbind-modal__arrow">→</span>
                <span class="unbind-modal__bound">{{ item.boundUsername || item.boundUserId }}</span>
              </li>
              <li v-if="unbindTargets.length > UNBIND_PREVIEW_LIMIT" class="unbind-modal__more">
                {{ t('PreProvision.unbindMore', { count: unbindTargets.length }) }}
              </li>
            </ul>
            <a-checkbox v-model:checked="unbindDisableUser" class="unbind-modal__check" :disabled="unbinding">
              {{ t('PreProvision.unbindDisableUser') }}
            </a-checkbox>
          </div>
        </a-modal>
      </section>
    </FullPage>
  </j-page-container>
</template>

<script setup lang="ts">
import { computed, onActivated, onBeforeUnmount, onDeactivated, reactive, ref, shallowRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useElementSize } from '@vueuse/core'
import type { TableColumnsType } from 'ant-design-vue'
import dayjs from 'dayjs'
import { useAuthStore } from '@jetlinks-web-core/store/auth'
import { useMenuStore } from '@jetlinks-web-core/store/menu'
import { StatusTag } from '@jetlinks-web-core/components'
import { onlyMessage } from '@jetlinks-web-core/utils'
import ResponsiveToolbar from '@jetlinks-web-core/components/ResponsiveToolbar'
import type { ConditionFieldSchema, ConditionFilterChangePayload, ConditionTerm } from '@jetlinks-web-core/components/ConditionFilter'
import { getFileReadUrl } from '@jetlinks-web-core/api/comm'
import { getUser_api } from '@authentication-manager-ui/api/system/user'
import { collectTerms } from '@authentication-manager-ui/views/system/conditionFilterUtils'
import {
  DEFAULT_LIST_PAGE_SIZE,
  ERROR_PREVIEW_LIMIT,
  THIRD_PARTY_PERMISSION,
  THIRD_PARTY_ROUTE,
  UNBIND_PREVIEW_LIMIT,
  USER_STATUS,
  USER_SYNC_QUERY_MODE,
} from '../../ThirdPartyLogin/constants'
import { methodIcons } from '../../ThirdPartyLogin/methodIcons'
import {
  listPreProvisionChannels, queryUserSyncSnapshots, refreshUserSyncSnapshots, unbindExternalUsers,
  type UserSyncSnapshotPage, type UserSyncSnapshotQuery, type UserSyncSnapshotUser, type PreProvisionChannel,
} from '@authentication-manager-ui/api/system/thirdPartyUserSync'
import {
  canSelectForBatch, executeUnbindBatches, externalRoleNames, selectable, unbindable, updateBatchSelection, userSelectionKey,
} from '../preProvision'
import ManualOrExactSyncDrawer from './ManualOrExactSyncDrawer.vue'
import SyncConfirmDrawer from './SyncConfirmDrawer.vue'

defineOptions({ name: 'SystemUserSync' })
const { t } = useI18n()
const auth = useAuthStore()
const menu = useMenuStore()
const permitted = computed(() => auth.hasPermission(THIRD_PARTY_PERMISSION.userAdd))
const canConfigureLogin = computed(() => auth.hasPermission(THIRD_PARTY_PERMISSION.save))
const back = () => menu.jumpPage(THIRD_PARTY_ROUTE.user, {})
const goThirdPartyLogin = () => menu.jumpPage(THIRD_PARTY_ROUTE.list, {})

type BoundUserStatus = number | { value?: number | string; text?: string }

interface BoundUserDetail {
  id?: string
  name?: string
  username?: string
  status?: BoundUserStatus
  email?: string
  telephone?: string
  orgList?: Array<{ id?: string; name?: string }>
  roleList?: Array<{ id?: string; name?: string }>
}

const boundUserDetails = reactive<Record<string, BoundUserDetail>>({})
const boundUserLoading = reactive<Record<string, boolean>>({})
const boundUserError = reactive<Record<string, boolean>>({})
let boundUserCacheEpoch = 0

function boundUserDetail(userId?: string) {
  return userId ? boundUserDetails[userId] : undefined
}

function isBoundUserEnabled(status?: BoundUserStatus): boolean {
  const raw = typeof status === 'object' && status !== null ? status.value : status
  return raw === USER_STATUS.enabled || raw === String(USER_STATUS.enabled) || raw === 'enabled'
}

function boundUserStatusText(status?: BoundUserStatus): string {
  if (typeof status === 'object' && status !== null && status.text?.trim()) {
    return status.text.trim()
  }
  return t(isBoundUserEnabled(status) ? 'ThirdPartyLogin.enabled' : 'ThirdPartyLogin.disabled')
}

function formatNamedList(items?: Array<{ name?: string }>) {
  const names = (items ?? []).map(item => item.name?.trim()).filter(Boolean)
  return names.length ? names.join(t('PreProvision.listSeparator')) : '-'
}

function clearBoundUserCache() {
  boundUserCacheEpoch++
  for (const key of Object.keys(boundUserDetails)) delete boundUserDetails[key]
  for (const key of Object.keys(boundUserLoading)) delete boundUserLoading[key]
  for (const key of Object.keys(boundUserError)) delete boundUserError[key]
}

async function loadBoundUserDetail(userId?: string, force = false) {
  if (!userId) return
  if (boundUserLoading[userId]) return
  if (!force && boundUserDetails[userId]) return
  const epoch = boundUserCacheEpoch
  boundUserLoading[userId] = true
  boundUserError[userId] = false
  try {
    const resp = await getUser_api(userId) as { result?: BoundUserDetail }
    if (epoch !== boundUserCacheEpoch) return
    if (resp?.result) {
      boundUserDetails[userId] = resp.result
    } else {
      boundUserError[userId] = true
    }
  } catch {
    if (epoch === boundUserCacheEpoch) boundUserError[userId] = true
  } finally {
    if (epoch === boundUserCacheEpoch) boundUserLoading[userId] = false
  }
}

const channels = shallowRef<PreProvisionChannel[]>([])
const sources = computed(() => channels.value.filter(({ userSync }) => userSync.enabled && userSync.queryMode === USER_SYNC_QUERY_MODE.listAndSearch))
const query = reactive<UserSyncSnapshotQuery>({ syncStatus: 'all', pageIndex: 0, pageSize: DEFAULT_LIST_PAGE_SIZE })
const filterTerms = ref<ConditionTerm[]>([])
const page = shallowRef<UserSyncSnapshotPage>()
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
  { key: 'user', title: t('PreProvision.user'), fixed: 'left', width: 250 },
  { key: 'source', title: t('PreProvision.source'), width: 176 },
  { dataIndex: 'externalUserId', title: t('PreProvision.externalId'), ellipsis: true, width: 180 },
  { key: 'department', title: t('PreProvision.department'), ellipsis: true, width: 130 },
  { key: 'role', className: 'external-role', title: t('PreProvision.externalRole'), ellipsis: true, width: 130 },
  { key: 'contact', title: t('PreProvision.contact'), width: 180 },
  { key: 'status', title: t('PreProvision.syncStatus'), width: 200 },
  { key: 'action', title: t('PreProvision.action'), fixed: 'right', width: 176 },
])
const identity = (username: string, employeeNumber: string) => [username, employeeNumber].filter(Boolean).join(' · ')
const selected = shallowRef<UserSyncSnapshotUser[]>([])
const selectedSyncable = computed(() => selected.value.filter(selectable))
const selectedUnbindable = computed(() => selected.value.filter(unbindable))
const selectedChannelCount = computed(() => new Set(selected.value.map(user => user.channelId)).size)
const manual = ref(false)
const confirmUsers = shallowRef<UserSyncSnapshotUser[]>([])
const unbindTargets = shallowRef<UserSyncSnapshotUser[]>([])
const unbindDisableUser = ref(false)
const unbinding = ref(false)
const unbindModalTitle = computed(() => unbindTargets.value.length === 1
  ? t('PreProvision.unbindConfirmTitle', { name: unbindTargets.value[0].displayName || unbindTargets.value[0].externalUserId })
  : t('PreProvision.unbindConfirmBatchTitle', { count: unbindTargets.value.length }))
const rowSelection = computed(() => ({
  fixed: true, columnWidth: 52, preserveSelectedRowKeys: true,
  selectedRowKeys: selected.value.map(userSelectionKey),
  getCheckboxProps: (user: UserSyncSnapshotUser) => ({ disabled: !canSelectForBatch(user) || refreshing.value || unbinding.value }),
  onChange(keys: (number | string)[]) {
    selected.value = updateBatchSelection(selected.value, page.value?.data ?? [], keys)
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
  unbindTargets.value = []
  unbindDisableUser.value = false
  unbinding.value = false
  manual.value = false
  clearBoundUserCache()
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
    const staleColumns: string[] = []
    if (query.groupId && !result.groups?.some(group => group.id === query.groupId)) {
      query.groupId = undefined
      staleColumns.push('groupId')
    }
    if (query.roleId && !result.roles?.some(role => role.id === query.roleId)) {
      query.roleId = undefined
      staleColumns.push('roleId')
    }
    if (staleColumns.length) {
      stripFilterColumns(staleColumns)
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
async function refresh() {
  if (!permitted.value || refreshing.value) return
  const request = ++revision
  refreshing.value = true
  loading.value = false
  try {
    const params = { ...query, pageIndex: 0 }
    const result = await refreshUserSyncSnapshots(params)
    if (request !== revision) return
    const target = query.channelId
    selected.value = target ? selected.value.filter(user => user.channelId !== target) : []
    query.pageIndex = 0
    page.value = result
    loadError.value = ''
    tableArea.value?.scrollTo(0, 0)
  } catch {
    if (request === revision) loadError.value = t('PreProvision.queryError')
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
  clearBoundUserCache()
  void load()
}
function openUnbind(users: UserSyncSnapshotUser[]) {
  if (!permitted.value || unbinding.value) return
  const targets = users.filter(unbindable)
  if (!targets.length) return
  unbindDisableUser.value = false
  unbindTargets.value = targets
}
function closeUnbind() {
  if (!unbinding.value) unbindTargets.value = []
}
async function confirmUnbind() {
  if (!permitted.value || unbinding.value || !unbindTargets.value.length) return
  const req = revision
  const targets = [...unbindTargets.value]
  const disableUser = unbindDisableUser.value
  unbinding.value = true
  try {
    const outcome = await executeUnbindBatches(
      targets,
      unbindExternalUsers,
      { disableUser },
      () => req !== revision || !active.value,
    )
    if (!outcome || req !== revision || !active.value) return
    const { succeededKeys, failedCount, errors } = outcome
    const detail = errors.length
      ? `${t('PreProvision.colonSeparator')}${errors.slice(0, ERROR_PREVIEW_LIMIT).join(t('PreProvision.semicolonSeparator'))}`
      : ''
    if (succeededKeys.length && !failedCount) {
      onlyMessage(t('PreProvision.unbindSuccess', { count: succeededKeys.length }))
    } else if (succeededKeys.length && failedCount) {
      onlyMessage(`${t('PreProvision.unbindPartial', { success: succeededKeys.length, failed: failedCount })}${detail}`, 'warning')
    } else {
      onlyMessage(`${t('PreProvision.unbindFailed')}${detail}`, 'error')
    }
    unbindTargets.value = []
    if (succeededKeys.length) {
      const succeeded = new Set(succeededKeys)
      selected.value = selected.value.filter(user => !succeeded.has(userSelectionKey(user)))
      clearBoundUserCache()
      void load()
    }
  } finally {
    if (req === revision) unbinding.value = false
  }
}
</script>

<style scoped lang="less">
.sync-page {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  gap: var(--space-3);
  overflow: hidden;
}
.sync-page__header {
  flex: none;
  display: flex;
  align-items: center;
  gap: var(--space-2);

  h1 {
    margin: 0;
    font-size: var(--fs-18);
    font-weight: 600;
    color: var(--text-color);
  }
}
.sync-refresh-time {
  margin-left: auto;
  font-variant-numeric: tabular-nums;
}
.identity {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  white-space: nowrap;
}
.secondary { color: var(--text-color-secondary); font-size: var(--fs-12); }
.sync-segmented__item {
  display: inline-flex;
  align-items: center;
  gap: var(--space-1);
}
.count { font-size: var(--fs-12); font-variant-numeric: tabular-nums; color: var(--text-color-secondary); }
.sync-toolbar {
  width: 100%;
  flex: none;
}
.source-cell { display: flex; align-items: center; gap: var(--space-2); min-width: 0; }
.source-avatar {
  width: 2rem;
  height: 2rem;
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: var(--r-2);
  border: 1px solid var(--line);
  background: var(--bg-hover);
  overflow: hidden;

  img {
    width: 1.125rem;
    height: 1.125rem;
    object-fit: contain;
  }
}
.source-meta { min-width: 0; flex: 1; display: flex; flex-direction: column; align-items: flex-start; gap: 2px; }
.method-tag { margin: 0; line-height: 18px; font-size: var(--fs-12); }
.account-link {
  display: block;
  max-width: 100%;
  padding: 0;
  border: 0;
  background: transparent;
  font-size: var(--fs-12);
  color: var(--ink-1);
  text-align: left;
  cursor: pointer;

  &:hover {
    text-decoration: underline;
  }
}
.account-popover {
  width: 280px;
}
.account-popover__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
  padding-bottom: var(--space-2);
  margin-bottom: var(--space-2);
  border-bottom: 1px solid var(--line);
}
.account-popover__name {
  min-width: 0;
  color: var(--text-color);
  font-size: var(--fs-14);
  font-weight: 600;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.account-popover__list {
  margin: 0;
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
}
.account-popover__row {
  display: grid;
  grid-template-columns: 64px minmax(0, 1fr);
  gap: var(--space-2);
  font-size: var(--fs-12);
  line-height: 1.5;

  dt {
    color: var(--text-color-secondary);
  }

  dd {
    margin: 0;
    color: var(--text-color);
    overflow-wrap: anywhere;
  }
}
.account-popover__error {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
  color: var(--text-color-secondary);
  font-size: var(--fs-12);
}
.selection-hint {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
}
.row-actions {
  display: inline-flex;
  align-items: center;
  gap: var(--space-1);
  white-space: nowrap;

  :deep(.ant-btn-link) {
    padding-inline: var(--space-1);
  }
}
.unbind-modal {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}
.unbind-modal__desc {
  margin: 0;
  color: var(--text-color-secondary);
  font-size: var(--fs-13);
  line-height: 1.6;
}
.unbind-modal__list {
  margin: 0;
  padding: var(--space-2) var(--space-3);
  list-style: none;
  border-radius: var(--r-2);
  border: 1px solid var(--line);
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
}
.unbind-modal__item {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  font-size: var(--fs-12);
}
.unbind-modal__name {
  color: var(--ink-1);
  font-weight: 500;
}
.unbind-modal__arrow {
  color: var(--text-color-secondary);
}
.unbind-modal__bound {
  color: var(--text-color-secondary);
  font-family: var(--font-mono);
}
.unbind-modal__more {
  color: var(--text-color-secondary);
  font-size: var(--fs-12);
}
.truncate { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.table-area { flex: 1 1 0; min-height: 14rem; overflow: auto; }
</style>
