<template>
  <a-menu @click="handleClick">
    <a-menu-item key="view">
      <AIcon type="FileTextOutlined" /> {{ t('Department.organization.viewInformation') }}
    </a-menu-item>
    <a-menu-item key="edit" :disabled="!canUpdate">
      <AIcon type="EditOutlined" /> {{ t('components.LeftTree.755653-2') }}
    </a-menu-item>
    <a-menu-item key="add" :disabled="!canAdd || !canAddChild">
      <AIcon type="PlusOutlined" /> {{ t('components.LeftTree.755653-3') }}
    </a-menu-item>
    <a-menu-divider />
    <a-menu-item key="delete" danger :disabled="!canDelete">
      <AIcon type="DeleteOutlined" /> {{ t('components.LeftTree.755653-4') }}
    </a-menu-item>
  </a-menu>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { usePermission } from '@jetlinks-web-core/hooks'

export type OrganizationNodeAction = 'view' | 'edit' | 'add' | 'delete'

defineOptions({ name: 'OrganizationNodeMenu' })

const props = defineProps<{ canAddChild: boolean }>()
const emit = defineEmits<{ action: [key: OrganizationNodeAction] }>()
const { t } = useI18n()
const { hasPerm: canAdd } = usePermission('system/Department:add')
const { hasPerm: canUpdate } = usePermission('system/Department:update')
const { hasPerm: canDelete } = usePermission('system/Department:delete')

function handleClick({ key }: { key: string | number }) {
  if (key === 'view') {
    emit('action', 'view')
  } else if (key === 'edit' && canUpdate.value) {
    emit('action', 'edit')
  } else if (key === 'add' && canAdd.value && props.canAddChild) {
    emit('action', 'add')
  } else if (key === 'delete' && canDelete.value) {
    emit('action', 'delete')
  }
}
</script>
