<template>
    <a-modal open :title="$t('Export.index.047269-0')" @cancel="close" @ok="downLoad" :maskClosable="false"
        :confirmLoading="loading" :width="900">
        <a-alert v-if="loadError" type="error" show-icon :message="$t('projectWorkbench.common.loadFailed')">
            <template #action>
                <a-button size="small" @click="tableRef?.reload()">{{ $t('projectWorkbench.common.retry') }}</a-button>
            </template>
        </a-alert>
        <JProTable ref="tableRef"
            :columns="columns"
            mode="CARD"
            :request="queryPage"
            @request-error="loadError = true"
            :grid-columns="[2, 2, 2, 2]"
            :defaultParams="{sorts: [{ name: 'createTime', order: 'desc' }]}"
        >
            <template #headerLeftRender>
                {{ $t('Export.index.047269-1') }}
            </template>
            <template #emptyText>
                <div><CloudEmpty v-if="loadedSuccessfully && !loadError" /></div>
            </template>
            <template #card="slotProps">
                <CardBox :value="slotProps" :showStatus="false"  :active="_selectedRowKeys.includes(slotProps.id)" @click="onSelectChange">
                    <template #content>
                        <a-row>
                                <a-col :span="12">
                                    <j-ellipsis style="width: 100%">
                                    <div>{{ $t('Export.index.047269-2') }}{{ slotProps.name }}</div>
                                    </j-ellipsis>
                                </a-col>
                                <a-col :span="12">
                                    <j-ellipsis style="width: 100%">
                                       {{ $t('Export.index.047269-3') }}{{ slotProps.id }}
                                    </j-ellipsis>
                                </a-col>
                        </a-row>
                    </template>
                </CardBox>
            </template>
        </JProTable>
    </a-modal>
</template>

<script lang="ts" setup>
import { getDic_page , downDic} from '@authentication-manager-ui/api/system/dictionary';
import { onlyMessage, downloadBlob } from '@jetlinks-web-core/utils';
import type { ProTableRequest } from '@jetlinks-web-core/components'
import dayjs from 'dayjs';
import { useI18n } from 'vue-i18n';

defineOptions({ name: 'DictionaryExport' })

const { t: $t } = useI18n();
const emit = defineEmits(['closeDown'])
const loading = ref(false)
const tableRef = ref()
const loadError = ref(false)
const loadedSuccessfully = ref(false)
const queryPage: ProTableRequest = async (query, { signal }) => {
    loadError.value = false
    loadedSuccessfully.value = false
    const response = await getDic_page(query)
    if (!signal.aborted) loadedSuccessfully.value = response.success
    return response
}
const columns = [{ title: $t('Export.index.047269-2'), dataIndex: 'name', key: 'name', ellipsis: true }]
const _selectedRowKeys:any = ref([])
const onSelectChange = (dt: any) => {
    if (_selectedRowKeys.value.includes(dt.id)) {
        const _index = _selectedRowKeys.value.findIndex((i:any) => i === dt.id);
        _selectedRowKeys.value.splice(_index, 1);
    } else {
        _selectedRowKeys.value = [..._selectedRowKeys.value, dt.id];
    }
};
const close = () => {
    if (!loading.value) emit('closeDown')
}
const downLoad = async () => {
    if (loading.value) return
    if (!_selectedRowKeys.value.length) {
        onlyMessage($t('Export.index.047269-5'))
        return
    }
    loading.value = true
    try {
        const res: any = await downDic({ terms: [{ terms: [{ value: _selectedRowKeys.value, termType: 'in', column: 'id' }] }] })
        if (res.status !== 200 || res.success === false || !res.result) throw new Error()
        downloadBlob(JSON.stringify(res.result), $t('Export.index.047269-4', [dayjs().format('YYYY-MM-DD HH:mm:ss')]), 'json')
    } catch {
        onlyMessage($t('Department.sheet.downloadFailed'), 'error')
        return
    } finally {
        loading.value = false
    }
    close()
}
</script>
