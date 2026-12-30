<template>
  <JlDrawerShell
    open
    :width="1160"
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

        <div v-if="hasCreateRows" class="account-defaults-bar">
          <div class="account-defaults-group">
            <a-checkbox v-model:checked="prefixEnabled" :disabled="saving">
              {{ $t('PreProvision.enablePrefix') }}
            </a-checkbox>
            <template v-if="prefixEnabled">
              <span v-if="configuredPrefixes.length" class="prefix-badge">
                {{ $t('PreProvision.reuseChannelPrefix', { prefix: configuredPrefixes.join(' / ') }) }}
              </span>
              <div v-if="needsFallbackPrefix" class="prefix-input-group">
                <a-input
                  v-model:value="fallbackPrefix"
                  class="prefix-input"
                  :maxlength="32"
                  :disabled="saving"
                  :status="prefixInvalid ? 'error' : undefined"
                  :placeholder="$t('PreProvision.randomPrefixPlaceholder')"
                />
                <a-tooltip :title="$t('PreProvision.regeneratePrefix')">
                  <a-button :disabled="saving" @click="regeneratePrefix">
                    <template #icon><AIcon type="ReloadOutlined" /></template>
                  </a-button>
                </a-tooltip>
              </div>
              <span v-if="prefixInvalid" class="field-error">{{ $t('ThirdPartyLogin.usernamePrefixInvalid') }}</span>
            </template>
          </div>

          <div class="account-defaults-group account-defaults-group--password">
            <span class="field-label">{{ $t('PreProvision.initialPassword') }}</span>
            <a-input-password
              v-model:value="batchPassword"
              class="password-input"
              :maxlength="64"
              :disabled="saving"
              :status="batchPasswordError ? 'error' : undefined"
              :placeholder="defaultPasswordPlaceholder"
              autocomplete="new-password"
            />
            <span v-if="batchPasswordError" class="field-error">{{ batchPasswordError }}</span>
            <span v-else-if="hasChannelDefaultPassword" class="password-hint">
              {{ $t('PreProvision.ssoDefaultPasswordActive') }}
            </span>
            <span v-else class="password-hint">{{ $t('PreProvision.randomPasswordFallbackHint') }}</span>
          </div>
        </div>

        <PreProvisionAccounts
          ref="accounts"
          :groups="groups"
          :users="users"
          @remove="removeRow"
          @username-edited="onUsernameEdited"
          @password-edited="onPasswordEdited"
        />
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
          <VirtualTable
            row-key="externalUserId"
            :data-source="group.results"
            :pagination="false"
            :scroll="{ y: 360 }"
            :virtual="{ itemHeight: 44, overscan: 6, threshold: VIRTUAL_SCROLL_THRESHOLD }"
            size="small"
            :columns="columns"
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
        <j-permission-button type="primary" :has-permission="THIRD_PARTY_PERMISSION.userAdd" :disabled="!ready" :loading="saving" @click="submit">
          {{ $t('PreProvision.submit') }}
        </j-permission-button>
      </template>
    </template>
  </JlDrawerShell>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { StatusTag, VirtualTable } from '@jetlinks-web-core/components'
import { onlyMessage } from '@jetlinks-web-core/utils'
import { passwordRegEx } from '@jetlinks-web-core/utils/validate'
import { useAuthStore } from '@jetlinks-web-core/store/auth'
import { getFileReadUrl } from '@jetlinks-web-core/api/comm'
import {
  preProvisionExternalUsers, type UserSyncSnapshotUser, type PreProvisionChannel,
} from '@authentication-manager-ui/api/system/thirdPartyUserSync'
import { PRE_PROVISION_MODE, THIRD_PARTY_PERMISSION, VIRTUAL_SCROLL_THRESHOLD } from '../../ThirdPartyLogin/constants'
import { methodIcons } from '../../ThirdPartyLogin/methodIcons'
import PreProvisionAccounts from '../components/PreProvisionAccounts.vue'
import {
  applyBatchPasswordToGroups, applyPrefixToGroups, canSubmit, externalSyncAvailability,
  generateRandomPrefix, removeFromGroups, retryGroups, submitGroups, syncGroups,
  type Grants,
} from '../preProvision'

