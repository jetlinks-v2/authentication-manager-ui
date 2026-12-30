<template>
  <JlDrawerShell
    open
    :width="1120"
    :title="$t('PreProvision.syncToPlatform')"
    :sub="finished ? '' : $t('PreProvision.selected', { count })"
    :closable="!saving"
    :mask-closable="false"
    @update:open="close"
  >
    <a-spin :spinning="saving">
      <a-alert v-if="!groups.length" type="error" show-icon :message="$t('Scim.invalidEntry')" />
      <div v-else-if="!finished" class="confirm-body">
        <div class="sync-options-bar">
          <div class="sync-options-bar__checks">
            <span class="sync-option-item">
              <a-checkbox
                v-model:checked="options.syncExternalOrganizations"
                name="syncExternalOrganizations"
                :disabled="saving || !available.organizations"
              >
                {{ $t('PreProvision.syncExternalOrganizations') }}
              </a-checkbox>
              <a-tooltip :title="$t(available.organizations ? 'PreProvision.syncExternalOrganizationsHint' : 'PreProvision.noExternalOrganizations')">
                <AIcon type="QuestionCircleOutlined" class="sync-option-help" />
              </a-tooltip>
            </span>
            <span class="sync-option-item">
              <a-checkbox
                v-model:checked="options.syncExternalRoles"
                name="syncExternalRoles"
                :disabled="saving || !available.roles"
              >
                {{ $t('PreProvision.syncExternalRoles') }}
              </a-checkbox>
              <a-tooltip :title="$t(available.roles ? 'PreProvision.syncExternalRolesHint' : 'PreProvision.noExternalRoles')">
                <AIcon type="QuestionCircleOutlined" class="sync-option-help" />
              </a-tooltip>
            </span>
          </div>
          <span v-if="options.syncExternalOrganizations || options.syncExternalRoles" class="sync-options-bar__note">
            {{ $t('PreProvision.mergeGrantsHint') }}
          </span>
        </div>
        <PreProvisionAccounts ref="accounts" :groups="groups" :users="users" @remove="removeRow" />
      </div>
      <div v-else class="confirm-results">
        <a-alert
          show-icon
          :type="failed ? 'warning' : 'success'"
          :message="$t('PreProvision.summary', { success: count - failed, failed })"
        />
        <section v-for="group in groups" :key="group.channel.id" class="channel-result">
          <div class="channel-heading">
            <span class="channel-avatar">
              <img :src="getFileReadUrl(group.channel.logoUrl) || methodIcons[group.channel.method]" alt="" />
            </span>
            <j-ellipsis class="channel-name">{{ group.channel.name }}</j-ellipsis>
            <span class="channel-protocol">{{ $t(`ThirdPartyLogin.${group.channel.method}`) }}</span>
          </div>
          <a-table row-key="externalUserId" :data-source="group.results" :pagination="false" size="small" :columns="columns">
            <template #bodyCell="{ column, record }">
              <j-badge-status
                v-if="column.key === 'success'"
                :status="record.success ? 'success' : 'error'"
                :text="$t(record.success ? 'PreProvision.success' : 'PreProvision.failure')"
              />
              <template v-else-if="column.key === 'detail'">
                {{ record.success ? $t('PreProvision.boundTo', { username: record.username || record.userId }) : record.error }}
              </template>
            </template>
          </a-table>
        </section>
      </div>
    </a-spin>
    <template #foot>
      <span v-if="!finished" class="drawer-foot-hint">
        {{ accounts?.pending ? $t('PreProvision.pending') : $t('PreProvision.selected', { count }) }}
      </span>
      <template v-if="finished">
        <a-button v-if="failed" @click="retry">{{ $t('PreProvision.retryFailed') }}</a-button>
        <a-button type="primary" @click="close">{{ $t('PreProvision.finish') }}</a-button>
      </template>
      <template v-else>
        <a-button :disabled="saving" @click="close">{{ $t('ThirdPartyLogin.cancel') }}</a-button>
        <j-permission-button type="primary" has-permission="system/User:add" :disabled="!ready" :loading="saving" @click="submit">
          {{ $t('PreProvision.submit') }}
        </j-permission-button>
      </template>
    </template>
  </JlDrawerShell>
</template>

