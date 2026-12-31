<template>
  <div v-if="presets.length" class="provider-presets">
    <a-form-item
      :label="$t('ThirdPartyLogin.preset.title')"
      :class="{ 'full-width': !activePreset?.variables?.length }"
      :extra="activePreset ? $t('ThirdPartyLogin.preset.selectedTip', { name: $t(activePreset.labelKey) }) : $t('ThirdPartyLogin.preset.customTip')"
    >
      <a-select
        :value="presetId"
        :options="selectOptions"
        data-preset-select="true"
        @update:value="emit('select', String($event))"
      />
    </a-form-item>

    <a-form-item
      v-for="variable in activePreset?.variables || []"
      :key="variable.key"
      :label="$t(variable.labelKey)"
      :extra="$t('ThirdPartyLogin.preset.varsHint')"
    >
      <a-input
        :value="variables[variable.key] ?? ''"
        :placeholder="$t(variable.placeholderKey)"
        :data-preset-var="variable.key"
        autocomplete="off"
        @update:value="emit('update-variable', variable.key, String($event ?? ''))"
      />
    </a-form-item>
  </div>
</template>

<script setup lang="ts">
import { computed, type PropType } from 'vue'
import { useI18n } from 'vue-i18n'
import type { LoginMethod } from '../model'
import { CUSTOM_PRESET_ID, findPreset, getPresetsByMethod } from '../presets'

defineOptions({ name: 'ThirdPartyLoginProviderPresets' })

const { t } = useI18n()
const props = defineProps({
  method: { type: String as PropType<LoginMethod>, required: true },
  presetId: { type: String, required: true },
  variables: { type: Object as PropType<Record<string, string>>, default: () => ({}) },
})
const emit = defineEmits<{
  (event: 'select', presetId: string): void
  (event: 'update-variable', key: string, value: string): void
}>()

const presets = computed(() => getPresetsByMethod(props.method))
const activePreset = computed(() => findPreset(props.method, props.presetId))
const selectOptions = computed(() => [
  { value: CUSTOM_PRESET_ID, label: t('ThirdPartyLogin.preset.custom') },
  ...presets.value.map(item => ({ value: item.id, label: t(item.labelKey) })),
])
</script>

<style scoped lang="less">
.provider-presets {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  column-gap: var(--space-4);
  container-type: inline-size;
}

.full-width {
  grid-column: 1 / -1;
}

@container (max-width: 32rem) {
  .provider-presets > * {
    grid-column: 1 / -1;
  }
}
</style>
