<template>
  <ContentPanel v-if="loading || settings || error" class="identity-settings" :title="t('Basis.identity.title')">
    <template v-if="settings && canEdit" #titleRightRender>
      <a-button v-if="!policy" :disabled="!!draft" @click="editPolicy">{{ t('Basis.identity.edit') }}</a-button>
      <a-space v-else>
        <a-button :disabled="saving" @click="cancel">{{ t('PlatformSettings.cancel') }}</a-button>
        <a-button type="primary" :loading="saving" :disabled="conflict" @click="save">{{ t('PlatformSettings.save') }}</a-button>
      </a-space>
    </template>
    <a-spin v-if="loading" />
    <a-alert v-else-if="error && !draft" show-icon type="error" :message="t('Basis.identity.' + error)">
      <template v-if="conflict || !settings" #action>
        <a-button size="small" @click="reload">{{ t('PlatformSettings.refresh') }}</a-button>
      </template>
    </a-alert>
    <template v-if="settings">
      <p class="description">{{ t('Basis.identity.hint') }}</p>
      <div v-for="{ provider, status, rules } in rows" :key="provider" class="method">
        <div class="method-name">
          <MobileOutlined v-if="provider === 'mobile'" /><MailOutlined v-else />
          <strong>{{ t('Basis.identity.' + provider) }}</strong>
        </div>
        <div class="switches" role="group" :aria-label="t('Basis.identity.' + provider)">
          <label v-for="purpose in purposes" :key="purpose">
            <a-switch
              size="small"
              :aria-label="t('Basis.identity.' + provider) + ' ' + t('Basis.identity.' + purpose)"
              :checked="rules?.[purpose] === 'enabled'"
              :disabled="!policy || saving || conflict"
              @change="policy && changePurpose(policy, provider, purpose, $event === true)"
            />
            {{ t('Basis.identity.' + purpose) }}
          </label>
        </div>
        <a-space v-if="status" class="channel" wrap>
          <a-tag :color="status.available ? 'success' : status.mode !== 'disabled' ? 'warning' : 'default'">
            {{ t('Basis.identity.' + (status.version || status.mode !== 'disabled' ? status.mode : 'unconfigured')) }}
            <template v-if="status.mode === 'managed' && status.managedLinkOnly"> · {{ t('Basis.identity.linkOnly') }}</template>
            <template v-if="!status.available && status.mode !== 'disabled'"> · {{ t('Basis.identity.unavailable') }}</template>
          </a-tag>
          <a-button v-if="canEdit" :disabled="!!policy" @click="editChannel(provider)">
            {{ t('Basis.identity.configure.' + provider) }}
          </a-button>
        </a-space>
        <a-space v-else-if="status === null" class="channel" wrap>
          <a-typography-text type="danger">{{ t('Basis.identity.channelFailed') }}</a-typography-text>
          <a-button size="small" :disabled="!!policy || !!draft" @click="reload">{{ t('PlatformSettings.refresh') }}</a-button>
        </a-space>
      </div>
    </template>

    <JlDrawerShell
      v-if="draft && channel"
      :open="true"
      :title="t('Basis.identity.configure.' + draft.provider)"
      :icon="draft.provider === 'mobile' ? 'MessageOutlined' : 'MailOutlined'"
      :mask-closable="!saving" :keyboard="!saving" @update:open="cancel"
    >
      <a-form id="identity-login-channel" :model="draft" layout="vertical" :disabled="saving || conflict" @finish="save">
        <a-form-item :label="t('Basis.identity.source')">
          <a-radio-group v-model:value="draft.mode">
            <a-space wrap>
              <a-radio value="disabled">{{ t('Basis.identity.disable') }}</a-radio>
              <a-radio value="managed" :disabled="saving || conflict || !channel.managedAvailable">{{ t('Basis.identity.managed') }}</a-radio>
              <a-radio value="custom" :disabled="saving || conflict || !channel.customAvailable">{{ t('Basis.identity.custom') }}</a-radio>
            </a-space>
          </a-radio-group>
        </a-form-item>
        <a-alert v-if="draft.mode === 'managed' && channel.managedLinkOnly" type="info" show-icon class="notice"
          :message="t('Basis.identity.linkOnlyHint')" />
        <a-alert v-if="!channel.managedAvailable || !channel.customAvailable" type="info" show-icon class="notice"
          :message="t('Basis.identity.' + (!channel.customAvailable && !channel.managedAvailable
            ? 'noSource' : !channel.managedAvailable ? 'noManaged' : 'noCustom'))" />
        <a-alert v-if="channel.mode === 'custom' && draft.mode !== 'custom'" class="notice"
          type="warning" show-icon :message="t('Basis.identity.erase')" />
        <template v-if="draft.mode === 'custom' && channel.customAvailable">
          <p v-if="channel.mode === 'custom'" class="description">{{ t('Basis.identity.replace') }}</p>
          <a-form-item v-if="draft.provider === 'mobile'" name="channelProvider" required
            :label="t('Basis.identity.smsProvider')">
            <a-select v-model:value="draft.channelProvider" :options="smsOptions" @change="draft.fields = {}" />
            <template #extra>{{ t('Basis.identity.help.mobile') }}</template>
          </a-form-item>
          <p v-else class="description">{{ t('Basis.identity.help.email') }}</p>
          <a-form-item
            v-for="field in channelFields[draft.provider]" :key="field"
            :label="t('Basis.identity.field.' + field)"
            :name="field === 'port' ? 'port' : ['fields', field]"
            :rules="fieldRules(field)"
          >
            <a-input-number v-if="field === 'port'" v-model:value="draft.port" :min="1" :max="65535" :precision="0" />
            <a-input-password v-else-if="field === 'secret' || field === 'password'"
              v-model:value="draft.fields[field]" autocomplete="new-password" />
            <a-input v-else v-model:value="draft.fields[field]" autocomplete="off"
              :placeholder="field === 'regionId' ? 'cn-hangzhou' : field === 'code' ? 'SMS_123456' : undefined" />
            <template v-if="field === 'code' && codeToken" #extra>
              {{ t('Basis.identity.smsExample', { variable: codeToken }) }}
            </template>
          </a-form-item>
          <template v-if="draft.provider === 'email' && channel.defaultText && codeToken">
            <a-form-item :label="t('Basis.identity.bodyTemplate')">
              <a-radio-group v-model:value="draft.customText">
                <a-space wrap>
                  <a-radio :value="false">{{ t('Basis.identity.builtin') }}</a-radio>
                  <a-radio :value="true">{{ t('Basis.identity.customBody') }}</a-radio>
                </a-space>
              </a-radio-group>
              <template v-if="!draft.customText" #extra>{{ channel.defaultText }}</template>
            </a-form-item>
            <a-form-item v-if="draft.customText" :name="['fields', 'text']" :label="t('Basis.identity.body')"
              :rules="bodyRules" :message-variables="{ codeToken }">
              <a-textarea ref="bodyInput" v-model:value="draft.fields.text" :rows="5" :maxlength="1000" show-count />
              <template #extra>
                {{ t('Basis.identity.bodyHint') }}
                <a-button type="link" size="small" @mousedown.prevent @click="insertCode">
                  {{ t('Basis.identity.insertCode', { variable: codeToken }) }}
                </a-button>
              </template>
            </a-form-item>
          </template>
        </template>
        <a-alert v-if="error" type="error" show-icon :message="t('Basis.identity.' + error)">
          <template v-if="conflict" #action><a-button size="small" @click="reload">{{ t('PlatformSettings.refresh') }}</a-button></template>
        </a-alert>
      </a-form>
      <template #foot>
        <a-button :disabled="saving" @click="cancel">{{ t('PlatformSettings.cancel') }}</a-button>
        <a-button type="primary" form="identity-login-channel" html-type="submit" :loading="saving" :disabled="!canSubmitChannel">
          {{ t('PlatformSettings.save') }}
        </a-button>
      </template>
    </JlDrawerShell>
  </ContentPanel>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { MailOutlined, MobileOutlined } from '@ant-design/icons-vue'
