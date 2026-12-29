<template>
  <a-modal open :title="t('Department.person.transfer')" :confirm-loading="saving"
    :ok-button-props="{ disabled: !selected }" :closable="!saving" :maskClosable="false"
    @ok="submit" @cancel="!saving && emit('close')">
    <a-form layout="vertical" :disabled="saving">
      <a-form-item :label="t('Department.person.transferSource')">
        <a-radio-group v-model:value="source">
          <a-radio value="person">{{ t('Department.person.tab') }}</a-radio>
          <a-radio value="user" :disabled="!canUseAccounts">{{ t('Department.person.systemUser') }}</a-radio>
        </a-radio-group>
      </a-form-item>
      <a-form-item :label="t(source === 'user' ? 'Department.person.systemUser' : 'Department.person.tab')" required>
        <PersonCandidateSelect :key="source" v-model:value="selected"
          :query="source === 'user' ? findAccounts : findPeople"
          :placeholder="t(source === 'user' ? 'Department.person.chooseUser' : 'Department.person.choosePerson')" />
      </a-form-item>
      <a-alert v-if="error" type="error" show-icon :message="t(error)" />
    </a-form>
  </a-modal>
</template>

<script setup lang="ts">
import type { PersonScope } from '@authentication-manager-ui/api/system/person'
import PersonCandidateSelect from './PersonCandidateSelect.vue'
import { usePersonTransfer } from './usePersonTransfer'

const props = defineProps<{ scope: PersonScope }>()
const emit = defineEmits<{ close: []; saved: [] }>()
const { t, selected, source, canUseAccounts, saving, error, findPeople, findAccounts, submit } =
  usePersonTransfer(props.scope, () => emit('saved'))
</script>
