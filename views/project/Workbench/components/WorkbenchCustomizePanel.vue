<template>
  <a-popover
    v-if="blocks.length"
    v-model:open="expanded"
    trigger="click"
    placement="bottomRight"
  >
    <template #content>
      <div class="wb2-customize__panel" @keydown.esc="expanded = false">
        <div v-for="block in blocks" :key="block.key" class="wb2-customize__row">
          <span>{{ $t(block.labelKey) }}</span>
          <a-switch
            size="small"
            :checked="isVisible(block.key)"
            :aria-label="$t('projectWorkbench.customize.toggleAria', { name: $t(block.labelKey) })"
            @change="(checked) => emit('toggle', block.key, Boolean(checked))"
          />
        </div>
      </div>
    </template>
    <button
      type="button"
      class="wb2-link-btn wb2-customize__trigger"
      :aria-expanded="expanded"
      @keydown.esc="expanded = false"
    >
      <AIcon type="SettingOutlined" aria-hidden="true" />
      <span>{{ $t('projectWorkbench.customize.title') }}</span>
      <em v-if="hiddenCount > 0">
        {{ $t('projectWorkbench.customize.hiddenCount', { count: hiddenCount }) }}
      </em>
    </button>
  </a-popover>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { AIcon } from '@jetlinks-web/components'
import { isWorkbenchBlockVisible } from '../services/workbenchHelpers'
import type {
  WorkbenchHideableBlockDefinition,
  WorkbenchHideableBlockKey,
} from '../types'

defineOptions({ name: 'WorkbenchCustomizePanel' })

const props = defineProps<{
  blocks: readonly WorkbenchHideableBlockDefinition[]
  hiddenBlocks: Partial<Record<WorkbenchHideableBlockKey, boolean>>
}>()

const emit = defineEmits<{
  toggle: [key: WorkbenchHideableBlockKey, visible: boolean]
}>()

const { t: $t } = useI18n()
const expanded = ref(false)

const isVisible = (key: WorkbenchHideableBlockKey): boolean => (
  isWorkbenchBlockVisible(props.hiddenBlocks, key)
)

const hiddenCount = computed(() => (
  props.blocks.filter(block => !isVisible(block.key)).length
))
</script>
