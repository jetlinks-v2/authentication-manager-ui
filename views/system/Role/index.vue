<template>
  <j-page-container>
    <FullPage flex transparent-background :padding="0">
      <ResponsiveSplitter :default-size="280" :min="220" :max="440" :end-min="480"
        :panel-title="$t('RoleLeft.index.507330-8')">
        <template #start="{ close, compact }">
          <SplitterPane :scroll="false">
            <Left :scope="scope" @select="scope = $event; compact && close()" />
          </SplitterPane>
        </template>
        <template #end>
          <SplitterPane :scroll="false">
            <Right :scope="scope" />
          </SplitterPane>
        </template>
      </ResponsiveSplitter>
    </FullPage>
  </j-page-container>
</template>

<script setup lang="ts">
import { ResponsiveSplitter, SplitterPane } from '@jetlinks-web-core/components'
import Left from './RoleLeft/index.vue'
import Right from './RoleRight/index.vue'
import { ref } from 'vue'
import type { RoleScope } from './roleScope'

defineOptions({ name: 'Role' })
const scope = ref<RoleScope>({ kind: 'global' })
</script>
