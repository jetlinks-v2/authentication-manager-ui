<template>
  <WorkbenchCard :header="headerConfig" @title-click="emit('open-list')">
    <template #extra>
      <button v-if="canConfig && !isUnconfigured" type="button" class="wb2-link-btn" @click="emit('open-config')">
        {{ $t('projectWorkbench.alarm.configAction') }}
      </button>
    </template>

    <WorkbenchStateView
      v-if="section.loading"
      :config="{ mode: 'loading', skeletonRows: 4 }"
    />

    <WorkbenchStateView
      v-else-if="section.error"
      :config="{
        mode: 'error',
        title: $t('projectWorkbench.common.loadFailedTitle'),
        description: section.error,
        actionLabel: $t('projectWorkbench.common.retry'),
      }"
      @retry="emit('retry')"
    />

    <WorkbenchStateView
      v-else-if="isUnconfigured"
      :config="{
        mode: 'empty',
        icon: 'AlertOutlined',
        title: $t('projectWorkbench.alarm.freshEmptyTitle'),
        description: canConfig ? $t('projectWorkbench.alarm.freshEmptyDesc') : '',
      }"
    >
      <template v-if="canConfig" #actions>
        <button type="button" class="wb2-btn wb2-btn--sm" @click="emit('open-config')">
          {{ $t('projectWorkbench.alarm.configAction') }}
        </button>
      </template>
    </WorkbenchStateView>

    <template v-else>
      <WorkbenchMetricStrip v-if="section.data.pending || section.data.totalAll" :items="metrics" />
      <WorkbenchStateView
        v-if="!section.data.pending && configStatus === 'loading'"
        :config="{ mode: 'loading', skeletonRows: 2 }"
      />
      <WorkbenchStateView
        v-else-if="!section.data.pending && configStatus === 'unknown'"
        :config="{ mode: 'error', title: $t('projectWorkbench.alarm.configUnknown'), actionLabel: $t('projectWorkbench.common.retry') }"
        @retry="emit('retry')"
      />
      <WorkbenchStateView
        v-else-if="!section.data.pending"
        :config="{
          mode: 'ok',
          title: $t('projectWorkbench.alarm.allClearTitle'),
          description: section.data.handled30d !== null
            ? $t('projectWorkbench.alarm.allClearDesc', { count: section.data.handled30d })
            : '',
        }"
      />

      <div v-else class="wb2-list">
        <WorkbenchListRow
          v-for="item in section.data.items"
          :key="item.id"
          :row="toRowModel(item)"
          @click="emit('open-item', item)"
        />
      </div>
    </template>
  </WorkbenchCard>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import WorkbenchCard, { type WorkbenchCardHeaderConfig } from './WorkbenchCard.vue'
import WorkbenchListRow, { type WorkbenchListRowModel } from './WorkbenchListRow.vue'
import WorkbenchMetricStrip from './WorkbenchMetricStrip.vue'
import WorkbenchStateView from './WorkbenchStateView.vue'
import { formatRelativeTime } from '../services/workbenchHelpers'
import type {
  WorkbenchAlarmItem,
  WorkbenchAlarmSummary,
  WorkbenchAsyncSection,
  WorkbenchGuideStatus,
  WorkbenchMetricItem,
} from '../types'

defineOptions({ name: 'WorkbenchAlarmCard' })

const props = defineProps<{
  section: WorkbenchAsyncSection<WorkbenchAlarmSummary>
  configStatus: WorkbenchGuideStatus
  canConfig?: boolean
}>()

const emit = defineEmits<{
  'open-list': []
  'open-config': []
  'open-item': [item: WorkbenchAlarmItem]
  retry: []
}>()

const { t: $t } = useI18n()

const headerConfig = computed<WorkbenchCardHeaderConfig>(() => ({
  icon: 'AlertOutlined',
  title: $t('projectWorkbench.alarm.title'),
  clickable: true,
}))

const isUnconfigured = computed(() => !props.section.data.pending && props.configStatus === 'incomplete')

const metrics = computed<WorkbenchMetricItem[]>(() => {
  const highestCount = props.section.data.highestLevelCount
  const recent30d = props.section.data.recent30d
  return [
    { key: 'pending', label: $t('projectWorkbench.alarm.pending'), value: props.section.data.pending },
    {
      key: 'highest',
      label: props.section.data.highestLevelLabel || $t('projectWorkbench.alarm.highestLevelFallback'),
      value: highestCount === null ? '—' : highestCount,
      tone: highestCount !== null && highestCount > 0 ? 'bad' : 'default',
    },
    {
      key: 'recent30d',
      label: $t('projectWorkbench.alarm.recent30d'),
      value: recent30d === null ? '—' : recent30d,
    },
  ]
})

const timeLabels = computed(() => ({
  justNow: $t('projectWorkbench.time.justNow'),
  minutesAgo: (n: number) => $t('projectWorkbench.time.minutesAgo', { n }),
  hoursAgo: (n: number) => $t('projectWorkbench.time.hoursAgo', { n }),
  daysAgo: (n: number) => $t('projectWorkbench.time.daysAgo', { n }),
  never: '',
}))

const toRowModel = (item: WorkbenchAlarmItem): WorkbenchListRowModel => ({
  icon: 'AlertOutlined',
  tone: item.isSevere ? 'bad' : 'warn',
  title: item.name,
  subtitle: [item.levelLabel, item.targetName].filter(Boolean).join(' · '),
  meta: formatRelativeTime(item.alarmTime, Date.now(), timeLabels.value),
})
</script>
