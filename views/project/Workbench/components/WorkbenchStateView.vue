<template>
  <div v-if="mode === 'loading'" class="wb2-state wb2-state--loading">
    <a-skeleton active :paragraph="{ rows: skeletonRows }" :title="false" />
  </div>

  <div v-else-if="mode === 'error'" class="wb2-state wb2-state--empty" role="alert">
    <span class="wb2-state__badge wb2-state__badge--warn" aria-hidden="true">
      <AIcon type="ExclamationCircleOutlined" />
    </span>
    <b class="wb2-state__title">{{ title }}</b>
    <span v-if="description" class="wb2-state__desc">{{ description }}</span>
    <div class="wb2-state__ops">
      <button type="button" class="wb2-btn wb2-btn--sm" @click="emit('retry')">
        <AIcon type="ReloadOutlined" aria-hidden="true" />
        <span>{{ actionLabel }}</span>
      </button>
    </div>
  </div>

  <div v-else-if="mode === 'ok'" class="wb2-state wb2-state--ok">
    <span class="wb2-state__ok-icon" aria-hidden="true">
      <AIcon type="CheckOutlined" />
    </span>
    <span class="wb2-state__ok-text">
      <b>{{ title }}</b>
      <small v-if="description">{{ description }}</small>
    </span>
  </div>

  <div v-else class="wb2-state wb2-state--empty">
    <span v-if="icon" class="wb2-state__badge" aria-hidden="true">
      <AIcon :type="icon" />
    </span>
    <b class="wb2-state__title">{{ title }}</b>
    <span v-if="description" class="wb2-state__desc">{{ description }}</span>
    <div v-if="$slots.actions" class="wb2-state__ops">
      <slot name="actions" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { AIcon } from '@jetlinks-web/components'

export interface WorkbenchStateConfig {
  mode: 'loading' | 'error' | 'empty' | 'ok'
  icon?: string
  title?: string
  description?: string
  actionLabel?: string
  skeletonRows?: number
}

defineOptions({ name: 'WorkbenchStateView' })

const props = defineProps<{
  config: WorkbenchStateConfig
}>()

const emit = defineEmits<{
  retry: []
}>()

const mode = computed(() => props.config.mode)
const icon = computed(() => props.config.icon)
const title = computed(() => props.config.title || '')
const description = computed(() => props.config.description || '')
const actionLabel = computed(() => props.config.actionLabel || '')
const skeletonRows = computed(() => props.config.skeletonRows ?? 3)
</script>
