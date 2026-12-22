<template>
  <div class="wb2-fig">
    <div class="wb2-fig__cap">{{ $t('projectWorkbench.space.treeCaption') }}</div>
    <div class="wb2-tree">
      <div class="wb2-tree__node">
        <b>{{ $t('projectWorkbench.space.treeDemo.community') }}</b>
        <em>{{ $t('projectWorkbench.space.treeDemo.communityTag') }}</em>
      </div>
      <div class="wb2-tree__node" style="padding-left: 12px;">
        <i aria-hidden="true" />
        <b>{{ $t('projectWorkbench.space.treeDemo.building') }}</b>
        <em>{{ $t('projectWorkbench.space.treeDemo.buildingTag') }}</em>
      </div>
      <div class="wb2-tree__node" style="padding-left: 30px;">
        <i aria-hidden="true" />
        <b>{{ $t('projectWorkbench.space.treeDemo.unit') }}</b>
        <em>{{ $t('projectWorkbench.space.treeDemo.unitTag') }}</em>
      </div>
      <div class="wb2-tree__node" style="padding-left: 48px;">
        <i aria-hidden="true" />
        <b>{{ $t('projectWorkbench.space.treeDemo.floor') }}</b>
        <em>{{ $t('projectWorkbench.space.treeDemo.floorTag') }}</em>
      </div>
      <div class="wb2-tree__node" style="padding-left: 66px;">
        <i aria-hidden="true" />
        <b>{{ $t('projectWorkbench.space.treeDemo.room') }}</b>
        <em>{{ $t('projectWorkbench.space.treeDemo.roomTag') }}</em>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

defineOptions({ name: 'WorkbenchSpaceTreeIllustration' })

const { t: $t } = useI18n()
</script>
