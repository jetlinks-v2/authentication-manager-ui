<template>
  <button
    v-if="row.clickable !== false"
    type="button"
    class="wb2-row is-clickable"
    @click="emit('click')"
  >
    <span class="wb2-row__icon" :class="toneClass" aria-hidden="true">
      <AIcon :type="row.icon" />
    </span>
    <span class="wb2-row__text">
      <b :title="row.title">{{ row.title }}</b>
      <span v-if="row.subtitle" :title="row.subtitle">{{ row.subtitle }}</span>
    </span>
    <span v-if="row.meta" class="wb2-row__meta">{{ row.meta }}</span>
    <span class="wb2-row__chev" aria-hidden="true">›</span>
  </button>

  <div v-else class="wb2-row">
    <span class="wb2-row__icon" :class="toneClass" aria-hidden="true">
      <AIcon :type="row.icon" />
    </span>
    <span class="wb2-row__text">
      <b :title="row.title">{{ row.title }}</b>
      <span v-if="row.subtitle" :title="row.subtitle">{{ row.subtitle }}</span>
    </span>
    <span v-if="row.meta" class="wb2-row__meta">{{ row.meta }}</span>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { AIcon } from '@jetlinks-web/components'
import type { WorkbenchTone } from '../types'

export interface WorkbenchListRowModel {
  icon: string
  tone?: WorkbenchTone
  title: string
  subtitle?: string
  meta?: string
  clickable?: boolean
}

defineOptions({ name: 'WorkbenchListRow' })

const props = defineProps<{
  row: WorkbenchListRowModel
}>()

const emit = defineEmits<{
  click: []
}>()

const toneClass = computed(() => (
  props.row.tone && props.row.tone !== 'default' ? `is-${props.row.tone}` : ''
))
</script>
