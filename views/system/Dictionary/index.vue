<template>
  <j-page-container>
    <FullPage flex transparentBackground>
      <div class="dictionary-page">
        <ResponsiveSplitter
          class="dictionary-page__splitter"
          :default-size="272"
          :min="240"
          :max="380"
          :end-min="520"
          :panel-title="$t('Left.index.036608-16')"
        >
          <template #start="{ compact }">
            <div class="dictionary-page__start" :class="{ 'is-compact': compact }">
              <Left @select-data="data = $event" @loading="loading = $event" />
            </div>
          </template>
          <template #end="{ collapsed, compact }">
            <div class="dictionary-page__end" :class="{ 'is-split': !collapsed && !compact }">
              <Right :key="data?.id" :data="data" :loading="loading" />
            </div>
          </template>
        </ResponsiveSplitter>
      </div>
    </FullPage>
  </j-page-container>
</template>

<script setup lang="ts">
import { FullPage, ResponsiveSplitter } from '@jetlinks-web-core/components'
import Left from './components/Left/index.vue'
import Right from './components/Right/index.vue'

defineOptions({ name: 'Dictionary' })
const data = ref()
const loading = ref(true)
</script>

<style scoped lang="less">
.dictionary-page {
  display: flex;
  flex: 1 1 0;
  min-width: 0;
  min-height: 0;
  box-sizing: border-box;
  padding: 1.125rem 1.5rem 1rem;
}

.dictionary-page__splitter {
  flex: 1 1 0;
  width: 100%;
  min-width: 0;
  min-height: 0;
}

.dictionary-page__start {
  height: 100%;
  min-height: 0;
  box-sizing: border-box;
  padding-inline-end: 1rem;

  &.is-compact {
    padding: 0.75rem 1rem;
  }
}

.dictionary-page__end {
  height: 100%;
  min-width: 0;
  min-height: 0;
  box-sizing: border-box;

  &.is-split {
    padding-inline-start: 1.5rem;
  }
}
</style>
