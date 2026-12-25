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
      <table class="policy-table" :aria-label="t('Basis.identity.title')">
        <thead>
          <tr>
            <th scope="col">{{ t('Basis.identity.purpose') }}</th>
            <th v-for="{ provider } in columns" :key="provider" scope="col">
              <span class="method-name">
                <MobileOutlined v-if="provider === 'mobile'" /><MailOutlined v-else />
                {{ t('Basis.identity.' + provider) }}
              </span>
            </th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="{ purpose, cells } in policyRows" :key="purpose">
            <th scope="row">
              <span class="purpose">
                {{ t('Basis.identity.' + purpose) }}
                <a-tooltip :title="t('Basis.identity.help.' + purpose)" :trigger="['hover', 'focus']">
                  <button type="button" class="purpose-help" :aria-label="t('Basis.identity.help.' + purpose)">
                    <ExclamationCircleOutlined />
                  </button>
                </a-tooltip>
              </span>
            </th>
            <td v-for="{ provider, enabled, hint } in cells" :key="provider">
              <a-switch
                size="small"
                :aria-label="t('Basis.identity.' + provider) + ' ' + t('Basis.identity.' + purpose)"
                :checked="enabled"
                :disabled="!policy || saving || conflict"
                @change="policy && changePurpose(policy, provider, purpose, $event === true)"
              />
              <a-tooltip v-if="hint" :title="hint" :trigger="['hover', 'focus']">
                <span class="inactive" tabindex="0">{{ t('Basis.identity.inactive') }}</span>
              </a-tooltip>
            </td>
          </tr>
        </tbody>
        <tfoot v-if="columns.some(column => column.status !== undefined)">
          <tr>
            <th scope="row">{{ t('Basis.identity.delivery') }}</th>
            <td v-for="{ provider, status } in columns" :key="provider">
              <div v-if="status" class="channel">
                <a-tag :color="status.available ? 'success' : status.mode !== 'disabled' ? 'warning' : 'default'">
                  {{ t('Basis.identity.' + (status.version || status.mode !== 'disabled' ? status.mode : 'unconfigured')) }}
                  <template v-if="status.mode === 'managed' && status.managedLinkOnly"> · {{ t('Basis.identity.linkOnly') }}</template>
                  <template v-if="!status.available && status.mode !== 'disabled'"> · {{ t('Basis.identity.unavailable') }}</template>
                </a-tag>
                <a-button v-if="canEdit" size="small" type="link" :disabled="!!policy" @click="editChannel(provider)">
                  {{ t('Basis.identity.configure.' + provider) }}
                </a-button>
              </div>
              <div v-else-if="status === null" class="channel">
                <a-typography-text type="danger">{{ t('Basis.identity.channelFailed') }}</a-typography-text>
                <a-button size="small" :disabled="!!policy || !!draft" @click="reload">{{ t('PlatformSettings.refresh') }}</a-button>
              </div>
              <template v-else>—</template>
            </td>
          </tr>
        </tfoot>
      </table>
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
              <a-radio v-if="channel.managedAvailable || channel.mode === 'managed'" value="managed"
                :disabled="saving || conflict || !channel.managedAvailable">
                {{ t('Basis.identity.managed') }}
              </a-radio>
              <a-radio value="custom" :disabled="saving || conflict || !channel.customAvailable">{{ t('Basis.identity.custom') }}</a-radio>
            </a-space>
          </a-radio-group>
        </a-form-item>
        <a-alert v-if="draft.mode === 'managed' && channel.managedAvailable && channel.managedLinkOnly" type="info" show-icon class="notice"
          :message="t('Basis.identity.linkOnlyHint')" />
        <a-alert v-if="!channel.customAvailable" type="info" show-icon class="notice"
          :message="t('Basis.identity.' + (channel.managedAvailable ? 'noCustom' : 'noSource'))" />
        <a-alert v-else-if="draft.mode === 'managed' && !channel.managedAvailable" type="info" show-icon class="notice"
          :message="t('Basis.identity.noManaged')" />
        <a-alert v-if="channel.mode === 'custom' && draft.mode !== 'custom'" class="notice"
          type="warning" show-icon :message="t('Basis.identity.erase')" />
        <template v-if="draft.mode === 'custom' && channel.customAvailable">
          <p v-if="channel.mode === 'custom'" class="description">{{ t('Basis.identity.replace') }}</p>
          <a-form-item v-if="draft.provider === 'mobile' || candidates.length > 1" name="channelProvider" required
            :label="t('Basis.identity.' + (draft.provider === 'mobile' ? 'smsProvider' : 'emailProvider'))">
            <a-select :value="draft.channelProvider" :options="providerOptions" @change="selectProvider(draft, String($event))" />
          </a-form-item>
          <p v-if="draft.provider === 'email'" class="description">{{ t('Basis.identity.help.email') }}</p>
          <NotificationConfig v-if="selected" :metadata="selected" :disabled="saving || conflict" :query-command="queryCommand"
            v-model:configuration="draft.configuration" v-model:template="draft.template" :preview-text="previewText">
            <p v-if="draft.provider === 'mobile' && codeToken" class="description">
              {{ t('Basis.identity.smsExample', { variable: codeToken }) }}
            </p>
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
              <a-form-item v-if="draft.customText" :name="['template', 'text']" :label="t('Basis.identity.body')"
                :rules="bodyRules" :message-variables="{ codeToken }">
                <a-textarea ref="bodyInput" v-model:value="draft.template.text" :rows="5" :maxlength="1000" show-count />
                <template #extra>
                  {{ t('Basis.identity.bodyHint') }}
                  <a-button type="link" size="small" @mousedown.prevent @click="insertCode">
                    {{ t('Basis.identity.insertCode', { variable: codeToken }) }}
                  </a-button>
                </template>
              </a-form-item>
            </template>
          </NotificationConfig>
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
import { ExclamationCircleOutlined, MailOutlined, MobileOutlined } from '@ant-design/icons-vue'
import type { Rule } from 'ant-design-vue/es/form'
import ContentPanel from '@jetlinks-web-core/components/ContentPanel/index.vue'
import JlDrawerShell from '@jetlinks-web-core/components/JlDrawerShell/index.vue'
import { providers, purposes, type ChannelStatus, type Purpose } from '../../../../api/system/identity'
import NotificationConfig from '@jetlinks-web-core/components/NotificationConfig/index.vue'
import { notificationProviderName } from '@jetlinks-web-core/components/NotificationConfig/provider'
import { changePurpose, selectProvider, validEmailText } from '../identitySettings'
import { useLoginSettings } from '../useLoginSettings'

