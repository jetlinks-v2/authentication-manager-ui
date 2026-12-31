<template>
  <IconValueEditor
    :model-value="modelValue"
    :preview-size="56"
    :preview-fallback="fallback"
    @update:model-value="emit('update:modelValue', $event)"
    @crop-visible-change="emit('cropVisibleChange', $event)"
    @crop-interact-busy="emit('cropInteractBusy', $event)"
    @library-visible-change="emit('libraryVisibleChange', $event)"
  >
    <template #color>
      <div class="template-palette">
        <ColorPicker
          :hex="hexColor"
          :rgba="currentColor"
          :show-opacity="false"
          :btn-style="{ width: '2.5rem', height: '2.5rem' }"
          @change="selectColor"
        />
        <span>{{ currentColor }}</span>
      </div>
    </template>
  </IconValueEditor>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import ColorPicker from 'colorpicker-v3'
import 'colorpicker-v3/style.css'
import { IconValueEditor, formatIconValueColor, parseIconValue } from '@jetlinks-web-core/components/IconValue'

const DEFAULT_PALETTE_COLOR = '#2563eb'

const props = defineProps({
  modelValue: { type: String, default: '' },
  fallback: { type: String, default: '' },
})
const emit = defineEmits<{
  'update:modelValue': [value: string]
  cropVisibleChange: [value: boolean]
  cropInteractBusy: [value: boolean]
  libraryVisibleChange: [value: boolean]
}>()

const parsed = computed(() => parseIconValue(props.modelValue))
const currentColor = computed(() => (parsed.value.kind === 'color' ? parsed.value.color : DEFAULT_PALETTE_COLOR))
const hexColor = computed(() => (/^#[\da-f]{3,8}$/i.test(currentColor.value) ? currentColor.value : DEFAULT_PALETTE_COLOR))

// 调色即回填，保留已有色块标签；打开调色板不会自动改写旧图标。
const selectColor = ({ hex }: { hex: string }) => {
  emit('update:modelValue', formatIconValueColor(hex, parsed.value.kind === 'color' ? parsed.value.label : undefined))
}
</script>

<style scoped lang="less">
.template-palette {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  padding-block: var(--space-2);

  > span {
    color: var(--text-color-muted);
    font-family: var(--font-mono);
    font-size: var(--fs-12);
  }

  // colorpicker-v3 内联弹层需浮于同表单内后续控件之上，但低于外层弹窗容器。
  :deep(.zs-color-picker-panel__visible) {
    z-index: 20;
  }
}
</style>
