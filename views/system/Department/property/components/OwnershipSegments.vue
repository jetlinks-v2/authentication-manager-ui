<template>
  <a-segmented :value="value" :aria-label="label" :options="options.map(item => ({ value: item.value, payload: item }))"
    @update:value="emit('update:value', $event as Value)">
    <template #label="{ payload }">
      {{ payload.label }}<span v-if="payload.count !== undefined" class="ownership-segments__count">{{ payload.count }}</span>
    </template>
  </a-segmented>
</template>

<script setup lang="ts" generic="Value extends string">
defineProps<{ value?: Value; label: string; options: { value: Value; label: string; count?: number }[] }>()
const emit = defineEmits<{ 'update:value': [value: Value] }>()
</script>

<style lang="less" scoped>
.ownership-segments__count { margin-inline-start: .25rem; color: var(--text-color-secondary); font-weight: 400; font-variant-numeric: tabular-nums; }
</style>
