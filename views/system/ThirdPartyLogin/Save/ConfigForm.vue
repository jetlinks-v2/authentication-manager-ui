<template>
  <div class="login-save">
    <div class="login-save__header">
      <a-button type="text" :aria-label="$t('ThirdPartyLogin.back')" :disabled="saving" @click="emit('cancel')">
        <AIcon type="ArrowLeftOutlined" />
      </a-button>
      <h1 :title="title">{{ title }}</h1>
      <a-tag class="method-tag">
        <img :src="methodIcons[draft.method]" alt="" />
        {{ $t(`ThirdPartyLogin.${draft.method}`) }}
      </a-tag>
      <j-badge-status
        v-if="editing" :status="editing.enabled ? 'success' : 'default'"
        :text="$t(editing.enabled ? 'ThirdPartyLogin.enabled' : 'ThirdPartyLogin.disabled')"
      />
    </div>
    <EqualHeightColumns class="login-save__columns" left-width="14rem" right-width="1fr" :collapsible="false">
      <template #left>
        <QuickFilterSidebar class="login-save__nav" :sections="navigation" @select="selectSection">
          <template #item="{ item }">
            <span>{{ item.label }}</span>
            <a-badge :count="Number(item.meta)" size="small" />
          </template>
        </QuickFilterSidebar>
      </template>
      <template #right>
        <div ref="scrollArea" class="login-save__scroll">
          <a-form ref="formRef" :model="draft" layout="vertical" @validate="onValidate" @finish="saveDraft" @finish-failed="showErrors">
            <BasisSection plain data-section="basic" :title="$t('ThirdPartyLogin.basic')">
              <a-form-item :label="$t('ThirdPartyLogin.type')" name="method">
                <div v-if="editing" class="method-locked">
                  <img :src="methodIcons[draft.method]" alt="" />
                  <span>{{ $t(`ThirdPartyLogin.${draft.method}`) }}</span>
                  <span class="form-help">{{ $t('ThirdPartyLogin.typeImmutable') }}</span>
                </div>
                <a-radio-group v-else v-model:value="draft.method" class="method-picker">
                  <a-radio-button v-for="method in loginMethods" :key="method" :value="method">
                    <span class="method-picker__label">
                      <img :src="methodIcons[method]" alt="" />
                      <span>{{ $t(`ThirdPartyLogin.${method}`) }}</span>
                    </span>
                  </a-radio-button>
                </a-radio-group>
              </a-form-item>
              <a-row :gutter="16">
                <a-col :span="12">
                  <a-form-item :label="$t('ThirdPartyLogin.icon')" name="logoUrl">
                    <div class="icon-control-row">
                      <div class="icon-preview" :class="`icon-preview--${draft.method}`">
                        <img :src="getFileReadUrl(draft.logoUrl) || methodIcons[draft.method]" alt="" />
                      </div>
                      <a-upload
                        accept="image/png,image/svg+xml"
                        :show-upload-list="false"
                        :before-upload="beforeIconUpload"
                        :custom-request="uploadIcon"
                        @change="handleIconChange"
                      >
                        <a-button :loading="iconUploading">{{ $t('ThirdPartyLogin.iconSelect') }}</a-button>
                      </a-upload>
                      <a-button :disabled="!draft.logoUrl" @click="draft.logoUrl = ''">
                        {{ $t('ThirdPartyLogin.iconDefault') }}
                      </a-button>
                    </div>
                    <div class="form-help">{{ $t('ThirdPartyLogin.iconHint') }}</div>
                  </a-form-item>
                </a-col>
                <a-col :span="12">
                  <a-form-item :label="$t('ThirdPartyLogin.channelName')" name="name" :rules="requiredRules">
                    <a-input v-model:value="draft.name" :placeholder="$t('ThirdPartyLogin.namePlaceholder')" :maxlength="64" />
                  </a-form-item>
                </a-col>
              </a-row>
              <a-row :gutter="16">
                <a-col :span="12">
                  <a-form-item class="callback-field" :label="$t('ThirdPartyLogin.callbackAddress')">
                    <a-input :value="callbackUrl" :placeholder="$t('ThirdPartyLogin.callbackPending')" readonly>
                      <template #addonAfter>
                        <a-button type="link" size="small" :disabled="!callbackUrl" @click="copyCallbackUrl">
                          {{ $t('ThirdPartyLogin.copy') }}
                        </a-button>
                      </template>
                    </a-input>
                    <div class="form-help">
                      {{ $t(draft.method === 'oauth2' ? 'ThirdPartyLogin.oauth2CallbackHint' : 'ThirdPartyLogin.callbackHint') }}
                    </div>
                  </a-form-item>
                </a-col>
                <a-col :span="12">
                  <a-form-item class="login-entry-field" :label="$t('ThirdPartyLogin.showOnLogin')" name="showOnLogin">
                    <a-switch v-model:checked="draft.showOnLogin" :aria-label="$t('ThirdPartyLogin.showOnLogin')" />
                    <div class="form-help">{{ $t('ThirdPartyLogin.showOnLoginHint') }}</div>
                  </a-form-item>
                </a-col>
              </a-row>
            </BasisSection>
            <BasisSection plain data-section="credentials" :title="$t('ThirdPartyLogin.credentials')">
              <ProviderFields :draft="draft" />
              <div v-if="draft.method === 'oauth2'" class="login-entry-switch">
                <a-switch v-model:checked="draft.customCallbackParams" :aria-label="$t('ThirdPartyLogin.customCallbackParams')" />
                <span>{{ $t('ThirdPartyLogin.customCallbackParams') }}</span>
              </div>
            </BasisSection>
            <BasisSection v-if="sections.includes('directory')" plain data-section="directory" :title="$t('ThirdPartyLogin.directory')">
              <div>
                <div class="login-entry-switch">
                  <a-switch v-model:checked="draft.directory.enabled" :aria-label="$t('ScimConfig.enabled')" />
                  <span>{{ $t('ScimConfig.enabled') }}</span>
                </div>
                <div class="form-help">{{ $t('ScimConfig.description') }}</div>
              </div>
              <DirectoryFields
                v-if="draft.directory.enabled"
                :sso="sso"
                :directory="draft.directory"
                :saved="editing?.directory"
                :app-id="editing?.id || ''"
                :form="formRef"
                :test-connection="testConnection"
              />
            </BasisSection>
            <BasisSection plain data-section="accountBinding" :title="$t('ThirdPartyLogin.accountBinding')">
              <UserCreationFields :draft="draft" />
            </BasisSection>
            <BasisSection plain data-section="defaultPermissions" :title="$t('ThirdPartyLogin.defaultPermissions')">
              <div v-if="!draft.autoCreateUser" class="form-help">{{ $t('ThirdPartyLogin.defaultPermissionsHint') }}</div>
              <a-row :gutter="16">
                <a-col :span="12">
                  <a-form-item :label="$t('ThirdPartyLogin.defaultRole')" name="roleIdList" :rules="roleRules">
                    <form-item-role v-model:value="draft.roleIdList" :extra-props="{ multiple: true }" :show-add="false" />
                  </a-form-item>
                </a-col>
                <a-col :span="12">
                  <a-form-item :label="$t('ThirdPartyLogin.organization')" name="orgIdList">
                    <form-item-org v-model:value="draft.orgIdList" :extra-props="{ multiple: true }" :show-add="false" />
                  </a-form-item>
                </a-col>
              </a-row>
            </BasisSection>
          </a-form>
        </div>
      </template>
    </EqualHeightColumns>
    <StickyActionBar class="login-save__actions">
      <a-button :disabled="saving" @click="emit('cancel')">{{ $t('ThirdPartyLogin.cancel') }}</a-button>
      <j-permission-button has-permission="system/ThirdPartyLogin:save" type="primary" :disabled="iconUploading" :loading="saving" @click="submit">
        {{ $t('ThirdPartyLogin.save') }}
      </j-permission-button>
    </StickyActionBar>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, reactive, ref, watch, type PropType } from 'vue'
