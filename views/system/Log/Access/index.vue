<template>
    <j-page-container>
        <full-page hasPadding>
            <div class="log-layout">
                <ResponsiveToolbar>
                    <template #search>
                        <ConditionFilter v-model="filterTerms" :columns="columns" target="search-access" @change="handleSearch" />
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
                        :custom-row="customRow" :row-class-name="rowClassName" :scroll="{ x: 960 }"
                        :body-style="{ padding: 0, background: 'transparent' }"
                        @request-error="loadError = true"
                    >
                        <template #emptyText>
                            <div>
                                <CloudEmpty v-if="loadedSuccessfully && !loadError"
                                    :search="params.terms" :search-name="$t('Log.index.407378-0')" />
                            </div>
                        </template>
                        <template #source="record">
                            <AccessLogCell :record="record" kind="source" />
                        </template>
                        <template #request="record">
                            <AccessLogCell :record="record" kind="request" @view="handleRecordClick(record, $event)" @search="searchSameValue" />
                        </template>
                        <template #operation="record">
                            <AccessLogCell :record="record" kind="operation" />
                        </template>
                    </j-pro-table>
                </div>
            </div>
            <AccessLogDetail v-model:open="open" :record="selected" @search="searchSameValue" />
        </full-page>
    </j-page-container>
</template>

<script lang="ts" setup>
import { useLogTable } from '../useLogQuery';
import ResponsiveToolbar from '@jetlinks-web-core/components/ResponsiveToolbar';
import { queryAccess } from '@authentication-manager-ui/api/log';
import { useAccessLog } from './useAccessLog';
import AccessLogCell from './components/AccessLogCell.vue';
import AccessLogDetail from './components/AccessLogDetail.vue';

defineOptions({ name: 'AccessLog' })
const { request, tableRef, loadedSuccessfully, loadError, retry } = useLogTable(queryAccess);
const { columns, params, defaultParams, filterTerms, open, selected, handleRecordClick,
    customRow, rowClassName, handleSearch, searchSameValue } = useAccessLog();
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

.log-results :deep(.access-log-row) {
    cursor: pointer;
}
</style>
