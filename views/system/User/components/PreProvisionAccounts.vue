<template>
  <div class="batch-bar">
    <div class="batch-bar__head">
      <span class="batch-bar__title">{{ t('PreProvision.batch') }}</span>
      <a-segmented v-model:value="mergeMode" size="small" :options="mergeModes" />
      <span class="secondary">{{ t(mergeMode === 'replace' ? 'PreProvision.replaceHint' : 'PreProvision.appendHint') }}</span>
      <template v-if="pending">
        <span class="pending" role="status">{{ t('PreProvision.pending') }}</span>
        <a-button size="small" @click="clearDraft">{{ t('PreProvision.discard') }}</a-button>
      </template>
    </div>
    <div class="batch-bar__controls">
      <div class="batch-field">
        <span class="field-label">{{ t('PreProvision.platformOrg') }}</span>
        <form-item-org v-model:value="draft.orgIdList" :extra-props="multiple" :show-add="false" />
      </div>
      <div class="batch-field">
        <span class="field-label">{{ t('PreProvision.platformRole') }}</span>
        <form-item-role v-model:value="draft.roleIdList" :extra-props="multiple" :show-add="false" />
      </div>
      <a-button :disabled="!pending || !targetKeys.size" @click="applyBatch">
        {{ t(applyLabel, { count: targetKeys.size }) }}
      </a-button>
    </div>
  </div>
  <div v-if="rows.length > 3 || filtered" class="provision-toolbar">
    <ConditionFilter
      v-model="filterTerms"
      no-margin
      class="provision-filter"
      :fields="filterFields"
      :placeholder="t('PreProvision.filterKeyword')"
      @change="handleFilter"
    />
  </div>
  <a-table
    class="provision-table"
    size="small"
    row-key="key"
    table-layout="fixed"
    :columns="columns"
    :data-source="visibleRows"
    :pagination="false"
    :scroll="{ x: 1040, y: 'max(16rem, 100vh - 24rem)' }"
  >
    <template #emptyText><CloudEmpty :search="filtered" :search-name="t('PreProvision.externalUser')" /></template>
    <template #bodyCell="{ column, record }">
      <template v-if="column.key === 'user'">
        <div class="user-cell">
          <div class="identity">
            <j-ellipsis class="name">{{ record.user.displayName || record.item.externalUserId }}</j-ellipsis>
            <a-tag v-if="groups.length > 1" class="source"
              :title="`${record.user.channelName} · ${t(`ThirdPartyLogin.${record.user.channelMethod}`)}`">
              {{ record.user.channelName }}
            </a-tag>
            <StatusTag v-if="!canSubmit(record.item)" :bordered="false" status="warning" :text="t('PreProvision.incomplete')" />
          </div>
          <div class="user-cell__meta">
            <span class="user-cell__label">ID</span>
            <j-ellipsis class="user-cell__id">{{ record.user.externalUserId }}</j-ellipsis>
          </div>
          <div v-if="userAffiliation(record.user)" class="user-cell__meta">
            <span class="user-cell__label">{{ t('PreProvision.department') }}</span>
            <j-ellipsis class="user-cell__org">{{ userAffiliation(record.user) }}</j-ellipsis>
          </div>
          <div v-if="record.error" class="error">{{ record.error }}</div>
        </div>
      </template>
      <div v-else-if="column.key === 'account'" class="account-cell">
        <template v-if="record.item.mode === 'update_grants'">
          <div class="account-cell__head">
            <StatusTag :bordered="false" status="success" :text="t('PreProvision.bound')" />
          </div>
          <j-ellipsis class="account-cell__bound">{{ record.user.boundUsername || record.item.targetUserId }}</j-ellipsis>
        </template>
        <template v-else>
          <div class="account-cell__head">
            <a-segmented v-model:value="record.item.mode" size="small" :options="accountModes" />
          </div>
          <div v-if="record.item.mode === 'create'" class="account-cell__input">
            <a-input
              v-model:value="record.item.username"
              class="username"
              :maxlength="64"
              required
              :status="!record.item.username?.trim() ? 'error' : undefined"
              :placeholder="t('User.index.673867-11')"
            />
            <a-popover trigger="click" :title="t('PreProvision.editProfile')">
              <template #content>
                <a-form layout="vertical" class="profile">
                  <a-form-item :label="t('User.index.673867-10')" required>
                    <a-input v-model:value="record.item.name" :maxlength="64" :status="!record.item.name?.trim() ? 'error' : undefined" />
                  </a-form-item>
                  <a-form-item :label="t('User.index.673867-15')"><a-input v-model:value="record.item.telephone" /></a-form-item>
                  <a-form-item :label="t('User.index.673867-16')"><a-input v-model:value="record.item.email" /></a-form-item>
                </a-form>
              </template>
              <a-tooltip :title="t('PreProvision.editProfile')">
                <a-button type="text" size="small" :danger="!record.item.name?.trim()" :aria-label="t('PreProvision.editProfile')">
                  <template #icon><AIcon type="EditOutlined" /></template>
                </a-button>
              </a-tooltip>
            </a-popover>
          </div>
          <a-select
            v-else
            v-model:value="record.item.targetUserId"
            class="account-select"
            show-search
            allow-clear
            option-filter-prop="label"
            :options="accountOptions"
            :loading="loading"
            :placeholder="t('PreProvision.searchAccount')"
            :status="!record.item.targetUserId ? 'error' : undefined"
          >
            <template v-if="failed" #notFoundContent>
              <a-button size="small" @click="loadAccounts">{{ t('ThirdPartyLogin.retry') }}</a-button>
            </template>
          </a-select>
        </template>
      </div>
      <form-item-org v-else-if="column.key === 'org'" v-model:value="record.item.orgIdList" :extra-props="multiple" :show-add="false" />
      <form-item-role v-else-if="column.key === 'role'" v-model:value="record.item.roleIdList" :extra-props="multiple" :show-add="false" />
      <a-button v-else-if="column.key === 'action'" type="link" size="small" danger @click="emit('remove', record.key)">
        {{ t('PreProvision.remove') }}
      </a-button>
    </template>
  </a-table>
  <p v-if="rows.some(row => row.item.mode === 'create')" class="secondary form-help">{{ t('PreProvision.ssoHint') }}</p>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import type { TableColumnsType } from 'ant-design-vue'
