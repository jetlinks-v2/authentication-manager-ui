<template>
  <div class="person-selection">
    <a-tag v-for="item in selected" :key="item.id" color="processing" class="person-selection__tag">
      <AIcon v-if="icon" :type="icon" />
      <span>{{ item.name }}</span>
      <a-button v-if="!blocked && !lockedIds?.has(item.id)" type="text" size="small" class="person-selection__remove"
        :title="t('Department.person.removeSelection', { name: item.name })"
        :aria-label="t('Department.person.removeSelection', { name: item.name })" @click="remove(item.id)">
        <template #icon><AIcon type="CloseOutlined" /></template>
      </a-button>
    </a-tag>
    <a-popover :open="open" placement="bottomLeft" trigger="click" @open-change="setOpen">
      <template #content>
        <div ref="panel" class="person-selection__picker" role="dialog" :aria-label="addLabel" tabindex="-1"
          @keydown.esc.stop.prevent="closePicker">
          <Form.ItemRest>
            <slot name="picker" :set-value="setValue" :close="closePicker" />
          </Form.ItemRest>
        </div>
      </template>
      <a-button :id="id" ref="addButton" size="small" shape="round" :loading="loading" :disabled="blocked"
        :aria-label="addLabel" aria-haspopup="dialog" :aria-expanded="open" @keydown.esc="onTriggerEscape">
        <template #icon><AIcon type="PlusOutlined" /></template>
        {{ addLabel }}
      </a-button>
    </a-popover>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { Form } from 'ant-design-vue'
import { useI18n } from 'vue-i18n'

const props = defineProps<{
  value: string[]
  labels: ReadonlyMap<string, string>
  lockedIds?: ReadonlySet<string>
  addLabel: string
  icon?: string
  loading?: boolean
  disabled?: boolean
}>()
const emit = defineEmits<{ 'update:value': [ids: string[]] }>()
const { t } = useI18n()
const { id, onFieldChange } = Form.useInjectFormItemContext()
const addButton = ref<{ $el: HTMLButtonElement }>()
const panel = ref<HTMLElement>()
const open = ref(false)
const blocked = computed(() => props.disabled || props.loading)
const selected = computed(() => props.value.map(id => ({ id, name: props.labels.get(id) ?? id })))

watch(blocked, (disabled) => { if (disabled) open.value = false })
watch([open, panel], ([expanded, element]) => {
  if (expanded) element?.focus()
}, { flush: 'post' })

function setOpen(expanded: boolean) {
  open.value = expanded && !blocked.value
}

function closePicker() {
  open.value = false
  addButton.value?.$el.focus()
}

function onTriggerEscape(event: KeyboardEvent) {
  if (!open.value) return
  event.stopPropagation()
  closePicker()
}

function setValue(keys: (string | number | boolean)[]) {
  if (blocked.value) return
  emit('update:value', keys.filter((key): key is string => typeof key === 'string'))
  onFieldChange()
}

function remove(id: string) {
  setValue(props.value.filter(value => value !== id))
  closePicker()
}
</script>

<style lang="less" scoped>
.person-selection {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: .375rem;
  min-height: 1.75rem;
}
.person-selection__tag {
  display: inline-flex;
  align-items: center;
  max-width: 100%;
  min-height: 1.75rem;
  margin: 0;
  padding-inline: .625rem .375rem;
  border-radius: var(--r-pill, 999px);
  gap: .375rem;
  white-space: normal;
  overflow-wrap: anywhere;
}
.person-selection__remove.ant-btn {
  flex: none;
  width: 1.25rem;
  height: 1.25rem;
  padding: 0;
  color: inherit;
  background: transparent;
}
.person-selection__picker {
  width: min(16rem, calc(100vw - 3rem));
  max-height: 15rem;
  overflow: auto;
  overscroll-behavior: contain;
}
.person-selection__picker :deep(.ant-tree-title) { overflow-wrap: anywhere; }
</style>
