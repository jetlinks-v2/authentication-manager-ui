<template>
    <div class="tagsContainer" ref="tags">
        <div class="tagsContainer__body">
            <a-skeleton v-if="loading" active :paragraph="{ rows: 6 }" />
            <a-alert v-else-if="loadError" type="error" show-icon :message="$t('projectWorkbench.common.loadFailed')">
                <template #action><a-button size="small" @click="queryTagsData">{{ $t('projectWorkbench.common.retry') }}</a-button></template>
            </a-alert>
            <div v-else class="content">
                <CloudEmpty v-if="!tagsList.length" />
                <div v-for="i in tagsList" :key="i.id" class="tag">
                    <div class="tagLeft">
                        <div
                            :style="{ background: i.color || undefined }"
                            class="colorExtractor"
                        ></div>
                        <div class="tagLeftName">
                          <j-ellipsis
                              class="tagName"
                              style="width: 100%"
                              :id="i.id"
                          >{{ i.i18nName || i.name }}
                          </j-ellipsis>
                        </div>
                    </div>
                    <div class="controls">
                        <j-permission-button
                            type="text"
                            :hasPermission="`${permissionKey}:update`"
                            :disabled="i.disabled || rapidOn"
                            :tooltip="{
                            title: $t('Tags.index.675027-1')
                        }"
                            @click="() => editData(i)"
                        >
                            <template #icon>
                                <AIcon type="EditOutlined" />
                            </template>
                        </j-permission-button>
                        <j-permission-button
                            type="text"
                            :hasPermission="`${permissionKey}:delete`"
                            :disabled="i.disabled || rapidOn"
                            :tooltip="{
                            title: $t('Tags.index.675027-2')
                        }"
                            :popConfirm="{
                            title: $t('Tags.index.675027-3'),
                            onConfirm: () => deleteData(i.id),
                        }"
                        >
                            <template #icon>
                                <AIcon type="DeleteOutlined" />
                            </template>
                        </j-permission-button>
                    </div>
                </div>
            </div>
        </div>
        <j-permission-button
            type="primary"
            :hasPermission="`${permissionKey}:add`"
            block
            @click="addTag"
            :disabled="rapidOn"
            class="tagsContainer__add"
        >
            <template #icon><AIcon type="PlusOutlined" /></template>
            {{ $t('Tags.index.675027-0') }}
        </j-permission-button>
    </div>
    <EditTag
        v-if="editVisible"
        :edit-type="editType"
        :editData="currentTag"
        @close-edit-tag="editVisible = false"
        @refresh="refreshTags"
    />
</template>

<script setup lang="ts">
import { queryTags, deleteTags, saveTagsColor } from '@authentication-manager-ui/api/system/calendar';
import { Draggable } from '@fullcalendar/interaction';
import EditTag from './components/editTag.vue';
import { onlyMessage } from '@jetlinks-web-core/utils';
import { inject, type Ref } from 'vue';
import { useSystemStore } from '@jetlinks-web-core/store/system';
import { useI18n } from 'vue-i18n';

defineOptions({ name: 'CalendarTags' })

const { t: $t } = useI18n();
const system = useSystemStore();
const calendarTagColor = system.calendarTagColor;
interface CalendarTag {
    id: string
    name: string
    i18nName?: string
    color: string
    disabled: boolean
}
const tagsMap = inject<Ref<CalendarTag[]>>('tagsMap', ref([]));
const rapidOn = inject<Ref<boolean>>('rapidOn', ref(false));
const permissionKey = inject('CalendarPermissionKey','system/Calendar');

const editVisible = ref(false);
const tags = ref<HTMLElement>();
const tagsList = ref<CalendarTag[]>([]);
const loading = ref(true);
const loadError = ref(false);
const editType = ref();
const currentTag = ref();
const addTag = () => {
    editVisible.value = true;
    editType.value = 'add';
};
const buildInTag = ['weekend', 'holiday', 'workday'];
let drag: Draggable | undefined;
const createDrag = () => {
    if (!tags.value) return;
    drag = new Draggable(tags.value, {
        itemSelector: '.tagName',
        eventData: function (eventEl) {
            return {
                id: eventEl.id,
                title: eventEl.innerText,
                backgroundColor: tagsList.value.find(tag => tag.id === eventEl.id)?.color,
                editable: false,
            };
        },
    });
};
let requestId = 0
const queryTagsData = async () => {
    const current = ++requestId
    loading.value = true
    loadError.value = false
    try {
        const res = await queryTags()
        if (current !== requestId) return
        if (!res.success || !Array.isArray(res.result)) throw new Error()
        await system.queryTagsColor()
        if (current !== requestId) return
        tagsList.value = res.result.map((tag: CalendarTag) => ({
            ...tag,
            color: calendarTagColor.get(tag.id) ?? '',
            disabled: buildInTag.includes(tag.id),
        }))
        tagsMap.value = tagsList.value
    } catch {
        if (current === requestId) loadError.value = true
    } finally {
        if (current === requestId) loading.value = false
    }
}

const refreshTags = () => {
    editVisible.value = false;
    queryTagsData();
};

const deleteData = async (id: string) => {
    const res = await deleteTags([id]);
    if (res.success) {
        if (calendarTagColor.has(id)) {
            calendarTagColor.delete(id);
            const color: Record<string, string> = {};
            calendarTagColor.forEach((item, key) => {
                color[key] = item;
            });
            await saveTagsColor(color);
        }
        onlyMessage($t('Tags.index.675027-4'));
        queryTagsData();
    }
};

const editData = (data: CalendarTag) => {
    editVisible.value = true;
    editType.value = 'edit';
    currentTag.value = data;
};
onMounted(() => {
    queryTagsData();
    createDrag();
});
onBeforeUnmount(() => {
    requestId++
    drag?.destroy()
})
</script>
<style scoped lang="less">
.tagsContainer {
    height: 100%;
    min-height: 0;
    display: flex;
    flex-direction: column;
    gap: var(--space-3);

    &__body {
        flex: 1 1 0;
        min-height: 0;
        overflow-y: auto;
        overscroll-behavior: contain;
    }

    &__add {
        flex: none;
    }

    .content {
        display: flex;
        flex-direction: column;
    }
    .tag {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: var(--space-2);
        margin-bottom: 0.25rem;
        padding: 0 0.625rem;
        height: 2.25rem;
        border-radius: var(--r-4);
        cursor: grab;
        transition: background-color var(--duration-fast) var(--ease-out);

        .tagLeft {
            display: flex;
            align-items: center;
            flex: 1;
            min-width: 0;
            gap: var(--space-2);

            .colorExtractor {
                background: var(--text-color);
                flex: none;
                width: 0.625rem;
                height: 0.625rem;
                border-radius: 3px;
            }

            .tagLeftName {
                flex: 1;
                min-width: 0;
            }
        }
        .controls {
            display: none;
            flex: none;
            align-items: center;
            font-size: var(--fs-14);

            :deep(.ant-btn-text) {
                padding: 0.25rem 0.375rem;
            }
        }
        &:hover {
            background-color: var(--shell-surface-hover);

            .controls {
                display: inline-flex;
            }
        }
    }
}
</style>