import type { Rule } from 'ant-design-vue/es/form'
import ContentPanel from '@jetlinks-web-core/components/ContentPanel/index.vue'
import JlDrawerShell from '@jetlinks-web-core/components/JlDrawerShell/index.vue'
import { providers, purposes } from '../../../../api/system/identity'
import { changePurpose, channelFields, smsProviders, validEmailText } from '../identitySettings'
import { useLoginSettings } from '../useLoginSettings'

const { t } = useI18n()
const { settings, policy, draft, channel, canEdit, loading, saving, error, reload, editPolicy, editChannel, cancel, save } = useLoginSettings()
const conflict = computed(() => error.value === 'conflict')
const smsOptions = computed(() => channel.value && draft.value?.provider === 'mobile'
  ? smsProviders(channel.value).map(value => ({ value, label: value === 'aliyunSms' ? t('Basis.identity.aliyunSms') : value }))
  : [])
const codeToken = computed(() => channel.value && channel.value.codeVariable ? '${' + channel.value.codeVariable + '}' : '')
const bodyInput = ref<{ resizableTextArea: { textArea: HTMLTextAreaElement } }>()
const bodyRules: Rule[] = [{
  required: true,
  validator: async (_, value = '') => {
    if (!validEmailText(value, codeToken.value)) {
      // 表单会解析 ${...}，由 messageVariables 最后填入实际的验证码占位符。
      throw new Error(t('Basis.identity.invalidBody', { variable: '${codeToken}' }))
    }
  },
}]

