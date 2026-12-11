<template>
  <div class="workbench-overview-widget">
    <component :is="resolvedComponent" :info="widgetInfo" :is-edit="false" />
  </div>
</template>

<script setup lang="ts">
import { computed, defineAsyncComponent, type Component } from 'vue'
import { createDefaults } from '../shared/config'
import type { HomeFeature, HomeInfo } from '../shared/types'

defineOptions({ name: 'WorkbenchOverviewWidgetHost' })

type WidgetKey = 'SaasResources' | 'SaasToday' | 'SaasRecent' | 'SaasQuotas' | 'Announcements'

const props = defineProps<{
  widget: WidgetKey
}>()

const widgetComponents: Record<WidgetKey, Component> = {
  SaasResources: defineAsyncComponent(() => import('./SaasResources.vue')),
  SaasToday: defineAsyncComponent(() => import('./SaasToday.vue')),
  SaasRecent: defineAsyncComponent(() => import('./SaasRecent.vue')),
  SaasQuotas: defineAsyncComponent(() => import('./SaasQuotas.vue')),
  Announcements: defineAsyncComponent(() => import('../Announcements/ProjectHomeAnnouncements.vue')),
}

const resolvedComponent = computed(() => widgetComponents[props.widget])

const widgetInfo = computed<HomeInfo>(() => {
  const feature = (props.widget === 'SaasRecent' ? 'Applications' : props.widget) as HomeFeature
  const defaults = createDefaults(feature)
  return {
    ...defaults,
    chart: {
      ...defaults.chart,
      displayStyle: 'saas',
      titleKey: props.widget === 'SaasQuotas' ? 'saasQuotas' : props.widget,
      maxItems: props.widget === 'Announcements' ? 4 : props.widget === 'SaasQuotas' ? 4 : undefined,
      showDescription: props.widget === 'Announcements',
      showDate: props.widget === 'Announcements',
    },
  }
})
</script>

<style scoped lang="less">
.workbench-overview-widget {
  width: 100%;
  height: 100%;
  min-width: 0;
  min-height: 0;
  overflow: auto;
  scrollbar-width: thin;

  :deep(.project-home-shell) {
    height: 100%;
    border-radius: 0;
    background: transparent;
  }

  :deep(.ant-card-head) {
    min-height: 30px;
    padding: 0 0 10px;
    border-bottom: 0;
  }

  :deep(.ant-card-head-title) {
    font-size: 15px;
  }

  :deep(.ant-card-body) {
    padding: 0 !important;
  }
}
</style>
