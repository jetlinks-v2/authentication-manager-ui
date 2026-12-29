<template>
  <div class="role-permiss-container">
    <div class="card">
      <a-flex align="center" gap="small">
        <TitleComponent :data="$t('Permission.index.071527-0')" />
        <DocumentHelp code="system/Role" help-key="permissions.scope" />
      </a-flex>
      <a-alert v-if="application?.scope.isExternal" type="info" show-icon :message="$t('Role.application.externalPermissions')" />
      <ApplicationRolePermissions v-else-if="application" :state="permissions" :show-asset-permissions="isNoCommunity" height="60vh" />
      <PermissionTree v-else ref="permissionTreeRef" :saving="loading" />
      <div class="role-bottom">
        <j-permission-button
            has-permission="system/Role:update"
            type="primary"
            :loading="loading"
            :disabled="!canSave"
            @click="clickSave"
        >{{ $t('Permission.index.071527-1') }}</j-permission-button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { Modal } from 'ant-design-vue'
import { useI18n } from 'vue-i18n'
import { useRegisterDetailLeaveGuard } from '@jetlinks-web-core/components'
import DocumentHelp from '@jetlinks-web-core/components/DocumentHelp'
import PermissionTree from '../components/PermissionTree.vue'
import ApplicationRolePermissions from '@authentication-manager-ui/components/ApplicationRolePermissions/index.vue'
import type { PropType } from 'vue'
import type { ApplicationRoleDetail } from '../useRoleDetail'
import { useRolePermission } from './useRolePermission'

defineOptions({ name: 'RolePermission' })

const props = defineProps({ application: { type: Object as PropType<ApplicationRoleDetail>, default: undefined } })
const { permissionTreeRef, permissions, loading, canSave, clickSave: save, isNoCommunity } = useRolePermission(props)
const { t } = useI18n()
const initialized = computed(() => props.application
  ? permissions.initialized.value : permissionTreeRef.value?.initialized)
const snapshot = () => JSON.stringify(props.application
  ? permissions.editor.getSnapshot() : permissionTreeRef.value?.getSnapshot())
let original: string | undefined
watch(initialized, ready => {
  if (ready) original = snapshot()
}, { immediate: true, flush: 'sync' })

async function clickSave() {
  if (!canSave.value || loading.value) return
  const submitted = snapshot()
  // Application grants reload their authoritative snapshot after a successful save.
  if (await save()) original = submitted
}

useRegisterDetailLeaveGuard(() => {
  if (loading.value) return false
  if (!initialized.value || original === snapshot()) return true
  return new Promise<boolean>(resolve => Modal.confirm({
    title: t('SystemList.discardChanges'),
    onOk: () => resolve(true),
    onCancel: () => resolve(false),
  }))
})
</script>

<style lang="less" scoped>
.role-permiss-container {
  .card {
    margin-bottom: var(--space-6);
  }

  .role-bottom {
    margin-top: var(--space-4);
    display: flex;
    justify-content: flex-end;
  }
}
</style>
