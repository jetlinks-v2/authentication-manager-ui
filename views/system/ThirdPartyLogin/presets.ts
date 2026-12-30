import type { OidcClientAuthenticationMethod } from '@authentication-manager-ui/api/system/thirdPartyLogin'
import type { LoginConfigDraft, LoginMethod } from './model'
import type { SsoSection } from './Save/sections'

export type PresetMethod = 'oauth2' | 'oidc'
export const CUSTOM_PRESET_ID = 'custom'

export interface PresetVariable {
  key: string
  labelKey: string
  placeholderKey: string
  defaultValue?: string
  normalize?: (raw: string) => string
}

export interface PresetFieldPatch {
  discovery?: boolean
  issuer?: string
  authorizationUrl?: string
  tokenUrl?: string
  jwksUrl?: string
  fetchUserInfo?: boolean
  userInfoUrl?: string
  authenticationMethod?: OidcClientAuthenticationMethod
  scope?: string
  userIdField?: string
}

export interface ReferenceItem {
  labelKey: string
  value: string
}

export interface GuideStepItem {
  titleKey: string
  detailKey: string
  pathKey?: string
}

export interface GuideContent {
  id: string
  titleKey: string
  summaryKey: string
  consoleUrl?: string
  consoleNameKey?: string
  docsUrl?: string
  docsNameKey?: string
  steps: Record<SsoSection, GuideStepItem[]>
  tipsKeys: string[]
  referenceItems?: ReferenceItem[]
}

export interface ProviderPreset {
  id: string
  method: PresetMethod
  labelKey: string
  consoleUrl: string
  consoleNameKey: string
  variables?: PresetVariable[]
  hostHints: string[]
  buildPatch: (variables: Record<string, string>) => PresetFieldPatch
  referenceItems: ReferenceItem[]
  guide: GuideContent
}

