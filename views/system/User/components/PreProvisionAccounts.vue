<template>
  <DefineGrants v-slot="{ grants }">
    <a-form-item :label="$t('ThirdPartyLogin.organization')">
      <form-item-org v-model:value="grants.orgIdList" :extra-props="{ multiple: true }" :show-add="false" />
    </a-form-item>
    <a-form-item :label="$t('User.index.673867-13')">
      <form-item-role v-model:value="grants.roleIdList" :extra-props="{ multiple: true }" :show-add="false" />
    </a-form-item>
  </DefineGrants>
  <a-form layout="vertical">
    <div class="drawer-section-title">{{ $t('PreProvision.batch') }}</div>
    <div class="fields batch">
      <GrantFields :grants="defaults" />
      <a-button @click="applyGrants(groups, defaults)">{{ $t('PreProvision.apply') }}</a-button>
    </div>
    <div class="drawer-section-title">{{ $t('PreProvision.individual') }}</div>
    <a-collapse accordion :default-active-key="rows[0]?.key" destroy-inactive-panel>
      <a-collapse-panel v-for="{ key, channel, item, error } in rows" :key="key">
        <template #header>
          <div class="account-heading">
            <j-ellipsis>{{ item.name }} · {{ item.externalUserId }}</j-ellipsis>
            <j-ellipsis>{{ $t('PreProvision.source') }} · {{ channel.name }}</j-ellipsis>
            <j-ellipsis>{{ $t(item.mode === 'create' ? 'PreProvision.create' : 'PreProvision.bind') }} ·
              {{ item.mode === 'create' ? item.username : accounts.find(account => account.id === item.targetUserId)?.username }}
            </j-ellipsis>
            <j-badge-status v-if="!canSubmit(item)" status="warning" :text="$t('PreProvision.incomplete')" />
          </div>
        </template>
        <a-alert v-if="error" type="error" show-icon :message="error" />
        <a-radio-group v-model:value="item.mode" class="mode">
          <a-radio value="create">{{ $t('PreProvision.create') }}</a-radio>
          <a-radio value="bind_existing">{{ $t('PreProvision.bind') }}</a-radio>
        </a-radio-group>
        <div v-if="item.mode === 'create'" class="fields">
          <a-form-item :label="$t('User.index.673867-11')" required>
            <a-input v-model:value="item.username" :maxlength="64" />
          </a-form-item>
          <a-form-item :label="$t('User.index.673867-10')" required>
            <a-input v-model:value="item.name" :maxlength="64" />
          </a-form-item>
          <a-form-item :label="$t('User.index.673867-15')">
            <a-input v-model:value="item.telephone" />
          </a-form-item>
          <a-form-item :label="$t('User.index.673867-16')">
            <a-input v-model:value="item.email" />
          </a-form-item>
        </div>
        <a-form-item v-else :label="$t('PreProvision.target')" required>
          <a-select v-model:value="item.targetUserId" show-search allow-clear option-filter-prop="label"
            :options="accountOptions" :loading="loading" :placeholder="$t('PreProvision.searchAccount')">
            <template v-if="failed" #notFoundContent>
              <a-button type="link" @click="loadAccounts">{{ $t('ThirdPartyLogin.retry') }}</a-button>
            </template>
          </a-select>
        </a-form-item>
        <div class="fields"><GrantFields :grants="item" /></div>
      </a-collapse-panel>
    </a-collapse>
    <p v-if="rows.some(row => row.item.mode === 'create')" class="form-help">{{ $t('PreProvision.ssoHint') }}</p>
  </a-form>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { createReusableTemplate } from '@vueuse/core'
import { listPreProvisionAccounts, type PreProvisionAccount } from '@authentication-manager-ui/api/system/thirdPartyDirectory'
import { applyGrants, canSubmit, copyGrants, userSelectionKey, type Grants, type SyncGroup } from '../preProvision'

const props = defineProps<{ groups: SyncGroup[] }>()
const [DefineGrants, GrantFields] = createReusableTemplate<{ grants: Grants }>()
const rows = computed(() => props.groups.flatMap(({ channel, items, errors }) => items.map(item => ({
  key: userSelectionKey({ channelId: channel.id, externalUserId: item.externalUserId }),
  channel, item, error: errors.get(item.externalUserId),
}))))
const defaults = reactive<Grants>(rows.value.length === 1 ? copyGrants(rows.value[0].item)
  : props.groups.length === 1 ? copyGrants(props.groups[0].channel) : { orgIdList: [], roleIdList: [] })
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
    accounts.value = await listPreProvisionAccounts()
  } catch {
    failed.value = true
  } finally {
    loading.value = false
  }
}

watch(() => rows.value.some(row => row.item.mode === 'bind_existing'), bind => {
  if (bind) void loadAccounts()
}, { immediate: true })
</script>

<style scoped lang="less">
.drawer-section-title { margin-bottom: var(--space-3); color: var(--ink-1); font-weight: 600; }
.fields, .account-heading {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0 var(--space-4);
}
.fields :deep(.ant-form-item) { margin-bottom: var(--space-4); }
.account-heading { grid-template-columns: repeat(3, minmax(0, 1fr)) auto; }
.batch { grid-template-columns: repeat(2, minmax(0, 1fr)) auto; }
.batch { align-items: end; margin-bottom: var(--space-2); }
.batch > button { margin-bottom: var(--space-4); }
.mode { margin-block: var(--space-3); }
.form-help { margin-top: var(--space-3); color: var(--ink-4); font-size: var(--fs-12); }
</style>
