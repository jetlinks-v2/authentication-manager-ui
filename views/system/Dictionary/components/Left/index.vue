<template>
    <div class="left-contain">
        <header class="left-contain__header">
            <strong>{{ $t('Left.index.036608-16') }}</strong>
            <a-flex gap="small" align="center">
                <j-permission-button type="text" hasPermission="system/Dictionary:down" @click="downVisible = true">
                    {{ $t('Left.index.036608-2') }}
                </j-permission-button>
                <a-upload :before-upload="beforeUpload" accept=".json" :show-upload-list="false"
                    :disabled="!hasPerm">
                    <j-permission-button type="text" hasPermission="system/Dictionary:import">
                        {{ $t('Left.index.036608-3') }}
                    </j-permission-button>
                </a-upload>
            </a-flex>
        </header>
        <a-input class="left-contain__search" :placeholder="$t('Left.index.036608-0')" v-model:value="searchValue" @pressEnter="search" @change="searchChange">
            <template #suffix>
                <AIcon type="SearchOutlined" @click="search" />
            </template>
        </a-input>
        <div class="tree">
            <a-skeleton v-if="loading" active :paragraph="{ rows: 5 }" />
            <a-alert v-else-if="loadError" type="error" show-icon :message="$t('projectWorkbench.common.loadFailed')">
                <template #action><a-button size="small" @click="queryData(true, submittedSearch)">{{ $t('projectWorkbench.common.retry') }}</a-button></template>
            </a-alert>
            <a-tree :tree-data="listData" v-else-if="listData.length" :fieldNames="{ title: 'name', key: 'id' }" blockNode
                :selectedKeys="selectedKeys" class="dictionary-tree">
                <template #title="item">
                    <div class="treeItem" @click="() => selectDic(item.data)">
                        <div class="itemText">
                            <j-ellipsis>{{ item.i18nName || item.name }}</j-ellipsis>
                        </div>
                        <div class="itemActions" @click="(e) => e.stopPropagation()">
                            <a-popconfirm
                              v-if="permission.hasPerm.value && item.data.classified !== 'system'"
                                :title="item.data.status === 1 ? $t('Left.index.036608-4') : $t('Left.index.036608-5')"
                              @confirm="() => updateDic(item.data)">
                                <a-switch size="small" :checked="item.status" :disabled="!permission.hasPerm.value || item.data.classified === 'system'"
                                    :checkedValue="1" :unCheckedValue="0" />
                            </a-popconfirm>
                            <a-tooltip
                              v-else
                              placement="top"
                              :title="!permission.hasPerm.value ? $t('Left.index.036608-6') : $t('Left.index.036608-7')"
                            >
                                <a-switch size="small" :checked="item.status" :disabled="!permission.hasPerm.value || item.data.classified === 'system'"
                                    :checkedValue="1" :unCheckedValue="0" />
                            </a-tooltip>
                            <TableActions>
                                <TableActionsItem>
                                    <j-permission-button
                                      type="text"
                                      hasPermission="system/Dictionary:update"
                                      :disabled="item.data.classified === 'system'"
                                      :tooltip="item.data.classified === 'system' ? { title: $t('Left.index.036608-7') } : null"
                                      @click="showEdit(item.data)"
                                    >
                                      <template #icon><AIcon type="EditOutlined" /></template>
                                      {{ $t('Left.index.036608-10') }}
                                    </j-permission-button>
                                </TableActionsItem>
                                <TableActionsItem separated :close-on-click="false">
                                    <j-permission-button
                                      type="text"
                                      danger
                                      hasPermission="system/Dictionary:delete"
                                      :disabled="item.data.classified === 'system'"
                                      :popConfirm="{
                                        title: $t('Left.index.036608-8'),
                                        onConfirm: () => deleteDic(item.id),
                                      }"
                                      :tooltip="item.data.classified === 'system' ? { title: $t('Left.index.036608-7') } : null"
                                    >
                                      <template #icon><AIcon type="DeleteOutlined" /></template>
                                      {{ $t('Left.index.036608-9') }}
                                    </j-permission-button>
                                </TableActionsItem>
                            </TableActions>
                        </div>
                    </div>
                </template>
            </a-tree>
            <CloudEmpty v-else-if="!loading && !loadError && !listData.length" :search="submittedSearch" :search-name="$t('EmptyCreate.names.dictionaries')" />
        </div>
        <j-permission-button class="left-contain__create" block hasPermission="system/Dictionary:add" @click="showSave">
            <template #icon><AIcon type="PlusOutlined" /></template>
            {{ $t('Left.index.036608-1') }}
        </j-permission-button>
    </div>
    <Save v-if="saveShow" :type="addType" @close-save="saveShow = false" @success="saveSuccess" :data="editData" />
    <Export v-if="downVisible" @closeDown="closeDown" />
</template>

<script lang="ts" setup>
import { getDicList, deleteDictionary, addDictionary } from '@authentication-manager-ui/api/system/dictionary';
import { TableActions, TableActionsItem } from '@jetlinks-web-core/components';
import Save from './save/index.vue'
import Export from './Export/index.vue'
import { onlyMessage } from '@jetlinks-web-core/utils';
import { usePermission } from '@jetlinks-web-core/hooks'
import { useI18n } from 'vue-i18n';

defineOptions({ name: 'DictionaryLeft' })

const { t: $t } = useI18n();
const emit = defineEmits(['selectData', 'loading'])

