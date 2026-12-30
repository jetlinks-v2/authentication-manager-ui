<template>
  <a-card class="resource-panel resource-device-distribution">
    <template #title>
      {{ t('resourceDashboard.DeviceDistribution') }}
      <DocumentHelp code="resources/Dashboard" help-key="dashboard.deviceDistribution" />
    </template>
    <div class="resource-device-distribution__content">
      <div class="resource-device-distribution__map" data-resource-section="map">
        <ResourceDeviceMap />
      </div>
      <ResourceOfflineDevices :scope="runtime.scope.value" :device-scope="runtime.deviceScope.value" />
    </div>
  </a-card>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import DocumentHelp from '@jetlinks-web-core/components/DocumentHelp'
import ResourceDeviceMap from './ResourceDeviceMap.vue'
import ResourceOfflineDevices from './ResourceOfflineDevices.vue'
import { useResourcePageContext } from '../resourcePageContext'

const { t } = useI18n()
const runtime = useResourcePageContext()
</script>

<style scoped lang="less">
.resource-device-distribution {
  container: device-distribution / inline-size;
}

.resource-device-distribution__content {
  display: grid;
  grid-template-columns: minmax(0, 2fr) minmax(280px, 1fr);
  height: 100%;
  min-height: 0;
}

.resource-device-distribution__map {
  min-width: 0;
  min-height: 0;
  padding: var(--space-3) var(--space-4) var(--space-4);
  border-right: 1px solid var(--shell-border);
}

@container device-distribution (max-width: 760px) {
  .resource-device-distribution__content {
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: minmax(280px, 1fr) minmax(240px, 1fr);
  }

  .resource-device-distribution__map {
    border-right: 0;
    border-bottom: 1px solid var(--shell-border);
  }
}
</style>
