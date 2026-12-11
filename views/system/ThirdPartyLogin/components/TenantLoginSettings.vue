<template>
  <a-spin :spinning="loading">
    <a-alert v-if="failed" class="load-error" type="error" show-icon :message="t('ThirdPartyLogin.tenantSettingsLoadFailed')">
      <template #action>
        <a-button size="small" @click="$emit('reload')">{{ t('ThirdPartyLogin.retry') }}</a-button>
      </template>
    </a-alert>
    <ContentPanel fill bordered :title="t('ThirdPartyLogin.tenantSettings')">
      <template #titleRightRender>
        <a-button type="link" :disabled="saving" @click="$emit('reload')">
          {{ t('ThirdPartyLogin.refreshUsage') }}
        </a-button>
      </template>
      <section v-for="setting in settings" :key="setting.channel" class="channel">
        <header class="channel-header">
          <h3>{{ channelLabel(setting.channel) }}</h3>
          <MetaChip :tone="setting.enabled ? 'ok' : 'default'">
            {{ t(setting.enabled ? 'ThirdPartyLogin.enabled' : 'ThirdPartyLogin.disabled') }}
          </MetaChip>
          <a-button
            v-if="draft?.channel !== setting.channel"
            type="link"
            :disabled="saving || failed || !!draft"
            @click="edit(setting)"
          >
            {{ t('ThirdPartyLogin.edit') }}
          </a-button>
        </header>
        <dl class="usage-facts">
          <div v-if="setting.used != null">
            <dt>{{ t('ThirdPartyLogin.used') }}</dt>
            <dd>{{ setting.used }}</dd>
          </div>
          <div v-if="setting.rateLimit != null && setting.rateWindowSeconds">
            <dt>{{ t('ThirdPartyLogin.rateLimit') }}</dt>
            <dd>{{ t('ThirdPartyLogin.rateValue', { count: setting.rateLimit, seconds: setting.rateWindowSeconds }) }}</dd>
          </div>
          <div v-if="setting.dailyLimit != null">
            <dt>{{ t('ThirdPartyLogin.dailyLimit') }}</dt>
            <dd>{{ setting.dailyLimit }}</dd>
          </div>
          <div v-if="setting.resetAt">
            <dt>{{ t('ThirdPartyLogin.resetAt') }}</dt>
            <dd>{{ new Date(setting.resetAt).toLocaleString(locale) }}</dd>
          </div>
          <div v-if="setting.lastRejection">
            <dt>{{ t('ThirdPartyLogin.lastRejection') }}</dt>
            <dd>{{ rejectionLabel(setting.lastRejection) }}</dd>
          </div>
        </dl>
        <a-form
          v-if="draft && draft.channel === setting.channel"
          :model="draft"
          layout="vertical"
          :disabled="saving || failed"
          @finish="submit"
        >
          <a-alert
            v-if="optionsFailed" class="load-error" type="warning" show-icon
            :message="t('ThirdPartyLogin.notifyOptionsLoadFailed')"
          >
            <template #action>
              <a-button size="small" @click="loadOptions(draft.channel)">{{ t('ThirdPartyLogin.retry') }}</a-button>
            </template>
          </a-alert>
          <div class="policy-fields">
            <a-form-item :label="t('ThirdPartyLogin.enableChannel')">
              <a-switch v-model:checked="draft.enabled" />
            </a-form-item>
            <a-form-item v-if="draft.channel === 'wechat'" :label="t('ThirdPartyLogin.wechatApplication')">
              <a-select v-model:value="draft.applicationId" :options="wechatOptions" show-search option-filter-prop="label" allow-clear />
            </a-form-item>
            <template v-else>
              <a-form-item :label="t('ThirdPartyLogin.notifier')">
                <a-select
                  v-model:value="draft.notifierId" :options="configOptions" :loading="optionsLoading"
                  show-search option-filter-prop="label" allow-clear @change="draft.templateId = undefined"
                />
              </a-form-item>
              <a-form-item :label="t('ThirdPartyLogin.notifyTemplate')">
                <a-select
                  v-model:value="draft.templateId" :options="templateOptions" :disabled="!draft.notifierId"
                  :loading="optionsLoading" show-search option-filter-prop="label" allow-clear
                />
              </a-form-item>
            </template>
            <a-form-item :label="t('ThirdPartyLogin.rateLimit')">
              <a-input-number v-model:value="draft.rateLimit" :min="1" :max="Number.MAX_SAFE_INTEGER" :precision="0" />
            </a-form-item>
            <a-form-item v-if="draft.rateLimit" :label="t('ThirdPartyLogin.rateWindow')">
              <a-select v-model:value="draft.rateWindowSeconds" :options="rateWindowOptions" />
            </a-form-item>
            <a-form-item v-if="draft.channel !== 'wechat'" :label="t('ThirdPartyLogin.dailyLimit')">
              <a-input-number v-model:value="draft.dailyLimit" :min="1" :max="Number.MAX_SAFE_INTEGER" :precision="0" />
            </a-form-item>
          </div>
          <a-alert
            v-if="!referencesReady && !optionsLoading"
            class="load-error" type="warning" show-icon :message="t('ThirdPartyLogin.channelReferencesRequired')"
          />
          <StickyActionBar position="inline">
            <a-button :disabled="saving" @click="closeEditor">{{ t('ThirdPartyLogin.cancel') }}</a-button>
            <a-button type="primary" html-type="submit" :disabled="!canSave" :loading="saving">
              {{ t('ThirdPartyLogin.save') }}
            </a-button>
          </StickyActionBar>
        </a-form>
      </section>
    </ContentPanel>
  </a-spin>
</template>

