<template>
  <a-modal
    open
    :title="t(person ? 'Department.person.editTitle' : 'Department.person.add')"
    :confirm-loading="saving"
    :closable="!saving"
    :mask-closable="!saving"
    :keyboard="!saving"
    @ok="confirm"
    @cancel="!saving && emit('close')"
  >
    <a-alert v-if="saveError" type="error" show-icon :message="t(saveError)" />
    <a-form ref="form" :model="draft" layout="vertical" :disabled="saving" @finish="submit">
      <a-form-item name="name" :label="t('Department.person.name')"
        :rules="[{ required: true, whitespace: true, message: t('Department.person.nameRequired') }]">
        <a-input v-model:value="draft.name" :maxlength="128" />
      </a-form-item>
      <a-form-item name="positionIds" :label="t('Department.person.position')"
        :rules="[{ type: 'array', required: true, min: 1, message: t('Department.person.positionRequired') }]">
        <a-select v-model:value="draft.positionIds" mode="multiple" :options="positionOptions" :loading="loadingPositions"
          show-search option-filter-prop="label" :placeholder="t('Department.person.positionRequired')" />
        <a-alert v-if="positionLoadFailed" type="error" show-icon :message="t('Department.person.positionsLoadFailed')" />
      </a-form-item>
      <a-form-item v-if="!person && canBind" name="userIds" :label="t('Department.person.optionalUser')">
        <PersonCandidateSelect v-model:values="draft.userIds"
          :query="findUsers" :placeholder="t('Department.person.chooseUser')" />
      </a-form-item>
      <a-form-item name="telephone" :label="t('Department.person.telephone')">
        <a-input v-model:value="draft.telephone" :maxlength="32" />
      </a-form-item>
      <a-form-item name="email" :label="t('Department.person.email')"
        :rules="[{ type: 'email', transform: trim, message: t('Department.person.emailInvalid') }]">
        <a-input v-model:value="draft.email" :maxlength="256" />
      </a-form-item>
      <a-form-item name="description" :label="t('Department.person.description')">
        <a-textarea v-model:value="draft.description" :maxlength="2000" :rows="3" />
      </a-form-item>
    </a-form>
  </a-modal>
</template>

<script setup lang="ts">
import type { PersonPosition, PersonRecord, PersonScope } from '@authentication-manager-ui/api/system/person'
import { usePersonForm } from './usePersonForm'
import PersonCandidateSelect from './PersonCandidateSelect.vue'

const props = defineProps<{ person?: PersonRecord; context: PersonScope & { positions: PersonPosition[] } }>()
const emit = defineEmits<{ close: []; saved: [] }>()
const { t, form, saving, saveError, canBind, draft, trim, confirm, submit, findUsers,
  positionOptions, loadingPositions, positionLoadFailed } =
  usePersonForm(props.person, props.context, () => emit('saved'))
</script>