import { has } from 'lodash-es'
import { message, type FormInstance, type UploadChangeParam, type UploadProps } from 'ant-design-vue'
import { useI18n } from 'vue-i18n'
import { fileUpload, getFileReadUrl } from '@jetlinks-web-core/api/comm'
import type { DirectorySsoCredentials, testDirectoryConnection } from '@authentication-manager-ui/api/system/thirdPartyDirectory'
import DirectoryFields from '../components/DirectoryFields.vue'
import ProviderFields from '../components/ProviderFields.vue'
import UserCreationFields from '../components/UserCreationFields.vue'
import { copyText } from '../clipboard'
import { methodIcons } from '../methodIcons'
import {
  createDraft, directoryDraft, loginMethods, type LoginConfig,
  type LoginConfigDraft, type LoginMethod,
} from '../model'
import { sectionErrors, sectionsFor, type FieldError, type LoginSection } from './sections'

const { t } = useI18n()
const props = defineProps({
  method: { type: String as PropType<LoginMethod>, required: true },
  editing: { type: Object as PropType<LoginConfig>, default: undefined },
  saving: { type: Boolean, default: false },
  testConnection: Function as PropType<typeof testDirectoryConnection>,
  callbackBasePath: { type: String, default: '' },
})
const emit = defineEmits<{
  (event: 'cancel'): void
  (event: 'save', value: LoginConfigDraft): void
}>()

