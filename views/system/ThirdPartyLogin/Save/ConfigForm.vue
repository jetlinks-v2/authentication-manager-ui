<template>
  <div class="login-save">
    <div class="login-save__header">
      <a-button type="text" :aria-label="$t('ThirdPartyLogin.back')" :disabled="saving" @click="emit('cancel')">
        <AIcon type="ArrowLeftOutlined" />
      </a-button>
      <h1 :title="title">{{ title }}</h1>
      <span class="method-meta">{{ $t(`ThirdPartyLogin.${draft.method}`) }}</span>
      <StatusTag
        v-if="editing"
        :bordered="false"
        :status="editing.enabled ? 'success' : 'disabled'"
        :text="$t(editing.enabled ? 'ThirdPartyLogin.enabled' : 'ThirdPartyLogin.disabled')"
      />
    </div>
    <a-tabs v-if="hasUserSyncTab" v-model:active-key="activeTab" class="login-save__tabs">
      <a-tab-pane key="sso">
        <template #tab>
          <span class="login-save__tab-label">
            <span>{{ $t('ThirdPartyLogin.tabSso') }}</span>
            <a-badge v-if="tabErrorCounts.sso" :count="tabErrorCounts.sso" size="small" />
          </span>
        </template>
      </a-tab-pane>
      <a-tab-pane key="userSync">
        <template #tab>
          <span class="login-save__tab-label">
            <span>{{ $t('ThirdPartyLogin.userSync') }}</span>
            <StatusTag v-if="draft.userSync.enabled" :bordered="false" status="success" :text="$t('ThirdPartyLogin.enabled')" />
            <a-badge v-if="tabErrorCounts.userSync" :count="tabErrorCounts.userSync" size="small" />
          </span>
        </template>
      </a-tab-pane>
    </a-tabs>
    <a-form ref="formRef" :model="draft" layout="vertical" class="login-save__form" @validate="onValidate" @finish="saveDraft" @finish-failed="showErrors">
      <EqualHeightColumns v-show="activeTab === 'sso'" class="login-save__columns login-save__columns--sso" left-width="2fr" right-width="1fr" :collapsible="false">
        <template #left>
          <div class="login-save__stepper">
            <div class="login-save__steps-bar">
              <a-steps
                size="small"
                class="login-save__steps"
                data-steps="sso"
                :current="activeSsoStep"
                @change="onSelectSsoStep"
              >
                <a-step
                  v-for="step in ssoStepItems"
                  :key="step.value"
                  :data-step="step.value"
                  :status="step.status"
                >
                  <template #title>
                    <span class="login-save__step-title">
                      <span>{{ step.label }}</span>
                      <a-badge :count="step.errors" size="small" />
                    </span>
                  </template>
                </a-step>
              </a-steps>
            </div>
            <div ref="scrollArea" class="login-save__scroll">
              <section v-show="activeSection === 'basic'" data-section="basic" class="sso-step-pane">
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
                <div class="form-grid">
                  <a-form-item :label="$t('ThirdPartyLogin.icon')" name="logoUrl">
                    <div class="icon-control-row">
                      <div class="icon-preview">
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
                  <a-form-item :label="$t('ThirdPartyLogin.channelName')" name="name" :rules="requiredRules">
                    <a-input v-model:value="draft.name" :placeholder="$t('ThirdPartyLogin.namePlaceholder')" :maxlength="64" />
                  </a-form-item>
                  <a-form-item class="callback-field" :label="$t('ThirdPartyLogin.callbackAddress')">
                    <a-input :value="callbackUrl" :placeholder="$t('ThirdPartyLogin.callbackPending')" readonly>
                      <template #addonAfter>
                        <a-button type="text" size="small" class="callback-copy-btn" :disabled="!callbackUrl" @click="copyCallbackUrl">
                          {{ $t('ThirdPartyLogin.copy') }}
                        </a-button>
                      </template>
                    </a-input>
                    <div class="form-help">
                      {{ $t(draft.method === 'oauth2' ? 'ThirdPartyLogin.oauth2CallbackHint' : 'ThirdPartyLogin.callbackHint') }}
                    </div>
                  </a-form-item>
                  <a-form-item class="login-entry-field" :label="$t('ThirdPartyLogin.showOnLogin')" name="showOnLogin">
                    <a-switch v-model:checked="draft.showOnLogin" :aria-label="$t('ThirdPartyLogin.showOnLogin')" />
                    <div class="form-help">{{ $t('ThirdPartyLogin.showOnLoginHint') }}</div>
                  </a-form-item>
                </div>
              </section>
              <section v-show="activeSection === 'credentials'" data-section="credentials" class="sso-step-pane">
                <ProviderPresets
                  v-if="showPresets"
                  :method="draft.method"
                  :preset-id="selectedPresetId"
                  :variables="presetVariables"
                  @select="handleSelectPreset"
                  @update-variable="handleUpdatePresetVariable"
                />
                <ProviderFields :draft="draft" />
                <div v-if="draft.method === 'oauth2'" class="login-entry-switch">
                  <a-switch v-model:checked="draft.customCallbackParams" :aria-label="$t('ThirdPartyLogin.customCallbackParams')" />
                  <span>{{ $t('ThirdPartyLogin.customCallbackParams') }}</span>
                </div>
              </section>
              <section v-show="activeSection === 'accountBinding'" data-section="accountBinding" class="sso-step-pane">
                <UserCreationFields :draft="draft" />
              </section>
              <section v-show="activeSection === 'defaultPermissions'" data-section="defaultPermissions" class="sso-step-pane">
                <div v-if="!draft.autoCreateUser" class="form-help default-permissions-hint">{{ $t('ThirdPartyLogin.defaultPermissionsHint') }}</div>
                <div class="form-grid">
                  <a-form-item :label="$t('ThirdPartyLogin.defaultRole')" name="roleIdList">
                    <form-item-role v-model:value="draft.roleIdList" :extra-props="{ multiple: true }" :show-add="false" />
                  </a-form-item>
                  <a-form-item :label="$t('ThirdPartyLogin.organization')" name="orgIdList">
                    <form-item-org v-model:value="draft.orgIdList" :extra-props="{ multiple: true }" :show-add="false" />
                  </a-form-item>
                </div>
              </section>
            </div>
          </div>
        </template>
        <template #right>
          <SsoGuideDoc
            :method="draft.method"
            :preset-id="selectedPresetId"
            :step="activeSection"
            :settings="helpSettings"
            :loading="helpLoading"
            :callback-url="callbackUrl"
            :callback-base-path="callbackBasePath"
            @apply-preset="handleSelectPreset"
            @copy-callback="copyCallbackUrl"
          />
        </template>
      </EqualHeightColumns>
      <EqualHeightColumns v-if="hasUserSyncTab" v-show="activeTab === 'userSync'" class="login-save__columns login-save__columns--sync" left-width="2fr" right-width="1fr" :collapsible="false">
        <template #left>
          <div class="login-save__stepper">
            <div class="login-save__steps-bar">
              <a-steps
                size="small"
                class="login-save__steps"
                :current="activeUserSyncStep"
                @change="onSelectUserSyncStep"
              >
                <a-step
                  v-for="step in userSyncStepItems"
                  :key="step.value"
                  :data-step="step.value"
                  :status="step.status"
                  :disabled="step.disabled"
                  :description="step.description"
                >
                  <template #title>
                    <span class="login-save__step-title">
                      <span>{{ step.label }}</span>
                      <a-badge :count="step.errors" size="small" />
                    </span>
                  </template>
                </a-step>
              </a-steps>
            </div>
            <div ref="userSyncScrollArea" class="login-save__scroll">
              <UserSyncFields
                :key="draft.method"
                :sso="sso"
                :user-sync="draft.userSync"
                :saved="editing?.userSync"
                :app-id="editing?.id || ''"
                :show-go-sync="showGoSync"
                :form="formRef"
                :active-section="activeUserSyncSection"
                :test-connection="testConnection"
                :inspect-endpoint="inspectUserSyncEndpoint"
                @go-sync="emit('go-sync')"
                @step-change="scrollToUserSyncSection"
                @validation-error="showErrors"
              />
            </div>
          </div>
        </template>
        <template #right>
          <UserSyncGuideDoc
            :step="activeUserSyncSection"
            :settings="helpSettings"
            :loading="helpLoading"
          />
        </template>
      </EqualHeightColumns>
    </a-form>
    <StickyActionBar class="login-save__actions">
      <div class="login-save__step-actions">
        <a-button v-if="canGoPreviousStep" :disabled="saving" @click="goPreviousStep">
          {{ $t('PreProvision.back') }}
        </a-button>
        <a-button v-if="canGoNextStep" :disabled="saving" @click="goNextStep">
          {{ $t('PreProvision.next') }}
        </a-button>
      </div>
      <div class="login-save__submit-actions">
        <a-button :disabled="saving" @click="emit('cancel')">{{ $t('ThirdPartyLogin.cancel') }}</a-button>
        <j-permission-button has-permission="system/ThirdPartyLogin:save" type="primary" :disabled="iconUploading" :loading="saving" @click="submit">
          {{ $t('ThirdPartyLogin.save') }}
        </j-permission-button>
      </div>
    </StickyActionBar>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch, type PropType } from 'vue'
