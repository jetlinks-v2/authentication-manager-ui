<template>
  <JlDrawerShell :open="true" :title="text(editing ? 'personnel.edit' : 'personnel.create')" icon="UserAddOutlined" :width="520" @update:open="emit('close')">
    <a-alert v-if="error" type="error" show-icon :message="error" class="personnel-form-error" />
    <a-form id="personnel-form" layout="vertical" :model="form" :disabled="saving" @finish="emit('save')">
      <a-form-item name="name" :label="text('personnel.name')" :rules="[{ required: true, whitespace: true, message: text('personnel.nameRequired') }, { max: 60, message: text('personnel.nameLength') }]">
        <a-input v-model:value="form.name" :maxlength="60" :placeholder="text('personnel.namePlaceholder')" autocomplete="off" />
      </a-form-item>
      <a-form-item name="userId" :label="text('personnel.user')" :rules="[{ required: true, message: text('personnel.userRequired') }]" :extra="text('personnel.bindingHint')">
        <a-select :value="form.userId || undefined" show-search :filter-option="false" :options="options" :loading="userLoading" :placeholder="text('personnel.userPlaceholder')" @update:value="(value: unknown) => form.userId = String(value || '')" @search="value => emit('search', value)" @popup-scroll="event => emit('scroll', event)" @select="(value: unknown) => emit('select', String(value))">
          <template #notFoundContent><a-spin v-if="userLoading" size="small" /><span v-else>{{ text('personnel.noUsers') }}</span></template>
        </a-select>
      </a-form-item>
      <a-alert v-if="userError" type="error" show-icon :message="userError"><template #action><a-button type="link" :loading="userLoading" @click="emit('retry')">{{ text('common.retry') }}</a-button></template></a-alert>
      <a-form-item name="positionId" :label="text('positions.position')" :extra="text('positions.bindingHint')">
        <a-select :value="form.positionId || undefined" show-search allow-clear :filter-option="false" :options="positions.options.value" :loading="positions.loading.value" :placeholder="text('positions.select')" @update:value="(value: unknown) => form.positionId = value ? String(value) : null" @search="positions.search" @popup-scroll="positions.scroll">
          <template #notFoundContent><a-spin v-if="positions.loading.value" size="small" /><span v-else>{{ text('positions.noOptions') }}</span></template>
        </a-select>
      </a-form-item>
      <a-alert v-if="positions.error.value" type="error" show-icon :message="positions.error.value"><template #action><a-button type="link" :loading="positions.loading.value" @click="positions.load()">{{ text('common.retry') }}</a-button></template></a-alert>
      <div class="personnel-binding-note"><AIcon type="LinkOutlined" aria-hidden="true" /><p>{{ text(editing ? 'personnel.editHint' : 'personnel.createHint') }}</p></div>
    </a-form>
    <template #foot><a-space><a-button :disabled="saving" @click="emit('close')">{{ text('common.cancel') }}</a-button><a-button type="primary" html-type="submit" form="personnel-form" :loading="saving">{{ text('common.save') }}</a-button></a-space></template>
  </JlDrawerShell>
</template>
<script setup lang="ts">
import JlDrawerShell from '@jetlinks-web-core/components/JlDrawerShell/index.vue'
import type { usePersonnelPositions } from './usePersonnelPositions'
import type { PersonnelInput } from '../../../api/system/personnel'

defineProps<{ form: PersonnelInput; editing: boolean; saving: boolean; error: string; userLoading: boolean; userError: string;
  positions: ReturnType<typeof usePersonnelPositions>; options: { value: string; label: string }[]; text: (key: string) => string }>()
const emit = defineEmits<{ (event: 'close' | 'save' | 'retry'): void; (event: 'search' | 'select', value: string): void; (event: 'scroll', value: UIEvent): void }>()
</script>
<style scoped>
.personnel-form-error { margin-bottom: var(--space-5); }
.personnel-binding-note { display: flex; align-items: flex-start; gap: var(--space-3); padding: var(--space-4); border: 1px solid var(--jet-theme-border-secondary); border-radius: var(--r-3); color: var(--jet-theme-text-secondary); background: var(--bg-sunken); }
.personnel-binding-note p { margin: 0; line-height: var(--lh-normal); }
.personnel-binding-note :deep(.anticon) { margin-top: var(--space-1); }
</style>
