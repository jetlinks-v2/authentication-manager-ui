<template>
  <aside class="personnel-positions" :aria-label="text('positions.directory')">
    <h2 class="personnel-positions__heading">{{ text('positions.directory') }}</h2>
    <a-input v-model:value="manager.search.value" :placeholder="text('positions.search')" :aria-label="text('positions.search')" allow-clear>
      <template #suffix><AIcon type="SearchOutlined" /></template>
    </a-input>
    <a-alert v-if="manager.error.value" type="error" show-icon :message="manager.error.value"><template #action><a-button :loading="manager.loading.value" @click="manager.reload">{{ text('common.retry') }}</a-button></template></a-alert>
    <div class="personnel-positions__list">
      <a-spin :spinning="manager.loading.value">
        <a-tree block-node :tree-data="[{ key: ALL_POSITIONS, title: text('positions.allPeople') }, { key: UNASSIGNED_POSITION, title: text('positions.unassignedPeople') }, ...manager.nodes.value]" :selected-keys="selected ? [selected] : []" @select="keys => keys.length && emit('select', String(keys[0]))">
          <template #title="node">
            <span v-if="node.position" class="personnel-positions__node" :data-position-id="node.key">
              <AIcon type="IdcardOutlined" class="personnel-positions__icon" aria-hidden="true" />
              <span class="personnel-positions__name" :title="node.position.name" @click.stop="emit('select', String(node.key))" @keydown.stop>
                <InputEditable :value="node.position.name" :label="text('positions.editName')" :max-length="128" size="small"
                  :error="manager.inlineErrors.value[node.key]" :disabled="!manager.canSave.value || !node.position.writable || manager.saving.value"
                  :save="value => manager.update(node.position, { name: value })" />
              </span>
              <a-tag v-if="!node.position.enabled" class="personnel-positions__disabled">{{ text('status.disabled') }}</a-tag>
              <span class="personnel-positions__actions" @click.stop @keydown.stop>
                <PermissionButton type="link" size="small" :has-permission="manager.canSave.value"
                  :disabled="!node.position.writable || manager.saving.value"
                  :aria-label="text(node.position.enabled ? 'positions.disable' : 'positions.enable')"
                  :tooltip="{ title: text(node.position.enabled ? 'positions.disable' : 'positions.enable'), trigger: ['hover', 'focus'] }"
                  @click="manager.toggle(node.position)">
                  <template #icon><AIcon :type="node.position.enabled ? 'StopOutlined' : 'PlayCircleOutlined'" /></template>
                </PermissionButton>
                <PermissionButton type="link" size="small" danger :has-permission="manager.canDelete.value"
                  :disabled="!node.position.deletable || manager.saving.value" :aria-label="text('catalog.delete')"
                  :tooltip="{ title: text('catalog.delete'), trigger: ['hover', 'focus'] }"
                  @click="manager.remove(node.position)">
                  <template #icon><AIcon type="DeleteOutlined" /></template>
                </PermissionButton>
              </span>
            </span>
            <span v-else class="personnel-positions__node">
              <AIcon :type="node.key === ALL_POSITIONS ? 'TeamOutlined' : 'UserOutlined'" class="personnel-positions__icon" aria-hidden="true" />
              {{ node.title }}
            </span>
          </template>
        </a-tree>
        <CloudEmpty v-if="!manager.loading.value && !manager.error.value && !manager.nodes.value.length" :description="text(manager.search.value ? 'positions.noResults' : 'positions.empty')" />
      </a-spin>
    </div>
    <div v-if="current" class="personnel-positions__details">
      <span class="personnel-positions__code">{{ text('positions.code') }}：{{ current.code }}</span>
      <InputEditable :value="current.description || ''" :label="text('positions.editDescription')" :max-length="2000" :disabled="!manager.canSave.value || !current.writable || manager.saving.value" :save="value => manager.update(current!, { description: value })" />
    </div>
    <PermissionButton :has-permission="manager.canSave.value" :no-permission-title="text('config.api.noSavePermission')" block :disabled="manager.saving.value" @click="manager.create"><AIcon type="PlusOutlined" />{{ text('positions.create') }}</PermissionButton>
    <PositionEditor v-if="manager.draft.value" :form="manager.draft.value" :saving="manager.saving.value" :error="manager.formError.value" :text="text" @close="manager.close" @save="manager.save" />
  </aside>
</template>
<script setup lang="ts">
import { computed } from 'vue'
import InputEditable from '@jetlinks-web-core/components/Editable/InputEditable.vue'
import CloudEmpty from '@jetlinks-web-core/components/CloudEmpty/index.vue'
import PermissionButton from '@jetlinks-web-core/components/PermissionButton'
import PositionEditor from './PositionEditor.vue'
import type { usePositions } from './usePositions'
import { ALL_POSITIONS, UNASSIGNED_POSITION } from './personnelPositionFilter'
const props = defineProps<{ manager: ReturnType<typeof usePositions>; selected: string }>()
const emit = defineEmits<{ (event: 'select', id: string): void }>()
const text = props.manager.text
const current = computed(() => props.manager.rows.value.find(row => row.id === props.selected))
</script>
<style scoped>
.personnel-positions { display: flex; flex-direction: column; gap: var(--space-4); height: 100%; min-height: 0; }
.personnel-positions__heading { flex: none; margin: 0; color: var(--jet-theme-text-title); font-size: var(--fs-18); font-weight: 600; line-height: var(--lh-24); }
.personnel-positions__list { flex: 1; min-height: 0; overflow: auto; }
.personnel-positions :deep(.ant-tree-title) { display: block; }
.personnel-positions :deep(.ant-tree-switcher-noop) { display: none; }
.personnel-positions__node { display: flex; align-items: center; gap: var(--space-1); min-width: 0; min-height: var(--space-8); }
.personnel-positions__icon { flex: none; color: var(--jet-theme-text-secondary); }
.personnel-positions__name { flex: 1; min-width: 0; }
.personnel-positions__name :deep(.input-editable) { width: 100%; grid-template-columns: minmax(0, 1fr) auto; }
/* 岗位名用于选择列表范围，铅笔按钮用于行内改名。 */
.personnel-positions__name :deep(.input-editable__text) { pointer-events: none; }
.personnel-positions__actions { display: flex; align-items: center; flex: none; gap: var(--space-1); }
.personnel-positions__disabled { margin: 0; font-size: var(--fs-12); }
.personnel-positions__details { display: flex; flex-direction: column; gap: var(--space-2); border-top: 1px solid var(--line); padding-top: var(--space-3); overflow-wrap: anywhere; }
.personnel-positions__code { color: var(--jet-theme-text-secondary); font-size: var(--fs-12); }
@media (max-width: 680px) {
  .personnel-positions { height: auto; max-height: 22rem; padding-bottom: var(--space-4); border-bottom: 1px solid var(--line); }
  .personnel-positions__actions :deep(.ant-btn) { min-width: 44px; min-height: 44px; }
}
</style>