import { useI18n } from 'vue-i18n'
import { StatusTag } from '@jetlinks-web-core/components'
import { onlyMessage } from '@jetlinks-web-core/utils'
import type { ConditionFieldSchema, ConditionFilterChangePayload, ConditionTerm } from '@jetlinks-web-core/components/ConditionFilter'
import {
  listPreProvisionAccounts, type UserSyncSnapshotUser, type PreProvisionAccount,
} from '@authentication-manager-ui/api/system/thirdPartyUserSync'
import { collectTerms } from '@authentication-manager-ui/views/system/conditionFilterUtils'
import { PRE_PROVISION_MODE } from '../../ThirdPartyLogin/constants'
import {
  applyGrants, canSubmit, externalRoleNames, filterManageablePreProvisionAccounts, filterProvisionRows, provisionRows,
  type Grants, type ProvisionRow, type SyncGroup,
} from '../preProvision'

defineOptions({ name: 'PreProvisionAccounts' })

const props = defineProps<{ groups: SyncGroup[]; users: UserSyncSnapshotUser[] }>()
const emit = defineEmits<{ remove: [key: string] }>()
const { t } = useI18n()
const multiple = { multiple: true, maxTagCount: 4 }
const columns = computed<TableColumnsType<ProvisionRow>>(() => [
  { key: 'user', title: t('PreProvision.externalUser'), width: 192 },
  { key: 'account', title: t('PreProvision.accountColumn'), width: 224 },
  { key: 'org', title: t('PreProvision.platformOrg'), width: 282 },
  { key: 'role', title: t('PreProvision.platformRole'), width: 282 },
  { key: 'action', title: t('PreProvision.action'), width: 64, fixed: 'right' },
])
const accountModes = computed(() => [
  { value: PRE_PROVISION_MODE.create, label: t('PreProvision.createShort') },
  { value: PRE_PROVISION_MODE.bindExisting, label: t('PreProvision.bindShort') },
])
const mergeModes = computed(() => [
  { value: 'replace', label: t('PreProvision.replace') },
  { value: 'append', label: t('PreProvision.append') },
])
const rows = computed(() => provisionRows(props.groups, props.users))
const usersInBatch = computed(() => rows.value.map(row => row.user))
const channels = computed(() => props.groups.map(({ channel }) => ({ value: channel.id, label: channel.name })))
const departments = computed(() => options(usersInBatch.value.flatMap(user => user.departmentNames ?? [])))
const roles = computed(() => options(usersInBatch.value.flatMap(externalRoleNames)))
const filter = reactive<{ keyword: string; department?: string; role?: string; channelId?: string }>({ keyword: '' })
const filterTerms = ref<ConditionTerm[]>([])
const filterFields = computed<ConditionFieldSchema[]>(() => {
  const fields: ConditionFieldSchema[] = [
    {
      dataIndex: 'keyword',
      title: t('PreProvision.externalUser'),
      search: { type: 'string', first: true, defaultTermType: 'like', termTypeOptions: ['like'] },
    },
  ]
  if (channels.value.length > 1) {
    fields.push({
      dataIndex: 'channelId',
      title: t('PreProvision.source'),
      search: { type: 'select', defaultTermType: 'eq', termTypeOptions: ['eq'], options: () => Promise.resolve(channels.value) },
    })
  }
  if (departments.value.length > 1) {
    fields.push({
      dataIndex: 'department',
      title: t('PreProvision.department'),
      search: { type: 'select', defaultTermType: 'eq', termTypeOptions: ['eq'], options: () => Promise.resolve(departments.value) },
    })
  }
  if (roles.value.length > 1) {
    fields.push({
      dataIndex: 'role',
      title: t('PreProvision.externalRole'),
      search: { type: 'select', defaultTermType: 'eq', termTypeOptions: ['eq'], options: () => Promise.resolve(roles.value) },
    })
  }
  return fields
})
function handleFilter({ filter: payload }: ConditionFilterChangePayload) {
  let keyword = ''
  let channelId: string | undefined
  let department: string | undefined
  let role: string | undefined
  for (const term of collectTerms(payload.terms)) {
    const raw = Array.isArray(term.value) ? term.value[0] : term.value
    const value = typeof raw === 'string' ? raw.replace(/^%+|%+$/g, '').trim() : ''
    if (!value) continue
    if (term.column === 'keyword') keyword = value
    else if (term.column === 'channelId') channelId = value
    else if (term.column === 'department') department = value
    else if (term.column === 'role') role = value
  }
  filter.keyword = keyword
  filter.channelId = channelId
  filter.department = department
  filter.role = role
}
const filtered = computed(() => !!(filter.keyword.trim() || filter.department || filter.role || filter.channelId))
const visibleRows = computed(() => filterProvisionRows(rows.value, filter))
const targetKeys = computed(() => new Set(visibleRows.value.map(row => row.key)))
const applyLabel = computed(() => filtered.value ? 'PreProvision.applyFiltered' : 'PreProvision.applyAll')
const mergeMode = ref<'replace' | 'append'>('replace')
const draft = ref<Grants>({ orgIdList: [], roleIdList: [] })
const pending = computed(() => hasGrants(draft.value))
defineExpose({ pending })