import { has } from 'lodash-es'
import { message, type FormInstance, type UploadChangeParam, type UploadProps } from 'ant-design-vue'
import { useI18n } from 'vue-i18n'
import { request } from '@jetlinks-web/core'
import type { AxiosResponseRewrite } from '@jetlinks-web/types'
import { fileUpload, getFileReadUrl } from '@jetlinks-web-core/api/comm'
import { StatusTag } from '@jetlinks-web-core/components'
import type { DocumentHelpSettings } from '@jetlinks-web-core/api/document'
import { inspectUserSyncEndpoint, type UserSyncSsoCredentials, type testUserSyncConnection } from '../../../../api/system/thirdPartyUserSync'
import UserSyncFields from '../components/UserSyncFields.vue'
import UserSyncGuideDoc from '../components/UserSyncGuideDoc.vue'
import ProviderFields from '../components/ProviderFields.vue'
import ProviderPresets from '../components/ProviderPresets.vue'
import SsoGuideDoc from '../components/SsoGuideDoc.vue'
import UserCreationFields from '../components/UserCreationFields.vue'
import { copyText } from '../clipboard'
import { methodIcons } from '../methodIcons'
import {
  createDraft, userSyncDraft, loginMethods, type LoginConfig,
  type LoginConfigDraft, type LoginMethod,
} from '../model'
import {
  applyPresetToDraft,
  createPresetVariables,
  CUSTOM_PRESET_ID,
  findPreset,
  inferPresetId,
  supportsPresets,
} from '../presets'
import {
  resolveConfigTab, sectionErrors, sectionsFor, supportsUserSync, tabErrors,
  userSyncSectionErrors, userSyncSectionsFor,
  type ConfigTab, type FieldError, type SsoSection, type UserSyncSection,
} from './sections'

