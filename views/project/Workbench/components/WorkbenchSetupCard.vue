<template>
  <WorkbenchCard :header="headerConfig" @hide="emit('hide')">
    <template #extra>
      <span class="wb2-subtle-meta">{{ completedCount }} / {{ steps.length }}</span>
    </template>

    <div class="wb2-progress">
      <span class="wb2-progress__bar">
        <i :style="{ width: `${progressPercent}%` }" />
      </span>
    </div>

    <WorkbenchCollapse :open="allDone && !expandedWhenDone">
      <div class="wb2-setup__done">
        <WorkbenchStateView
          :config="{
            mode: 'ok',
            title: $t('projectWorkbench.setup.allDoneTitle'),
            description: $t('projectWorkbench.setup.allDoneDesc'),
          }"
        />
        <button
          type="button"
          class="wb2-btn wb2-btn--sm wb2-btn--ghost wb2-setup__toggle"
          @click="expandedWhenDone = true"
        >
          {{ $t('projectWorkbench.setup.viewSteps') }}
        </button>
      </div>
    </WorkbenchCollapse>

    <WorkbenchCollapse :open="!allDone || expandedWhenDone">
      <div class="wb2-setup__list">
        <div
          v-for="(step, index) in steps"
          :key="step.key"
          class="wb2-step"
          :class="{
            'is-done': step.status === 'complete',
            'is-loading': step.status === 'loading',
            'is-unknown': step.status === 'unknown',
            'is-open': activeStepKey === step.key,
          }"
        >
          <button
            type="button"
            class="wb2-step__hd"
            :aria-expanded="activeStepKey === step.key"
            @click="toggleStep(step.key)"
          >
            <span class="wb2-step__no">
              <AIcon v-if="step.status === 'complete'" type="CheckOutlined" />
              <AIcon v-else-if="step.status === 'loading'" type="LoadingOutlined" />
              <AIcon v-else-if="step.status === 'unknown'" type="QuestionOutlined" />
              <template v-else>{{ index + 1 }}</template>
            </span>
            <span class="wb2-step__meta">
              <span class="wb2-step__title">{{ $t(step.titleKey) }}</span>
              <span v-if="step.noticeKey" class="wb2-step__notice">{{ $t(step.noticeKey) }}</span>
            </span>
            <span v-if="step.status === 'unknown'" class="wb2-step__badge">
              {{ $t('projectWorkbench.setup.statusUnknown') }}
            </span>
            <AIcon class="wb2-step__chevron" type="RightOutlined" aria-hidden="true" />
          </button>

          <WorkbenchCollapse :open="activeStepKey === step.key">
            <div class="wb2-step__bd">
              <p class="wb2-step__desc">{{ $t(step.descKey) }}</p>
              <p v-if="step.status === 'unknown'" class="wb2-step__hint">
                {{ $t('projectWorkbench.setup.unknownHint') }}
              </p>
              <WorkbenchSpaceTreeIllustration v-if="step.showSpaceTree" />

              <div class="wb2-step__ops">
                <button
                  v-for="(action, actionIndex) in step.actions"
                  :key="action.labelKey"
                  type="button"
                  class="wb2-btn wb2-btn--sm"
                  :class="actionIndex === 0 && step.status === 'incomplete' ? 'wb2-btn--primary' : 'wb2-btn--white'"
                  @click="emit('action', action)"
                >
                  {{ $t(action.labelKey) }}
                </button>

                <button
                  v-if="step.canToggleManual"
                  type="button"
                  class="wb2-btn wb2-btn--sm wb2-btn--ok"
                  @click="handleToggleComplete(step)"
                >
                  <AIcon :type="step.done ? 'UndoOutlined' : 'CheckOutlined'" aria-hidden="true" />
                  <span>
                    {{ step.done ? $t('projectWorkbench.setup.markUndone') : $t('projectWorkbench.setup.markDone') }}
                  </span>
                </button>
              </div>
            </div>
          </WorkbenchCollapse>
        </div>

        <button
          v-if="allDone"
          type="button"
          class="wb2-btn wb2-btn--sm wb2-btn--ghost wb2-setup__toggle"
          @click="expandedWhenDone = false"
        >
          {{ $t('projectWorkbench.setup.collapseSteps') }}
        </button>
      </div>
    </WorkbenchCollapse>
  </WorkbenchCard>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { AIcon } from '@jetlinks-web/components'
import WorkbenchCard, { type WorkbenchCardHeaderConfig } from './WorkbenchCard.vue'
import WorkbenchCollapse from './WorkbenchCollapse.vue'
import WorkbenchSpaceTreeIllustration from './WorkbenchSpaceTreeIllustration.vue'
import WorkbenchStateView from './WorkbenchStateView.vue'
import type {
  WorkbenchSetupStepAction,
  WorkbenchSetupStepKey,
  WorkbenchSetupStepView,
} from '../types'

defineOptions({ name: 'WorkbenchSetupCard' })

const props = defineProps<{
  steps: readonly WorkbenchSetupStepView[]
}>()

const emit = defineEmits<{
  action: [action: WorkbenchSetupStepAction]
  'toggle-complete': [key: WorkbenchSetupStepKey, nextDone: boolean, title: string]
  hide: []
}>()

const { t: $t } = useI18n()
const manualOpenKey = ref<WorkbenchSetupStepKey | '' | null>(null)
const expandedWhenDone = ref(false)

const completedCount = computed(() => props.steps.filter(step => step.status === 'complete').length)
const allDone = computed(() => props.steps.length > 0 && completedCount.value === props.steps.length)
const progressPercent = computed(() => (
  props.steps.length ? Math.round((completedCount.value / props.steps.length) * 100) : 0
))

const activeStepKey = computed<WorkbenchSetupStepKey | ''>(() => {
  if (manualOpenKey.value !== null) return manualOpenKey.value
  return props.steps.find(step => step.status === 'incomplete')?.key || ''
})

const headerConfig = computed<WorkbenchCardHeaderConfig>(() => ({
  icon: 'FlagOutlined',
  title: $t('projectWorkbench.setup.title'),
  hideable: true,
  hideLabel: $t('projectWorkbench.common.hideBlock', { name: $t('projectWorkbench.blocks.setup') }),
  anchorId: 'wb-setup',
}))

const toggleStep = (key: WorkbenchSetupStepKey) => {
  manualOpenKey.value = activeStepKey.value === key ? '' : key
}

const handleToggleComplete = (step: WorkbenchSetupStepView) => {
  if (!step.canToggleManual) return
  const nextDone = !step.done
  if (nextDone) {
    const nextPending = props.steps.find(item => item.key !== step.key && item.status === 'incomplete')
    manualOpenKey.value = nextPending ? nextPending.key : ''
  } else {
    manualOpenKey.value = step.key
  }
  emit('toggle-complete', step.key, nextDone, $t(step.titleKey))
}
</script>
