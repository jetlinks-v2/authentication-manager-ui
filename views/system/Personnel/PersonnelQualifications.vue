<template>
  <JlDrawerShell :open="true" :title="text('qualification') + ' · ' + person.name" :width="620"
    @update:open="value => { if (!value && !saving) emit('close') }">
    <a-alert v-if="error" type="error" show-icon :message="error" />
    <a-spin :spinning="loading">
      <a-form v-if="model" layout="vertical" :disabled="!writable">
        <a-form-item :label="text('canReceive')"><a-switch v-model:checked="model.qualifications.enabled" /></a-form-item>
        <a-form-item :label="text('personSkills')">
          <a-select v-model:value="model.qualifications.skills" mode="tags" :token-separators="[',', '，']" />
        </a-form-item>
        <SectionCard :title="text('certificates')" icon="SafetyCertificateOutlined">
          <a-empty v-if="!model.qualifications.certificates.length" :description="text('noCertificates')" />
          <a-card v-for="(certificate, index) in model.qualifications.certificates" :key="index"
            class="certificate-card" size="small">
            <template #title>
              <j-ellipsis>{{ certificate.type.trim() || text('newCertificate') }}</j-ellipsis>
            </template>
            <template #extra>
              <a-space>
                <a-tag v-if="certificate.expiresOn" :color="certificateState(certificate).color">{{ certificateState(certificate).label }}</a-tag>
                <a-button v-if="writable" type="link" danger size="small" @click="remove(index)">{{ text('remove') }}</a-button>
              </a-space>
            </template>
            <div class="certificate-fields">
              <a-form-item :label="text('certificateType')" required><a-input v-model:value="certificate.type" :maxlength="64" /></a-form-item>
              <a-form-item :label="text('certificateNumber')" required><a-input v-model:value="certificate.number" :maxlength="64" /></a-form-item>
              <a-form-item :label="text('expiresOn')" required>
                <a-date-picker v-model:value="certificate.expiresOn" value-format="YYYY-MM-DD" class="certificate-expiration" />
              </a-form-item>
              <a-form-item :label="text('enabled')"><a-switch v-model:checked="certificate.enabled" /></a-form-item>
            </div>
          </a-card>
          <a-button v-if="writable" @click="add"><AIcon type="PlusOutlined" />{{ text('addCertificate') }}</a-button>
        </SectionCard>
      </a-form>
    </a-spin>
    <template #foot><a-space>
      <a-button :disabled="saving" @click="emit('close')">{{ text('cancel') }}</a-button>
      <a-button v-if="writable && model" type="primary" :loading="saving" @click="save">{{ text('save') }}</a-button>
    </a-space></template>
  </JlDrawerShell>
</template>

<script setup lang="ts">
import JlDrawerShell from '@jetlinks-web-core/components/JlDrawerShell/index.vue'
import SectionCard from '@jetlinks-web-core/components/SectionCard/index.vue'
import type { PersonnelRecord } from '../../../api/system/personnel'
import { usePersonnelQualifications } from './usePersonnelQualifications'

const props = defineProps<{ person: PersonnelRecord; writable: boolean }>()
const emit = defineEmits<{ close: []; saved: [] }>()
const { text, model, error, loading, saving, add, remove, save, certificateState } =
  usePersonnelQualifications(props.person.id, () => emit('saved'))
</script>

<style scoped>
.certificate-card { border-color: var(--line); }
.certificate-fields { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--space-4) var(--space-3); }
.certificate-fields :deep(.ant-form-item) { margin-bottom: 0; }
.certificate-expiration { width: 100%; }
@media (max-width: 600px) { .certificate-fields { grid-template-columns: minmax(0, 1fr); } }
</style>