const formRef = ref<FormInstance>()
const scrollArea = ref<HTMLElement>()
const draft = reactive<LoginConfigDraft>({
  ...createDraft(props.method), ...props.editing, directory: directoryDraft(props.editing?.directory),
})
const sso = computed<DirectorySsoCredentials>(() => {
  const { method, authenticationMethod, discovery, issuer, tokenUrl, clientId, secret, hasSecretRef } = draft
  return {
    method, authenticationMethod, discovery, issuer: issuer.trim(), tokenUrl: tokenUrl.trim(), clientId: clientId.trim(),
    ...(secret.trim() && secret !== props.editing?.secret ? { clientSecret: secret } : {}),
    hasSecret: !!secret.trim() || (method === 'oidc' && !secret && hasSecretRef),
  }
})
const title = computed(() => props.editing
  ? t('ThirdPartyLogin.editTitle', { name: props.editing.name })
  : t('ThirdPartyLogin.createTitle'))
const iconUploading = ref(false)
const requiredRules = computed(() => [{ required: true, whitespace: true, message: t('ThirdPartyLogin.required') }])
const roleRules = computed(() => draft.autoCreateUser ? [{
  required: true,
  type: 'array' as const,
  min: 1,
  message: t('ThirdPartyLogin.defaultRoleRequired'),
}] : [])
const callbackUrl = computed(() => props.editing?.id && props.callbackBasePath
  ? `${props.callbackBasePath}/application/sso/${props.editing.id}/notify`
  : '')
const activeSection = ref<LoginSection>('basic')
const sections = computed(() => sectionsFor(draft.method))
const invalidFields = ref<FieldError[]>([])
const counts = computed(() => sectionErrors(invalidFields.value))
const navigation = computed(() => [{
  key: 'sections', title: '', collapsible: false, activeValue: activeSection.value,
  items: sections.value.map(value => ({ value, label: t(`ThirdPartyLogin.${value}`), meta: String(counts.value[value]) })),
}])