const saveShow = ref(false)
const addType = ref('add')
const listData = ref<any[]>([])
const editData = ref()
const selectedKeys: any = ref([])
const loading = ref(true)
const submittedSearch = ref('')
let requestId = 0
const loadError = ref(false)

const { hasPerm } = usePermission(
  ref(`system/Dictionary:import`),
)
const showSave = () => {
    saveShow.value = true
    addType.value = 'add'
}
const downVisible = ref(false)
const searchValue = ref('')
const permission = usePermission(ref('system/Dictionary:action'))
const queryData = async (first = false, searchName = submittedSearch.value) => {
    const current = ++requestId
    submittedSearch.value = searchName
    loading.value = true
    loadError.value = false
    emit('loading', true)
    try {
        const res = await getDicList({
            paging: false,
            sorts: [{ name: 'createTime', order: 'desc' }, { name: 'name', order: 'desc' }],
            terms: searchName ? [{ terms: [{ value: '%' + searchName + '%', termType: 'like', column: 'name' }] }] : [],
        })
        if (current !== requestId) return
        if (res.status !== 200 || res.success === false || !Array.isArray(res.result)) throw new Error()
        listData.value = res.result
        const existing = !first && listData.value.find(item => item.id === selectedKeys.value[0])
        selectDic(existing || listData.value[0])
    } catch {
        if (current !== requestId) return
        loadError.value = true
        selectDic(undefined)
    } finally {
        if (current === requestId) {
            loading.value = false
            emit('loading', false)
        }
    }
}
const search = () => {
    queryData(true, searchValue.value)
}
const searchChange = () => {
    if (searchValue.value === '') {
        queryData(true, '')
    }
}
const showEdit = (data: any) => {
    saveShow.value = true
    addType.value = 'edit'
    editData.value = data
}
/**
 * 重新请求数据
 */
const reload = () => {
    queryData()
}
const saveSuccess = () => {
    saveShow.value = false
    reload()
}
/**
 *
 * @param id 字典id
 * 删除字典
 */
const deleteDic = (id: string) => {
    deleteDictionary(id).then((res: any) => {
        if (res.status === 200 && res.success !== false) {
            onlyMessage($t('Left.index.036608-11'))
            queryData(true)
        } else {
            onlyMessage($t('Left.index.036608-12'), 'error')
        }
    })
}
/**
 * 更新字典
 */
const updateDic = (data: any) => {
    addDictionary({ ...data, status: data.status === 1 ? 0 : 1 }).then((res: any) => {
        if (res.status === 200 && res.success !== false) {
            onlyMessage($t('Left.index.036608-11'))
            reload()
        } else {
            onlyMessage($t('Left.index.036608-12'), 'error')
        }
    })
}
/**
 * 切换选中字典
 */
const selectDic = (selectKeys: any) => {
    if (!selectKeys?.id) {
        selectedKeys.value = []
        emit('selectData', undefined)
        return
    }
    selectedKeys.value = [selectKeys.id]
    emit('selectData', selectKeys)
}
/**
 * 导入字典
 */
const beforeUpload = (file: any) => {
    if (file.type === 'application/json') {
        const reader = new FileReader();
        reader.readAsText(file);
        reader.onload = async (json: any) => {
            if (json?.target?.result) {
                const text = json.target.result
                let data
                try {
                    data = JSON.parse(text);
                } catch {
                    onlyMessage($t('Left.index.036608-13'), 'error')
                    return false
                }
                const res = await addDictionary(data)
                if (res.status === 200 && res.success !== false) {
                    reload()
                    onlyMessage($t('Left.index.036608-14'))
                }
            } else {
                onlyMessage($t('Left.index.036608-15'), 'error')
            }
        };
    } else {
        onlyMessage($t('Left.index.036608-13'), 'error')
    }
    return false
};

const closeDown = () => {
    downVisible.value = false
}
onMounted(() => {
    queryData(true)
})
</script>
<style scoped lang="less">
.left-contain {
    height: 100%;
    display: flex;
    flex-direction: column;
    gap: var(--space-3);

    &__header {
        display: flex;
        flex: 0 0 auto;
        align-items: center;
        justify-content: space-between;
        gap: var(--space-2);
        min-height: 0;
        flex-wrap: wrap;

        strong {
            color: var(--text-color);
            font-size: var(--fs-15);
            font-weight: 600;
            line-height: var(--lh-snug);
        }
    }

    &__search,
    &__create {
        flex: 0 0 auto;
    }
}

.dictionary-tree {
    background: transparent;

    :deep(.ant-tree-switcher) {
        display: none;
    }

    :deep(.ant-tree-treenode) {
        padding: 0 0 0.25rem;
    }

    :deep(.ant-tree-node-content-wrapper) {
        padding: 0 0.5rem;
        border-radius: var(--r-4);
        transition: background-color var(--duration-fast) var(--ease-out);

        &:hover {
            background-color: var(--shell-surface-hover);
        }

        &.ant-tree-node-selected {
            background-color: var(--shell-tree-selected-bg);
            color: var(--text-color);
            font-weight: 600;
        }
    }
}

.tree {
    flex: 1;
    min-height: 0;
    overflow: auto;
    overscroll-behavior: contain;
}

.treeItem {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-2);
    min-height: 2.25rem;

    .itemText {
        flex: 1 1 0;
        min-width: 0;
        line-height: 2.25rem;
    }

    .itemActions {
        display: inline-flex;
        flex: none;
        align-items: center;
        gap: var(--space-1);
    }
}
</style>
