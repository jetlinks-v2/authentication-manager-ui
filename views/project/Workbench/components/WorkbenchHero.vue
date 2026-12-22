<template>
  <header class="wb2-hero">
    <div class="wb2-hero__date">{{ dateLine }}</div>
    <h1 class="wb2-hero__title">
      <span class="wb2-hero__ic" aria-hidden="true">
        <AIcon type="ThunderboltOutlined" />
      </span>
      <span>{{ greetingText }}</span>
    </h1>
    <div v-if="chips.length" class="wb2-chips">
      <button
        v-for="chip in chips"
        :key="chip.key"
        type="button"
        class="wb2-chip"
        @click="emit('chip-click', chip)"
      >
        <i :style="{ background: chip.color }" aria-hidden="true" />
        <span>{{ chip.label }}</span>
      </button>
    </div>
  </header>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useNow } from '@vueuse/core'
import { useI18n } from 'vue-i18n'
import { AIcon } from '@jetlinks-web/components'
import type { WorkbenchStatusChip } from '../types'

defineOptions({ name: 'WorkbenchHero' })

const props = defineProps<{
  userName: string
  chips: readonly WorkbenchStatusChip[]
}>()

const emit = defineEmits<{
  'chip-click': [chip: WorkbenchStatusChip]
}>()

const { t: $t, locale } = useI18n()
const now = useNow({ interval: 60_000 })

const dateLine = computed(() => {
  const dt = now.value
  const currentLocale = String(locale.value || 'zh').toLowerCase()
  if (currentLocale.startsWith('en')) {
    return new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
      weekday: 'long',
    }).format(dt)
  }
  if (currentLocale.startsWith('ja')) {
    const weekday = ['日', '月', '火', '水', '木', '金', '土'][dt.getDay()]
    return `${dt.getMonth() + 1} 月 ${dt.getDate()} 日 · ${weekday}曜日`
  }
  const weekday = ['日', '一', '二', '三', '四', '五', '六'][dt.getDay()]
  return `${dt.getMonth() + 1} 月 ${dt.getDate()} 日 · 星期${weekday}`
})

const greetingText = computed(() => {
  const hour = now.value.getHours()
  const periodKey = hour >= 5 && hour < 9
    ? 'projectWorkbench.greeting.earlyMorning'
    : hour >= 9 && hour < 12
      ? 'projectWorkbench.greeting.morning'
      : hour >= 12 && hour < 14
        ? 'projectWorkbench.greeting.noon'
        : hour >= 14 && hour < 18
          ? 'projectWorkbench.greeting.afternoon'
          : 'projectWorkbench.greeting.evening'

  return props.userName
    ? $t('projectWorkbench.greeting.withName', {
      period: $t(periodKey),
      name: props.userName,
    })
    : $t(periodKey)
})
</script>
