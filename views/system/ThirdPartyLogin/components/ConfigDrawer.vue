<template>
  <JlDrawerShell
    :open="open"
    :title="$t(editing ? 'ThirdPartyLogin.drawerEdit' : 'ThirdPartyLogin.drawerCreate')"
    :width="560"
    @update:open="handleOpenChange"
  >
    <a-form ref="formRef" :model="draft" layout="vertical" @submit.prevent="submit">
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
        <a-button type="primary" :loading="saving" @click="submit">{{ $t('ThirdPartyLogin.save') }}</a-button>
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

const { t } = useI18n()
const props = defineProps({
  open: { type: Boolean, required: true },
  method: { type: String as PropType<LoginMethod>, required: true },
  editing: { type: Object as PropType<LoginConfig>, default: undefined },
  saving: { type: Boolean, default: false },
  callbackBasePath: { type: String, default: '' },
})
const emit = defineEmits<{
  (event: 'update:open', value: boolean): void
  (event: 'save', value: LoginConfigDraft): void
}>()

const formRef = ref<FormInstance>()
const draft = reactive<LoginConfigDraft>(createDraft('wechat'))
const iconUploading = ref(false)
const requiredRules = computed(() => [{ required: true, whitespace: true, message: t('ThirdPartyLogin.required') }])
const callbackUrl = computed(() => props.editing?.id && props.callbackBasePath
  ? `${props.callbackBasePath}/application/sso/${props.editing.id}/notify`
  : '')

watch(() => props.open, async (open) => {
  if (!open) return
  Object.assign(draft, createDraft(props.method), props.editing || {})
  await nextTick()
  formRef.value?.clearValidate()
})

// 新建时切换方式，清除上一种 provider 的字段，避免提交无关配置。
watch(() => draft.method, (method, previous) => {
  if (!props.open || props.editing || method === previous) return
  const { name } = draft
  Object.assign(draft, createDraft(method), { name })
  formRef.value?.clearValidate()
})

function handleOpenChange(open: boolean) {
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
  try {
    await formRef.value?.validate()
  } catch { return }
  emit('save', { ...draft })
}
</script>

<style scoped lang="less">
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
  color: var(--ink-1);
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
  background: var(--fill-2, #f5f7fa);
  overflow: hidden;

  img {
    width: 1.5rem;
    height: 1.5rem;
    object-fit: contain;
  }

  &--wechat {
    background: #eefbf3;
  }

  &--dingtalk {
    background: #eef7ff;
  }

  &--oauth2 {
    background: #f4f0ff;
  }

  &--oidc {
    background: var(--primary-color-1);
  }
}

.form-help {
  color: var(--ink-4);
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
  border: 1px solid var(--border-color, #d9d9d9);
  border-radius: var(--r-2);
  overflow: hidden;
  transition: border-color 0.2s, box-shadow 0.2s;
}

.callback-row:focus-within {
  border-color: var(--ant-primary-color, #1890ff);
  box-shadow: 0 0 0 2px rgb(24 144 255 / 10%);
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

@media (max-width: 600px) {
  .icon-control-row {
    align-items: flex-start;
    flex-wrap: wrap;
  }
}
</style>