defineOptions({ name: 'SyncConfirmDrawer' })

const props = defineProps<{
  channels: PreProvisionChannel[]
  users: UserSyncSnapshotUser[]
  initialGrantsByKey?: Record<string, Grants>
}>()
const emit = defineEmits<{ close: []; synced: [keys: string[]] }>()
const { t } = useI18n()
const auth = useAuthStore()
const accounts = ref<InstanceType<typeof PreProvisionAccounts>>()

const initialChannelSet = new Set(props.users.map(user => user.channelId))
const involvedChannels = props.channels.filter(ch => initialChannelSet.has(ch.id))
const hasAnyConfiguredPrefix = involvedChannels.some(ch => Boolean(ch.usernamePrefix?.trim()))

const prefixEnabled = ref(hasAnyConfiguredPrefix)
const fallbackPrefix = ref(generateRandomPrefix(6))
const editedUsernameKeys = new Set<string>()
const editedPasswordKeys = new Set<string>()

const batchPassword = ref('')

const groups = ref(syncGroups(props.users, props.channels, {
  prefixEnabled: prefixEnabled.value,
  fallbackPrefix: fallbackPrefix.value,
  initialGrantsByKey: props.initialGrantsByKey,
}))
const available = externalSyncAvailability(props.users)
const options = reactive({ syncExternalOrganizations: false, syncExternalRoles: false })
const saving = ref(false)
const finished = ref(false)
let unmounted = false
onBeforeUnmount(() => {
  unmounted = true
})

const hasCreateRows = computed(() => groups.value.some(group => group.items.some(item => item.mode === PRE_PROVISION_MODE.create)))
const configuredPrefixes = computed(() =>
  [...new Set(groups.value.map(group => group.channel.usernamePrefix?.trim()).filter(Boolean) as string[])],
)
const needsFallbackPrefix = computed(() =>
  groups.value.some(group => !group.channel.usernamePrefix?.trim()),
)
const prefixInvalid = computed(() =>
  hasCreateRows.value && prefixEnabled.value && needsFallbackPrefix.value && /[\s\u4e00-\u9fa5]/.test(fallbackPrefix.value),
)
const hasChannelDefaultPassword = computed(() =>
  groups.value.some(group => Boolean(group.channel.hasDefaultPassword)),
)
const defaultPasswordPlaceholder = computed(() => hasChannelDefaultPassword.value
  ? t('PreProvision.overrideDefaultPasswordPlaceholder')
  : t('PreProvision.initialPasswordPlaceholder'))
function passwordErrorMessage(value?: string) {
  if (!value) return ''
  if (value.length < 8) return t('components.EditForm.949962-88')
  if (value.length > 64) return t('components.EditForm.949962-2')
  return passwordRegEx(value) ? '' : t('components.EditForm.949962-89')
}
const batchPasswordError = computed(() => (hasCreateRows.value ? passwordErrorMessage(batchPassword.value) : ''))
const anyRowPasswordInvalid = computed(() =>
  groups.value.some(group => group.items.some(item => item.mode === PRE_PROVISION_MODE.create && Boolean(passwordErrorMessage(item.password)))),
)

watch([prefixEnabled, fallbackPrefix], ([enabled, fallback]) => {
  if (prefixInvalid.value) return
  applyPrefixToGroups(groups.value, props.users, {
    enabled,
    fallbackPrefix: fallback,
    editedKeys: editedUsernameKeys,
  })
})

watch(batchPassword, value => {
  applyBatchPasswordToGroups(groups.value, value, editedPasswordKeys)
})

const createRowSignature = computed(() =>
  groups.value.flatMap(group => group.items
    .filter(item => item.mode === PRE_PROVISION_MODE.create)
    .map(item => `${group.channel.id}::${item.externalUserId}`)).join(','),
)

