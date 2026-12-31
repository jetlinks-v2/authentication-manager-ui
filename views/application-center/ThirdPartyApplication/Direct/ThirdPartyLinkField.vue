<template>
  <div class="link-field" :class="{ 'link-field--labeled': showLabels }">
    <a-form-item :label="showLabels ? t('ThirdPartyApplication.links.point') : undefined" required>
      <a-select
        :value="pointId || undefined" :options="options" show-search option-filter-prop="label"
        :placeholder="t('ThirdPartyApplication.links.select')" :aria-label="t('ThirdPartyApplication.links.point')"
        :not-found-content="options.length ? undefined : t('ThirdPartyApplication.links.noPoints')"
        :disabled="!canSave || busy" @change="pointId = String($event)"
      />
    </a-form-item>
    <a-form-item :label="showLabels ? t('ThirdPartyApplication.links.address') : undefined" required
      :validate-status="invalid ? 'error' : undefined" :help="invalid ? t('ThirdPartyApplication.links.invalid') : undefined">
      <a-input v-model:value="url" :disabled="!canSave || busy || !registered"
        :placeholder="t('ThirdPartyApplication.links.placeholder')" :aria-label="t('ThirdPartyApplication.links.address')" />
    </a-form-item>
    <a-button v-if="canSave" type="text" danger :disabled="busy" :aria-label="t('ThirdPartyApplication.links.remove')"
      :title="t('ThirdPartyApplication.links.remove')" @click="emit('remove')">
      <template #icon><AIcon type="DeleteOutlined" /></template>
    </a-button>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const pointId = defineModel<string>('pointId', { required: true })
const url = defineModel<string>('url', { required: true })
defineProps<{
  showLabels: boolean
  options: Array<{ value: string; label: string; disabled: boolean }>
  registered: boolean
  invalid: boolean
  canSave: boolean
  busy: boolean
}>()
const emit = defineEmits<{ remove: [] }>()
const { t } = useI18n()
</script>

<style scoped>
.link-field {
  display: grid;
  grid-template-columns: minmax(0, 2fr) minmax(0, 3fr) auto;
  gap: var(--space-3);
  align-items: start;
}
.link-field--labeled > .ant-btn { margin-top: var(--space-8); }
.link-field .ant-form-item { min-width: 0; margin-bottom: 0; }
@media (max-width: 36rem) {
  .link-field { grid-template-columns: minmax(0, 1fr) auto; }
  .link-field .ant-form-item:nth-child(2) { grid-row: 2; grid-column: 1 / -1; }
}
</style>