const { t } = useI18n()
const { settings, policy, draft, channel, candidates, selected, queryCommand, canEdit, loading, saving, error, reload, editPolicy, editChannel, cancel, save } = useLoginSettings()
const conflict = computed(() => error.value === 'conflict')
const providerOptions = computed(() => candidates.value.map(provider => ({
  value: provider.id, label: notificationProviderName(provider, t),
})))
const codeToken = computed(() => channel.value && channel.value.codeVariable ? '${' + channel.value.codeVariable + '}' : '')
const previewText = computed(() => draft.value?.provider === 'email'
  ? draft.value.customText ? draft.value.template.text : channel.value?.defaultText
  : t('Basis.identity.smsPreview', { variable: codeToken.value }))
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

const columns = computed(() => providers.map(provider => ({
  provider, status: settings.value?.channels[provider],
  rules: (policy.value ?? settings.value?.policy)?.channels[provider],
})))

function inactiveHint(status: ChannelStatus | null | undefined, purpose: Purpose) {
  if (settings.value?.loginEnabled === false && (purpose === 'codeLogin' || purpose === 'passwordAlias')) {
    return t('Basis.identity.loginDisabledHint')
  }
  // 旧接口或渠道加载失败时无法判断可用性，密码登录不依赖发送渠道。
  if (!status || purpose === 'passwordAlias') return
  if (status.available === false) {
    if (status.mode !== 'disabled') return t('Basis.identity.unavailableHint')
    return t(status.version ? 'Basis.identity.disabledHint' : 'Basis.identity.unconfiguredHint')
  }
  if (status.mode === 'managed' && status.managedLinkOnly && purpose !== 'bind') {
    return t('Basis.identity.linkOnlyHint')
  }
}

const policyRows = computed(() => purposes.map(purpose => ({
  purpose,
  cells: columns.value.map(({ provider, status, rules }) => {
    const enabled = rules?.[purpose] === 'enabled'
    return { provider, enabled, hint: enabled && inactiveHint(status, purpose) }
  }),
})))

const canSubmitChannel = computed(() => {
  if (!canEdit.value || !draft.value || !channel.value || conflict.value) return false
  const { mode } = draft.value
  if (mode === 'custom') return channel.value.customAvailable && !!selected.value
  return mode !== channel.value.mode && (mode === 'disabled' || channel.value.managedAvailable)
})
</script>

<style scoped>
.identity-settings {
  height: auto;
  margin-top: var(--space-4);
  overflow: visible;
  container-type: inline-size;
}

.identity-settings :deep(.content-panel__header) {
  flex-wrap: wrap;
  gap: var(--space-3);
}

.description {
  margin: 0 0 var(--space-3);
  color: var(--text-color-secondary);
  font-size: var(--fs-12);
  line-height: 1.7;
}

.policy-table {
  width: 100%;
  table-layout: fixed;
  border-collapse: collapse;
  font-size: var(--fs-14);
}

.policy-table th,
.policy-table td {
  padding: var(--space-2) 0;
  border-bottom: 1px solid var(--line);
  text-align: center;
  overflow-wrap: anywhere;
}

.policy-table th:first-child {
  width: 38%;
  text-align: start;
}

.policy-table th {
  font-weight: 500;
}

.policy-table thead th {
  color: var(--text-color-secondary);
  font-size: var(--fs-13);
}

.inactive {
  display: block;
  color: var(--warn);
  font-size: var(--fs-12);
  cursor: help;
}

@container (min-width: 30rem) {
  .policy-table tbody td {
    position: relative;
  }

  .inactive {
    position: absolute;
    top: 50%;
    inset-inline-start: calc(50% + var(--space-6));
    transform: translateY(-50%);
  }
}

.policy-table tfoot :is(th, td) {
  padding: var(--space-3) 0 0;
  border: 0;
}

.method-name,
.purpose,
.channel {
  display: inline-flex;
  align-items: center;
  gap: var(--space-1);
}

.method-name .anticon {
  font-size: var(--fs-16);
}

.purpose-help {
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: var(--space-6);
  height: var(--space-6);
  padding: 0;
  border: 0;
  border-radius: 50%;
  color: var(--text-color-secondary);
  background: transparent;
  cursor: help;
}

.purpose-help:hover,
.purpose-help:focus-visible {
  color: var(--accent);
}

.purpose-help:focus-visible {
  outline: 2px solid var(--accent);
}

.channel {
  max-width: 100%;
  flex-wrap: wrap;
  justify-content: center;
}

.channel .ant-tag {
  margin: 0;
  white-space: normal;
}

@container (max-width: 44rem) {
  .channel {
    flex-direction: column;
  }
}

.notice {
  margin-bottom: var(--space-4);
}
</style>
