<template>
  <div class="saas-overview-layout">
    <PersonalDashboardCanvas :key="storageKey" :model-value="dashboard" :catalog="catalog"
      page-code="project/Overview" :storage-key="storageKey" />
  </div>
</template>
<script setup lang="ts">
import { PersonalDashboardCanvas, type DashboardCatalog, type DashboardValue } from '@jetlinks-web-core/components/DashBoardCanvas'

defineProps<{ dashboard: DashboardValue; catalog: DashboardCatalog; storageKey: string }>()
</script>
<style scoped>
.saas-overview-layout { width: 100%; min-width: 0; }
</style>
