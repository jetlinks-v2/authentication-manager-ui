<template>
  <JlDrawerShell
    :open="open"
    :title="$t(editing ? 'ThirdPartyLogin.drawerEdit' : 'ThirdPartyLogin.drawerCreate')"
    :width="560"
    @update:open="handleOpenChange"
  >
    <a-alert v-if="detailError" type="error" show-icon :message="$t('ThirdPartyLogin.loadDetailFailed')" class="detail-alert">
      <template #action><a-button size="small" @click="emit('retry-detail')">{{ $t('ThirdPartyLogin.retry') }}</a-button></template>
    </a-alert>
    <a-skeleton v-if="detailLoading" active :paragraph="{ rows: 8 }" />
    <a-form v-else-if="!detailError" ref="formRef" :model="draft" layout="vertical" @submit.prevent="submit">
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
      <a-form-item :label="$t('ThirdPartyLogin.name')" name="name" :rules="requiredRules">
        <a-input v-model:value="draft.name" :placeholder="$t('ThirdPartyLogin.namePlaceholder')" :maxlength="64" />
      </a-form-item>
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

      <div class="drawer-section-title">{{ $t('ThirdPartyLogin.credentials') }}</div>
      <ProviderFields :draft="draft" />

      <div class="drawer-section-title">{{ $t('ThirdPartyLogin.displaySettings') }}</div>
      <div class="login-entry-switch">
        <a-switch v-model:checked="draft.showOnLogin" />
        <span>{{ $t('ThirdPartyLogin.showOnLogin') }}</span>
      </div>
      <UserCreationFields :draft="draft" />
      <div v-if="draft.method === 'oauth2'" class="login-entry-switch">
        <a-switch v-model:checked="draft.customCallbackParams" :aria-label="$t('ThirdPartyLogin.customCallbackParams')" />
        <span>{{ $t('ThirdPartyLogin.customCallbackParams') }}</span>
      </div>
      <a-form-item class="callback-field" :label="$t('ThirdPartyLogin.callbackAddress')">
        <div class="callback-row">
          <a-input
            :value="callbackUrl"
            :placeholder="$t('ThirdPartyLogin.callbackPending')"
            readonly
          />
          <a-button type="link" :disabled="!callbackUrl" @click="copyCallbackUrl">
            {{ $t('ThirdPartyLogin.copy') }}
          </a-button>
        </div>
        <div class="form-help">
          {{ $t(draft.method === 'oauth2' ? 'ThirdPartyLogin.oauth2CallbackHint' : 'ThirdPartyLogin.callbackHint') }}
        </div>
      </a-form-item>
    </a-form>
    <template #foot>
      <StickyActionBar position="inline">
        <a-button @click="handleOpenChange(false)">{{ $t('ThirdPartyLogin.cancel') }}</a-button>
        <a-button type="primary" :loading="saving || submitting" :disabled="detailLoading || detailError || iconUploading" @click="submit">{{ $t('ThirdPartyLogin.save') }}</a-button>
      </StickyActionBar>
    </template>
  </JlDrawerShell>
</template>

<script setup lang="ts">
import { computed, nextTick, reactive, ref, watch, type PropType } from 'vue'
import { message, type FormInstance, type UploadChangeParam, type UploadProps } from 'ant-design-vue'
import { useI18n } from 'vue-i18n'
import { fileUpload, getFileReadUrl } from '@jetlinks-web-core/api/comm'
import ProviderFields from './ProviderFields.vue'
import UserCreationFields from './UserCreationFields.vue'
import { copyText } from '../clipboard'
import { methodIcons } from '../methodIcons'
import {
  createDraft, loginMethods, type LoginConfig,
  type LoginConfigDraft, type LoginMethod,
} from '../model'

defineOptions({ name: 'ThirdPartyLoginConfigDrawer' })

