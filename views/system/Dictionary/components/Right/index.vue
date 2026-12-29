<template>
    <DefineEmptyCreate>
        <j-permission-button type="primary" has-permission="system/Dictionary:add"
            :disabled="!data?.id || loading" :loading="sortLoading" @click="add">
            <template #icon><AIcon type="PlusOutlined" /></template>
            {{ $t('Right.index.572408-3') }}
        </j-permission-button>
    </DefineEmptyCreate>
    <a-skeleton v-if="loading" active :paragraph="{ rows: 6 }" />
    <div v-else-if="data?.id" class="des">
        <div class="des_head">
            <div class="des_head__row">
                <strong v-if="data.i18nName || data.name" class="des_head__title">{{ data.i18nName || data.name }}</strong>
                <span class="des_head__meta">{{ $t('Right.index.572408-0') }}<code>{{ data.id }}</code></span>
                <span v-if="data.createTime != null" class="des_head__meta des_head__time">{{ $t('Right.index.572408-2') }}{{ dayjs(data.createTime).format('YYYY-MM-DD HH:mm:ss') }}</span>
            </div>
            <div v-if="data.describe" class="des_head__desc"><j-ellipsis>{{ $t('Right.index.572408-1') }}<span>{{ data.describe }}</span></j-ellipsis></div>
        </div>
        <ResponsiveToolbar>
            <template #search>
                <ConditionFilter :columns="columns" noMargin @change="handleSearch" target="system_dictionary" />
            </template>
            <template #actions>
                <EmptyCreateButton />
                <a-tooltip :title="$t('ProjectApplication.list.refresh')">
                    <a-button type="text" shape="circle" :aria-label="$t('ProjectApplication.list.refresh')" @click="refresh">
                        <template #icon><AIcon type="ReloadOutlined" /></template>
                    </a-button>
                </a-tooltip>
            </template>
        </ResponsiveToolbar>
        <a-alert v-if="loadError" type="error" show-icon :message="$t('projectWorkbench.common.loadFailed')">
            <template #action>
                <a-button size="small" @click="retry">{{ $t('projectWorkbench.common.retry') }}</a-button>
            </template>
        </a-alert>
        <div class="contain">
            <JProTable ref="tableRef" mode="TABLE" row-key="id" :columns="columns" :request="queryItem"
                :params="params" :scroll="{ x: 560 }" :body-style="{ padding: 0, background: 'transparent' }"
                @request-error="loadError = true">
                <template #emptyText>
                    <div>
                        <CloudEmpty v-if="loadedSuccessfully && !loadError" :search="params.terms"
                            :search-name="$t('EmptyCreate.names.dictionary_entries')">
                            <EmptyCreateButton />
                        </CloudEmpty>
                    </div>
                </template>
                <template #action="record">
                    <TableActions>
                        <TableActionsItem common>
                            <j-permission-button has-permission="system/Dictionary:update" type="link"
                                :disabled="sortLoading" :tooltip="{ title: $t('Right.index.572408-6') }" @click="edit(record)">
                                <template #icon><AIcon type="EditOutlined" /></template>
                            </j-permission-button>
                        </TableActionsItem>
                        <TableActionsItem :close-on-click="false">
                            <j-permission-button has-permission="system/Dictionary:delete" type="text" danger
                                :pop-confirm="{ title: $t('Right.index.572408-8'), onConfirm: () => remove(record.id) }">
                                <template #icon><AIcon type="DeleteOutlined" /></template>
                                {{ $t('Right.index.572408-7') }}
                            </j-permission-button>
                        </TableActionsItem>
                    </TableActions>
                </template>
            </JProTable>
        </div>
        <Save v-if="saveVisible" :dic-id="data.id" :type="modalType" :data="current" :sort="sort"
            @close-modal="saveVisible = false" @refresh="refresh" />
    </div>
</template>

<script lang="ts" setup>
import { createReusableTemplate } from '@vueuse/core'
import dayjs from 'dayjs'
import { queryDicItem, deleteDicItem, queryDicItemNoPage } from '@authentication-manager-ui/api/system/dictionary'
import { TableActions, TableActionsItem, type ProTableQueryParams, type ProTableRequestContext } from '@jetlinks-web-core/components'
import type { ConditionFilterChangePayload } from '@jetlinks-web-core/components/ConditionFilter'
import ResponsiveToolbar from '@jetlinks-web-core/components/ResponsiveToolbar'
import { onlyMessage } from '@jetlinks-web-core/utils'
import { useI18n } from 'vue-i18n'
import Save from './Save/index.vue'

