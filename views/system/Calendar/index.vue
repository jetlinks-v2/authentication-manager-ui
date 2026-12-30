<template>
  <j-page-container>
    <FullPage flex transparentBackground>
      <div class="calendar-page">
        <ResponsiveSplitter
          class="calendar-page__splitter"
          :default-size="248"
          :min="220"
          :max="340"
          :end-min="520"
          :panel-title="$t('ApplicationTemplate.tag.tags')"
        >
          <template #start="{ compact }">
            <div class="calendar-page__start" :class="{ 'is-compact': compact }">
              <CalendarTags />
            </div>
          </template>
          <template #end="{ collapsed, compact }">
            <div class="calendar-page__end" :class="{ 'is-split': !collapsed && !compact }">
              <CalendarRight />
            </div>
          </template>
        </ResponsiveSplitter>
      </div>
    </FullPage>
  </j-page-container>
</template>

<script setup lang="ts">
import { FullPage, ResponsiveSplitter } from '@jetlinks-web-core/components'
import CalendarTags from './Tags/index.vue'
import CalendarRight from './CalendarRight/index.vue'

defineOptions({ name: 'CalendarPage' })
provide('tagsMap', ref())
provide('rapidOn', ref(false))
</script>

<style scoped lang="less">
.calendar-page {
  display: flex;
  flex: 1 1 0;
  min-width: 0;
  min-height: 0;
  box-sizing: border-box;
  padding: 1.125rem 1.5rem 1rem;
}

.calendar-page__splitter {
  flex: 1 1 0;
  width: 100%;
  min-width: 0;
  min-height: 0;
}

.calendar-page__start {
  height: 100%;
  min-height: 0;
  box-sizing: border-box;
  padding-inline-end: 1rem;

  &.is-compact {
    padding: 0.75rem 1rem;
  }
}

.calendar-page__end {
  height: 100%;
  min-width: 0;
  min-height: 0;
  box-sizing: border-box;

  &.is-split {
    padding-inline-start: 1.5rem;
  }
}
</style>
