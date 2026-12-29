<template>
  <JlDrawerShell open :width="960" :title="$t('PreProvision.manualOrExact')" :mask-closable="false" @update:open="emit('close')">
    <CloudEmpty v-if="!channels.length" :heading="$t('PreProvision.noChannels')" :description="$t('PreProvision.configure')" />
    <a-flex v-else vertical :gap="16">
      <a-select v-model:value="channelId" :aria-label="$t('PreProvision.source')" :placeholder="$t('PreProvision.channel')" option-label-prop="label">
        <a-select-option v-for="option in channels" :key="option.id" :value="option.id" :label="option.name">
          <SelectOption :label="option.name" :description="$t(option.directory.enabled ? 'PreProvision.exact' : 'PreProvision.manual')">
            <template #icon>
              <a-avatar shape="square" :size="32" :src="getFileReadUrl(option.logoUrl) || methodIcons[option.method]" />
            </template>
          </SelectOption>
        </a-select-option>
      </a-select>
      <template v-if="channel?.directory.enabled">
        <a-input-search v-model:value="keyword" allow-clear :loading="loading" :placeholder="$t('PreProvision.exactHint')"
          :enter-button="$t('PreProvision.lookup')" @search="lookup" />
        <a-alert v-if="notice" show-icon type="warning" :message="notice" />
        <a-table v-if="selected.length" :row-key="userSelectionKey" :data-source="selected" :columns="columns" :pagination="false" size="small">
          <template #bodyCell="{ column, index }">
            <a-button v-if="column.key === 'remove'" type="link" danger @click="selected.splice(index, 1)">
              {{ $t('User.index.673867-8') }}
            </a-button>
          </template>
        </a-table>
      </template>
      <ManualDirectoryUsers v-else-if="channel" :rows="manual" :duplicates="duplicates" />
    </a-flex>
    <template #foot>
      <StickyActionBar position="inline" :hint="$t('PreProvision.selected', { count: users.length })">
        <a-button @click="emit('close')">{{ $t('ThirdPartyLogin.cancel') }}</a-button>
        <j-permission-button type="primary" has-permission="system/User:add" :disabled="loading || !users.length" @click="emit('confirm', users)">
          {{ $t('PreProvision.next') }}
        </j-permission-button>
      </StickyActionBar>
    </template>
  </JlDrawerShell>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { SelectOption } from '@jetlinks-web-core/components'
import { getFileReadUrl } from '@jetlinks-web-core/api/comm'
import {
  queryExternalDirectoryUsers, type DirectorySnapshotUser, type PreProvisionChannel,
} from '@authentication-manager-ui/api/system/thirdPartyDirectory'
import { methodIcons } from '../../ThirdPartyLogin/methodIcons'
import ManualDirectoryUsers from '../components/ManualDirectoryUsers.vue'
import { duplicateIds, emptyUser, manualUsers, selectable, snapshotUser, userSelectionKey } from '../preProvision'

const props = defineProps<{ channels: PreProvisionChannel[] }>()
const emit = defineEmits<{ close: []; confirm: [users: DirectorySnapshotUser[]] }>()
const { t } = useI18n()
const channelId = ref<string>()
const channel = computed(() => props.channels.find(option => option.id === channelId.value))
const manual = ref([emptyUser(0)])
const duplicates = computed(() => duplicateIds(manual.value))
const selected = ref<DirectorySnapshotUser[]>([])
const users = computed(() => channel.value && !channel.value.directory.enabled
  ? manualUsers(manual.value, channel.value, duplicates.value) : selected.value)
const columns = computed(() => [
  { dataIndex: 'displayName', title: t('User.index.673867-10'), ellipsis: true },
  { dataIndex: 'externalUserId', title: t('PreProvision.externalId'), ellipsis: true },
  { dataIndex: 'username', title: t('User.index.673867-11'), ellipsis: true },
  { dataIndex: 'email', title: t('User.index.673867-16'), ellipsis: true },
  { key: 'remove', title: t('User.index.673867-17'), width: 96 },
])
const keyword = ref('')
const loading = ref(false)
const notice = ref('')
let version = 0

watch(channelId, () => {
  keyword.value = ''
  selected.value = []
  manual.value = [emptyUser(0)]
})
watch([channelId, keyword], () => {
  version++
  loading.value = false
  notice.value = ''
}, { flush: 'sync' })
onBeforeUnmount(() => { version++ })

async function lookup() {
  const source = channel.value
  const term = keyword.value.trim()
  if (!source?.directory.enabled || !term || loading.value) return
  const request = ++version
  loading.value = true
  notice.value = ''
  try {
    const { data, total } = await queryExternalDirectoryUsers(source.id, {
      keyword: term, pageIndex: 0, pageSize: 1, queryMode: 'exact_lookup', externalIdField: source.directory.externalIdField,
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
