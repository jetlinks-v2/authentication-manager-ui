<template>
  <ContentPanel :title="t('Basis.RegisterRoles.title')" class="register-roles">
    <template #titleRightRender>
      <BasisSectionActions
        section="register"
        :active-section="editing ? 'register' : undefined"
        :can-edit="canEdit"
        :saving="saving"
        @edit="edit"
        @cancel="cancel"
        @save="submit"
      />
    </template>
    <a-spin v-if="loading" />
    <a-alert v-else-if="loadFailed" type="error" show-icon :message="t('Basis.RegisterRoles.loadFailed')">
      <template #action><a-button size="small" @click="load">{{ t('Basis.Config.retry') }}</a-button></template>
    </a-alert>
    <a-flex v-else vertical class="register-roles__body">
      <a-typography-text type="secondary">{{ t('Basis.RegisterRoles.hint') }}</a-typography-text>
      <a-select
        v-if="editing && canEdit"
        v-model:value="draft"
        mode="multiple"
        allow-clear
        option-filter-prop="label"
        :aria-label="t('Basis.RegisterRoles.title')"
        :placeholder="t('Basis.RegisterRoles.placeholder')"
        :options="options"
        :disabled="saving"
      />
      <a-space v-else-if="draft.length" wrap>
        <a-tag v-for="id in draft" :key="id" :color="names.has(id) ? undefined : 'warning'">{{ names.get(id) ?? id }}</a-tag>
      </a-space>
      <span v-else>{{ t(configured ? 'Basis.RegisterRoles.disabled' : 'Basis.RegisterRoles.inherit') }}</span>
      <a-alert v-if="unavailable.length" type="warning" show-icon
        :message="t('Basis.RegisterRoles.unavailable', { ids: unavailable.join(', ') })" />
      <a-alert v-if="saveFailed" type="error" show-icon :message="t('Basis.RegisterRoles.saveFailed')" />
    </a-flex>
  </ContentPanel>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { onlyMessage } from '@jetlinks-web/utils'
import BasisSectionActions from './components/BasisSectionActions.vue'
import { useRegisterDefaultRoles } from './useRegisterDefaultRoles'

const { t } = useI18n()
const {
  options, names, draft, unavailable, configured, canEdit, loading, loadFailed, editing, saving, saveFailed,
  load, edit, cancel, save,
} = useRegisterDefaultRoles()

async function submit() {
  if (await save()) onlyMessage(t('Basis.Form.436809-23'), 'success')
}

void load()
</script>

<style scoped>
.register-roles { height: auto; margin-top: var(--space-4); }
.register-roles :deep(.content-panel__header) { flex-wrap: wrap; gap: var(--space-3); }
.register-roles__body { gap: var(--space-3); overflow-wrap: anywhere; }
</style>
