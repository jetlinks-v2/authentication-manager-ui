<template>
  <a-segmented
    :value="value"
    :aria-label="label"
    :options="options.map((item) => ({ value: item.value, payload: item }))"
    @update:value="emit('update:value', $event as Value)"
  >
    <template #label="{ payload }">
      <span class="ownership-segments__label">
        <span>{{ payload.label }}</span>
        <span
          v-if="payload.count !== undefined"
          class="ownership-segments__count"
          :class="{ 'is-zero': payload.count === 0 }"
        >
          {{ payload.count }}
        </span>
      </span>
    </template>
  </a-segmented>
</template>

<script setup lang="ts" generic="Value extends string">
defineOptions({ name: 'OwnershipSegments' })

defineProps<{
  value?: Value
  label: string
  options: { value: Value; label: string; count?: number }[]
}>()
const emit = defineEmits<{ 'update:value': [value: Value] }>()
</script>

<style lang="less" scoped>
.ownership-segments__label {
  display: inline-flex;
  align-items: center;
  gap: var(--space-1);
  white-space: nowrap;
}

.ownership-segments__count {
  font-size: var(--fs-12);
  font-weight: 400;
  color: var(--shell-ink-muted);
  font-variant-numeric: tabular-nums;
}

.ownership-segments__count.is-zero {
  color: var(--shell-btn-disabled-ink);
}
</style>
