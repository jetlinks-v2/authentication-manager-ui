<template>
  <a-modal open :title="t(record ? 'Department.organization.editPosition' : 'Department.organization.newPosition')"
    :confirm-loading="saving" :mask-closable="!saving" @ok="submit" @cancel="!saving && emit('close')">
    <a-alert v-if="errorKey" type="error" show-icon :message="t(errorKey)" />
    <a-form ref="form" :model="draft" layout="vertical" :disabled="saving">
      <a-form-item name="name" :label="t('Department.organization.positionName')" :rules="[{ required: true, whitespace: true }]">
        <a-input v-model:value="draft.name" :maxlength="128" :placeholder="t('Department.organization.positionNameExample')" />
      </a-form-item>
      <a-form-item name="description" :label="t('Department.person.description')">
        <a-textarea v-model:value="draft.description" :maxlength="1024" :rows="2"
          :placeholder="t('Department.organization.positionDescriptionExample')" />
      </a-form-item>
      <a-form-item name="orgId" :label="t('Department.organization.organization')"
        :rules="[{ required: true, message: t('Department.organization.choose') }]">
        <PositionTreeField :value="draft.orgId ? [draft.orgId] : []" :nodes="organizations"
          :disabled="saving" @update:value="draft.orgId = $event[0]" />
      </a-form-item>
      <a-form-item name="roles" :label="t('Department.organization.boundRoles')">
        <PositionRoleSelector v-model:value="draft.roles" :bound-roles="record?.roles" :disabled="saving" />
      </a-form-item>
    </a-form>
  </a-modal>
</template>

<script setup lang="ts">
import { reactive, ref } from 'vue'
import { isAxiosError } from 'axios'
import { useI18n } from 'vue-i18n'
import type { FormInstance } from 'ant-design-vue'
import { save, updatePosition, type PositionRecord } from '@authentication-manager-ui/api/system/positions'
import type { PersonOrganization } from '@authentication-manager-ui/api/system/person'
import PositionRoleSelector from './PositionRoleSelector.vue'
import PositionTreeField from './PositionTreeField.vue'

const props = defineProps<{ record?: PositionRecord; parentId?: string; organizations: PersonOrganization[] }>()
const emit = defineEmits<{ close: []; saved: [id?: string] }>()
const { t } = useI18n()
const form = ref<FormInstance>()
const saving = ref(false)
const errorKey = ref('')
const draft = reactive({
  orgId: props.record?.orgId ?? (props.parentId || undefined),
  name: props.record?.name ?? '',
  description: props.record?.description ?? '',
  roles: props.record?.roles?.map(role => role.id) ?? [],
})

async function submit() {
  if (!form.value || saving.value) return
  if (!(await form.value.validate().then(() => true, () => false)) || !draft.orgId) return
  saving.value = true
  errorKey.value = ''
  try {
    const data = {
      name: draft.name.trim(), description: draft.description.trim(),
      roles: draft.roles.map(id => ({ id })),
      code: props.record?.code, parentId: props.record?.parentId, sortIndex: props.record?.sortIndex,
    }
    const result = props.record
      ? await updatePosition(props.record.orgId, { ...data, id: props.record.id, orgId: draft.orgId })
      : await save(draft.orgId, data)
    if (result && !result.success) {
      showError(result.status)
      return
    }
    emit('saved', props.record?.id ?? result?.result?.id)
  } catch (error) {
    showError(isAxiosError(error) ? error.response?.status : undefined)
  } finally {
    saving.value = false
  }
}

function showError(status?: number) {
  errorKey.value = status === 409 && props.record && props.record.orgId !== draft.orgId
    ? 'Department.position.moveConflict' : 'Department.person.saveFailed'
}
</script>
