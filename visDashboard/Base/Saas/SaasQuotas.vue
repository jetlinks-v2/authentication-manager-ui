<template>
  <HomeWidget feature="SaasQuotas" :info="info" :is-edit="isEdit">
    <template v-if="canExpand && !isEdit" #extra>
      <ProjectSupportPopover>
        <a-button class="quota-expansion-action" type="link" size="small">{{ $t('packages.ProjectHome.saasExpansion') }}</a-button>
      </ProjectSupportPopover>
    </template>
    <template #default="view"><QuotaOverview :rows="view.rows" :can-open="view.canOpen" @navigate="view.open" /></template>
  </HomeWidget>
</template>
<script setup lang="ts">
import HomeWidget from '../shared/HomeWidget.vue'
import QuotaOverview from './components/QuotaOverview.vue'
import ProjectSupportPopover from '@jetlinks-web-core/components/ProjectSupportPopover.vue'
import { useProjectExpansionContact } from '@jetlinks-web-core/hooks/useProjectExpansionContact'
import type { HomeInfo } from '../shared/types'
withDefaults(defineProps<{ info?: HomeInfo; isEdit?: boolean }>(), { isEdit: false })
const { canExpand } = useProjectExpansionContact()
</script>

<style scoped>
.quota-expansion-action {
  position: relative;
  z-index: 2;
}
</style>
