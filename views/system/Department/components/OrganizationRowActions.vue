<template>
  <a-dropdown v-model:open="open" :trigger="['click']" placement="bottomRight">
    <a-button class="organization-row-actions" :class="{ 'is-open': open }" size="small" type="text"
      :aria-label="t('Department.organization.moreActions', { name })" aria-haspopup="menu" :aria-expanded="open"
      @click.stop @keydown.stop>
      <AIcon type="EllipsisOutlined" />
    </a-button>
    <template #overlay>
      <a-menu>
        <a-menu-item key="view" @click="selectAction('view')">
          <AIcon type="FileTextOutlined" /> {{ t('Department.organization.viewInformation') }}
        </a-menu-item>
        <a-menu-item key="edit">
          <j-permission-button type="text" has-permission="system/Department:update" @click="selectAction('edit')">
            <AIcon type="EditOutlined" /> {{ t('components.LeftTree.755653-2') }}
          </j-permission-button>
        </a-menu-item>
        <a-menu-item key="add">
          <j-permission-button type="text" has-permission="system/Department:add" :disabled="!canAddChild" @click="selectAction('add')">
            <AIcon type="PlusOutlined" /> {{ t('components.LeftTree.755653-3') }}
          </j-permission-button>
        </a-menu-item>
        <a-menu-divider />
        <a-menu-item key="delete">
          <j-permission-button type="text" has-permission="system/Department:delete" danger @click="selectAction('delete')">
            <AIcon type="DeleteOutlined" /> {{ t('components.LeftTree.755653-4') }}
          </j-permission-button>
        </a-menu-item>
      </a-menu>
    </template>
  </a-dropdown>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
type Action = 'view' | 'edit' | 'add' | 'delete'
defineProps<{ name: string; canAddChild: boolean }>()
const emit = defineEmits<{ action: [key: Action] }>()
const { t } = useI18n()
const open = ref(false)
function selectAction(key: Action) {
  open.value = false
  emit('action', key)
}
</script>

<style lang="less" scoped>
.organization-row-actions { opacity: 0; pointer-events: none; flex: none; }
.department-tree-item-content:hover .organization-row-actions,
.department-tree-item-content:focus-within .organization-row-actions,
.organization-row-actions.is-open { opacity: 1; pointer-events: auto; }
@media (hover: none) {
  .organization-row-actions { opacity: 1; pointer-events: auto; }
}
</style>