const { t } = useI18n()
const props = defineProps({
  method: { type: String as PropType<LoginMethod>, required: true },
  editing: { type: Object as PropType<LoginConfig>, default: undefined },
  initialTab: { type: String as PropType<ConfigTab>, default: 'sso' },
  canSyncUsers: { type: Boolean, default: false },
  saving: { type: Boolean, default: false },
  testConnection: Function as PropType<typeof testUserSyncConnection>,
  callbackBasePath: { type: String, default: '' },
})
const emit = defineEmits<{
  (event: 'cancel'): void
  (event: 'save', value: LoginConfigDraft): void
  (event: 'go-sync'): void
}>()

const formRef = ref<FormInstance>()
const scrollArea = ref<HTMLElement>()
const userSyncScrollArea = ref<HTMLElement>()
const draft = reactive<LoginConfigDraft>({
  ...createDraft(props.method), ...props.editing, userSync: userSyncDraft(props.editing?.userSync),
})
const hasUserSyncTab = computed(() => supportsUserSync(draft.method))
const activeTab = ref<ConfigTab>(resolveConfigTab(props.initialTab, draft.method))
const showGoSync = computed(() => props.canSyncUsers && Boolean(props.editing?.id && props.editing?.userSync?.enabled && props.editing?.userSync?.usersUrl?.trim()))
const sso = computed<UserSyncSsoCredentials>(() => {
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
const callbackUrl = computed(() => props.editing?.id && props.callbackBasePath
  ? `${props.callbackBasePath}/application/sso/${props.editing.id}/notify`
  : '')
const activeSection = ref<SsoSection>('basic')
const activeUserSyncSection = ref<UserSyncSection>('connection')
const showPresets = computed(() => supportsPresets(draft.method))
const initialPresetId = (() => {
  if (!props.editing) return CUSTOM_PRESET_ID
  const inferred = inferPresetId(draft)
  const preset = findPreset(draft.method, inferred)
  return preset?.variables?.length ? CUSTOM_PRESET_ID : inferred
})()
const selectedPresetId = ref(initialPresetId)
const presetVariables = ref<Record<string, string>>(
  createPresetVariables(findPreset(draft.method, selectedPresetId.value)),
)
const helpSettings = ref<DocumentHelpSettings>({})
const helpLoading = ref(false)
let helpAbort: AbortController | undefined

onMounted(async () => {
  helpLoading.value = true
  helpAbort = typeof AbortController !== 'undefined' ? new AbortController() : undefined
  try {
    const response: AxiosResponseRewrite<DocumentHelpSettings> = await request.get(
      '/system/config/document-help',
      {},
      { signal: helpAbort?.signal, hiddenError: true, orgScope: false },
    )
    if (response?.success !== false && response?.result) {
      helpSettings.value = response.result
    }
  } catch {
    // 文档加载失败时保持空态，不阻断主表单配置。
  } finally {
    helpLoading.value = false
  }
})

onBeforeUnmount(() => {
  helpAbort?.abort()
})
const sections = computed(() => sectionsFor(draft.method))
const syncSections = computed(() => userSyncSectionsFor(draft.userSync.enabled))
const invalidFields = ref<FieldError[]>([])
const counts = computed(() => sectionErrors(invalidFields.value))
const syncCounts = computed(() => userSyncSectionErrors(invalidFields.value))
const tabErrorCounts = computed(() => tabErrors(counts.value))
const activeSsoStep = computed(() => Math.max(0, sections.value.indexOf(activeSection.value)))
const previousSsoSection = computed(() => activeSsoStep.value > 0 ? sections.value[activeSsoStep.value - 1] : undefined)
const nextSsoSection = computed(() => activeSsoStep.value < sections.value.length - 1 ? sections.value[activeSsoStep.value + 1] : undefined)
const ssoStepItems = computed(() => {
  const currentIndex = activeSsoStep.value
  return sections.value.map((value, index) => {
    const errors = counts.value[value] || 0
    let status: 'error' | 'process' | 'finish' | 'wait' = 'wait'
    if (errors > 0) status = 'error'
    else if (index === currentIndex) status = 'process'
    else if (index < currentIndex) status = 'finish'
    return { value, label: t(`ThirdPartyLogin.${value}`), errors, status }
  })
})
const allUserSyncSections: UserSyncSection[] = ['connection', 'groups', 'members']
const activeUserSyncStep = computed(() => Math.max(0, allUserSyncSections.indexOf(activeUserSyncSection.value)))
const previousUserSyncSection = computed(() => draft.userSync.enabled && activeUserSyncStep.value > 0 ? allUserSyncSections[activeUserSyncStep.value - 1] : undefined)
const nextUserSyncSection = computed(() => draft.userSync.enabled && activeUserSyncStep.value < allUserSyncSections.length - 1 ? allUserSyncSections[activeUserSyncStep.value + 1] : undefined)
const canGoPreviousStep = computed(() => activeTab.value === 'sso' ? Boolean(previousSsoSection.value) : Boolean(previousUserSyncSection.value))
const canGoNextStep = computed(() => activeTab.value === 'sso' ? Boolean(nextSsoSection.value) : Boolean(nextUserSyncSection.value))

function goPreviousStep() {
  if (activeTab.value === 'sso' && previousSsoSection.value) scrollToSection(previousSsoSection.value)
  else if (activeTab.value === 'userSync' && previousUserSyncSection.value) scrollToUserSyncSection(previousUserSyncSection.value)
}

function goNextStep() {
  if (activeTab.value === 'sso' && nextSsoSection.value) scrollToSection(nextSsoSection.value)
  else if (activeTab.value === 'userSync' && nextUserSyncSection.value) scrollToUserSyncSection(nextUserSyncSection.value)
}
const userSyncStepItems = computed(() => {
  const currentIndex = activeUserSyncStep.value
  const enabled = draft.userSync.enabled
  return allUserSyncSections.map((value, index) => {
    const errors = syncCounts.value[value] || 0
    const disabled = !enabled && value !== 'connection'
    let status: 'error' | 'process' | 'finish' | 'wait' = 'wait'
    if (errors > 0) status = 'error'
    else if (index === currentIndex) status = 'process'
    else if (enabled && index < currentIndex) status = 'finish'
    const labelKey = value === 'groups' ? 'ScimConfig.groupsSection' : `ScimConfig.${value}`
    return { value, label: t(labelKey), errors, disabled, status, description: '' }
  })
})

function scrollToSection(section: SsoSection) {
  activeSection.value = section
  if (scrollArea.value) scrollArea.value.scrollTop = 0
}

function onSelectSsoStep(index: number) {
  const selected = sections.value[index]
  if (selected) scrollToSection(selected)
}

function handleSelectPreset(presetId: string) {
  selectedPresetId.value = presetId
  const preset = findPreset(draft.method, presetId)
  if (!preset) {
    presetVariables.value = {}
    return
  }
  const variables = createPresetVariables(preset)
  presetVariables.value = variables
  applyPresetToDraft(draft, preset, variables)
  formRef.value?.clearValidate(['issuer', 'authorizationUrl', 'tokenUrl', 'jwksUrl', 'userInfoUrl', 'scope', 'userIdField'])
}

function handleUpdatePresetVariable(key: string, value: string) {
  presetVariables.value = { ...presetVariables.value, [key]: value }
  const preset = findPreset(draft.method, selectedPresetId.value)
  if (!preset) return
  applyPresetToDraft(draft, preset, presetVariables.value)
  formRef.value?.clearValidate(['issuer', 'authorizationUrl', 'tokenUrl', 'userInfoUrl'])
}

function scrollToUserSyncSection(section: UserSyncSection) {
  if (!draft.userSync.enabled && section !== 'connection') return
  activeUserSyncSection.value = section
  if (userSyncScrollArea.value) userSyncScrollArea.value.scrollTop = 0
}

function onSelectUserSyncStep(index: number) {
  const selected = allUserSyncSections[index]
  if (selected) scrollToUserSyncSection(selected)
}

function onValidate(name: string | number | (string | number)[], valid: boolean) {
  if (valid) invalidFields.value = invalidFields.value.filter(field => String(field.name) !== String(name))
}

watch(() => draft.userSync.enabled, enabled => {
  if (!enabled) {
    delete draft.userSync.clientSecret
    activeUserSyncSection.value = 'connection'
  }
})

watch(() => draft.method, method => {
  if (props.editing) return
  Object.assign(draft, createDraft(method), { name: draft.name })
  selectedPresetId.value = CUSTOM_PRESET_ID
  presetVariables.value = {}
  invalidFields.value = []
  activeSection.value = 'basic'
  if (!supportsUserSync(method)) activeTab.value = 'sso'
  formRef.value?.clearValidate()
})

watch(() => props.initialTab, tab => {
  activeTab.value = resolveConfigTab(tab, draft.method)
})

watch(() => [draft.autoCreateUser, draft.userSync.enabled, draft.userSync.fetchGroups, draft.userSync.fetchRoles, draft.userSync.authType,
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
  const firstSso = sections.value.find(section => counts.value[section])
  const hasUserSyncError = counts.value.userSync > 0 && hasUserSyncTab.value
  if (activeTab.value === 'userSync' && !hasUserSyncError && firstSso) {
    activeTab.value = 'sso'
  } else if (activeTab.value === 'sso' && !firstSso && hasUserSyncError) {
    activeTab.value = 'userSync'
  }
  await nextTick()
  if (activeTab.value === 'sso' && firstSso) {
    scrollToSection(firstSso)
  } else if (activeTab.value === 'userSync') {
    const firstSync = syncSections.value.find(section => syncCounts.value[section])
    if (firstSync) scrollToUserSyncSection(firstSync)
  }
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
  margin-bottom: var(--space-3);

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

.login-save__tabs {
  flex: none;
  margin-bottom: var(--space-3);

  :deep(.ant-tabs-nav) { margin-bottom: 0; }
  :deep(.ant-tabs-tab.ant-tabs-tab-active .ant-tabs-tab-btn) {
    color: var(--ink-1, var(--text-color));
    font-weight: 600;
  }
  :deep(.ant-tabs-tab:hover .ant-tabs-tab-btn) {
    color: var(--ink-1, var(--text-color));
  }
  :deep(.ant-tabs-ink-bar) {
    background: var(--shell-btn-primary-bg, var(--ink-1, var(--text-color)));
  }
}

.login-save__tab-label {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
}

.login-save__tab-status {
  margin-inline-end: 0;
  line-height: 1.25rem;
}

.login-save__form {
  display: flex;
  flex-direction: column;
  flex: 1 1 0;
  min-height: 0;

  :deep(.ant-switch-checked) {
    background: var(--shell-btn-primary-bg, var(--ink-1, var(--text-color)));
  }
}

.login-save__columns { flex: 1 1 0; min-height: 0; }
.login-save__actions {
  justify-content: space-between;
  gap: var(--space-3);
}

.login-save__step-actions,
.login-save__submit-actions {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
}

.login-save__stepper {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
}

.login-save__steps-bar {
  flex: none;
  padding: 4px 0 16px;
  border-bottom: 1px solid var(--border-color-split, #eef0f4);
}

.login-save__steps {
  :deep(.ant-steps-item-title) {
    font-size: var(--fs-13);
    font-weight: 500;
  }
  :deep(.ant-steps-item-process .ant-steps-item-icon) {
    background: var(--shell-btn-primary-bg, var(--ink-1, var(--text-color)));
    border-color: var(--shell-btn-primary-bg, var(--ink-1, var(--text-color)));
  }
  :deep(.ant-steps-item-finish .ant-steps-item-icon) {
    border-color: var(--ink-1, var(--text-color));
    background: var(--shell-control-bg, var(--bg-hover));
  }
  :deep(.ant-steps-item-finish .ant-steps-item-icon > .ant-steps-icon) {
    color: var(--ink-1, var(--text-color));
  }
  :deep(.ant-steps-item-finish > .ant-steps-item-container > .ant-steps-item-content > .ant-steps-item-title::after) {
    background-color: var(--ink-1, var(--text-color));
  }
}

.sso-step-pane {
  min-width: 0;
}

.login-save__step-title {
  display: inline-flex;
  align-items: center;
  gap: var(--space-1);
}

.login-save__columns--sync,
.login-save__columns--sso {
  .login-save__scroll {
    padding: 20px 16px 20px 0;
  }
}

.form-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  column-gap: var(--space-4);
}

.default-permissions-hint {
  margin-bottom: var(--space-3);
}

.login-save__scroll {
  height: 100%;
  overflow: auto;
  overscroll-behavior: contain;
  padding-inline-end: var(--space-3);
  container-type: inline-size;

  > * { max-width: 80rem; }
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
    color: var(--text-color-secondary);
  }

  :deep(.ant-radio-button-wrapper:hover) {
    color: var(--ink-1, var(--text-color));
  }

  :deep(.ant-radio-button-wrapper-checked:not(.ant-radio-button-wrapper-disabled)) {
    color: var(--ink-1, var(--text-color));
    background: var(--shell-control-bg, var(--bg-hover));
    border-color: var(--ink-1, var(--text-color));
    font-weight: 600;
    box-shadow: none;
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

.method-meta {
  flex: none;
  color: var(--text-color-secondary);
  font-size: var(--fs-13);
}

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
  border: 1px solid var(--border-color-split, var(--line));
  background: var(--bg-hover);
  overflow: hidden;

  img {
    width: 1.5rem;
    height: 1.5rem;
    object-fit: contain;
  }
}

.form-help {
  color: var(--text-color-secondary);
  font-size: var(--fs-12);
  margin-top: var(--space-1);
}

.callback-field, .login-entry-field { margin-bottom: 0; }
.callback-copy-btn { color: var(--ink-1, var(--text-color)); }

@container (max-width: 32rem) {
  .form-grid { grid-template-columns: minmax(0, 1fr); }
}

@container (max-width: 28rem) {
  .method-picker { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
</style>
