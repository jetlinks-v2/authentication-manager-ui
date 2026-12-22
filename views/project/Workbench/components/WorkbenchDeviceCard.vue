<template>
  <WorkbenchCard class="wb2-device-card" :header="headerConfig" @title-click="emit('open-list', 'all')">
    <template #extra>
      <button v-if="canAdd && section.data.total > 0" type="button" class="wb2-btn wb2-btn--sm wb2-btn--ghost" @click="emit('add-device')">
        <AIcon type="PlusOutlined" aria-hidden="true" />
        <span>{{ $t('projectWorkbench.device.addAction') }}</span>
      </button>
    </template>

    <WorkbenchStateView
      v-if="section.loading && section.data.total <= 0"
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
      v-else-if="section.data.total <= 0"
      :config="{
        mode: 'empty',
        icon: 'HddOutlined',
        title: $t('projectWorkbench.device.emptyTitle'),
        description: canAdd ? $t('projectWorkbench.device.emptyDesc') : '',
      }"
    >
      <template v-if="canAdd" #actions>
        <button type="button" class="wb2-btn wb2-btn--sm" @click="emit('add-device')">
          {{ $t('projectWorkbench.device.addAction') }}
        </button>
      </template>
    </WorkbenchStateView>

    <template v-else>
      <div class="wb2-device-toolbar">
        <div class="wb2-tabs" role="tablist" :aria-label="$t('projectWorkbench.device.filterAria')">
          <button
            v-for="tab in tabs"
            :key="tab.key"
            type="button"
            role="tab"
            :aria-selected="filter === tab.key"
            @click="emit('change-filter', tab.key)"
          >
            <span>{{ tab.label }}</span>
            <em>{{ formatCount(tab.count) }}</em>
          </button>
        </div>
        <div v-if="healthNotes.length" class="wb2-health-notes">
          <a-popover
            v-for="note in healthNotes"
            :key="note.key"
            :trigger="['click', 'hover']"
            :content="note.hint"
          >
            <button type="button" class="wb2-health-note" :aria-label="note.label + ' ' + note.hint">
              {{ note.label }} <AIcon type="InfoCircleOutlined" aria-hidden="true" />
            </button>
          </a-popover>
        </div>
      </div>

      <WorkbenchStateView
        v-if="section.loading"
        :config="{ mode: 'loading', skeletonRows: 4 }"
      />

      <WorkbenchStateView
        v-else-if="!section.data.items.length"
        :config="{
          mode: filter === 'offline' ? 'ok' : 'empty',
          title: emptyFilterTitle,
        }"
      />

      <template v-else>
        <div class="wb2-table-wrap">
          <table class="wb2-table">
            <thead>
              <tr>
                <th>{{ $t('projectWorkbench.device.columns.name') }}</th>
                <th>{{ $t('projectWorkbench.device.columns.product') }}</th>
                <th v-if="showSpace">{{ $t('projectWorkbench.device.columns.space') }}</th>
                <th>{{ $t('projectWorkbench.device.columns.status') }}</th>
                <th>{{ $t('projectWorkbench.device.columns.lastReport') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="device in section.data.items" :key="device.id">
                <td>
                  <button
                    type="button"
                    class="wb2-table__link"
                    :title="device.name"
                    @click="emit('open-detail', device)"
                  >
                    {{ device.name }}
                  </button>
                </td>
                <td :title="device.productName">{{ device.productName }}</td>
                <td v-if="showSpace" class="is-muted wb2-table__space" :title="device.spaceName">{{ device.spaceName }}</td>
                <td>
                  <span class="wb2-cap" :class="statusTone(device.state)">
                    {{ device.stateLabel }}
                  </span>
                </td>
                <td class="is-muted">
                  <span class="wb2-compact-label">{{ $t('projectWorkbench.device.columns.lastReport') }} </span>
                  {{ formatReportTime(device.lastReportTime) }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <button
          v-if="section.data.filteredTotal > 5"
          type="button"
          class="wb2-more-link"
          @click="emit('open-list', filter)"
        >
          {{ $t('projectWorkbench.device.viewAll', { count: formatCount(section.data.filteredTotal) }) }} ›
        </button>
      </template>
    </template>
  </WorkbenchCard>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { AIcon } from '@jetlinks-web/components'
import WorkbenchCard, { type WorkbenchCardHeaderConfig } from './WorkbenchCard.vue'
import WorkbenchStateView from './WorkbenchStateView.vue'
import { formatRelativeTime } from '../services/workbenchHelpers'
import type {
  WorkbenchAsyncSection,
  WorkbenchDeviceFilter,
  WorkbenchDeviceHealthSummary,
  WorkbenchDeviceItem,
  WorkbenchDeviceSummary,
} from '../types'

defineOptions({ name: 'WorkbenchDeviceCard' })

const props = defineProps<{
  section: WorkbenchAsyncSection<WorkbenchDeviceSummary>
  filter: WorkbenchDeviceFilter
  canAdd?: boolean
  showSpace: boolean
  health?: WorkbenchDeviceHealthSummary | null
}>()

const emit = defineEmits<{
  'open-list': [filter: WorkbenchDeviceFilter]
  'add-device': []
  'open-detail': [device: WorkbenchDeviceItem]
  'change-filter': [filter: WorkbenchDeviceFilter]
  retry: []
}>()

const { t: $t } = useI18n()

const headerConfig = computed<WorkbenchCardHeaderConfig>(() => ({
  icon: 'HddOutlined',
  title: $t('projectWorkbench.device.title'),
  count: props.section.data.total,
  clickable: true,
}))

const tabs = computed(() => [
  { key: 'all' as const, label: $t('projectWorkbench.device.tabs.all'), count: props.section.data.total },
  { key: 'online' as const, label: $t('projectWorkbench.device.tabs.online'), count: props.section.data.online },
  { key: 'offline' as const, label: $t('projectWorkbench.device.tabs.offline'), count: props.section.data.offline },
  { key: 'notActive' as const, label: $t('projectWorkbench.device.tabs.notActive'), count: props.section.data.notActive },
])

const healthNotes = computed(() => {
  const summary = props.health
  if (!summary || !summary.total) return []
  return (['watch', 'noData'] as const).filter(key => summary[key] > 0).map(key => ({
    key,
    label: $t(`projectWorkbench.device.health.${key}`, { count: summary[key] }),
    hint: $t(`projectWorkbench.device.health.${key}Hint`),
  }))
})

const emptyFilterTitle = computed(() => {
  if (props.filter === 'online') return $t('projectWorkbench.device.emptyOnline')
  if (props.filter === 'offline') return $t('projectWorkbench.device.emptyOffline')
  if (props.filter === 'notActive') return $t('projectWorkbench.device.emptyNotActive')
  return $t('projectWorkbench.device.emptyTitle')
})

const timeLabels = computed(() => ({
  justNow: $t('projectWorkbench.time.justNow'),
  minutesAgo: (n: number) => $t('projectWorkbench.time.minutesAgo', { n }),
  hoursAgo: (n: number) => $t('projectWorkbench.time.hoursAgo', { n }),
  daysAgo: (n: number) => $t('projectWorkbench.time.daysAgo', { n }),
  never: $t('projectWorkbench.device.neverReported'),
}))

const formatCount = (value: number): string => Math.round(value).toLocaleString('en-US')

const formatReportTime = (ts?: number): string => (
  formatRelativeTime(ts, Date.now(), timeLabels.value)
)

const statusTone = (state: WorkbenchDeviceItem['state']): string => (
  state === 'online' ? 'is-ok' : state === 'offline' ? 'is-bad' : 'is-off'
)
</script>