defineOptions({ name: 'DictionaryItem' })

const { t: $t } = useI18n()
const props = defineProps<{ data?: { id: string; name?: string; i18nName?: string; describe?: string; createTime?: number }; loading: boolean }>()
const [DefineEmptyCreate, EmptyCreateButton] = createReusableTemplate()
const params = ref<ProTableQueryParams>({})
const tableRef = ref()
const loadedSuccessfully = ref(false)
const loadError = ref(false)
const sortLoading = ref(false)
const saveVisible = ref(false)
const sort = ref(0)
const modalType = ref('add')
const current = ref()
const columns = [
    {
        title: $t('Right.index.572408-4'),
        dataIndex: 'searchCode',
        hideInTable: true,
        search: {
            type: 'string'
        }
    },
    {
        title: $t('Right.index.572408-10'),
        dataIndex: 'name',
        key: 'name',
        ellipsis: true,
        search: {
            type: 'string'
        }
    },
    {
        title: $t('Right.index.572408-11'),
        dataIndex: 'value',
        key: 'value',
        ellipsis: true,
        search: {
            type: 'string'
        }
    },
    {
        title: $t('Right.index.572408-12'),
        dataIndex: 'text',
        key: 'text',
        ellipsis: true,
        search: {
            type: 'string'
        }
    }, {
        title: $t('Right.index.572408-5'),
        dataIndex: 'action',
        key: 'action',
        scopedSlots: true,
        width: 120
    }
];

function edit(record: object) {
    current.value = record
    modalType.value = 'edit'
    saveVisible.value = true
}

async function remove(id: string) {
    try {
        const res = await deleteDicItem(id)
        if (res.status !== 200 || res.success === false) throw new Error()
        onlyMessage($t('Right.index.572408-9'))
        tableRef.value?.reload()
    } catch {
        onlyMessage($t('Save.index.134000-9'), 'error')
    }
}

async function add() {
    if (!props.data?.id || props.loading || sortLoading.value) return
    const id = props.data.id
    sortLoading.value = true
    try {
        const res = await queryDicItemNoPage({
            paging: false,
            sorts: [{ name: 'ordinal', order: 'desc' }],
            terms: [{ column: 'dictId', termType: 'eq', value: id }],
        })
        if (props.data?.id !== id || props.loading) return
        if (!res.success || !Array.isArray(res.result)) throw new Error()
        sort.value = Number(res.result[0]?.ordinal ?? 0) + 1
        current.value = {}
        modalType.value = 'add'
        saveVisible.value = true
    } catch {
        onlyMessage($t('projectWorkbench.common.loadFailed'), 'error')
    } finally {
        sortLoading.value = false
    }
}

function refresh() {
    saveVisible.value = false
    tableRef.value?.reload()
}

function handleSearch({ filter }: ConditionFilterChangePayload) {
    params.value = filter
}

const retry = () => {
    params.value = { ...params.value }
}
async function queryItem(query: ProTableQueryParams, { signal }: ProTableRequestContext) {
    loadError.value = false
    loadedSuccessfully.value = false
    const response = await queryDicItem({
        ...query,
        sorts: [{ name: 'ordinal', order: 'asc' }],
        terms: [...(query.terms ?? []), { column: 'dictId', termType: 'eq', value: props.data?.id }],
    })
    if (!signal.aborted) loadedSuccessfully.value = response.success
    return response
}
</script>

<style scoped lang="less">
.des {
    display: flex;
    flex-direction: column;
    height: 100%;
    gap: var(--space-3);
}

.des,
.contain {
    flex: 1 1 0;
    min-width: 0;
    min-height: 0;
    overflow: hidden;
}

.des_head {
    flex: none;
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    padding: 0.625rem 0.875rem;
    border-radius: var(--r-4);
    background: var(--shell-surface-subtle);
    overflow-wrap: anywhere;

    &__row {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: var(--space-2) var(--space-4);
    }

    &__title {
        color: var(--text-color);
        font-size: var(--fs-15);
        font-weight: 600;
    }

    &__meta {
        color: var(--text-color-secondary);
        font-size: var(--fs-12);

        code {
            font-family: var(--font-mono);
            color: var(--text-color);
        }
    }

    &__time {
        font-variant-numeric: tabular-nums;
    }

    &__desc {
        color: var(--text-color-secondary);
        font-size: var(--fs-13);
    }
}
</style>