const { t } = useI18n()
const props = defineProps({
  open: { type: Boolean, required: true },
  method: { type: String as PropType<LoginMethod>, required: true },
  editing: { type: Object as PropType<LoginConfig>, default: undefined },
  saving: { type: Boolean, default: false },
  callbackBasePath: { type: String, default: '' },
  detailLoading: { type: Boolean, default: false },
  detailError: { type: Boolean, default: false },
  detailSessionId: { type: Number, default: 0 },
})
const emit = defineEmits<{
  (event: 'update:open', value: boolean): void
  (event: 'save', value: LoginConfigDraft): void
  (event: 'retry-detail'): void
}>()

const formRef = ref<FormInstance>()
const draft = reactive<LoginConfigDraft>(createDraft('wechat'))
const iconUploading = ref(false)
const requiredRules = computed(() => [{ required: true, whitespace: true, message: t('ThirdPartyLogin.required') }])
const callbackUrl = computed(() => props.editing?.id && props.callbackBasePath
  ? `${props.callbackBasePath}/application/sso/${props.editing.id}/notify`
  : '')

watch(() => [props.open, props.detailSessionId, props.editing] as const, async ([open]) => {
  iconUploading.value = false
  if (!open || props.detailLoading || props.detailError) {
    Object.assign(draft, createDraft('wechat'))
    return
  }
  Object.assign(draft, createDraft(props.method), props.editing || {})
  await nextTick()
  formRef.value?.clearValidate()
}, { immediate: true })

// 新建时切换方式，清除上一种 provider 的字段，避免提交无关配置。
watch(() => draft.method, (method, previous) => {
  if (!props.open || props.editing || method === previous) return
  const { name } = draft
  Object.assign(draft, createDraft(method), { name })
  formRef.value?.clearValidate()
})

function handleOpenChange(open: boolean) {
  if (props.saving || submitting.value) return
  emit('update:open', open)
  if (!open) Object.assign(draft, createDraft('wechat'))
}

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
  const session = props.detailSessionId
  const formData = new FormData()
  formData.append('file', options.file as File)
  try {
    const response = await fileUpload(formData)
    if (session === props.detailSessionId && props.open) options.onSuccess?.(response)
  } catch (error) {
    if (session === props.detailSessionId && props.open) options.onError?.(error as Error)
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

const submitting = ref(false)
async function submit() {
  if (!props.open || !formRef.value || iconUploading.value || submitting.value || props.saving || props.detailLoading || props.detailError) return
  const session = props.detailSessionId
  submitting.value = true
  try {
    await formRef.value.validate()
    if (!props.open || session !== props.detailSessionId || props.detailLoading || props.detailError) return
    emit('save', { ...draft })
  } catch {
    return
  } finally {
    submitting.value = false
  }
}
</script>

<style scoped lang="less">
.detail-alert {
    margin-bottom: var(--space-3);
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

.drawer-section-title {
  color: var(--text-color);
  font-size: var(--fs-14);
  font-weight: 600;
  margin: var(--space-4) 0 var(--space-3);
}

.icon-control-row {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  min-height: 2.75rem;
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

  &--wechat {
    background: var(--success-bg);
  }

  &--dingtalk {
    background: var(--shell-accent-sky-bg);
  }

  &--oauth2 {
    background: var(--bg-hover);
  }

  &--oidc {
    background: var(--primary-color-1);
  }
}

.form-help {
  color: var(--text-color-secondary);
  font-size: var(--fs-12);
  margin-top: var(--space-1);
}

.login-entry-switch {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  margin-bottom: var(--space-4);
}

.callback-field {
  margin-bottom: 0;
}

.callback-row {
  display: flex;
  align-items: stretch;
  border: 1px solid var(--line-strong);
  border-radius: var(--r-2);
  overflow: hidden;
  transition: border-color 0.2s, box-shadow 0.2s;
}

.callback-row:focus-within {
  border-color: var(--shell-input-focus-border);
  box-shadow: var(--shell-input-focus-ring);
}

.callback-row :deep(.ant-input) {
  min-width: 0;
  border: 0;
  box-shadow:none;
}

.callback-row :deep(.ant-btn) {
  flex: none;
  height: auto;
  border: 0;
  border-radius: 0;
}

@media (max-width: 600px), (min-width: 3840px) {
  .method-picker {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

</style>
