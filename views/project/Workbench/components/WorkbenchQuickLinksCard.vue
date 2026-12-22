<template>
  <WorkbenchCard :header="headerConfig" @hide="emit('hide')">
    <template #extra>
      <button
        v-if="activeLinks.length > 0 || availableLinks.length > 0"
        type="button"
        class="wb2-link-btn"
        @click="editing = !editing"
      >
        {{ editing ? $t('projectWorkbench.quickLinks.done') : $t('projectWorkbench.quickLinks.edit') }}
      </button>
    </template>

    <div class="wb2-ql">
      <template v-if="editing">
        <span
          v-for="item in activeLinks"
          :key="item.id"
          class="wb2-qi is-editing"
        >
          <AIcon :type="item.icon" class="wb2-qi__icon" aria-hidden="true" />
          <span>{{ $t(item.labelKey) }}</span>
          <button
            type="button"
            class="wb2-qi__del"
            :aria-label="$t('projectWorkbench.quickLinks.removeAria', { name: $t(item.labelKey) })"
            :title="$t('projectWorkbench.quickLinks.remove')"
            @click="emit('remove', item.id)"
          >
            ×
          </button>
        </span>
      </template>

      <template v-else>
        <button
          v-for="item in activeLinks"
          :key="item.id"
          type="button"
          class="wb2-qi"
          @click="emit('open', item)"
        >
          <AIcon :type="item.icon" class="wb2-qi__icon" aria-hidden="true" />
          <span>{{ $t(item.labelKey) }}</span>
        </button>
      </template>

      <span v-if="!activeLinks.length" class="wb2-nil">
        {{ $t('projectWorkbench.quickLinks.empty') }}
      </span>
    </div>

    <div v-if="!editing && recentItems && recentItems.length > 0" class="wb2-ql-recent">
      <div class="wb2-ql-label">{{ $t('projectWorkbench.quickLinks.recentSection') }}</div>
      <div class="wb2-ql">
        <button
          v-for="item in recentItems"
          :key="item.id"
          type="button"
          class="wb2-qi is-recent"
          :title="item.fullPath || item.title"
          @click="emit('open-recent', item)"
        >
          <AIcon :type="item.icon || 'FileOutlined'" class="wb2-qi__icon" aria-hidden="true" />
          <span class="wb2-qi__text">{{ item.title }}</span>
        </button>
      </div>
    </div>

    <WorkbenchCollapse :open="editing && availableLinks.length > 0">
      <div class="wb2-ql-add-wrap">
        <div class="wb2-ql-label">{{ $t('projectWorkbench.quickLinks.addSection') }}</div>
        <div class="wb2-ql">
          <button
            v-for="item in availableLinks"
            :key="item.id"
            type="button"
            class="wb2-qi is-add"
            @click="emit('add', item.id)"
          >
            <AIcon type="PlusOutlined" class="wb2-qi__icon" aria-hidden="true" />
            <span>{{ $t(item.labelKey) }}</span>
          </button>
        </div>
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
import type { WorkbenchQuickLinkDefinition, WorkbenchRecentVisitItem } from '../types'

defineOptions({ name: 'WorkbenchQuickLinksCard' })

defineProps<{
  activeLinks: readonly WorkbenchQuickLinkDefinition[]
  availableLinks: readonly WorkbenchQuickLinkDefinition[]
  recentItems?: readonly WorkbenchRecentVisitItem[]
}>()

const emit = defineEmits<{
  open: [item: WorkbenchQuickLinkDefinition]
  'open-recent': [item: WorkbenchRecentVisitItem]
  add: [id: string]
  remove: [id: string]
  hide: []
}>()

const { t: $t } = useI18n()
const editing = ref(false)

const headerConfig = computed<WorkbenchCardHeaderConfig>(() => ({
  icon: 'LinkOutlined',
  title: $t('projectWorkbench.quickLinks.title'),
  hideable: !editing.value,
  hideLabel: $t('projectWorkbench.common.hideBlock', { name: $t('projectWorkbench.blocks.quickLinks') }),
}))
</script>