<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { message } from 'ant-design-vue'
import { useI18n } from 'vue-i18n'
import { useAuthStore } from '@jetlinks-web-core/store/auth'
import { getFileReadUrl } from '@jetlinks-web-core/api/comm'
import {
  preProvisionExternalUsers, type UserSyncSnapshotUser, type PreProvisionChannel,
} from '@authentication-manager-ui/api/system/thirdPartyUserSync'
import { methodIcons } from '../../ThirdPartyLogin/methodIcons'
import PreProvisionAccounts from '../components/PreProvisionAccounts.vue'
import { canSubmit, externalSyncAvailability, removeFromGroups, retryGroups, submitGroups, syncGroups } from '../preProvision'

const props = defineProps<{ channels: PreProvisionChannel[]; users: UserSyncSnapshotUser[] }>()
const emit = defineEmits<{ close: []; synced: [keys: string[]] }>()
const { t } = useI18n()
const auth = useAuthStore()
const accounts = ref<InstanceType<typeof PreProvisionAccounts>>()
const groups = ref(syncGroups(props.users, props.channels))
const available = externalSyncAvailability(props.users)
const options = reactive({ syncExternalOrganizations: false, syncExternalRoles: false })
const saving = ref(false)
const finished = ref(false)
const count = computed(() => groups.value.reduce((total, group) => total + group.items.length, 0))
const failed = computed(() => groups.value.reduce((total, group) => total + group.results.filter(result => !result.success).length, 0))
const ready = computed(() => !accounts.value?.pending && count.value > 0 && groups.value.every(group => group.items.every(canSubmit)))
const columns = computed(() => [
  { dataIndex: 'displayName', title: t('User.index.673867-10'), ellipsis: true },
  { dataIndex: 'externalUserId', title: t('PreProvision.externalId'), ellipsis: true },
  { key: 'success', title: t('User.index.673867-14'), width: 112 },
  { key: 'detail', title: t('PreProvision.detail'), width: '40%' },
])

async function submit() {
  if (saving.value || finished.value || !ready.value) return
  if (!auth.hasPermission('system/User:add')) {
    message.error(t('PreProvision.denied'))
    return
  }
  saving.value = true
  try {
    const keys = await submitGroups(groups.value, preProvisionExternalUsers, t('PreProvision.submitError'), { ...options })
    finished.value = true
    if (keys.length) emit('synced', keys)
  } finally {
    saving.value = false
  }
}

function removeRow(key: string) {
  if (saving.value || finished.value) return
  groups.value = removeFromGroups(groups.value, key)
  if (!groups.value.length) emit('close')
}

function retry() {
  groups.value = retryGroups(groups.value)
  finished.value = false
}

function close() {
  if (!saving.value) emit('close')
}
</script>

<style scoped lang="less">
.drawer-foot-hint {
  margin-right: auto;
  color: var(--text-color-secondary);
  font-size: var(--fs-12);
  font-variant-numeric: tabular-nums;
}

.confirm-body {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  padding: 0 var(--space-2);
}

.sync-options-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2) var(--space-4);
  padding-bottom: var(--space-3);
  border-bottom: 1px solid var(--border-color-split, var(--line));

  :deep(.ant-checkbox-checked .ant-checkbox-inner) {
    background-color: var(--shell-btn-primary-bg, var(--ink-1, #181a1f));
    border-color: var(--shell-btn-primary-bg, var(--ink-1, #181a1f));
  }

  :deep(.ant-checkbox-wrapper:hover .ant-checkbox-inner),
  :deep(.ant-checkbox:hover .ant-checkbox-inner) {
    border-color: var(--ink-1, var(--text-color));
  }
}

.sync-options-bar__checks {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-4);
}

.sync-option-item {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.sync-option-help {
  color: var(--text-color-secondary);
  font-size: var(--fs-12);
  cursor: help;
}

.sync-options-bar__note {
  color: var(--text-color-secondary);
  font-size: var(--fs-12);
}

.confirm-results {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  padding: 0 var(--space-2);
}

.channel-result {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}

.channel-heading {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  white-space: nowrap;
}

.channel-avatar {
  width: 24px;
  height: 24px;
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: var(--r-1, 6px);
  border: 1px solid var(--border-color-split, var(--line));
  background: var(--bg, #fff);

  img {
    width: 14px;
    height: 14px;
    object-fit: contain;
  }
}

.channel-name {
  min-width: 0;
  color: var(--ink-1, var(--text-color));
  font-size: var(--fs-14);
  font-weight: 600;
}

.channel-protocol {
  color: var(--text-color-secondary);
  font-size: var(--fs-12);
}
</style>
