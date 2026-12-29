<template>
    <StatusTag :status="status.color" :text="status.label" :bordered="false" class="log-badge">
        <template #icon><AIcon :type="status.icon" /></template>
    </StatusTag>
</template>
<script setup lang="ts">
import { StatusTag } from '@jetlinks-web-core/components';
import { computed } from 'vue';
import { getHttpStatus } from '../accessLogPresentation';
const props = defineProps<{ value?: number }>();
const status = computed(() => getHttpStatus(props.value));
</script>
<style scoped lang="less">
.log-badge {
    white-space: nowrap;
}
</style>
