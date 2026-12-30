<template>
  <div class="left-contain">
    <header class="left-contain__header"><strong>{{ $t('RoleLeft.index.507330-8') }}</strong></header>
    <a-input v-model:value="searchValue" class="left-contain__search" allow-clear
      :placeholder="searchPlaceholder" @change="expandSearchResults">
      <template #suffix><AIcon type="SearchOutlined" /></template>
    </a-input>
    <a-alert v-if="groupError" type="error" show-icon
      :message="$t('Role.application.groupLoadFailed')">
      <template #action>
        <a-button size="small" @click="loadGroups">{{ $t('ProjectApplication.list.retry') }}</a-button>
      </template>
    </a-alert>
    <div class="listBox">
      <a-skeleton v-if="groupLoading && !treeData.length" active :paragraph="{ rows: 7 }" />
      <AutoTree v-else-if="treeData.length" v-model:expandedKeys="expandedKeys" :selected-keys="selectedKeys"
          :tree-data="treeData" :field-names="{ title: 'name', key: 'key', children: 'children' }"
          :show-line="{ showLeafIcon: false }" block-node @select="onSelect">
          <template #title="node">
            <div v-if="node.group && editingId === node.group.id" class="editingItem" @click.stop>
              <AIcon class="treeItem__icon" type="icon-moren" />
              <a-input ref="inputRef" v-model:value="editName" :maxlength="64" :disabled="saving"
                @blur="saveGroup(node.group)" @press-enter="saveGroup(node.group)" @keydown.esc="cancelEdit" />
            </div>
            <div v-else class="treeItem">
              <div class="itemText">
                <AIcon class="treeItem__icon" :type="node.kind === 'global' ? 'icon-jiaose' : 'icon-moren'" />
                <j-ellipsis style="flex: 1; min-width: 0">{{ node.name }}</j-ellipsis>
              </div>
              <div v-if="node.kind === 'group' && node.group.id !== 'default_group'" class="treeItem__actions" @click.stop>
                <j-permission-button type="link" danger size="small"
                  has-permission="system/Role:delete"
                  :tooltip="{ title: $t('RoleLeft.index.507330-3') }"
                  :pop-confirm="{ title: $t('RoleLeft.index.507330-2'), onConfirm: () => removeGroup(node.group) }">
                  <AIcon type="DeleteOutlined" />
                </j-permission-button>
                <j-permission-button type="link" size="small"
                  has-permission="system/Role:update"
                  :tooltip="{ title: $t('RoleLeft.index.507330-4') }"
                  @click="editGroup(node.group)"><AIcon type="EditOutlined" /></j-permission-button>
              </div>
            </div>
          </template>
      </AutoTree>
      <CloudEmpty v-else-if="!groupLoading && !groupError" />
    </div>
    <j-permission-button v-if="scope.kind !== 'application'" class="left-contain__create" block
      has-permission="system/Role:add"
      :disabled="Boolean(editingId) || groupLoading || groupError" @click="addGroup">
      <template #icon><AIcon type="PlusOutlined" /></template>{{ $t('RoleLeft.index.507330-1') }}
    </j-permission-button>
  </div>
</template>

<script setup lang="ts">
import type { PropType } from 'vue'
import type { RoleScope } from '../roleScope'
import { useRoleNavigation } from './useRoleNavigation'

defineOptions({ name: 'RoleLeft' })
const props = defineProps({ scope: { type: Object as PropType<RoleScope>, required: true } })
const emit = defineEmits<{ select: [scope: RoleScope] }>()
const { treeData, selectedKeys, expandedKeys, groupLoading,
  groupError, searchValue, searchPlaceholder, editingId, editName, saving, inputRef,
  loadGroups, onSelect, addGroup, editGroup, cancelEdit, saveGroup, removeGroup,
  expandSearchResults } = useRoleNavigation(props, scope => emit('select', scope))
</script>

<style lang="less" scoped>
.left-contain {
	height: 100%;
  display: flex;
  flex-direction: column;
	gap: var(--space-4);

	&__header {
		display: flex;
		flex: 0 0 auto;
		align-items: center;
		min-height: 0;

		strong {
			color: var(--text-color);
			font-size: var(--fs-18);
			font-weight: 600;
			line-height: 1.5;
		}
	}

	&__search,
	&__create {
		flex: 0 0 auto;
	}
}

.treeItem {
	display: flex;
	justify-content: space-between;

	&__actions {
		display: none;
		flex-shrink: 0;
		align-items: center;
	}

	&:hover .treeItem__actions {
		display: flex;
	}

	.itemText {
		display: flex;
		flex: 1;
		min-width: 0;
		align-items: center;
		gap: var(--space-1);
		line-height: 2rem;
	}
}

.parentText,
.editingItem {
	display: flex;
	align-items: center;
	gap: var(--space-1);
}

.parentText {
	flex: 1;
	min-width: 0;
}

.treeItem__icon {
	flex: none;
	color: var(--text-color-secondary);
}

.listBox {
	flex: 1;
	min-height: 0;
	overflow: auto;
	overscroll-behavior: contain;
}
</style>
