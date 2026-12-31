<template>
  <a-dropdown v-model:open="open" :trigger="['click']" placement="bottomRight">
    <a-tooltip :title="t('Department.organization.moreActions', { name })">
      <a-button
        class="organization-row-actions"
        size="small"
        type="text"
        :aria-label="t('Department.organization.moreActions', { name })"
        aria-haspopup="menu"
        :aria-expanded="open"
        @click.stop
        @keydown.stop
      >
        <AIcon type="EllipsisOutlined" aria-hidden="true" />
      </a-button>
    </a-tooltip>
    <template #overlay>
      <OrganizationNodeMenu :can-add-child="canAddChild" @action="selectAction" />
    </template>
  </a-dropdown>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import OrganizationNodeMenu, { type OrganizationNodeAction } from './OrganizationNodeMenu.vue'

defineOptions({ name: 'OrganizationRowActions' })

defineProps<{ name: string; canAddChild: boolean }>()
const emit = defineEmits<{ action: [key: OrganizationNodeAction] }>()
const { t } = useI18n()
const open = ref(false)

function selectAction(key: OrganizationNodeAction) {
  open.value = false
  emit('action', key)
}
</script>

<style lang="less" scoped>
.organization-row-actions {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  padding: 0;
  flex: none;
}
</style>
