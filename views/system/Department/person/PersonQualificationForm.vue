<template>
  <a-typography-title v-if="record" :level="5">{{ text('edit') }}</a-typography-title>
  <a-form :model="draft" layout="vertical" :disabled="saving" @finish="submit">
    <a-form-item name="name" :label="text(record ? 'name' : 'certificate')"
      :rules="[{ required: true, whitespace: true, message: text('nameRequired') }]">
      <a-auto-complete v-if="!record" v-model:value="draft.name" :options="options" :placeholder="text('chooseName')">
        <a-input :maxlength="128" />
      </a-auto-complete>
      <a-input v-else v-model:value="draft.name" :maxlength="128" />
    </a-form-item>
    <a-form-item v-if="record" name="type" :label="text('type')">
      <a-input v-model:value="draft.type" :maxlength="64" />
    </a-form-item>
    <a-form-item v-if="record" name="issuerName" :label="text('issuerName')">
      <a-input v-model:value="draft.issuerName" :maxlength="256" />
    </a-form-item>
    <a-form-item v-if="record" :label="text('validFrom')" name="validFrom">
      <a-date-picker :value="draft.validFrom" :allow-clear="record?.validFrom == null" show-time
        format="YYYY-MM-DD HH:mm" @update:value="changeDate('validFrom', $event)" />
    </a-form-item>
    <a-form-item :label="text('validTo')" name="validTo" :validate-status="dateError ? 'error' : undefined"
      :help="dateError ? text(dateError) : undefined">
      <div v-if="!record" class="certificate-expiry">
        <a-date-picker :value="draft.validTo" :disabled="permanent || saving" @update:value="changeDate('validTo', $event)" />
        <a-form-item-rest>
          <a-checkbox v-model:checked="permanent" @change="changeDate('validTo', null)">{{ text('permanent') }}</a-checkbox>
        </a-form-item-rest>
      </div>
      <a-date-picker v-else :value="draft.validTo" :allow-clear="record?.validTo == null" show-time
        format="YYYY-MM-DD HH:mm" @update:value="changeDate('validTo', $event)" />
    </a-form-item>
    <a-form-item name="certificateNo" :label="text(record ? 'certificateNo' : 'optionalNumber')">
      <a-input v-model:value="draft.certificateNo" :maxlength="128" />
    </a-form-item>
    <a-form-item :label="text(record ? 'attachments' : 'optionalPhoto')" :validate-status="uploadFailed ? 'error' : undefined"
      :help="uploadFailed ? text('uploadFailed') : undefined">
      <a-upload name="file" :accept="record ? undefined : 'image/*'" multiple :disabled="saving" :file-list="files" :custom-request="customRequest"
        :show-upload-list="{ showPreviewIcon: false }" @change="updateFiles">
        <a-button :disabled="saving">
          <AIcon type="UploadOutlined" />
          {{ text(record ? 'upload' : 'uploadPhoto') }}
        </a-button>
      </a-upload>
    </a-form-item>
    <a-form-item v-if="record" name="description" :label="text('description')">
      <a-textarea v-model:value="draft.description" :maxlength="2000" :rows="3" />
    </a-form-item>
    <a-flex justify="end" gap="small">
      <a-button :disabled="saving" @click="emit('cancel')">{{ text('cancel') }}</a-button>
      <j-permission-button type="primary" html-type="submit" :has-permission="personPermissions.save"
        :loading="saving" :disabled="uploading || uploadFailed">{{ text(record ? 'save' : 'confirmAdd') }}</j-permission-button>
    </a-flex>
  </a-form>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import type { PersonQualification, PersonQualificationDraft } from '@authentication-manager-ui/api/system/person'
import { personPermissions } from './permissions'
import { usePersonQualificationForm } from './usePersonQualificationForm'

const props = defineProps<{ record?: PersonQualification; names: string[]; saving: boolean }>()
const emit = defineEmits<{ save: [draft: PersonQualificationDraft]; cancel: [] }>()
const { t } = useI18n()
const text = (key: string) => t('Department.person.qualification.' + key)
const { draft, permanent, files, uploading, uploadFailed, dateError, customRequest, updateFiles, changeDate, submit } =
  usePersonQualificationForm(props.record, draft => emit('save', draft))
const options = computed(() => props.names
  .filter(name => name.toLowerCase().includes(draft.name.trim().toLowerCase()))
  .map(value => ({ value })))
</script>

<style scoped>
.certificate-expiry { display: flex; align-items: center; gap: .75rem; flex-wrap: wrap; }
.certificate-expiry :deep(.ant-picker) { flex: 1 1 12rem; }
</style>