const stripTrailingSlash = (raw: string) => raw.trim().replace(/\/+$/, '')
const normalizeOrigin = (raw: string) => {
  const value = stripTrailingSlash(raw)
  if (!value) return ''
  return /^https?:\/\//i.test(value) ? value : `https://${value}`
}
const normalizeDomain = (raw: string) => raw.trim().replace(/^https?:\/\//i, '').replace(/\/.*$/, '')

function resolveVar(preset: ProviderPreset, variables: Record<string, string>, key: string): string {
  const def = preset.variables?.find(item => item.key === key)
  const raw = variables[key] ?? def?.defaultValue ?? ''
  const normalized = def?.normalize ? def.normalize(raw) : raw.trim()
  return normalized || `{${key}}`
}

export const PLACEHOLDER_PATTERN = /\{[a-zA-Z0-9_-]+\}/

export function hasUnresolvedPlaceholder(value: string): boolean {
  return PLACEHOLDER_PATTERN.test(value || '')
}

const commonAccountBindingSteps: GuideStepItem[] = [
  {
    titleKey: 'ThirdPartyLogin.guide.common.accountAutoCreateTitle',
    detailKey: 'ThirdPartyLogin.guide.common.accountAutoCreateDetail',
  },
  {
    titleKey: 'ThirdPartyLogin.guide.common.accountPasswordTitle',
    detailKey: 'ThirdPartyLogin.guide.common.accountPasswordDetail',
  },
]

const commonDefaultPermissionSteps: GuideStepItem[] = [
  {
    titleKey: 'ThirdPartyLogin.guide.common.permRoleTitle',
    detailKey: 'ThirdPartyLogin.guide.common.permRoleDetail',
  },
  {
    titleKey: 'ThirdPartyLogin.guide.common.step3EnableTitle',
    detailKey: 'ThirdPartyLogin.guide.common.step3EnableDetail',
  },
]

export const providerPresets: ProviderPreset[] = [
  // OAuth2 内置常用网站
  {
    id: 'github',
    method: 'oauth2',
    labelKey: 'ThirdPartyLogin.preset.github',
    consoleUrl: 'https://github.com/settings/developers',
    consoleNameKey: 'ThirdPartyLogin.guide.console.github',
    hostHints: ['github.com'],
    buildPatch: () => ({
      authorizationUrl: 'https://github.com/login/oauth/authorize',
      tokenUrl: 'https://github.com/login/oauth/access_token',
      userInfoUrl: 'https://api.github.com/user',
      scope: 'read:user user:email',
      userIdField: 'id',
    }),
    referenceItems: [
      { labelKey: 'ThirdPartyLogin.authorizeUrl', value: 'https://github.com/login/oauth/authorize' },
      { labelKey: 'ThirdPartyLogin.tokenUrl', value: 'https://github.com/login/oauth/access_token' },
      { labelKey: 'ThirdPartyLogin.userInfoUrl', value: 'https://api.github.com/user' },
      { labelKey: 'ThirdPartyLogin.scope', value: 'read:user user:email' },
      { labelKey: 'ThirdPartyLogin.userIdField', value: 'id' },
    ],
    guide: {
      id: 'github',
      titleKey: 'ThirdPartyLogin.guide.github.title',
      summaryKey: 'ThirdPartyLogin.guide.github.summary',
      consoleUrl: 'https://github.com/settings/developers',
      consoleNameKey: 'ThirdPartyLogin.guide.console.github',
      docsUrl: 'https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/authorizing-oauth-apps',
      docsNameKey: 'ThirdPartyLogin.guide.docs.oauth2',
      steps: {
        basic: [
          {
            titleKey: 'ThirdPartyLogin.guide.github.step1CreateTitle',
            detailKey: 'ThirdPartyLogin.guide.github.step1CreateDetail',
            pathKey: 'ThirdPartyLogin.guide.github.step1CreatePath',
          },
          {
            titleKey: 'ThirdPartyLogin.guide.github.step3CallbackTitle',
            detailKey: 'ThirdPartyLogin.guide.github.step3CallbackDetail',
          },
        ],
        credentials: [
          {
            titleKey: 'ThirdPartyLogin.guide.github.step2CredTitle',
            detailKey: 'ThirdPartyLogin.guide.github.step2CredDetail',
            pathKey: 'ThirdPartyLogin.guide.github.step2CredPath',
          },
          {
            titleKey: 'ThirdPartyLogin.guide.github.step2EndpointTitle',
            detailKey: 'ThirdPartyLogin.guide.github.step2EndpointDetail',
          },
        ],
        accountBinding: commonAccountBindingSteps,
        defaultPermissions: commonDefaultPermissionSteps,
      },
      tipsKeys: [
        'ThirdPartyLogin.guide.github.tip1',
        'ThirdPartyLogin.guide.common.tipCallbackSaveFirst',
      ],
    },
  },
  {
    id: 'gitlab',
    method: 'oauth2',
    labelKey: 'ThirdPartyLogin.preset.gitlab',
    consoleUrl: 'https://gitlab.com/-/user_settings/applications',
    consoleNameKey: 'ThirdPartyLogin.guide.console.gitlab',
    hostHints: ['gitlab.com'],
    buildPatch: () => ({
      authorizationUrl: 'https://gitlab.com/oauth/authorize',
      tokenUrl: 'https://gitlab.com/oauth/token',
      userInfoUrl: 'https://gitlab.com/api/v4/user',
      scope: 'read_user',
      userIdField: 'id',
    }),
    referenceItems: [
      { labelKey: 'ThirdPartyLogin.authorizeUrl', value: 'https://gitlab.com/oauth/authorize' },
      { labelKey: 'ThirdPartyLogin.tokenUrl', value: 'https://gitlab.com/oauth/token' },
      { labelKey: 'ThirdPartyLogin.userInfoUrl', value: 'https://gitlab.com/api/v4/user' },
      { labelKey: 'ThirdPartyLogin.scope', value: 'read_user' },
      { labelKey: 'ThirdPartyLogin.userIdField', value: 'id' },
    ],
    guide: {
      id: 'gitlab',
      titleKey: 'ThirdPartyLogin.guide.gitlab.title',
      summaryKey: 'ThirdPartyLogin.guide.gitlab.summary',
      consoleUrl: 'https://gitlab.com/-/user_settings/applications',
      consoleNameKey: 'ThirdPartyLogin.guide.console.gitlab',
      docsUrl: 'https://docs.gitlab.com/ee/api/oauth2.html',
      docsNameKey: 'ThirdPartyLogin.guide.docs.oauth2',
      steps: {
        basic: [
          {
            titleKey: 'ThirdPartyLogin.guide.gitlab.step1CreateTitle',
            detailKey: 'ThirdPartyLogin.guide.gitlab.step1CreateDetail',
            pathKey: 'ThirdPartyLogin.guide.gitlab.step1CreatePath',
          },
          {
            titleKey: 'ThirdPartyLogin.guide.gitlab.step3CallbackTitle',
            detailKey: 'ThirdPartyLogin.guide.gitlab.step3CallbackDetail',
          },
        ],
        credentials: [
          {
            titleKey: 'ThirdPartyLogin.guide.gitlab.step2CredTitle',
            detailKey: 'ThirdPartyLogin.guide.gitlab.step2CredDetail',
            pathKey: 'ThirdPartyLogin.guide.gitlab.step2CredPath',
          },
          {
            titleKey: 'ThirdPartyLogin.guide.gitlab.step2ScopeTitle',
            detailKey: 'ThirdPartyLogin.guide.gitlab.step2ScopeDetail',
          },
        ],
        accountBinding: commonAccountBindingSteps,
        defaultPermissions: commonDefaultPermissionSteps,
      },
      tipsKeys: [
        'ThirdPartyLogin.guide.gitlab.tip1',
        'ThirdPartyLogin.guide.common.tipCallbackSaveFirst',
      ],
    },
  },
  {
    id: 'gitee',
    method: 'oauth2',
    labelKey: 'ThirdPartyLogin.preset.gitee',
    consoleUrl: 'https://gitee.com/oauth/applications',
    consoleNameKey: 'ThirdPartyLogin.guide.console.gitee',
    hostHints: ['gitee.com'],
    buildPatch: () => ({
      authorizationUrl: 'https://gitee.com/oauth/authorize',
      tokenUrl: 'https://gitee.com/oauth/token',
      userInfoUrl: 'https://gitee.com/api/v5/user',
      scope: 'user_info',
      userIdField: 'id',
    }),
    referenceItems: [
      { labelKey: 'ThirdPartyLogin.authorizeUrl', value: 'https://gitee.com/oauth/authorize' },
      { labelKey: 'ThirdPartyLogin.tokenUrl', value: 'https://gitee.com/oauth/token' },
      { labelKey: 'ThirdPartyLogin.userInfoUrl', value: 'https://gitee.com/api/v5/user' },
      { labelKey: 'ThirdPartyLogin.scope', value: 'user_info' },
      { labelKey: 'ThirdPartyLogin.userIdField', value: 'id' },
    ],
    guide: {
      id: 'gitee',
      titleKey: 'ThirdPartyLogin.guide.gitee.title',
      summaryKey: 'ThirdPartyLogin.guide.gitee.summary',
      consoleUrl: 'https://gitee.com/oauth/applications',
      consoleNameKey: 'ThirdPartyLogin.guide.console.gitee',
      docsUrl: 'https://gitee.com/api/v5/oauth_doc',
      docsNameKey: 'ThirdPartyLogin.guide.docs.oauth2',
      steps: {
        basic: [
          {
            titleKey: 'ThirdPartyLogin.guide.gitee.step1CreateTitle',
            detailKey: 'ThirdPartyLogin.guide.gitee.step1CreateDetail',
            pathKey: 'ThirdPartyLogin.guide.gitee.step1CreatePath',
          },
          {
            titleKey: 'ThirdPartyLogin.guide.gitee.step3CallbackTitle',
            detailKey: 'ThirdPartyLogin.guide.gitee.step3CallbackDetail',
          },
        ],
        credentials: [
          {
            titleKey: 'ThirdPartyLogin.guide.gitee.step2CredTitle',
            detailKey: 'ThirdPartyLogin.guide.gitee.step2CredDetail',
            pathKey: 'ThirdPartyLogin.guide.gitee.step2CredPath',
          },
        ],
        accountBinding: commonAccountBindingSteps,
        defaultPermissions: commonDefaultPermissionSteps,
      },
      tipsKeys: [
        'ThirdPartyLogin.guide.gitee.tip1',
        'ThirdPartyLogin.guide.common.tipCallbackSaveFirst',
      ],
    },
  },
  {
    id: 'feishu-oauth2',
    method: 'oauth2',
    labelKey: 'ThirdPartyLogin.preset.feishu',
    consoleUrl: 'https://open.feishu.cn/app',
    consoleNameKey: 'ThirdPartyLogin.guide.console.feishu',
    hostHints: ['open.feishu.cn', 'accounts.feishu.cn', 'open.larksuite.com'],
    buildPatch: () => ({
      authorizationUrl: 'https://accounts.feishu.cn/open-apis/authen/v1/authorize',
      tokenUrl: 'https://open.feishu.cn/open-apis/authen/v2/oauth/token',
      userInfoUrl: 'https://open.feishu.cn/open-apis/authen/v1/user_info',
      scope: 'contact:user.base:readonly',
      userIdField: 'open_id',
    }),
    referenceItems: [
      { labelKey: 'ThirdPartyLogin.authorizeUrl', value: 'https://accounts.feishu.cn/open-apis/authen/v1/authorize' },
      { labelKey: 'ThirdPartyLogin.tokenUrl', value: 'https://open.feishu.cn/open-apis/authen/v2/oauth/token' },
      { labelKey: 'ThirdPartyLogin.userInfoUrl', value: 'https://open.feishu.cn/open-apis/authen/v1/user_info' },
      { labelKey: 'ThirdPartyLogin.scope', value: 'contact:user.base:readonly' },
      { labelKey: 'ThirdPartyLogin.userIdField', value: 'open_id' },
    ],
    guide: {
      id: 'feishu-oauth2',
      titleKey: 'ThirdPartyLogin.guide.feishuOauth2.title',
      summaryKey: 'ThirdPartyLogin.guide.feishuOauth2.summary',
      consoleUrl: 'https://open.feishu.cn/app',
      consoleNameKey: 'ThirdPartyLogin.guide.console.feishu',
      docsUrl: 'https://open.feishu.cn/document/authentication-management/access-token/obtain-oauth-code',
      docsNameKey: 'ThirdPartyLogin.guide.docs.oauth2',
      steps: {
        basic: [
          {
            titleKey: 'ThirdPartyLogin.guide.feishu.step1CreateTitle',
            detailKey: 'ThirdPartyLogin.guide.feishu.step1CreateDetail',
            pathKey: 'ThirdPartyLogin.guide.feishu.step1CreatePath',
          },
          {
            titleKey: 'ThirdPartyLogin.guide.feishu.step3CallbackTitle',
            detailKey: 'ThirdPartyLogin.guide.feishu.step3CallbackDetail',
            pathKey: 'ThirdPartyLogin.guide.feishu.step3CallbackPath',
          },
        ],
        credentials: [
          {
            titleKey: 'ThirdPartyLogin.guide.feishu.step2CredTitle',
            detailKey: 'ThirdPartyLogin.guide.feishu.step2CredDetail',
            pathKey: 'ThirdPartyLogin.guide.feishu.step2CredPath',
          },
        ],
        accountBinding: commonAccountBindingSteps,
        defaultPermissions: commonDefaultPermissionSteps,
      },
      tipsKeys: [
        'ThirdPartyLogin.guide.feishu.tip1',
        'ThirdPartyLogin.guide.common.tipCallbackSaveFirst',
      ],
    },
  },

  // OIDC 内置常用网站
  {
    id: 'feishu-oidc',
    method: 'oidc',
    labelKey: 'ThirdPartyLogin.preset.feishu',
    consoleUrl: 'https://open.feishu.cn/app',
    consoleNameKey: 'ThirdPartyLogin.guide.console.feishu',
    hostHints: ['open.feishu.cn', 'open.larksuite.com'],
    buildPatch: () => ({
      discovery: true,
      issuer: 'https://open.feishu.cn',
      fetchUserInfo: false,
      authenticationMethod: 'client_secret_post',
      scope: 'openid profile email',
    }),
    referenceItems: [
      { labelKey: 'ThirdPartyLogin.issuer', value: 'https://open.feishu.cn' },
      { labelKey: 'ThirdPartyLogin.authenticationMethod', value: 'client_secret_post' },
      { labelKey: 'ThirdPartyLogin.scope', value: 'openid profile email' },
    ],
    guide: {
      id: 'feishu-oidc',
      titleKey: 'ThirdPartyLogin.guide.feishuOidc.title',
      summaryKey: 'ThirdPartyLogin.guide.feishuOidc.summary',
      consoleUrl: 'https://open.feishu.cn/app',
      consoleNameKey: 'ThirdPartyLogin.guide.console.feishu',
      docsUrl: 'https://open.feishu.cn/document/common-capabilities/sso/web-application-sso/overview',
      docsNameKey: 'ThirdPartyLogin.guide.docs.oidc',
      steps: {
        basic: [
          {
            titleKey: 'ThirdPartyLogin.guide.feishu.step1CreateTitle',
            detailKey: 'ThirdPartyLogin.guide.feishu.step1CreateDetail',
            pathKey: 'ThirdPartyLogin.guide.feishu.step1CreatePath',
          },
          {
            titleKey: 'ThirdPartyLogin.guide.feishu.step3CallbackTitle',
            detailKey: 'ThirdPartyLogin.guide.feishu.step3CallbackDetail',
            pathKey: 'ThirdPartyLogin.guide.feishu.step3CallbackPath',
          },
        ],
        credentials: [
          {
            titleKey: 'ThirdPartyLogin.guide.feishu.step2CredTitle',
            detailKey: 'ThirdPartyLogin.guide.feishu.step2CredDetail',
            pathKey: 'ThirdPartyLogin.guide.feishu.step2CredPath',
          },
          {
            titleKey: 'ThirdPartyLogin.guide.feishuOidc.step2ScopeTitle',
            detailKey: 'ThirdPartyLogin.guide.feishuOidc.step2ScopeDetail',
          },
        ],
        accountBinding: commonAccountBindingSteps,
        defaultPermissions: commonDefaultPermissionSteps,
      },
      tipsKeys: [
        'ThirdPartyLogin.guide.oidc.tipOpenid',
        'ThirdPartyLogin.guide.common.tipCallbackSaveFirst',
      ],
    },
  },
  {
    id: 'entra-id',
    method: 'oidc',
    labelKey: 'ThirdPartyLogin.preset.entraId',
    consoleUrl: 'https://entra.microsoft.com/#view/Microsoft_AAD_RegisteredApps/ApplicationsListBlade',
    consoleNameKey: 'ThirdPartyLogin.guide.console.entraId',
    variables: [
      {
        key: 'tenantId',
        labelKey: 'ThirdPartyLogin.preset.var.tenantId',
        placeholderKey: 'ThirdPartyLogin.preset.var.tenantIdPlaceholder',
      },
    ],
    hostHints: ['login.microsoftonline.com'],
    buildPatch(variables) {
      const tenantId = resolveVar(this, variables, 'tenantId')
      return {
        discovery: true,
        issuer: `https://login.microsoftonline.com/${tenantId}/v2.0`,
        fetchUserInfo: false,
        authenticationMethod: 'client_secret_post',
        scope: 'openid profile email',
      }
    },
    referenceItems: [
      { labelKey: 'ThirdPartyLogin.issuer', value: 'https://login.microsoftonline.com/{tenantId}/v2.0' },
      { labelKey: 'ThirdPartyLogin.authenticationMethod', value: 'client_secret_post' },
      { labelKey: 'ThirdPartyLogin.scope', value: 'openid profile email' },
    ],
    guide: {
      id: 'entra-id',
      titleKey: 'ThirdPartyLogin.guide.entraId.title',
      summaryKey: 'ThirdPartyLogin.guide.entraId.summary',
      consoleUrl: 'https://entra.microsoft.com/#view/Microsoft_AAD_RegisteredApps/ApplicationsListBlade',
      consoleNameKey: 'ThirdPartyLogin.guide.console.entraId',
      docsUrl: 'https://learn.microsoft.com/entra/identity-platform/v2-protocols-oidc',
      docsNameKey: 'ThirdPartyLogin.guide.docs.oidc',
      steps: {
        basic: [
          {
            titleKey: 'ThirdPartyLogin.guide.entraId.step1CreateTitle',
            detailKey: 'ThirdPartyLogin.guide.entraId.step1CreateDetail',
            pathKey: 'ThirdPartyLogin.guide.entraId.step1CreatePath',
          },
          {
            titleKey: 'ThirdPartyLogin.guide.entraId.step3CallbackTitle',
            detailKey: 'ThirdPartyLogin.guide.entraId.step3CallbackDetail',
            pathKey: 'ThirdPartyLogin.guide.entraId.step3CallbackPath',
          },
        ],
        credentials: [
          {
            titleKey: 'ThirdPartyLogin.guide.entraId.step2TenantTitle',
            detailKey: 'ThirdPartyLogin.guide.entraId.step2TenantDetail',
            pathKey: 'ThirdPartyLogin.guide.entraId.step2TenantPath',
          },
          {
            titleKey: 'ThirdPartyLogin.guide.entraId.step2SecretTitle',
            detailKey: 'ThirdPartyLogin.guide.entraId.step2SecretDetail',
            pathKey: 'ThirdPartyLogin.guide.entraId.step2SecretPath',
          },
        ],
        accountBinding: commonAccountBindingSteps,
        defaultPermissions: commonDefaultPermissionSteps,
      },
      tipsKeys: [
        'ThirdPartyLogin.guide.entraId.tip1',
        'ThirdPartyLogin.guide.oidc.tipOpenid',
        'ThirdPartyLogin.guide.common.tipCallbackSaveFirst',
      ],
    },
  },
  {
    id: 'okta',
    method: 'oidc',
    labelKey: 'ThirdPartyLogin.preset.okta',
    consoleUrl: 'https://developer.okta.com/login/',
    consoleNameKey: 'ThirdPartyLogin.guide.console.okta',
    variables: [
      {
        key: 'domain',
        labelKey: 'ThirdPartyLogin.preset.var.oktaDomain',
        placeholderKey: 'ThirdPartyLogin.preset.var.oktaDomainPlaceholder',
        normalize: normalizeDomain,
      },
    ],
    hostHints: ['okta.com', 'oktapreview.com'],
    buildPatch(variables) {
      const domain = resolveVar(this, variables, 'domain')
      return {
        discovery: true,
        issuer: `https://${domain}/oauth2/default`,
        fetchUserInfo: false,
        authenticationMethod: 'client_secret_basic',
        scope: 'openid profile email',
      }
    },
    referenceItems: [
      { labelKey: 'ThirdPartyLogin.issuer', value: 'https://{domain}/oauth2/default' },
      { labelKey: 'ThirdPartyLogin.authenticationMethod', value: 'client_secret_basic' },
      { labelKey: 'ThirdPartyLogin.scope', value: 'openid profile email' },
    ],
    guide: {
      id: 'okta',
      titleKey: 'ThirdPartyLogin.guide.okta.title',
      summaryKey: 'ThirdPartyLogin.guide.okta.summary',
      consoleUrl: 'https://developer.okta.com/login/',
      consoleNameKey: 'ThirdPartyLogin.guide.console.okta',
      docsUrl: 'https://developer.okta.com/docs/guides/implement-grant-type/authcode/main/',
      docsNameKey: 'ThirdPartyLogin.guide.docs.oidc',
      steps: {
        basic: [
          {
            titleKey: 'ThirdPartyLogin.guide.okta.step1CreateTitle',
            detailKey: 'ThirdPartyLogin.guide.okta.step1CreateDetail',
            pathKey: 'ThirdPartyLogin.guide.okta.step1CreatePath',
          },
          {
            titleKey: 'ThirdPartyLogin.guide.okta.step3CallbackTitle',
            detailKey: 'ThirdPartyLogin.guide.okta.step3CallbackDetail',
            pathKey: 'ThirdPartyLogin.guide.okta.step3CallbackPath',
          },
        ],
        credentials: [
          {
            titleKey: 'ThirdPartyLogin.guide.okta.step2CredTitle',
            detailKey: 'ThirdPartyLogin.guide.okta.step2CredDetail',
            pathKey: 'ThirdPartyLogin.guide.okta.step2CredPath',
          },
        ],
        accountBinding: commonAccountBindingSteps,
        defaultPermissions: commonDefaultPermissionSteps,
      },
      tipsKeys: [
        'ThirdPartyLogin.guide.okta.tip1',
        'ThirdPartyLogin.guide.oidc.tipOpenid',
      ],
    },
  },
  {
    id: 'keycloak',
    method: 'oidc',
    labelKey: 'ThirdPartyLogin.preset.keycloak',
    consoleUrl: 'https://www.keycloak.org/documentation',
    consoleNameKey: 'ThirdPartyLogin.guide.console.keycloak',
    variables: [
      {
        key: 'host',
        labelKey: 'ThirdPartyLogin.preset.var.keycloakHost',
        placeholderKey: 'ThirdPartyLogin.preset.var.keycloakHostPlaceholder',
        normalize: normalizeOrigin,
      },
      {
        key: 'realm',
        labelKey: 'ThirdPartyLogin.preset.var.keycloakRealm',
        placeholderKey: 'ThirdPartyLogin.preset.var.keycloakRealmPlaceholder',
      },
    ],
    hostHints: ['/realms/'],
    buildPatch(variables) {
      const host = resolveVar(this, variables, 'host')
      const realm = resolveVar(this, variables, 'realm')
      return {
        discovery: true,
        issuer: `${host}/realms/${realm}`,
        fetchUserInfo: false,
        authenticationMethod: 'client_secret_basic',
        scope: 'openid profile email',
      }
    },
    referenceItems: [
      { labelKey: 'ThirdPartyLogin.issuer', value: 'https://{host}/realms/{realm}' },
      { labelKey: 'ThirdPartyLogin.authenticationMethod', value: 'client_secret_basic' },
      { labelKey: 'ThirdPartyLogin.scope', value: 'openid profile email' },
    ],
    guide: {
      id: 'keycloak',
      titleKey: 'ThirdPartyLogin.guide.keycloak.title',
      summaryKey: 'ThirdPartyLogin.guide.keycloak.summary',
      consoleUrl: 'https://www.keycloak.org/documentation',
      consoleNameKey: 'ThirdPartyLogin.guide.console.keycloak',
      docsUrl: 'https://www.keycloak.org/securing-apps/oidc-layers',
      docsNameKey: 'ThirdPartyLogin.guide.docs.oidc',
      steps: {
        basic: [
          {
            titleKey: 'ThirdPartyLogin.guide.keycloak.step1CreateTitle',
            detailKey: 'ThirdPartyLogin.guide.keycloak.step1CreateDetail',
            pathKey: 'ThirdPartyLogin.guide.keycloak.step1CreatePath',
          },
          {
            titleKey: 'ThirdPartyLogin.guide.keycloak.step3CallbackTitle',
            detailKey: 'ThirdPartyLogin.guide.keycloak.step3CallbackDetail',
            pathKey: 'ThirdPartyLogin.guide.keycloak.step3CallbackPath',
          },
        ],
        credentials: [
          {
            titleKey: 'ThirdPartyLogin.guide.keycloak.step2CredTitle',
            detailKey: 'ThirdPartyLogin.guide.keycloak.step2CredDetail',
            pathKey: 'ThirdPartyLogin.guide.keycloak.step2CredPath',
          },
        ],
        accountBinding: commonAccountBindingSteps,
        defaultPermissions: commonDefaultPermissionSteps,
      },
      tipsKeys: [
        'ThirdPartyLogin.guide.keycloak.tip1',
        'ThirdPartyLogin.guide.oidc.tipOpenid',
      ],
    },
  },
  {
    id: 'authing',
    method: 'oidc',
    labelKey: 'ThirdPartyLogin.preset.authing',
    consoleUrl: 'https://console.authing.cn/',
    consoleNameKey: 'ThirdPartyLogin.guide.console.authing',
    variables: [
      {
        key: 'domain',
        labelKey: 'ThirdPartyLogin.preset.var.authingDomain',
        placeholderKey: 'ThirdPartyLogin.preset.var.authingDomainPlaceholder',
        normalize: normalizeDomain,
      },
    ],
    hostHints: ['authing.cn'],
    buildPatch(variables) {
      const domain = resolveVar(this, variables, 'domain')
      return {
        discovery: true,
        issuer: `https://${domain}/oidc`,
        fetchUserInfo: false,
        authenticationMethod: 'client_secret_post',
        scope: 'openid profile email',
      }
    },
    referenceItems: [
      { labelKey: 'ThirdPartyLogin.issuer', value: 'https://{domain}/oidc' },
      { labelKey: 'ThirdPartyLogin.authenticationMethod', value: 'client_secret_post' },
      { labelKey: 'ThirdPartyLogin.scope', value: 'openid profile email' },
    ],
    guide: {
      id: 'authing',
      titleKey: 'ThirdPartyLogin.guide.authing.title',
      summaryKey: 'ThirdPartyLogin.guide.authing.summary',
      consoleUrl: 'https://console.authing.cn/',
      consoleNameKey: 'ThirdPartyLogin.guide.console.authing',
      docsUrl: 'https://docs.authing.cn/v2/concepts/oidc-common-questions.html',
      docsNameKey: 'ThirdPartyLogin.guide.docs.oidc',
      steps: {
        basic: [
          {
            titleKey: 'ThirdPartyLogin.guide.authing.step1CreateTitle',
            detailKey: 'ThirdPartyLogin.guide.authing.step1CreateDetail',
            pathKey: 'ThirdPartyLogin.guide.authing.step1CreatePath',
          },
          {
            titleKey: 'ThirdPartyLogin.guide.authing.step3CallbackTitle',
            detailKey: 'ThirdPartyLogin.guide.authing.step3CallbackDetail',
            pathKey: 'ThirdPartyLogin.guide.authing.step3CallbackPath',
          },
        ],
        credentials: [
          {
            titleKey: 'ThirdPartyLogin.guide.authing.step2CredTitle',
            detailKey: 'ThirdPartyLogin.guide.authing.step2CredDetail',
            pathKey: 'ThirdPartyLogin.guide.authing.step2CredPath',
          },
        ],
        accountBinding: commonAccountBindingSteps,
        defaultPermissions: commonDefaultPermissionSteps,
      },
      tipsKeys: [
        'ThirdPartyLogin.guide.oidc.tipOpenid',
        'ThirdPartyLogin.guide.common.tipCallbackSaveFirst',
      ],
    },
  },
]

const methodGuides: Record<LoginMethod, GuideContent> = {
  wechat: {
    id: 'wechat',
    titleKey: 'ThirdPartyLogin.guide.wechat.title',
    summaryKey: 'ThirdPartyLogin.guide.wechat.summary',
    consoleUrl: 'https://mp.weixin.qq.com/',
    consoleNameKey: 'ThirdPartyLogin.guide.console.wechat',
    docsUrl: 'https://developers.weixin.qq.com/doc/offiaccount/OA_Web_Apps/Wechat_webpage_authorization.html',
    docsNameKey: 'ThirdPartyLogin.guide.docs.oauth2',
    steps: {
      basic: [
        {
          titleKey: 'ThirdPartyLogin.guide.wechat.step1CreateTitle',
          detailKey: 'ThirdPartyLogin.guide.wechat.step1CreateDetail',
          pathKey: 'ThirdPartyLogin.guide.wechat.step1CreatePath',
        },
        {
          titleKey: 'ThirdPartyLogin.guide.wechat.step3CallbackTitle',
          detailKey: 'ThirdPartyLogin.guide.wechat.step3CallbackDetail',
          pathKey: 'ThirdPartyLogin.guide.wechat.step3CallbackPath',
        },
      ],
      credentials: [
        {
          titleKey: 'ThirdPartyLogin.guide.wechat.step2CredTitle',
          detailKey: 'ThirdPartyLogin.guide.wechat.step2CredDetail',
          pathKey: 'ThirdPartyLogin.guide.wechat.step2CredPath',
        },
      ],
      accountBinding: commonAccountBindingSteps,
      defaultPermissions: commonDefaultPermissionSteps,
    },
    tipsKeys: [
      'ThirdPartyLogin.guide.wechat.tip1',
      'ThirdPartyLogin.guide.common.tipCallbackSaveFirst',
    ],
  },
  dingtalk: {
    id: 'dingtalk',
    titleKey: 'ThirdPartyLogin.guide.dingtalk.title',
    summaryKey: 'ThirdPartyLogin.guide.dingtalk.summary',
    consoleUrl: 'https://open-dev.dingtalk.com/',
    consoleNameKey: 'ThirdPartyLogin.guide.console.dingtalk',
    docsUrl: 'https://open.dingtalk.com/document/orgapp/obtain-identity-credentials',
    docsNameKey: 'ThirdPartyLogin.guide.docs.oauth2',
    steps: {
      basic: [
        {
          titleKey: 'ThirdPartyLogin.guide.dingtalk.step1CreateTitle',
          detailKey: 'ThirdPartyLogin.guide.dingtalk.step1CreateDetail',
          pathKey: 'ThirdPartyLogin.guide.dingtalk.step1CreatePath',
        },
        {
          titleKey: 'ThirdPartyLogin.guide.dingtalk.step3CallbackTitle',
          detailKey: 'ThirdPartyLogin.guide.dingtalk.step3CallbackDetail',
          pathKey: 'ThirdPartyLogin.guide.dingtalk.step3CallbackPath',
        },
      ],
      credentials: [
        {
          titleKey: 'ThirdPartyLogin.guide.dingtalk.step2CredTitle',
          detailKey: 'ThirdPartyLogin.guide.dingtalk.step2CredDetail',
          pathKey: 'ThirdPartyLogin.guide.dingtalk.step2CredPath',
        },
      ],
      accountBinding: commonAccountBindingSteps,
      defaultPermissions: commonDefaultPermissionSteps,
    },
    tipsKeys: [
      'ThirdPartyLogin.guide.dingtalk.tip1',
      'ThirdPartyLogin.guide.common.tipCallbackSaveFirst',
    ],
  },
  oauth2: {
    id: 'oauth2-custom',
    titleKey: 'ThirdPartyLogin.guide.oauth2Custom.title',
    summaryKey: 'ThirdPartyLogin.guide.oauth2Custom.summary',
    docsUrl: 'https://oauth.net/2/',
    docsNameKey: 'ThirdPartyLogin.guide.docs.oauth2',
    steps: {
      basic: [
        {
          titleKey: 'ThirdPartyLogin.guide.oauth2Custom.step1Title',
          detailKey: 'ThirdPartyLogin.guide.oauth2Custom.step1Detail',
        },
        {
          titleKey: 'ThirdPartyLogin.guide.oauth2Custom.step3CallbackTitle',
          detailKey: 'ThirdPartyLogin.guide.oauth2Custom.step3CallbackDetail',
        },
      ],
      credentials: [
        {
          titleKey: 'ThirdPartyLogin.guide.oauth2Custom.step2EndpointsTitle',
          detailKey: 'ThirdPartyLogin.guide.oauth2Custom.step2EndpointsDetail',
        },
        {
          titleKey: 'ThirdPartyLogin.guide.oauth2Custom.step2UserIdTitle',
          detailKey: 'ThirdPartyLogin.guide.oauth2Custom.step2UserIdDetail',
        },
      ],
      accountBinding: commonAccountBindingSteps,
      defaultPermissions: commonDefaultPermissionSteps,
    },
    tipsKeys: [
      'ThirdPartyLogin.guide.oauth2Custom.tip1',
      'ThirdPartyLogin.guide.common.tipCallbackSaveFirst',
    ],
  },
  oidc: {
    id: 'oidc-custom',
    titleKey: 'ThirdPartyLogin.guide.oidcCustom.title',
    summaryKey: 'ThirdPartyLogin.guide.oidcCustom.summary',
    docsUrl: 'https://openid.net/developers/how-connect-works/',
    docsNameKey: 'ThirdPartyLogin.guide.docs.oidc',
    steps: {
      basic: [
        {
          titleKey: 'ThirdPartyLogin.guide.oidcCustom.step1Title',
          detailKey: 'ThirdPartyLogin.guide.oidcCustom.step1Detail',
        },
        {
          titleKey: 'ThirdPartyLogin.guide.oidcCustom.step3CallbackTitle',
          detailKey: 'ThirdPartyLogin.guide.oidcCustom.step3CallbackDetail',
        },
      ],
      credentials: [
        {
          titleKey: 'ThirdPartyLogin.guide.oidcCustom.step2DiscoveryTitle',
          detailKey: 'ThirdPartyLogin.guide.oidcCustom.step2DiscoveryDetail',
        },
        {
          titleKey: 'ThirdPartyLogin.guide.oidcCustom.step2AuthTitle',
          detailKey: 'ThirdPartyLogin.guide.oidcCustom.step2AuthDetail',
        },
      ],
      accountBinding: commonAccountBindingSteps,
      defaultPermissions: commonDefaultPermissionSteps,
    },
    tipsKeys: [
      'ThirdPartyLogin.guide.oidc.tipOpenid',
      'ThirdPartyLogin.guide.common.tipCallbackSaveFirst',
    ],
  },
}

export function supportsPresets(method: LoginMethod): method is PresetMethod {
  return method === 'oauth2' || method === 'oidc'
}

export function getPresetsByMethod(method: LoginMethod): ProviderPreset[] {
  if (!supportsPresets(method)) return []
  return providerPresets.filter(item => item.method === method)
}

export function findPreset(method: LoginMethod, presetId?: string): ProviderPreset | undefined {
  if (!presetId || presetId === CUSTOM_PRESET_ID || !supportsPresets(method)) return undefined
  return providerPresets.find(item => item.method === method && item.id === presetId)
}

export function createPresetVariables(preset?: ProviderPreset): Record<string, string> {
  const result: Record<string, string> = {}
  for (const item of preset?.variables || []) {
    result[item.key] = item.defaultValue ?? ''
  }
  return result
}

export function resolvePresetPatch(
  preset: ProviderPreset,
  variables: Record<string, string> = {},
): PresetFieldPatch {
  return preset.buildPatch(variables)
}

/** 仅写入协议连接参数，保留用户已填名称、客户端 ID/密钥、图标与建号配置。 */
export function applyPresetToDraft(
  draft: LoginConfigDraft,
  preset: ProviderPreset,
  variables: Record<string, string> = {},
): void {
  const patch = resolvePresetPatch(preset, variables)
  if (patch.discovery !== undefined) draft.discovery = patch.discovery
  if (patch.issuer !== undefined) draft.issuer = patch.issuer
  if (patch.authorizationUrl !== undefined) draft.authorizationUrl = patch.authorizationUrl
  if (patch.tokenUrl !== undefined) draft.tokenUrl = patch.tokenUrl
  if (patch.jwksUrl !== undefined) draft.jwksUrl = patch.jwksUrl
  if (patch.fetchUserInfo !== undefined) draft.fetchUserInfo = patch.fetchUserInfo
  if (patch.userInfoUrl !== undefined) draft.userInfoUrl = patch.userInfoUrl
  if (patch.authenticationMethod !== undefined) draft.authenticationMethod = patch.authenticationMethod
  if (patch.scope !== undefined) draft.scope = patch.scope
  if (patch.userIdField !== undefined) draft.userIdField = patch.userIdField
}

/** 编辑态按已有地址推断所属模板，仅用于高亮对应右侧帮助文档，不篡改已保存字段。 */
export function inferPresetId(
  draft: Pick<LoginConfigDraft, 'method' | 'issuer' | 'authorizationUrl'>,
): string {
  if (!supportsPresets(draft.method)) return CUSTOM_PRESET_ID
  const candidate = (draft.method === 'oidc' ? draft.issuer : draft.authorizationUrl).trim().toLowerCase()
  if (!candidate) return CUSTOM_PRESET_ID
  const matched = getPresetsByMethod(draft.method).find(preset =>
    preset.hostHints.some(hint => candidate.includes(hint.toLowerCase())),
  )
  return matched?.id ?? CUSTOM_PRESET_ID
}

export function getGuideFor(method: LoginMethod, presetId?: string): GuideContent {
  const preset = findPreset(method, presetId)
  if (preset) {
    return {
      ...preset.guide,
      referenceItems: preset.referenceItems,
    }
  }
  return methodGuides[method]
}
