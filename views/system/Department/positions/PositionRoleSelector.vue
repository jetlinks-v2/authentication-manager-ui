<template>
  <PositionTreeField :value="value ?? []" :nodes="selection.tree" multiple :locked-ids="selection.extraRoleIds"
    :loading="loading" :disabled="disabled || unavailable" @update:value="emit('update:value', $event)">
    <template #default="{ close }">
      <j-permission-button type="link" size="small" has-permission="system/Role:add"
        @click="close(); openRoleCreate({})">
        <AIcon type="PlusOutlined" />{{ t('ProjectApplication.role.addTitle') }}
      </j-permission-button>
    </template>
  </PositionTreeField>
  <div v-if="unavailable" role="alert">
    {{ t('components.EditUserDialog.939453-39') }}
    <a-button type="link" :disabled="disabled || loading" @click="refresh">{{ t('Department.position.retry') }}</a-button>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useTabSaveSuccess } from '@jetlinks-web-core/hooks'
import { buildRoleSelectionTree } from '../../User/roleSelectionTree'
import PositionTreeField from './PositionTreeField.vue'
import { useApplicationRoleSelection, type ApplicationRoleItem } from '../../User/useApplicationRoleSelection'

const props = defineProps<{ value?: string[]; boundRoles?: ApplicationRoleItem[]; disabled?: boolean }>()
const emit = defineEmits<{ 'update:value': [ids: string[]] }>()
const { t } = useI18n()
const { roles, roleGroups, applications, loading, unavailable, load } = useApplicationRoleSelection()
const selection = computed(() => buildRoleSelectionTree(
  roles.value, roleGroups.value, applications.value, props.boundRoles ?? [],
  { global: t('RoleLeft.index.507330-5'), applications: t('ProjectApplication.role.title') },
))
const { onOpen: openRoleCreate } = useTabSaveSuccess('system/Role', {
  onSuccess(roleId: string) {
    emit('update:value', [...new Set([...(props.value ?? []), roleId])])
    refresh()
  },
})

// Loading failures are shown by the selector without changing the existing bindings.
function refresh() {
  void load().catch(() => undefined)
}
refresh()
</script>
