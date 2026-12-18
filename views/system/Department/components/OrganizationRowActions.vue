<template>
  <a-dropdown v-model:open="open" :trigger="['click']" placement="bottomRight">
    <a-button class="organization-row-actions" :class="{ 'is-open': open }" size="small" type="text"
      :aria-label="t('Department.organization.moreActions', { name })" aria-haspopup="menu" :aria-expanded="open"
      @click.stop @keydown.stop>
      <AIcon type="EllipsisOutlined" />
    </a-button>
    <template #overlay>
      <a-menu @click="selectAction">
        <a-menu-item key="view">
          <AIcon type="FileTextOutlined" /> {{ t('Department.organization.viewInformation') }}
        </a-menu-item>
        <a-menu-item v-if="canEdit" key="edit">
          <AIcon type="EditOutlined" /> {{ t('components.LeftTree.755653-2') }}
        </a-menu-item>
        <a-menu-item v-if="canAdd && canAddChild" key="add">
          <AIcon type="PlusOutlined" /> {{ t('components.LeftTree.755653-3') }}
        </a-menu-item>
        <a-menu-divider v-if="canDelete" />
        <a-menu-item v-if="canDelete" key="delete" danger>
          <AIcon type="DeleteOutlined" /> {{ t('components.LeftTree.755653-4') }}
        </a-menu-item>
      </a-menu>
    </template>
  </a-dropdown>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { usePermission } from '@jetlinks-web/hooks'
import type { MenuProps } from 'ant-design-vue'

type Action = 'view' | 'edit' | 'add' | 'delete'
defineProps<{ name: string; canAddChild: boolean }>()
const emit = defineEmits<{ action: [key: Action] }>()
const { t } = useI18n()
const { hasPerm: canEdit } = usePermission('system/Department:update')
const { hasPerm: canAdd } = usePermission('system/Department:add')
const { hasPerm: canDelete } = usePermission('system/Department:delete')
const open = ref(false)

const selectAction: MenuProps['onClick'] = ({ key, domEvent }) => {
  domEvent.stopPropagation()
  open.value = false
  if (key === 'view' || key === 'edit' || key === 'add' || key === 'delete') emit('action', key)
}
</script>

<style scoped>
.organization-row-actions { opacity: 0; pointer-events: none; flex: none; }
.department-tree-item-content:hover .organization-row-actions,
.department-tree-item-content:focus-within .organization-row-actions,
.organization-row-actions.is-open { opacity: 1; pointer-events: auto; }
@media (hover: none) {
  .organization-row-actions { opacity: 1; pointer-events: auto; }
}
</style>
