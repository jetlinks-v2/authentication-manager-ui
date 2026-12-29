<template>
    <a-modal
        class="edit-permission-dialog-container"
        :title="$t('components.EditPermissionDialog.173936-0')"
        :width="500"
        @ok="confirm"
        :maskClosable="false"
        :confirmLoading="loading"
        open
        @cancel="emits('update:visible', false)"
    >
        <div class="alert-info">
            <a-space>
                <AIcon type="ExclamationCircleOutlined" />
                <span>{{ $t('components.EditPermissionDialog.173936-1') }}</span>
            </a-space>
        </div>
        <div style="margin-top: 0.3125rem">
            <span>{{ $t('components.EditPermissionDialog.173936-4') }}</span>
            <a-checkbox-group
                v-model:value="form.permission"
                :options="options"
            />
        </div>
    </a-modal>
</template>

<script setup lang="ts">
import type { dictType, optionsType } from '../typings';
import { updatePermission_api } from '@authentication-manager-ui/api/system/department';
import { onlyMessage } from '@jetlinks-web-core/utils/comm';
import { useI18n } from 'vue-i18n';

const { t: $t } = useI18n();
const emits = defineEmits(['confirm', 'update:visible']);
const props = defineProps<{
    visible: boolean;
    ids: string[];
    permissionList: string[];
    parentId: string;
    allPermission: dictType;
    assetType: 'product' | 'device';
    defaultPermission: string[];
}>();
// 弹窗相关
const loading = ref(false);
const confirm = () => {
    loading.value = true;
    updatePermission_api(props.assetType, props.parentId, form)
        .then(() => {
            onlyMessage($t('components.EditPermissionDialog.173936-5'));
            emits('confirm');
            emits('update:visible', false);
        })
        .finally(() => (loading.value = false));
};

const form = reactive({
    assetIdList: [...props.ids],
    permission: Array.isArray(props.defaultPermission) && props.defaultPermission?.length ? props.defaultPermission : ['read'],
});

const options = computed(() => {
    const result: optionsType = [];
    props.allPermission.forEach((item) => {
        result.push({
            label: item.name,
            value: item.id,
            disabled: item.id === 'read',
        });
    });
    return result;
});
</script>

<style scoped lang="less">
.alert-info {
    background: var(--bg-hover);
    border-radius: 0.125rem;
    padding: 0.375rem;
    color: var(--text-color-secondary);
}
</style>
