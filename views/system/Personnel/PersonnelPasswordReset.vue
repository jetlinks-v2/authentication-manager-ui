<template>
  <a-modal :open="true" :title="text('personnel.password.title')" :confirm-loading="feedback.saving" :mask-closable="!feedback.saving" :keyboard="!feedback.saving" @cancel="emit('close')" @ok="emit('save')">
    <p>{{ draft.userName }}<template v-if="draft.userAccount"> · {{ draft.userAccount }}</template></p>
    <a-alert v-if="feedback.error" type="error" show-icon :message="feedback.error" />
    <a-form layout="vertical" :disabled="feedback.saving">
      <a-form-item :label="text('personnel.password.new')" required>
        <a-input-password v-model:value="draft.password" autocomplete="new-password" :maxlength="64" :aria-label="text('personnel.password.new')" />
      </a-form-item>
      <a-form-item :label="text('personnel.password.confirm')" required>
        <a-input-password v-model:value="draft.confirmation" autocomplete="new-password" :maxlength="64" :aria-label="text('personnel.password.confirm')" @press-enter="emit('save')" />
      </a-form-item>
      <small>{{ text('personnel.password.hint') }}</small>
    </a-form>
  </a-modal>
</template>
<script setup lang="ts">
import type { PersonnelPasswordDraft } from './usePersonnelPasswordReset'
defineProps<{ draft: PersonnelPasswordDraft; feedback: { saving: boolean; error: string }; text: (key: string) => string }>()
const emit = defineEmits<{ close: []; save: [] }>()
</script>
