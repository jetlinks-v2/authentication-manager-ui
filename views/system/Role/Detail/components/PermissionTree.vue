<template>
  <a-spin :spinning="loading || validating || saving">
    <div class="role-permission-content">
      <a-alert v-if="loadError || scopeChanged" :type="scopeChanged ? 'warning' : 'error'" show-icon
        :message="$t(scopeChanged ? 'Role.globalPermissions.scopeChanged' : 'Role.globalPermissions.loadFailed')">
        <template #action><a-button :loading="loading" @click="load">{{ $t('ProjectApplication.list.retry') }}</a-button></template>
      </a-alert>
      <div v-if="showGroupSegmented" class="role-permission-groups">
        <a-segmented
          v-model:value="activeGroupKey"
          :options="groupOptions"
          :aria-label="$t('Role.globalPermissions.groupSwitch')"
        >
          <template #label="{ payload }">
            <span class="role-permission-groups__item">
              <span class="role-permission-groups__label">{{ payload.label }}</span>
              <span
                class="role-permission-groups__count"
                :class="{ 'is-zero': payload.selected === 0 }"
              >
                {{ payload.selected }}/{{ payload.total }}
              </span>
            </span>
          </template>
        </a-segmented>
      </div>
      <MenuAssetPermissionEditor
        :context="editor"
        :columns="columns"
        :readonly="!canSave || saving"
        :show-asset-permissions="isNoCommunity"
        height="60vh"
      />
    </div>
  </a-spin>
</template>

<script setup lang="ts">
import { MenuAssetPermissionEditor } from '@jetlinks-web-core/components'
import { useGlobalRolePermissions } from './useGlobalRolePermissions'

defineOptions({ name: 'RolePermissionTree' })
withDefaults(defineProps<{ saving?: boolean }>(), { saving: false })
const {
  editor,
  columns,
  loading,
  validating,
  loadError,
  scopeChanged,
  canSave,
  load,
  onSave,
  isNoCommunity,
  activeGroupKey,
  groupOptions,
  showGroupSegmented,
} = useGlobalRolePermissions()
defineExpose({ onSave, load, canSave })
</script>

<style scoped lang="less">
.role-permission-content {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.role-permission-groups {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  min-width: 0;
  overflow-x: auto;
}

.role-permission-groups__item {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
  white-space: nowrap;
}

.role-permission-groups__count {
  font-size: var(--fs-12);
  font-variant-numeric: tabular-nums;
  color: var(--text-color-secondary);

  &.is-zero {
    color: var(--text-color-disabled);
  }
}
</style>