function insertCode() {
  const input = bodyInput.value?.resizableTextArea.textArea
  if (!input || input.value.length - (input.selectionEnd - input.selectionStart) + codeToken.value.length > 1000) return
  input.focus()
  input.setRangeText(codeToken.value, input.selectionStart, input.selectionEnd, 'end')
  input.dispatchEvent(new Event('input', { bubbles: true }))
}

const rows = computed(() => providers.map(provider => ({
  provider, status: settings.value?.channels[provider],
  rules: (policy.value ?? settings.value?.policy)?.channels[provider],
})))

const canSubmitChannel = computed(() => {
  if (!canEdit.value || !draft.value || !channel.value || conflict.value) return false
  const { mode } = draft.value
  if (mode === 'custom') return channel.value.customAvailable && !!draft.value.channelProvider
  return mode !== channel.value.mode && (mode === 'disabled' || channel.value.managedAvailable)
})

const patterns: Record<string, RegExp> = { regionId: /^[a-z0-9-]+$/, code: /^SMS_[a-zA-Z0-9]+$/, subject: /^[^{}]+$/ }
function fieldRules(field: string): Rule[] {
  const message = t('Basis.identity.required', { field: t('Basis.identity.field.' + field) })
  if (field === 'port') return [{ required: true, type: 'integer', min: 1, max: 65535, message }]
  return [
    { required: true, whitespace: true, message },
    { max: 256, pattern: patterns[field], message: t('Basis.identity.format') },
  ]
}
</script>

<style scoped>
.identity-settings { height: auto; margin-top: var(--space-4); overflow: visible; container-type: inline-size; }
.identity-settings :deep(.content-panel__header) { flex-wrap: wrap; gap: var(--space-3); }
.description { color: var(--text-color-secondary); font-size: var(--fs-12); line-height: 1.7; margin: 0 0 var(--space-3); }
.method { display: flex; align-items: center; flex-wrap: wrap; gap: var(--space-4); padding: var(--space-4) 0; border-top: 1px solid var(--line); }
.method:last-of-type { padding-bottom: 0; }
.method-name, .switches label { display: flex; gap: var(--space-2); align-items: center; }
.method-name { min-width: 6rem; }
.method-name .anticon { color: var(--accent); font-size: var(--fs-16); }
.switches { flex: 1; display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: var(--space-3); }
.channel { margin-left: auto; }
.notice { margin-bottom: var(--space-4); }
@container (max-width: 960px) {
  .switches { flex-basis: 100%; order: 1; grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
</style>
