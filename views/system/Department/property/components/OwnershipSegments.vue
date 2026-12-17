<template>
  <a-radio-group :value="value" :aria-label="label" class="ownership-segments" @update:value="emit('update:value', $event)">
    <a-radio-button v-for="option in options" :key="option.value" :value="option.value">
      {{ option.label }}<span v-if="option.count !== undefined" class="ownership-segments__count">{{ option.count }}</span>
    </a-radio-button>
  </a-radio-group>
</template>

<script setup lang="ts" generic="Value extends string">
defineProps<{ value?: Value; label: string; options: { value: Value; label: string; count?: number }[] }>()
const emit = defineEmits<{ 'update:value': [value: Value] }>()
</script>

<style scoped>
.ownership-segments { display: inline-flex; flex-wrap: wrap; padding: 3px; border-radius: 1.25rem; background: var(--ant-fill-color-quaternary, #f0f1f3); }
.ownership-segments :deep(.ant-radio-button-wrapper) { border: 0; padding-inline: .625rem; border-radius: 1rem; background: transparent; }
.ownership-segments :deep(.ant-radio-button-wrapper::before) { display: none; }
.ownership-segments :deep(.ant-radio-button-wrapper-checked) {
  background: var(--ant-component-background, #fff);
  color: var(--ant-text-color, #17212b);
  box-shadow: 0 1px 3px rgb(0 0 0 / 12%);
  font-weight: 600;
}
.ownership-segments__count { margin-inline-start: .25rem; color: var(--ant-text-color-secondary); font-weight: 400; font-variant-numeric: tabular-nums; }
</style>