function options(names: string[]) {
  return [...new Set(names.map(name => name.trim()).filter(Boolean))].map(value => ({ value, label: value }))
}

function userAffiliation(user: UserSyncSnapshotUser) {
  return [user.departmentNames?.join(' / '), externalRoleNames(user).join(' / ')].filter(Boolean).join(' · ')
}

function hasGrants(grants: Grants) {
  return !!(grants.orgIdList.length || grants.roleIdList.length)
}

function apply(grants: Grants, keys: Set<string>) {
  applyGrants(props.groups, grants, { targetKeys: keys, mergeMode: mergeMode.value })
  onlyMessage(t('PreProvision.applied', { count: keys.size }))
}

function clearDraft() {
  draft.value = { orgIdList: [], roleIdList: [] }
}

function applyBatch() {
  apply(draft.value, targetKeys.value)
  clearDraft()
}

const accounts = ref<PreProvisionAccount[]>([])
const loading = ref(false)
const failed = ref(false)
const accountOptions = computed(() => accounts.value.map(account => ({
  value: account.id, label: account.name ? `${account.name} · ${account.username}` : account.username,
})))

async function loadAccounts() {
  if (loading.value || accounts.value.length) return
  loading.value = true
  failed.value = false
  try {
    accounts.value = filterManageablePreProvisionAccounts(await listPreProvisionAccounts())
  } catch {
    failed.value = true
  } finally {
    loading.value = false
  }
}