<script setup lang="ts">
import { computed, onScopeDispose, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import ContentPanel from '@jetlinks-web-core/components/ContentPanel/index.vue'
import MetaChip from '@jetlinks-web-core/components/MetaChip/index.vue'
import StickyActionBar from '@jetlinks-web-core/components/StickyActionBar'
import type {
  LoginNotifyConfig,
  LoginNotifyTemplate,
  TenantLoginChannel,
  TenantLoginPolicy,
  TenantLoginSetting,
} from '@authentication-manager-ui/api/system/tenantLogin'
import type { LoginConfig } from '../model'
import { loadLoginNotifyOptions, matchingLoginTemplates } from '../useTenantLoginSettings'

const props = defineProps<{
  settings: TenantLoginSetting[]
  applications: LoginConfig[]
  failed: boolean
  loading: boolean
  saving: boolean
}>()
const emit = defineEmits<{ reload: []; save: [policy: TenantLoginPolicy, close: () => void] }>()
const { t, te, locale } = useI18n()
const draft = ref<TenantLoginPolicy>()
const optionsLoading = ref(false)
const optionsFailed = ref(false)
const notifyConfigs = ref<LoginNotifyConfig[]>([])
const notifyTemplates = ref<LoginNotifyTemplate[]>([])
let optionsRevision = 0

const asOptions = (items: { id: string; name: string }[]) => items.map(item => ({ label: item.name, value: item.id }))
const wechatOptions = computed(() => asOptions(props.applications.filter(item =>
  item.method === 'wechat' && item.enabled && item.showOnLogin)))
const configOptions = computed(() => asOptions(notifyConfigs.value))
const templateOptions = computed(() => asOptions(matchingLoginTemplates(
  notifyConfigs.value.find(item => item.id === draft.value?.notifierId),
  notifyTemplates.value,
)))
const rateWindowOptions = computed(() => [1, 60]
  .map(value => ({ value, label: t('ThirdPartyLogin.rateWindowValue', { seconds: value }) })))
const referencesValid = computed(() => {
  const policy = draft.value
  if (!policy) return false
  return policy.channel === 'wechat'
    ? wechatOptions.value.some(item => item.value === policy.applicationId)
    : templateOptions.value.some(item => item.value === policy.templateId)
})
const referencesReady = computed(() => {
  const policy = draft.value
  if (!policy) return false
  if (referencesValid.value) return true
  if (policy.enabled) return false
  if (!policy.applicationId && !policy.notifierId && !policy.templateId) return true

  const current = props.settings.find(item => item.channel === policy.channel)
  return current?.applicationId === policy.applicationId
    && current?.notifierId === policy.notifierId
    && current?.templateId === policy.templateId
})
const canSave = computed(() => !props.failed && !props.loading && !!draft.value
  && referencesReady.value)

function channelLabel(channel: TenantLoginChannel) {
  return t(`ThirdPartyLogin.${channel}`)
}

function rejectionLabel(reason: string) {
  if (reason === 'error.tenant.login.rate_limit') return t('ThirdPartyLogin.rejection.rateLimit')
  if (reason === 'error.tenant.login.daily_limit') return t('ThirdPartyLogin.rejection.dailyLimit')
  const key = `ThirdPartyLogin.rejection.${reason}`
  return t(te(key) ? key : 'ThirdPartyLogin.rejection.unknown')
}

async function loadOptions(channel: TenantLoginChannel) {
  const revision = ++optionsRevision
  notifyConfigs.value = []
  notifyTemplates.value = []
  optionsFailed.value = false
  optionsLoading.value = channel !== 'wechat'
  if (channel === 'wechat') return

  try {
    const options = await loadLoginNotifyOptions(channel)
    if (revision === optionsRevision) {
      notifyConfigs.value = options.configs
      notifyTemplates.value = options.templates
    }
  } catch {
    if (revision === optionsRevision) optionsFailed.value = true
  } finally {
    if (revision === optionsRevision) optionsLoading.value = false
  }
}

function edit(setting: TenantLoginSetting) {
  const { channel, enabled, applicationId, notifierId, templateId, rateLimit, rateWindowSeconds, dailyLimit } = setting
  draft.value = { channel, enabled, applicationId, notifierId, templateId, rateLimit, rateWindowSeconds: rateWindowSeconds ?? 60, dailyLimit }
  void loadOptions(channel)
}

function closeEditor() {
  optionsRevision++
  draft.value = undefined
}

function submit() {
  if (!draft.value || !canSave.value || props.saving) return
  const policy = {
    ...draft.value,
    rateLimit: draft.value.rateLimit ?? undefined,
    rateWindowSeconds: draft.value.rateLimit ? draft.value.rateWindowSeconds : undefined,
    dailyLimit: draft.value.dailyLimit ?? undefined,
  }
  const submittedDraft = draft.value
  emit('save', policy, () => {
    if (draft.value === submittedDraft) closeEditor()
  })
}

onScopeDispose(() => { optionsRevision++ })
</script>

<style scoped>
.channel {
  padding-block: var(--space-4);
  border-block-end: 1px solid var(--line);
}
.channel:last-child { border-block-end: 0; }
.channel-header, .usage-facts {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-3);
}
.channel-header h3 { margin: 0; }
.usage-facts { margin: var(--space-2) 0 0; }
.usage-facts > div { display: flex; gap: var(--space-1); }
.usage-facts dt { color: var(--ink-3); }
.usage-facts dd { margin: 0; }
.policy-fields {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 12rem), 1fr));
  gap: 0 var(--space-4);
  margin-top: var(--space-4);
}
.policy-fields :deep(.ant-input-number) { width: 100%; }
.load-error { margin-bottom: var(--space-3); }
</style>