watch(createRowSignature, () => {
  if (!prefixInvalid.value) {
    applyPrefixToGroups(groups.value, props.users, {
      enabled: prefixEnabled.value,
      fallbackPrefix: fallbackPrefix.value,
      editedKeys: editedUsernameKeys,
    })
  }
  applyBatchPasswordToGroups(groups.value, batchPassword.value, editedPasswordKeys)
})

function regeneratePrefix() {
  fallbackPrefix.value = generateRandomPrefix(6)
}

function onUsernameEdited(key: string) {
  editedUsernameKeys.add(key)
}

function onPasswordEdited(key: string) {
  editedPasswordKeys.add(key)
}

const count = computed(() => groups.value.reduce((total, group) => total + group.items.length, 0))
const failed = computed(() => groups.value.reduce((total, group) => total + group.results.filter(result => !result.success).length, 0))
const ready = computed(() =>
  !accounts.value?.pending
  && !prefixInvalid.value
  && !batchPasswordError.value
  && !anyRowPasswordInvalid.value
  && count.value > 0
  && groups.value.every(group => group.items.every(canSubmit)),
)
const columns = computed(() => [
  { dataIndex: 'displayName', title: t('User.index.673867-10'), ellipsis: true },
  { dataIndex: 'externalUserId', title: t('PreProvision.externalId'), ellipsis: true },
  { key: 'success', title: t('User.index.673867-14'), width: 112 },
  { key: 'detail', title: t('PreProvision.detail'), width: '40%' },
])

async function submit() {
  if (saving.value || finished.value || !ready.value) return
  if (!auth.hasPermission(THIRD_PARTY_PERMISSION.userAdd)) {
    onlyMessage(t('PreProvision.denied'), 'error')
    return
  }
  saving.value = true
  try {
    const keys = await submitGroups(groups.value, preProvisionExternalUsers, t('PreProvision.submitError'), { ...options })
    if (unmounted) return
    finished.value = true
    if (keys.length) emit('synced', keys)
  } finally {
    if (!unmounted) saving.value = false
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
  gap: var(--space-4);
  padding: 0 var(--space-2);
}

.sync-options-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2) var(--space-4);
  padding-bottom: var(--space-3);
  border-bottom: 1px solid var(--line);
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
  gap: var(--space-1);
}

.sync-option-help {
  color: var(--text-color-secondary);
  font-size: var(--fs-14);
  cursor: help;
}

.sync-options-bar__note {
  color: var(--text-color-secondary);
  font-size: var(--fs-12);
  line-height: 1.5;
}

.account-defaults-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3) var(--space-4);
  padding-bottom: var(--space-3);
  border-bottom: 1px solid var(--line);
}

.account-defaults-group {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2);
}

.account-defaults-group--password {
  flex: 1 1 24rem;
  justify-content: flex-end;
}

.field-label {
  color: var(--text-color);
  font-size: var(--fs-13);
  font-weight: 500;
  line-height: 1.4;
  white-space: nowrap;
}

.prefix-badge {
  color: var(--text-color-secondary);
  font-size: var(--fs-12);
  font-family: var(--font-mono);
}

.prefix-input-group {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
}

.prefix-input {
  width: 124px;
  font-family: var(--font-mono);
}

.password-input {
  width: 240px;
}

.password-hint {
  display: inline-flex;
  align-items: center;
  gap: var(--space-1);
  color: var(--text-color-secondary);
  font-size: var(--fs-12);
  line-height: 1.5;
}

.field-error {
  color: var(--danger);
  font-size: var(--fs-12);
  line-height: 1.5;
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
  border-radius: var(--r-2);
  border: 1px solid var(--line);
  background: var(--bg);

  img {
    width: 14px;
    height: 14px;
    object-fit: contain;
  }
}

.channel-name {
  min-width: 0;
  color: var(--text-color);
  font-size: var(--fs-14);
  font-weight: 600;
}

.channel-protocol {
  color: var(--text-color-secondary);
  font-size: var(--fs-12);
}
</style>