watch(() => rows.value.some(row => row.item.mode === PRE_PROVISION_MODE.bindExisting), bind => {
  if (bind) void loadAccounts()
}, { immediate: true })
</script>

<style scoped lang="less">
.batch-bar {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  padding-bottom: var(--space-3);
  border-bottom: 1px solid var(--line);
}

.batch-bar__head,
.batch-bar__controls,
.batch-field,
.identity {
  display: flex;
  align-items: center;
  gap: var(--space-2);
}

.batch-bar__head {
  flex-wrap: wrap;
}

.batch-bar__title {
  color: var(--ink-1);
  font-size: var(--fs-13);
  font-weight: 600;
}

.batch-bar__controls {
  flex-wrap: wrap;
}

.batch-field {
  flex: 1 1 14rem;
  min-width: 0;

  .field-label {
    flex: none;
    color: var(--text-color-secondary);
    font-size: var(--fs-12);
    white-space: nowrap;
  }

  > :deep(.directory-field) {
    flex: 1;
    min-width: 0;
  }
}

.provision-toolbar {
  display: flex;
}

.provision-filter {
  width: 100%;
  max-width: 27.5rem;
}

.batch-bar__controls,
.provision-table {
  :deep(.directory-field .ant-select) {
    width: 100%;
  }
}

.provision-table {
  :deep(.ant-table-tbody > tr > td) {
    vertical-align: top;
    padding-block: var(--space-3);
  }
}

.user-cell {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
  min-width: 0;
}

.user-cell__meta {
  display: flex;
  align-items: baseline;
  gap: var(--space-1);
  min-width: 0;
  font-size: var(--fs-12);
  line-height: 1.4;
}

.user-cell__label {
  flex: none;
  color: var(--shell-ink-tertiary);
  font-size: var(--fs-12);
}

.user-cell__id {
  min-width: 0;
  font-family: var(--font-mono);
  color: var(--text-color);
}

.user-cell__org {
  min-width: 0;
  color: var(--text-color-secondary);
}

.account-cell {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
  min-width: 0;
}

.account-cell__head {
  display: flex;
  align-items: center;
}

.account-cell__bound {
  min-width: 0;
  color: var(--ink-1);
  font-size: var(--fs-13);
  font-family: var(--font-mono);
  line-height: 1.4;
}

.account-cell__input {
  display: flex;
  align-items: center;
  gap: var(--space-1);
  min-width: 0;
}

.username,
.account-select {
  flex: 1;
  width: 100%;
  min-width: 0;
}

.pending {
  color: var(--warning);
  margin-left: auto;
  font-size: var(--fs-12);
}

.name {
  min-width: 0;
  font-size: var(--fs-14);
  font-weight: 600;
  color: var(--ink-1);
  line-height: 1.4;
}

.source {
  max-width: 45%;
  overflow: hidden;
  text-overflow: ellipsis;
  margin: 0;
}

.identity :deep(.status-tag) {
  flex: none;
  white-space: nowrap;
}

.secondary,
.error {
  font-size: var(--fs-12);
  color: var(--text-color-secondary);
}

.error {
  color: var(--danger);
  overflow-wrap: anywhere;
}

.profile {
  width: 17rem;
}

.profile :deep(.ant-form-item) {
  margin-bottom: var(--space-2);
}

.form-help {
  margin: 0;
}
</style>
