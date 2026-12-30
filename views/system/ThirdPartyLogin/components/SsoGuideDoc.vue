<template>
  <GuideDocPanel
    :code="DOCUMENT_HELP_CODE"
    :keys="docKeys"
    :settings="settings"
    :loading="loading"
    :badge="$t('ThirdPartyLogin.guide.title')"
    :step-label="$t(`ThirdPartyLogin.${step}`)"
    :aria-label="$t('ThirdPartyLogin.guide.title')"
    :empty-text="$t('ThirdPartyLogin.guide.empty')"
  >
    <template #before-body>
      <div v-if="step === 'basic' || callbackUrl" class="sso-doc-card">
        <div class="sso-doc-card__head">
          <span class="sso-doc-card__title">{{ $t('ThirdPartyLogin.guide.callbackTitle') }}</span>
          <a-button
            v-if="callbackUrl"
            size="small"
            data-guide-copy-callback="true"
            @click="emit('copy-callback')"
          >
            {{ $t('ThirdPartyLogin.copy') }}
          </a-button>
        </div>
        <code v-if="callbackUrl" class="sso-doc-card__code">{{ callbackUrl }}</code>
        <template v-else>
          <p class="sso-doc-card__note">{{ $t('ThirdPartyLogin.guide.callbackPendingHint') }}</p>
          <code class="sso-doc-card__code">{{ callbackTemplate }}</code>
        </template>
      </div>
    </template>

    <template #after-body>
      <div v-if="showCustomReference" class="sso-doc-card">
        <div class="sso-doc-card__head">
          <span class="sso-doc-card__title">{{ $t('ThirdPartyLogin.guide.referenceTitle') }}</span>
          <a-button
            v-if="referencePreset"
            size="small"
            data-guide-apply-reference="true"
            @click="emit('apply-preset', referencePreset.id)"
          >
            {{ $t('ThirdPartyLogin.guide.applyReference') }}
          </a-button>
        </div>
        <p class="sso-doc-card__note">{{ $t('ThirdPartyLogin.guide.referenceHint') }}</p>
        <a-select
          v-model:value="referencePresetId"
          :options="referenceOptions"
          size="small"
          class="sso-doc-card__select"
          data-guide-reference-select="true"
        />
        <dl v-if="referencePreset" class="sso-doc-card__kv">
          <div v-for="entry in referencePreset.referenceItems" :key="entry.labelKey" class="sso-doc-card__kv-item">
            <dt>{{ $t(entry.labelKey) }}</dt>
            <dd><code class="sso-doc-card__code">{{ entry.value }}</code></dd>
          </div>
        </dl>
      </div>
    </template>
  </GuideDocPanel>
</template>

<script setup lang="ts">
import { computed, ref, watch, type PropType } from 'vue'
import { useI18n } from 'vue-i18n'
import type { DocumentHelpSettings } from '@jetlinks-web-core/api/document'
import { DOCUMENT_HELP_CODE } from '../constants'
import type { LoginMethod } from '../model'
import type { SsoSection } from '../Save/sections'
import {
  CUSTOM_PRESET_ID,
  findPreset,
  getPresetsByMethod,
  supportsPresets,
} from '../presets'
import GuideDocPanel from './GuideDocPanel.vue'

defineOptions({ name: 'ThirdPartyLoginSsoGuideDoc' })

const { t } = useI18n()
const props = defineProps({
  method: { type: String as PropType<LoginMethod>, required: true },
  presetId: { type: String, default: CUSTOM_PRESET_ID },
  step: { type: String as PropType<SsoSection>, default: 'basic' },
  settings: { type: Object as PropType<DocumentHelpSettings>, default: undefined },
  loading: { type: Boolean, default: false },
  callbackUrl: { type: String, default: '' },
  callbackBasePath: { type: String, default: '' },
})
const emit = defineEmits<{
  (event: 'apply-preset', presetId: string): void
  (event: 'copy-callback'): void
}>()

const docKeys = computed(() => {
  const list: string[] = []
  if (props.presetId && props.presetId !== CUSTOM_PRESET_ID) {
    list.push(`sso:${props.presetId}:${props.step}`, `sso:${props.presetId}:default`)
  }
  list.push(
    `sso:${props.method}:${props.step}`,
    `sso:${props.method}:default`,
    `sso:${props.step}`,
    'sso:default',
  )
  return list
})

const methodPresets = computed(() => getPresetsByMethod(props.method))
const referencePresetId = ref('')

watch(methodPresets, (list) => {
  if (!list.some(item => item.id === referencePresetId.value)) {
    referencePresetId.value = list[0]?.id ?? ''
  }
}, { immediate: true })

const showCustomReference = computed(() =>
  supportsPresets(props.method)
  && props.presetId === CUSTOM_PRESET_ID
  && methodPresets.value.length > 0,
)
const referenceOptions = computed(() =>
  methodPresets.value.map(item => ({ value: item.id, label: t(item.labelKey) })),
)
const referencePreset = computed(() => findPreset(props.method, referencePresetId.value))
const callbackTemplate = computed(() => {
  const base = props.callbackBasePath || 'https://your-host/api'
  return `${base}/application/sso/{appId}/notify`
})
</script>

<style scoped lang="less">
.sso-doc-card {
  margin: 0 0 var(--space-3);
  padding: var(--space-2) var(--space-3);
  border-radius: var(--r-2);
  background: var(--shell-control-bg);
}

.sso-doc-card__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
  margin-bottom: var(--space-1);
}

.sso-doc-card__title {
  color: var(--text-color);
  font-size: var(--fs-12);
  font-weight: 600;
}

.sso-doc-card__note {
  margin: 0 0 var(--space-2);
  color: var(--text-color-secondary);
  font-size: var(--fs-12);
}

.sso-doc-card__select {
  width: 100%;
  margin-bottom: var(--space-2);
}

.sso-doc-card__code {
  display: block;
  font-size: var(--fs-12);
  font-family: var(--font-mono);
  color: var(--ink-1);
  overflow-wrap: anywhere;
}

.sso-doc-card__kv {
  margin: 0;
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}

.sso-doc-card__kv-item {
  dt {
    color: var(--text-color-secondary);
    font-size: var(--fs-12);
  }

  dd {
    margin: 2px 0 0;
  }
}
</style>
