<template>
  <section class="wb2-tpl-section">
    <div class="wb2-tpl-section__hd">
      <button type="button" class="wb2-tpl-section__title" @click="emit('open')">
        <span>{{ title }}</span>
        <span class="wb2-card__chev" aria-hidden="true">›</span>
        <span v-if="count" class="wb2-tpl-section__count">{{ count }}</span>
      </button>
      <div v-if="hasPrevious || hasNext" class="wb2-tpl-section__nav">
        <button
          v-for="direction in directions"
          :key="direction"
          type="button"
          class="wb2-tpl-nav-btn"
          :disabled="direction === -1 ? !hasPrevious : !hasNext"
          :aria-label="direction === -1 ? $t('projectWorkbench.templateStart.scrollPrev') : $t('projectWorkbench.templateStart.scrollNext')"
          @click="scroll(direction)"
        >
          <AIcon :type="direction === -1 ? 'LeftOutlined' : 'RightOutlined'" aria-hidden="true" />
        </button>
      </div>
    </div>
    <div ref="rail" class="wb2-tpl-rail" @scroll.passive="measure">
      <slot />
    </div>
  </section>
</template>

<script setup lang="ts">
import { onUpdated, ref } from 'vue'
import { useResizeObserver } from '@vueuse/core'
import { useI18n } from 'vue-i18n'
import { AIcon } from '@jetlinks-web/components'

defineProps<{ title: string; count: string }>()
const emit = defineEmits<{ open: [] }>()
const { t: $t } = useI18n()
const rail = ref<HTMLElement | null>(null)
const directions = [-1, 1] as const
const hasPrevious = ref(false)
const hasNext = ref(false)

const measure = () => {
  const el = rail.value
  if (!el) return
  hasPrevious.value = el.scrollLeft > 1
  hasNext.value = el.scrollWidth - el.clientWidth - el.scrollLeft > 1
}
useResizeObserver(rail, measure)
onUpdated(measure)
const scroll = (direction: number) => {
  const el = rail.value
  if (el) el.scrollBy({ left: direction * el.clientWidth * 0.85 })
}
</script>
