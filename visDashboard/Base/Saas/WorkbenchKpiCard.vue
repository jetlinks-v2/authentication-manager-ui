<template>
  <div class="workbench-kpi-card" :class="`workbench-kpi-card--${mode}`">
    <div v-if="loading && !items.length" class="workbench-kpi-card__state">
      <a-spin size="small" />
    </div>
    <div v-else-if="failed && !items.length" class="workbench-kpi-card__state">
      <span class="workbench-kpi-card__muted">{{ t('packages.ProjectHome.loadError') }}</span>
      <a-button type="link" size="small" @click="retry">{{ t('packages.ProjectHome.alarmRetry') }}</a-button>
    </div>
    <div v-else-if="!items.length" class="workbench-kpi-card__state">
      <span class="workbench-kpi-card__muted">{{ t('packages.ProjectHome.empty') }}</span>
    </div>
    <div
      v-else
      class="workbench-kpi-card__grid"
      :class="{ 'is-two-col': mode === 'compact' || columns === 2 }"
    >
      <button
        v-for="item in items"
        :key="item.id"
        type="button"
        class="workbench-kpi-card__tile"
        :disabled="!canOpen(item.target)"
        :title="item.subtitle ? `${item.title}：${item.subtitle}` : item.title"
        @click="open(item.target)"
      >
        <span class="workbench-kpi-card__label">
          <HomeIcon :name="item.icon" neutral />
          <span class="workbench-kpi-card__name">{{ item.title }}</span>
        </span>
        <div class="workbench-kpi-card__value" :class="{ 'is-zero': item.isZero }">
          <span>{{ item.valueText }}</span>
          <small v-if="item.unit">{{ item.unit }}</small>
        </div>
        <div v-if="mode === 'strip' && item.subtitle" class="workbench-kpi-card__sub">
          {{ item.subtitle }}
        </div>
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import HomeIcon from '../shared/HomeIcon.vue'
import { useHomeRuntime } from '../shared/useHomeRuntime'
import { useHomeNavigation } from '../shared/useHomeNavigation'
import { formatOverviewNumber } from './components/presentation'
import type { HomeRow, HomeTarget } from '../shared/types'

defineOptions({ name: 'WorkbenchKpiCard' })

const props = withDefaults(defineProps<{
  mode?: 'strip' | 'compact'
  columns?: number
  maxItems?: number
}>(), {
  mode: 'strip',
  columns: 4,
  maxItems: 4,
})

const { t, locale } = useI18n()
const isEdit = ref(false)
const refreshTime = ref(60)
const resources = useHomeRuntime('SaasResources', isEdit, refreshTime)
const today = useHomeRuntime('SaasToday', isEdit, refreshTime)
const { canOpen, open } = useHomeNavigation(ref(true), isEdit)

interface KpiItem {
  id: string
  icon: string
  title: string
  valueText: string
  unit: string
  subtitle: string
  isZero: boolean
  target?: HomeTarget
}

const toKpiItem = (row: HomeRow): KpiItem => {
  const title = row.label || (row.labelKey ? t(`packages.ProjectHome.${row.labelKey}`) : row.id)
  const unit = row.unitKey ? t(`packages.ProjectHome.${row.unitKey}`) : (row.unit || '')
  const raw = row.failed ? '--' : formatOverviewNumber(row.value, locale.value)
  const isZero = !row.failed && (row.value === 0 || row.value === '0')
  const subtitle = !row.failed && row.statuses?.length
    ? row.statuses
      .slice(0, 2)
      .map(st => `${t(`packages.ProjectHome.${st.labelKey}`)} ${formatOverviewNumber(st.value, locale.value)}`)
      .join(' · ')
    : ''
  return {
    id: row.id,
    icon: row.icon || row.id,
    title,
    valueText: raw,
    unit,
    subtitle,
    isZero,
    target: row.target,
  }
}

const items = computed<KpiItem[]>(() => {
  const combined = [...resources.rows.value, ...today.rows.value]
  const seen = new Set<string>()
  const unique: KpiItem[] = []
  for (const row of combined) {
    if (seen.has(row.id)) continue
    seen.add(row.id)
    unique.push(toKpiItem(row))
    if (unique.length >= props.maxItems) break
  }
  return unique
})

const loading = computed(() => resources.loading.value || today.loading.value)
const failed = computed(() => (
  (resources.error.value || !resources.available.value)
  && (today.error.value || !today.available.value)
  && (resources.error.value || today.error.value)
))

const retry = () => {
  resources.retry()
  today.retry()
}
</script>

<style scoped lang="less" src="./WorkbenchKpiCard.less"></style>
