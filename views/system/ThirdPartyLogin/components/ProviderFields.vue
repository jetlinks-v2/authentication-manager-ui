<template>
  <div class="provider-fields">
    <a-form-item v-if="draft.method === 'wechat'" :label="$t('ThirdPartyLogin.appId')" name="appId" :rules="requiredRules">
      <a-input v-model:value="draft.appId" />
    </a-form-item>
    <a-form-item v-else-if="draft.method === 'dingtalk'" :label="$t('ThirdPartyLogin.appKey')" name="appKey" :rules="requiredRules">
      <a-input v-model:value="draft.appKey" />
    </a-form-item>

    <template v-if="isOidc">
      <a-form-item :label="$t('ThirdPartyLogin.discovery')" name="discovery">
        <a-switch v-model:checked="draft.discovery" />
      </a-form-item>
      <a-form-item
        :label="$t('ThirdPartyLogin.fetchUserInfo')" name="fetchUserInfo"
        :extra="draft.discovery ? $t('ThirdPartyLogin.discoveryHint') : undefined"
      >
        <a-switch v-model:checked="draft.fetchUserInfo" />
      </a-form-item>
      <a-form-item
        :key="String(draft.discovery)" class="full-width"
        :label="$t('ThirdPartyLogin.issuer')" name="issuer"
        :rules="draft.discovery ? urlRules : requiredRules"
      >
        <a-input v-model:value="draft.issuer" placeholder="https://example.com" />
      </a-form-item>
    </template>
    <template v-if="draft.method === 'oauth2' || (isOidc && !draft.discovery)">
      <a-form-item :label="$t('ThirdPartyLogin.authorizeUrl')" name="authorizationUrl" :rules="urlRules">
        <a-input v-model:value="draft.authorizationUrl" placeholder="https://example.com/oauth/authorize" />
      </a-form-item>
      <a-form-item :label="$t('ThirdPartyLogin.tokenUrl')" name="tokenUrl" :rules="urlRules">
        <a-input v-model:value="draft.tokenUrl" placeholder="https://example.com/oauth/token" />
      </a-form-item>
      <a-form-item
        v-if="isOidc" :class="{ 'full-width': !draft.fetchUserInfo }"
        :label="$t('ThirdPartyLogin.jwksUrl')" name="jwksUrl" :rules="urlRules"
      >
        <a-input v-model:value="draft.jwksUrl" placeholder="https://example.com/jwks" />
      </a-form-item>
      <a-form-item
        v-if="!isOidc || draft.fetchUserInfo" :class="{ 'full-width': !isOidc }"
        :label="$t('ThirdPartyLogin.userInfoUrl')" name="userInfoUrl" :rules="urlRules"
      >
        <a-input v-model:value="draft.userInfoUrl" placeholder="https://example.com/oauth/userinfo" />
      </a-form-item>
    </template>
    <a-alert
      v-if="isOidc && draft.usingSharedClient"
      type="warning" show-icon :message="$t('ThirdPartyLogin.sharedClientNotice')"
      class="full-width shared-client-alert"
    />
    <a-form-item v-if="draft.method === 'oauth2' || isOidc" :label="$t('ThirdPartyLogin.clientId')" name="clientId" :rules="requiredRules">
      <a-input v-model:value="draft.clientId" />
    </a-form-item>
    <a-form-item v-if="isOidc" :label="$t('ThirdPartyLogin.authenticationMethod')" name="authenticationMethod" :rules="requiredRules">
      <a-select v-model:value="draft.authenticationMethod" :options="authenticationMethods" />
    </a-form-item>
    <a-form-item
      v-if="!isOidc || draft.authenticationMethod !== 'none'"
      :label="secretLabel" name="secret" :rules="keepSecret ? keepSecretRules : requiredRules"
    >
      <a-input-password
        v-model:value="draft.secret" autocomplete="new-password"
        :placeholder="$t(keepSecret ? 'ThirdPartyLogin.keepSecretPlaceholder' : 'ThirdPartyLogin.secretPlaceholder')"
      />
    </a-form-item>

    <template v-if="draft.method === 'oauth2'">
      <a-form-item :label="$t('ThirdPartyLogin.scope')" name="scope">
        <a-input v-model:value="draft.scope" placeholder="openid profile" />
      </a-form-item>
      <a-form-item :label="$t('ThirdPartyLogin.userIdField')" name="userIdField" :rules="requiredRules">
        <a-input v-model:value="draft.userIdField" placeholder="sub" />
      </a-form-item>
    </template>
    <a-form-item
      v-else-if="isOidc" :class="{ 'full-width': draft.authenticationMethod === 'none' }"
      :label="$t('ThirdPartyLogin.scope')" name="scope" :rules="oidcScopeRules"
    >
      <a-input v-model:value="draft.scope" placeholder="openid profile email" />
    </a-form-item>
  </div>
