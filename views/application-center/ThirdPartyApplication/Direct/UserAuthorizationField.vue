<template>
  <a-space wrap>
    <span>{{ t(value?.enabled ? 'ApiApplication.status.enabled' : 'ApiApplication.status.disabled') }}</span>
    <a-button v-if="canSave" type="link" size="small" :disabled="busy" @click="edit">
      {{ t('ThirdPartyApplication.oauth.configure') }}
    </a-button>
  </a-space>
  <div v-if="value?.redirectUri" class="redirect-uri">
    {{ t('ThirdPartyApplication.oauth.redirect') }}
    <a-typography-text :content="value.redirectUri" copyable>{{ value.redirectUri }}</a-typography-text>
  </div>
  <a-modal v-if="canSave" v-model:open="open" :title="t('ThirdPartyApplication.oauth.configure')"
    :confirm-loading="busy" :ok-button-props="{ disabled: !changed || invalid }" :cancel-button-props="{ disabled: busy }"
    :closable="!busy" :mask-closable="!busy" :keyboard="!busy" @ok="submit">
    <a-alert v-if="failed && error" type="error" show-icon :message="error" />
    <a-form layout="vertical">
      <a-form-item :label="t('ThirdPartyApplication.oauth.allow')">
        <a-switch v-model:checked="enabled" :disabled="busy" />
      </a-form-item>
      <a-form-item :label="t('ThirdPartyApplication.oauth.redirect')" :required="enabled"
        :validate-status="invalid ? 'error' : undefined" :help="invalid ? t('ThirdPartyApplication.oauth.invalid') : undefined"
        :extra="t('ThirdPartyApplication.oauth.hint')">
        <a-input v-model:value="address" :disabled="busy" allow-clear @press-enter.prevent="submit" />
      </a-form-item>
    </a-form>
  </a-modal>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import type { UserAuthorization } from '@authentication-manager-ui/api/application-center/apiApplication'
import { validLink } from './thirdPartyLinks'

const props = defineProps<{
  error: string
  value?: UserAuthorization
  canSave: boolean
  busy: boolean
  save: (authorization: UserAuthorization) => Promise<boolean>
}>()
const { t } = useI18n()
const open = ref(false)
const failed = ref(false)
const enabled = ref(false)
const address = ref('')
const redirectUri = computed(() => address.value.trim())
const changed = computed(() => enabled.value !== !!props.value?.enabled || redirectUri.value !== (props.value?.redirectUri || ''))
const invalid = computed(() => redirectUri.value
  ? !validLink(redirectUri.value) || redirectUri.value.includes('#')
  : enabled.value)

function edit() {
  failed.value = false
  enabled.value = !!props.value?.enabled
  address.value = props.value?.redirectUri || ''
  open.value = true
}

async function submit() {
  if (props.busy || !props.canSave || !changed.value || invalid.value) return
  const saved = await props.save({ enabled: enabled.value, redirectUri: redirectUri.value })
  failed.value = !saved
  if (saved) open.value = false
}
</script>

<style scoped>
.redirect-uri { overflow-wrap: anywhere; }
</style>
