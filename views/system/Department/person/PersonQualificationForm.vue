<template>
  <a-typography-title :level="5">{{ text(record ? 'edit' : 'add') }}</a-typography-title>
  <a-form :model="draft" layout="vertical" :disabled="saving" @finish="submit">
    <a-form-item name="name" :label="text('name')"
      :rules="[{ required: true, whitespace: true, message: text('nameRequired') }]">
      <a-input v-model:value="draft.name" :maxlength="128" />
    </a-form-item>
    <a-form-item name="type" :label="text('type')">
      <a-input v-model:value="draft.type" :maxlength="64" />
    </a-form-item>
    <a-form-item name="certificateNo" :label="text('certificateNo')">
      <a-input v-model:value="draft.certificateNo" :maxlength="128" />
    </a-form-item>
    <a-form-item name="issuerName" :label="text('issuerName')">
      <a-input v-model:value="draft.issuerName" :maxlength="256" />
    </a-form-item>
    <a-form-item :label="text('validFrom')" name="validFrom">
      <a-date-picker :value="draft.validFrom" :allow-clear="record?.validFrom == null" show-time
        format="YYYY-MM-DD HH:mm" @update:value="changeDate('validFrom', $event)" />
    </a-form-item>
    <a-form-item :label="text('validTo')" name="validTo" :validate-status="dateError ? 'error' : undefined"
      :help="dateError ? text(dateError) : undefined">
      <a-date-picker :value="draft.validTo" :allow-clear="record?.validTo == null" show-time
        format="YYYY-MM-DD HH:mm" @update:value="changeDate('validTo', $event)" />
    </a-form-item>
    <a-form-item :label="text('attachments')" :validate-status="uploadFailed ? 'error' : undefined"
      :help="uploadFailed ? text('uploadFailed') : undefined">
      <a-upload name="file" multiple :disabled="saving" :file-list="files" :custom-request="customRequest"
        :show-upload-list="{ showPreviewIcon: false }" @change="updateFiles">
        <a-button :disabled="saving">
          <AIcon type="UploadOutlined" />
          {{ text('upload') }}
        </a-button>
      </a-upload>
    </a-form-item>
    <a-form-item name="description" :label="text('description')">
      <a-textarea v-model:value="draft.description" :maxlength="2000" :rows="3" />
    </a-form-item>
    <StickyActionBar>
      <a-button :disabled="saving" @click="emit('cancel')">{{ text('cancel') }}</a-button>
      <j-permission-button type="primary" html-type="submit" :has-permission="personPermissions.save"
        :loading="saving" :disabled="uploading || uploadFailed">{{ text('save') }}</j-permission-button>
    </StickyActionBar>
  </a-form>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { PersonQualification, PersonQualificationDraft } from '@authentication-manager-ui/api/system/person'
import { personPermissions } from './permissions'
import { usePersonQualificationForm } from './usePersonQualificationForm'

const props = defineProps<{ record?: PersonQualification; saving: boolean }>()
const emit = defineEmits<{ save: [draft: PersonQualificationDraft]; cancel: [] }>()
const { t } = useI18n()
const text = (key: string) => t('Department.person.qualification.' + key)
const { draft, files, uploading, uploadFailed, dateError, customRequest, updateFiles, changeDate, submit } =
  usePersonQualificationForm(props.record, draft => emit('save', draft))
</script>
