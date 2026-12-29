<template>
    <a-modal
        open
        :title="editType === 'add' ? $t('components.editTag.984859-0') : $t('components.editTag.984859-1')"
        @cancel="!loading && emit('closeEditTag')"
        @ok="submit"
        :confirmLoading="loading"
        :ok-button-props="{ disabled: colorLoading || colorError }"
        :maskClosable="false"
    >
        <a-alert v-if="colorError" type="error" show-icon :message="$t('projectWorkbench.common.loadFailed')">
            <template #action>
                <a-button size="small" @click="queryTagsColor">{{ $t('projectWorkbench.common.retry') }}</a-button>
            </template>
        </a-alert>
        <a-skeleton v-else-if="colorLoading" active :paragraph="{ rows: 1 }" />
        <a-form v-else :model="tagInfo" ref="form">
            <a-row :gutter="16">
                <a-col>
                    <a-form-item name="color">
                        <ColorPicker
                            type="color"
                            :hex="tagInfo.color"
                            :rgba="tagInfo.color"
                            :themeColor="themeColor"
                            :show-opacity="false"
                            @change="changeColor"
                        />
                    </a-form-item>
                </a-col>
                <a-col :span="20">
                    <a-form-item
                        name="name"
                        :rules="[
                            {
                                required: true,
                                message:$t('components.editTag.984859-2')
                            },
                            {
                                max: 16,
                                message: $t('components.editTag.984859-3'),
                            },
                        ]"
                    >
                        <a-input
                            v-model:value="tagInfo.name"
                            :placeholder="$t('components.editTag.984859-2')"
                        ></a-input>
                    </a-form-item>
                </a-col>
            </a-row>
        </a-form>
    </a-modal>
</template>

<script setup lang="ts">
import { saveTag, saveTagsColor, getTagsColor } from '@authentication-manager-ui/api/system/calendar';
import { onlyMessage, randomString } from '@jetlinks-web-core/utils';
import ColorPicker from 'colorpicker-v3';
import 'colorpicker-v3/style.css';
import { useI18n } from 'vue-i18n';

defineOptions({ name: 'CalendarEditTag' })

const { t: $t } = useI18n();
const props = defineProps({
    editType: {
        type: String,
        default: 'add',
    },
    editData: {
        type: Object,
        default: () => ({}),
    },
});
const emit = defineEmits(['closeEditTag', 'refresh']);
const tagInfo = reactive({
    color: '#000000',
    name: '',
});
const form = ref();
const colorData = ref<Record<string, string>>({});
const changeColor = ({ rgba }: { rgba: string }) => {
    tagInfo.color = rgba;
};
const loading = ref(false)
const colorLoading = ref(true)
const colorError = ref(false)
const themeColor =  [
    '#69B1FF',
    '#5CDBD3',
    '#FFAF6E',
    '#85A5FF',
    '#F4D160',
    '#95DE64',
    '#B37FEB',
    '#FFEC3D',
    '#FF7875',
    '#FF85C0'
]
const tagId = props.editType === 'add' ? randomString() : props.editData.id
const submit = async () => {
    if (loading.value || colorLoading.value || colorError.value) return
    loading.value = true
    try {
        if (!form.value || !tagId) return
        if (!await form.value.validate().then(() => true, () => false)) return
        const id = tagId
        const res = await saveTag({ id, name: tagInfo.name })
        if (!res.success) throw new Error()
        const colors = { ...colorData.value, [id]: tagInfo.color }
        const saveRes = await saveTagsColor(colors)
        if (!saveRes.success) throw new Error()
        onlyMessage($t('components.editTag.984859-4'))
        emit('refresh')
    } catch {
        onlyMessage($t('save.index.551811-19'), 'error')
    } finally {
        loading.value = false
    }
};
//获取全量标签颜色 保存接口是覆盖
const queryTagsColor = async () => {
    colorLoading.value = true
    colorError.value = false
    try {
        const res = await getTagsColor()
        if (!res.success || !res.result || typeof res.result !== 'object' || Array.isArray(res.result)) throw new Error()
        colorData.value = res.result
    } catch {
        colorError.value = true
    } finally {
        colorLoading.value = false
    }
};
onMounted(() => {
    queryTagsColor();
    if (props.editType === 'edit') {
        tagInfo.color = props.editData?.color || '#000000';
        tagInfo.name = props.editData?.name || '';
    }
});
</script>
<style scoped lang="less"></style>
