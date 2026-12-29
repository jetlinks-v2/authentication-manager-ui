<template>
  <JlDrawerShell open :width="960" :title="$t('PreProvision.syncToPlatform')" :closable="!saving"
    :mask-closable="false" @update:open="close">
    <a-spin :spinning="saving">
      <a-alert v-if="!groups.length" type="error" show-icon :message="$t('Scim.invalidEntry')" />
      <template v-else-if="!finished">
        <a-flex vertical :gap="12" class="sync-options">
          <div>
            <a-checkbox v-model:checked="options.syncExternalOrganizations" name="syncExternalOrganizations"
              :disabled="saving || !available.organizations" aria-describedby="sync-organizations-hint">
              {{ $t('PreProvision.syncExternalOrganizations') }}
            </a-checkbox>
            <div id="sync-organizations-hint" class="option-hint">
              {{ $t(available.organizations ? 'PreProvision.syncExternalOrganizationsHint' : 'PreProvision.noExternalOrganizations') }}
            </div>
          </div>
          <div>
            <a-checkbox v-model:checked="options.syncExternalRoles" name="syncExternalRoles"
              :disabled="saving || !available.roles" aria-describedby="sync-roles-hint">
              {{ $t('PreProvision.syncExternalRoles') }}
            </a-checkbox>
            <div id="sync-roles-hint" class="option-hint">
              {{ $t(available.roles ? 'PreProvision.syncExternalRolesHint' : 'PreProvision.noExternalRoles') }}
            </div>
          </div>
          <a-alert v-if="options.syncExternalOrganizations || options.syncExternalRoles" class="merge-grants-hint"
            type="info" show-icon :message="$t('PreProvision.mergeGrantsHint')" />
        </a-flex>
        <PreProvisionAccounts :groups="groups" />
      </template>
      <template v-else>
        <a-alert show-icon :type="failed ? 'warning' : 'success'"
          :message="$t('PreProvision.summary', { success: count - failed, failed })" />
        <section v-for="group in groups" :key="group.channel.id" class="channel">
          <a-flex align="center" :gap="8" class="channel-heading">
            <a-avatar shape="square" :size="28" :src="getFileReadUrl(group.channel.logoUrl) || methodIcons[group.channel.method]" />
            <span>{{ $t('PreProvision.source') }}</span>
            <j-ellipsis class="channel-name">{{ group.channel.name }}</j-ellipsis>
            <a-tag>{{ $t(`ThirdPartyLogin.${group.channel.method}`) }}</a-tag>
          </a-flex>
          <a-table row-key="externalUserId" :data-source="group.results" :pagination="false" size="small" :columns="columns">
            <template #bodyCell="{ column, record }">
              <j-badge-status v-if="column.key === 'success'" :status="record.success ? 'success' : 'error'"
                :text="$t(record.success ? 'PreProvision.success' : 'PreProvision.failure')" />
              <template v-else-if="column.key === 'detail'">
                {{ record.success ? $t('PreProvision.boundTo', { username: record.username || record.userId }) : record.error }}
              </template>
            </template>
          </a-table>
        </section>
      </template>
    </a-spin>
    <template #foot>
      <StickyActionBar position="inline" :hint="finished ? '' : $t('PreProvision.selected', { count })">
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
      </StickyActionBar>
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
  preProvisionExternalUsers, type DirectorySnapshotUser, type PreProvisionChannel,
} from '@authentication-manager-ui/api/system/thirdPartyDirectory'
import { methodIcons } from '../../ThirdPartyLogin/methodIcons'
import PreProvisionAccounts from '../components/PreProvisionAccounts.vue'
import { canSubmit, externalSyncAvailability, retryGroups, submitGroups, syncGroups } from '../preProvision'

const props = defineProps<{ channels: PreProvisionChannel[]; users: DirectorySnapshotUser[] }>()
const emit = defineEmits<{ close: []; synced: [keys: string[]] }>()
const { t } = useI18n()
const auth = useAuthStore()
const groups = ref(syncGroups(props.users, props.channels))
const available = externalSyncAvailability(props.users)
const options = reactive({ syncExternalOrganizations: false, syncExternalRoles: false })
const saving = ref(false)
const finished = ref(false)
const count = computed(() => groups.value.reduce((total, group) => total + group.items.length, 0))
const failed = computed(() => groups.value.reduce((total, group) => total + group.results.filter(result => !result.success).length, 0))
const ready = computed(() => count.value > 0 && groups.value.every(group => group.items.every(canSubmit)))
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

function retry() {
  groups.value = retryGroups(groups.value)
  finished.value = false
}

function close() {
  if (!saving.value) emit('close')
}
</script>

<style scoped lang="less">
.sync-options { margin-bottom: var(--space-4); }
.option-hint { padding-inline-start: var(--space-6); color: var(--ink-3); font-size: var(--fs-12); }
.channel:not(:first-child) { margin-top: var(--space-6); }
.channel-heading {
  margin-bottom: var(--space-4);
  font-weight: 600;
  white-space: nowrap;
  > :not(.channel-name) { flex: none; }
  .channel-name { min-width: 0; }
}
</style>
