import type { OidcClientAuthenticationMethod } from '@authentication-manager-ui/api/system/thirdPartyLogin'
import type { LoginConfigDraft, LoginMethod } from './model'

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

export interface ProviderPreset {
  id: string
  method: PresetMethod
  labelKey: string
  variables?: PresetVariable[]
  hostHints: string[]
  buildPatch: (variables: Record<string, string>) => PresetFieldPatch
  referenceItems: ReferenceItem[]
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

export const providerPresets: ProviderPreset[] = [
  // OAuth2 内置常用网站
  {
    id: 'github',
    method: 'oauth2',
    labelKey: 'ThirdPartyLogin.preset.github',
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
  },
  {
    id: 'gitlab',
    method: 'oauth2',
    labelKey: 'ThirdPartyLogin.preset.gitlab',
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
  },
  {
    id: 'gitee',
    method: 'oauth2',
    labelKey: 'ThirdPartyLogin.preset.gitee',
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
  },
  {
    id: 'feishu-oauth2',
    method: 'oauth2',
    labelKey: 'ThirdPartyLogin.preset.feishu',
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
  },

  // OIDC 内置常用网站
  {
    id: 'feishu-oidc',
    method: 'oidc',
    labelKey: 'ThirdPartyLogin.preset.feishu',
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
  },
  {
    id: 'entra-id',
    method: 'oidc',
    labelKey: 'ThirdPartyLogin.preset.entraId',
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
  },
  {
    id: 'okta',
    method: 'oidc',
    labelKey: 'ThirdPartyLogin.preset.okta',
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
  },
  {
    id: 'keycloak',
    method: 'oidc',
    labelKey: 'ThirdPartyLogin.preset.keycloak',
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
  },
  {
    id: 'authing',
    method: 'oidc',
    labelKey: 'ThirdPartyLogin.preset.authing',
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
  },
]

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
