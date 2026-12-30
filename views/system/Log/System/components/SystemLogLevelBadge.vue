<template>
    <StatusTag :status="level.color" :text="level.label" :bordered="false" class="log-badge">
        <template #icon><AIcon :type="level.icon" /></template>
    </StatusTag>
</template>
<script setup lang="ts">
import { StatusTag } from '@jetlinks-web-core/components';
import { computed } from 'vue';
import { getSystemLogLevel } from '../systemLogPresentation';
const props = defineProps<{ value?: string }>();
const level = computed(() => getSystemLogLevel(props.value));
</script>
<style scoped lang="less">
.log-badge {
    white-space: nowrap;
}
</style>
