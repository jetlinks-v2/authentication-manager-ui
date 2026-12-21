<template>
  <InputEditable v-if="canSave" :value="savedUrl" trigger="text" size="small" save-feedback
    :label="t('ThirdPartyApplication.links.address')" :placeholder="t('ThirdPartyApplication.links.placeholder')"
    :disabled="busy" :save="saveAddress" :error="invalid ? t('ThirdPartyApplication.links.invalid') : ''"
    @input="invalid = false" @dirty-change="invalid = false" />
  <span v-else>{{ savedUrl || '-' }}</span>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import InputEditable from '@jetlinks-web-core/components/Editable/InputEditable.vue'
import type { ApiApplication } from '@authentication-manager-ui/api/application-center/apiApplication'
import { applicationDetailPoint, linkAt, validLink, type ThirdPartyLink } from './thirdPartyLinks'

const props = defineProps<{
  application: ApiApplication
  canSave: boolean
  busy: boolean
  save: (changes: ThirdPartyLink[]) => Promise<boolean>
}>()
const { t } = useI18n()
const savedUrl = computed(() => linkAt(props.application, applicationDetailPoint))
const invalid = ref(false)

async function saveAddress(value: string) {
  const url = value.trim()
  invalid.value = !!url && !validLink(url)
  if (invalid.value) return false
  if (url === savedUrl.value) return true
  return props.save([{ ...applicationDetailPoint, url }])
}
</script>
