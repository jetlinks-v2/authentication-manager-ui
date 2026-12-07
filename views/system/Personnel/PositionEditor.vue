<template>
  <JlDrawerShell :open="true" :title="text('positions.create')" icon="IdcardOutlined" :width="520" @update:open="emit('close')">
    <a-alert v-if="error" type="error" show-icon :message="error" class="position-editor-error" />
    <a-form id="personnel-position-form" layout="vertical" :model="form" :disabled="saving" @finish="emit('save')">
      <a-form-item name="name" :label="text('positions.name')" :rules="[{ required: true, whitespace: true, message: text('positions.nameRequired') }, { max: 128, message: text('positions.nameLength') }]">
        <a-input v-model:value="form.name" :maxlength="128" :placeholder="text('positions.namePlaceholder')" />
      </a-form-item>
      <a-form-item name="code" :label="text('positions.code')" :extra="text('positions.codeHint')" :rules="[{ required: true, message: text('positions.codeRequired') }, { pattern: /^[A-Za-z][A-Za-z0-9_-]*$/, message: text('positions.codeFormat') }]">
        <a-input v-model:value="form.code" :maxlength="64" :placeholder="text('positions.codePlaceholder')" />
      </a-form-item>
      <a-form-item name="description" :label="text('positions.description')"><a-textarea v-model:value="form.description" :maxlength="2000" :rows="3" /></a-form-item>
      <a-form-item name="enabled" :label="text('common.status')"><a-switch v-model:checked="form.enabled" :checked-children="text('status.enabled')" :un-checked-children="text('status.disabled')" /></a-form-item>
    </a-form>
    <template #foot><a-space><a-button :disabled="saving" @click="emit('close')">{{ text('common.cancel') }}</a-button><a-button type="primary" html-type="submit" form="personnel-position-form" :loading="saving">{{ text('common.save') }}</a-button></a-space></template>
  </JlDrawerShell>
</template>
<script setup lang="ts">
import JlDrawerShell from '@jetlinks-web-core/components/JlDrawerShell/index.vue'
import type { PositionInput } from '../../../api/system/personnel'
defineProps<{ form: PositionInput; saving: boolean; error: string; text: (key: string) => string }>()
const emit = defineEmits<{ (event: 'save' | 'close'): void }>()
</script>
<style scoped>
.position-editor-error { margin-bottom: var(--space-4); }
</style>
