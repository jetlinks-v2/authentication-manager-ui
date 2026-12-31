<template>
  <div class="sso-sandbox-preview" :style="previewSurfaceStyle">
    <ConfigProvider :theme="loginPreviewTheme">
      <div class="sso-sandbox-preview__brand">
        <img v-if="systemLogoSrc" :src="systemLogoSrc" alt="" class="sso-sandbox-preview__logo" />
        <span class="sso-sandbox-preview__title" translate="no">{{ systemTitle }}</span>
      </div>
      <section class="sso-sandbox-preview__card login-workspace">
        <div inert>
          <LoginPanelHeader
            :title="panelTitle"
            :description="panelDescription"
            :back-text="backPasswordText"
          />
          <div class="login-panel-body">
            <!-- 纯展示登录壳层，避免在外部 <a-form> 内嵌套 <form> 或触发密码管理器自动填充 -->
            <div class="password-login sso-sandbox-preview__fields" aria-hidden="true">
              <div class="sso-sandbox-preview__field">
                <div class="field-label-row">
                  <span class="field-label">{{ accountLabel }}</span>
                </div>
                <div class="sso-sandbox-preview__input">
                  <AIcon class="login-prefix-icon" type="UserOutlined" aria-hidden="true" />
                  <span>{{ accountPlaceholder }}</span>
                </div>
              </div>
              <div class="sso-sandbox-preview__field">
                <div class="field-label-row">
                  <span class="field-label">{{ passwordLabel }}</span>
                </div>
                <div class="sso-sandbox-preview__input">
                  <AIcon class="login-prefix-icon" type="LockOutlined" aria-hidden="true" />
                  <span>{{ passwordPlaceholder }}</span>
                </div>
              </div>
              <div class="sso-sandbox-preview__submit">{{ loginButtonLabel }}</div>
            </div>
          </div>
        </div>
        <LoginMethodActions
          v-if="showOnLogin"
          :title="otherMethodsTitle"
          :more-label="''"
          :methods="methods"
          @change="emit('test')"
        />
      </section>
    </ConfigProvider>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { ConfigProvider, theme as antdTheme } from 'ant-design-vue'
import { useI18n } from 'vue-i18n'
import { getFileReadUrl } from '@jetlinks-web-core/api/comm'
import type { PlatformSettingsPatch } from '@jetlinks-web-core/components/PlatformSettings/types'
import { useSystemStore } from '@jetlinks-web-core/store/system'
import { resolveLoginBackground } from '@jetlinks-web-core/utils/login-background'
import { buildFixedLoginAntdTheme, getFixedLoginPreviewCssVars } from '@jetlinks-web-core/utils/login-theme'
import { resolvePublicAssetUrl } from '@jetlinks-web-core/utils/public-asset'
import LoginMethodActions from '@jetlinks-web-core/views/login/components/LoginMethodActions.vue'
import LoginPanelHeader from '@jetlinks-web-core/views/login/components/LoginPanelHeader.vue'

defineOptions({ name: 'SsoLoginSandboxPreview' })

defineProps<{
  showOnLogin: boolean
  methods: Array<{ key: string; label: string; image: string }>
}>()

const emit = defineEmits<{
  (event: 'test'): void
}>()

const { t, te } = useI18n()

let systemStore: ReturnType<typeof useSystemStore> | null = null
try {
  systemStore = useSystemStore()
} catch {
  systemStore = null
}

const frontConfig = computed<PlatformSettingsPatch>(() => systemStore?.systemInfo?.front || {})
const defaultLogo = resolvePublicAssetUrl('/logo.png') || '/logo.png'
const systemTitle = computed(() =>
  (systemStore?.layout?.title || '').trim() || 'JetLinks Cloud',
)
const systemLogoSrc = computed(() => {
  const frontLogo = typeof frontConfig.value.logo === 'string' ? frontConfig.value.logo.trim() : ''
  const raw = frontLogo || (systemStore?.layout?.logo || '').trim()
  if (!raw) return defaultLogo
  return getFileReadUrl(resolvePublicAssetUrl(raw) || raw)
})

