<template>
    <a-modal
        open
        :title="$t('components.ChooseIconDialog.390527-0')"
        width="min(800px, calc(100vw - 48px))"
        :mask-closable="false"
        @cancel="emits('close')"
        @ok="confirm"
    >
        <a-radio-group v-model:value="selected" class="radio">
            <a-radio-button
                v-for="typeStr in iconKeys"
                :value="typeStr"
                :key="typeStr"
                :class="{ active: selected === typeStr }"
            >
                <AIcon :type="typeStr" />
            </a-radio-button>
        </a-radio-group>
    </a-modal>
</template>

<script setup lang="ts">
import iconKeys from './fields';

defineOptions({ name: 'MenuChooseIconDialog' })

const emits = defineEmits(['save', 'close']);

const confirm = () => {
    emits('save', selected.value);
};

const selected = ref<string>('');
</script>

<style lang="less" scoped>
.radio {
    display: grid;
    grid-gap: 1.25rem;
    grid-template-columns: repeat(6, 1fr);
    max-height: min(31.25rem, calc(100dvh - 16rem));
    overscroll-behavior: contain;
    overflow-y: auto;

    .ant-radio-button-wrapper {
        display: flex;
        align-items: center;
        justify-content: center;
        height: 6.25rem;
        font-size: var(--fs-40);
        border: 0.125rem solid var(--line);
        border-radius: 0.125rem;
        cursor: pointer;

        &.active {
            color: var(--primary-color);
            border-color: var(--primary-color);
        }
    }
}
</style>
