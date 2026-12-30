<template>
    <j-page-container>
        <full-page hasPadding>
            <div class="log-layout">
                <ResponsiveToolbar>
                    <template #search>
                        <ConditionFilter :columns="columns" target="search-system" @change="handleSearch" />
                    </template>
                    <template #actions>
                        <a-button :aria-label="$t('ProjectApplication.list.refresh')" @click="tableRef?.reload()">
                            <template #icon><AIcon type="ReloadOutlined" /></template>
                        </a-button>
                    </template>
                </ResponsiveToolbar>
                <a-alert v-if="loadError" type="error" show-icon :message="$t('projectWorkbench.common.loadFailed')">
                    <template #action>
                        <a-button size="small" @click="retry(() => params = { ...params })">
                            {{ $t('projectWorkbench.common.retry') }}
                        </a-button>
                    </template>
                </a-alert>
                <div class="log-results">
                    <j-pro-table
                        ref="tableRef" mode="TABLE" row-key="id"
                        :columns="columns" :request="request" :default-params="defaultParams" :params="params"
                        :custom-row="customRow" :row-class-name="rowClassName" :scroll="{ x: 880 }"
                        :body-style="{ padding: 0, background: 'transparent' }"
                        @request-error="loadError = true"
                    >
                        <template #emptyText>
                            <div>
                                <CloudEmpty v-if="loadedSuccessfully && !loadError"
                                    :search="params.terms" :search-name="$t('Log.index.407378-1')" />
                            </div>
                        </template>
                        <template #time="record"><SystemLogCell :record="record" kind="time" /></template>
                        <template #log="record"><SystemLogCell :record="record" kind="log" @view="handleRecordClick(record, $event)" /></template>
                        <template #source="record"><SystemLogCell :record="record" kind="source" /></template>
                    </j-pro-table>
                </div>
            </div>
            <SystemLogDetail v-model:open="open" :record="selected" />
        </full-page>
    </j-page-container>
</template>

<script lang="ts" setup>
import { useLogTable } from '../useLogQuery';
import ResponsiveToolbar from '@jetlinks-web-core/components/ResponsiveToolbar';
import { querySystem } from '@authentication-manager-ui/api/log';
import { useSystemLog } from './useSystemLog';
import SystemLogCell from './components/SystemLogCell.vue';
import SystemLogDetail from './components/SystemLogDetail.vue';

defineOptions({ name: 'SystemLog' })
const { request, tableRef, loadedSuccessfully, loadError, retry } = useLogTable(querySystem);
const { columns, params, defaultParams, open, selected, handleRecordClick,
    customRow, rowClassName, handleSearch } = useSystemLog();
</script>

<style scoped lang="less">
.log-layout {
    display: flex;
    flex-direction: column;
    height: 100%;
    min-height: 0;
    gap: var(--space-3);
}

.log-results {
    flex: 1 1 0;
    min-height: 0;
    min-width: 0;
    overflow: hidden;
}

.log-results :deep(.system-log-row) {
    cursor: pointer;
}
</style>