const resolvedBackground = computed(() => resolveLoginBackground(frontConfig.value.background))
const panelTitle = computed(() =>
  te('Login.passwordTitle') ? t('Login.passwordTitle') : t('ThirdPartyLogin.previewTitle'),
)
const panelDescription = computed(() =>
  te('Login.passwordDescription')
    ? t('Login.passwordDescription', { systemName: systemTitle.value })
    : t('ThirdPartyLogin.previewSubtitle'),
)
const backPasswordText = computed(() =>
  te('Login.backPasswordAction') ? t('Login.backPasswordAction') : '',
)
const otherMethodsTitle = computed(() =>
  te('Login.otherMethods') ? t('Login.otherMethods') : t('ThirdPartyLogin.previewDivider'),
)
const accountLabel = computed(() => (te('Login.accountLabel') ? t('Login.accountLabel') : '账号'))
const accountPlaceholder = computed(() =>
  te('Login.independentAccountPlaceholder') ? t('Login.independentAccountPlaceholder') : '请输入账号',
)
const passwordLabel = computed(() => (te('Login.passwordLabel') ? t('Login.passwordLabel') : '密码'))
const passwordPlaceholder = computed(() =>
  te('Login.passwordPlaceholder') ? t('Login.passwordPlaceholder') : '请输入密码',
)
const loginButtonLabel = computed(() => (te('Login.loginButton') ? t('Login.loginButton') : 'Login'))

const loginPreviewTheme = buildFixedLoginAntdTheme(antdTheme.defaultAlgorithm)
const loginPreviewCssVars = getFixedLoginPreviewCssVars()

const previewSurfaceStyle = computed(() => ({
  ...loginPreviewCssVars,
  ...resolvedBackground.value.style,
}))
</script>

<style scoped lang="less" src="@jetlinks-web-core/views/login/components/Login.less"></style>
<style scoped lang="less">
.sso-sandbox-preview {
  position: relative;
  width: 100%;
  padding: 16px;
  border-radius: var(--shell-radius-content, 24px);
  border: 1px solid var(--shell-border, var(--line));
  background-color: var(--shell-canvas, #f5f6f7);
  background-image: radial-gradient(rgb(40 35 66 / 0.08) 1px, transparent 1px);
  background-size: 20px 20px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.sso-sandbox-preview__brand {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  padding: 0 2px;
}

.sso-sandbox-preview__logo {
  width: 22px;
  height: 22px;
  flex: none;
  object-fit: contain;
}

.sso-sandbox-preview__title {
  min-width: 0;
  color: var(--shell-ink-1, #1f2329);
  font-size: 13px;
  font-weight: 600;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sso-sandbox-preview__card {
  width: 100%;
  padding: 20px 18px 18px;
  border-radius: var(--shell-radius-popover, 16px);
  background: var(--shell-surface, #ffffff);
  box-shadow: 0 4px 16px rgb(17 17 19 / 0.05), 0 0 0 1px rgb(17 17 19 / 0.05);
}

.sso-sandbox-preview__fields {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.sso-sandbox-preview__field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.sso-sandbox-preview__input {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 36px;
  padding: 0 11px;
  border-radius: 8px;
  border: 1px solid var(--shell-border, #e5e7eb);
  background: var(--shell-surface, #ffffff);
  color: var(--shell-ink-3, #9ca3af);
  font-size: 13px;
}

.sso-sandbox-preview__submit {
  height: 36px;
  border-radius: 8px;
  background: var(--shell-ink-1, #1f2329);
  color: var(--shell-surface, #ffffff);
  font-size: 13px;
  font-weight: 500;
  display: flex;
  align-items: center;
  justify-content: center;
}
</style>
