<template>
    <FullCalendar ref="calendar" :selectable="selectable" :preview="preview" />
</template>

<script setup lang="ts">
import { FullCalendar } from '@jetlinks-web-core/components'

defineOptions({ name: 'CalendarModuleView' })
defineProps<{ selectable?: boolean | string; preview?: boolean }>()

// Keep the registered component's imperative API while forwarding listeners to the core calendar.
const calendar = ref<InstanceType<typeof FullCalendar>>()
defineExpose({
    refresh: () => calendar.value?.refresh(),
    rapidAction: (days: number) => calendar.value?.rapidAction(days),
    reselection: () => calendar.value?.reselection(),
})
</script>
