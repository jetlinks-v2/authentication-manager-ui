<template>
  <section :id="header.anchorId" class="wb2-card">
    <header class="wb2-card__hd">
      <span class="wb2-card__icon" aria-hidden="true">
        <AIcon :type="header.icon" />
      </span>

      <button
        v-if="header.clickable"
        type="button"
        class="wb2-card__title-link"
        @click="emit('title-click')"
      >
        <span>{{ header.title }}</span>
        <span class="wb2-card__chev" aria-hidden="true">›</span>
      </button>
      <span v-else class="wb2-card__title">{{ header.title }}</span>

      <span v-if="countText" class="wb2-card__count">
        {{ countText }}
      </span>

      <div class="wb2-card__right">
        <slot name="extra" />
        <a-tooltip v-if="header.hideable" :title="header.hideLabel">
          <button
            type="button"
            class="wb2-icon-btn"
            :aria-label="header.hideLabel"
            @click="emit('hide')"
          >
            <AIcon type="EyeInvisibleOutlined" />
          </button>
        </a-tooltip>
      </div>
    </header>

    <div class="wb2-card__body">
      <slot />
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { AIcon } from '@jetlinks-web/components'

export interface WorkbenchCardHeaderConfig {
  icon: string
  title: string
  count?: number | string
  clickable?: boolean
  hideable?: boolean
  hideLabel?: string
  anchorId?: string
}

defineOptions({ name: 'WorkbenchCard' })

const props = defineProps<{
  header: WorkbenchCardHeaderConfig
}>()

const emit = defineEmits<{
  'title-click': []
  hide: []
}>()

const countText = computed(() => {
  const value = props.header.count
  if (typeof value === 'string') return value.trim()
  if (typeof value === 'number' && value > 0) return Math.round(value).toLocaleString('en-US')
  return ''
})
</script>
