<template>
  <div
    class="wb2-collapse"
    :class="{ 'is-open': open }"
    :aria-hidden="!open"
    :inert="!open || undefined"
  >
    <div class="wb2-collapse__inner">
      <div class="wb2-collapse__content">
        <slot />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
defineOptions({ name: 'WorkbenchCollapse' })

defineProps<{
  open: boolean
}>()
</script>