function scrollToSection(section: LoginSection) {
  activeSection.value = section
  scrollArea.value?.querySelector(`[data-section="${section}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

function selectSection(_key: string, item: { value?: unknown }) {
  const selected = sections.value.find(section => section === item.value)
  if (selected) scrollToSection(selected)
}

function onValidate(name: string | number | (string | number)[], valid: boolean) {
  if (valid) invalidFields.value = invalidFields.value.filter(field => String(field.name) !== String(name))
}

watch(() => draft.directory.enabled, enabled => {
  if (!enabled) delete draft.directory.scim2.clientSecret
})

watch(() => draft.method, method => {
  if (props.editing) return
  Object.assign(draft, createDraft(method), { name: draft.name })
  invalidFields.value = []
  activeSection.value = 'basic'
  formRef.value?.clearValidate()
})

watch(() => [draft.autoCreateUser, draft.directory.enabled, draft.directory.fetchGroups, draft.directory.fetchRoles, draft.directory.scim2.authType,
  draft.discovery, draft.fetchUserInfo, draft.authenticationMethod], () => {
  if (!draft.autoCreateUser) {
    formRef.value?.clearValidate(['roleIdList'])
    onValidate('roleIdList', true)
  }
  if (!invalidFields.value.length) return
  const fields = formRef.value?.getFieldsValue()
  invalidFields.value = invalidFields.value.filter(({ name }) => has(fields, name))
}, { flush: 'post' })

function beforeIconUpload(file: File) {
  if (!['image/png', 'image/svg+xml'].includes(file.type)) {
    message.error(t('ThirdPartyLogin.iconInvalid'))
    return false
  }
  if (file.size > 2 * 1024 * 1024) {
    message.error(t('ThirdPartyLogin.iconTooLarge'))
    return false
  }
  return true
}

const uploadIcon: NonNullable<UploadProps['customRequest']> = async (options) => {
  const formData = new FormData()
  formData.append('file', options.file as File)
  try {
    const response = await fileUpload(formData)
    options.onSuccess?.(response)
  } catch (error) {
    options.onError?.(error as Error)
  }
}

function handleIconChange(info: UploadChangeParam) {
  iconUploading.value = info.file.status === 'uploading'
  if (info.file.status === 'done') {
    draft.logoUrl = info.file.response?.result?.accessUrl || ''
    iconUploading.value = false
  }
  if (info.file.status === 'error') {
    iconUploading.value = false
    message.error(t('ThirdPartyLogin.iconUploadFailed'))
  }
}

async function copyCallbackUrl() {
  if (!callbackUrl.value) return
  try {
    await copyText(callbackUrl.value)
    message.success(t('ThirdPartyLogin.copySuccess'))
  } catch {
    message.error(t('ThirdPartyLogin.copyFailed'))
  }
}

async function submit() {
  if (!formRef.value || props.saving || iconUploading.value) return
  try {
    await formRef.value.validate()
  } catch (error) {
    return showErrors(error as { errorFields: FieldError[]; outOfDate: boolean })
  }
  saveDraft()
}

async function showErrors({ errorFields, outOfDate }: { errorFields: FieldError[]; outOfDate: boolean }) {
  if (!errorFields || outOfDate) return
  invalidFields.value = errorFields
  const first = sections.value.find(section => counts.value[section])
  await nextTick()
  if (first) scrollToSection(first)
}

function saveDraft() {
  if (props.saving || iconUploading.value) return
  invalidFields.value = []
  emit('save', { ...draft })
}
</script>

<style scoped lang="less">
.login-save {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: 0;
  height: 100%;
}

.login-save__header {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  margin-bottom: var(--space-4);

  h1 {
    min-width: 0;
    margin: 0;
    overflow: hidden;
    color: var(--text-color);
    font-size: var(--fs-20);
    font-weight: 600;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
}

.login-save__columns { flex: 1 1 0; }
.login-save__actions { justify-content: flex-end; }
.login-save__nav {
  width: 100%;
  :deep(.quick-filter-sidebar__section-header) { display: none; }
  :deep(.quick-filter-sidebar__item) { min-height: 2.5rem; }
}

.login-save__scroll {
  height: 100%;
  overflow: auto;
  overscroll-behavior: contain;
  padding-inline-end: var(--space-3);
  container-type: inline-size;

  .ant-form { max-width: 80rem; }
}

.method-picker {
  display: grid;
  width: 100%;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: var(--space-2);

  :deep(.ant-radio-button-wrapper) {
    display: flex;
    align-items: center;
    justify-content: center;
    min-width: 0;
    padding-inline: var(--space-1);
    border-inline-start-width: 1px;
    border-radius: var(--r-2);
  }

  :deep(.ant-radio-button-wrapper::before) {
    display: none;
  }

  :deep(.ant-radio-button-wrapper > span:last-child) {
    min-width: 0;
  }
}

.method-picker__label,
.method-tag,
.method-locked {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);

  img {
    flex: none;
    width: 1.125rem;
    height: 1.125rem;
    object-fit: contain;
  }
}

.method-picker__label {
  max-width: 100%;
  overflow: hidden;
  vertical-align: middle;

  span {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
}

.method-locked .form-help {
  margin: 0 0 0 var(--space-2);
}

.method-tag { flex: none; }
.icon-control-row, .login-entry-switch {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--space-2);
}

.icon-preview {
  width: 2.75rem;
  height: 2.75rem;
  flex: none;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: var(--r-2);
  background: var(--bg-hover);
  overflow: hidden;

  img {
    width: 1.5rem;
    height: 1.5rem;
    object-fit: contain;
  }

  &--wechat { background: var(--success-bg); }
  &--dingtalk, &--oauth2, &--oidc { background: var(--primary-color-1); }
}

.form-help {
  color: var(--text-color-secondary);
  font-size: var(--fs-12);
  margin-top: var(--space-1);
}

.callback-field, .login-entry-field { margin-bottom: 0; }

@container (max-width: 28rem) {
  .method-picker { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
</style>
