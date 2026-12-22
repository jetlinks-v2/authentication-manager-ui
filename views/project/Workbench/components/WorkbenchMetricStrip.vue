<template>
  <div class="wb2-m3">
    <div v-for="item in items" :key="item.key" class="wb2-m3__cell">
      <b :class="{ 'is-bad': item.tone === 'bad' }">{{ formatValue(item.value) }}</b>
      <span>{{ item.label }}</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { WorkbenchMetricItem } from '../types'

defineOptions({ name: 'WorkbenchMetricStrip' })

defineProps<{
  items: readonly WorkbenchMetricItem[]
}>()

const formatValue = (value: number | string): string => (
  typeof value === 'number' ? Math.round(value).toLocaleString('en-US') : value
)
</script>