</template>

<script setup lang="ts">
import { computed, type PropType } from 'vue'
import { useI18n } from 'vue-i18n'
import type { LoginConfigDraft } from '../model'
import { hasUnresolvedPlaceholder } from '../presets'

defineOptions({ name: 'ThirdPartyLoginProviderFields' })

const { t } = useI18n()
const props = defineProps({
  draft: { type: Object as PropType<LoginConfigDraft>, required: true },
})

const isOidc = computed(() => props.draft.method === 'oidc')
const authenticationMethods = computed(() => [
  { value: 'client_secret_basic', label: t('ThirdPartyLogin.authBasic') },
  { value: 'client_secret_post', label: t('ThirdPartyLogin.authPost') },
  { value: 'none', label: t('ThirdPartyLogin.authNone') },
])
const requiredRules = computed(() => [{ required: true, whitespace: true, message: t('ThirdPartyLogin.required') }])
const urlValidator = (_rule: unknown, value: string) => {
  if (!value) return Promise.resolve()
  if (hasUnresolvedPlaceholder(value)) {
    return Promise.reject(new Error(t('ThirdPartyLogin.preset.unresolvedPlaceholder')))
  }
  try {
    if (['http:', 'https:'].includes(new URL(value).protocol)) return Promise.resolve()
  } catch { /* 无效 URL 由下面的统一提示承接。 */ }
  return Promise.reject(new Error(t('ThirdPartyLogin.invalidUrl')))
}
const urlRules = computed(() => [...requiredRules.value, { validator: urlValidator }])
const oidcScopeValidator = async (_rule: unknown, value: string) => {
  if (!value) return
  if (/[^\S \t\n\r\f\v]/.test(value)) throw new Error(t('ThirdPartyLogin.scopeWhitespaceInvalid'))
  if (!value.trim().split(/[ \t\n\r\f\v]+/).includes('openid')) {
    throw new Error(t('ThirdPartyLogin.openidRequired'))
  }
}
const oidcScopeRules = computed(() => [...requiredRules.value, { validator: oidcScopeValidator }])
const keepSecret = computed(() => isOidc.value && props.draft.hasSecretRef)
const keepSecretRules = [{
  async validator(_rule: unknown, value: string) {
    if (value && !value.trim()) throw new Error(t('ThirdPartyLogin.secretBlankInvalid'))
  },
}]
const secretLabel = computed(() => t(`ThirdPartyLogin.${props.draft.method === 'oauth2' || isOidc.value
  ? 'clientSecret'
  : 'appSecret'}`))
</script>

<style scoped lang="less">
.provider-fields {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  column-gap: var(--space-4);
  container-type: inline-size;
}

.full-width {
  grid-column: 1 / -1;
}

@container (max-width: 32rem) {
  .provider-fields > * {
    grid-column: 1 / -1;
  }
}

.shared-client-alert {
  margin-bottom: var(--space-3);
}
</style>
