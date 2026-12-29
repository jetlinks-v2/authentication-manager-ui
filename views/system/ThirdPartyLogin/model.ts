import globalI18n from '@jetlinks-web-core/locales'
import type { ExternalDirectoryUser, ThirdPartyDirectoryConfig } from '@authentication-manager-ui/api/system/thirdPartyDirectory'
import type {
  ApplicationProvider,
  EnumValue,
  OAuth2ClientSettings,
  OidcClientAuthenticationMethod,
  OidcConfiguration,
  ThirdPartyApplication,
  ThirdPartyApplicationPayload,
} from '@authentication-manager-ui/api/system/thirdPartyLogin'

export const loginMethods = ['oauth2', 'oidc', 'wechat', 'dingtalk'] as const

export type LoginMethod = typeof loginMethods[number]
export type MethodFilter = LoginMethod | 'all'
export type LoginSearchTerm = { value?: unknown; type?: string; terms?: LoginSearchTerm[] }

export interface LoginConfigDraft {
  method: LoginMethod
  name: string
  logoUrl: string
  appId: string
  appKey: string
  issuer: string
  discovery: boolean
  authorizationUrl: string
  tokenUrl: string
  jwksUrl: string
  fetchUserInfo: boolean
  userInfoUrl: string
  clientId: string
  authenticationMethod: OidcClientAuthenticationMethod
  usingSharedClient: boolean
  hasSecretRef: boolean
  secret: string
  scope: string
  customCallbackParams: boolean
  userIdField: string
  directory: ThirdPartyDirectoryConfig
  showOnLogin: boolean
  autoCreateUser: boolean
  defaultPasswd: string
  usernamePrefix: string
  roleIdList: string[]
  orgIdList: string[]
  enabled: boolean
}

export interface LoginConfig extends LoginConfigDraft {
  id: string
  createdAt: string
}

export function createDirectoryConfig(): ThirdPartyDirectoryConfig {
  return {
    enabled: false,
    protocol: 'scim2',
    externalIdField: 'id',
    fetchGroups: false,
    fetchRoles: false,
    scim2: {
      baseUrl: '',
      groupsUrl: '',
      rolesUrl: '',
      authType: 'reuse_sso_credentials',
      tokenUrl: '',
      clientId: '',
      hasSecret: false,
      scope: '',
      queryMode: 'list_and_search',
      pageSize: 50,
      timeoutSeconds: 10,
    },
  }
}

export function directoryDraft(saved?: ThirdPartyDirectoryConfig): ThirdPartyDirectoryConfig {
  const defaults = createDirectoryConfig()
  if (!saved) return defaults
  const scim2 = { ...defaults.scim2, ...saved.scim2 }
  delete scim2.clientSecret
  const directory = { ...defaults, ...saved, scim2 }
  return scim2.authType === 'reuse_sso_credentials' ? directoryPayload(directory) : directory
}

export function isDirectoryUrl(value: string): boolean {
  if (!/^https?:\/\/[^/\s\\][^\s\\]*$/i.test(value.trim())) return false
  try {
    const url = new URL(value)
    const privateIPv4 = /^(?:10\.\d+|172\.(?:1[6-9]|2\d|3[01])|192\.168)\.\d+\.\d+$/.test(url.hostname)
    return (url.protocol === 'https:' || privateIPv4) && !url.username && !url.password && !url.hash && !url.search
  } catch {
    return false
  }
}

export function isDirectoryGroupsUrl(value: string): boolean {
  const path = value.trim()
  if (!path || isDirectoryUrl(path)) return true
  return path.startsWith('/') && !path.startsWith('//') && !/[\s\\#?]|\.\./.test(path)
}

export function isDirectoryRolesUrl(value: string): boolean {
  return !/^http:/i.test(value.trim()) && isDirectoryGroupsUrl(value)
}

export function resolveDirectoryGroupsUrl(baseUrl: string, groupsUrl?: string): string {
  const path = groupsUrl?.trim() || '/Groups'
  return path.startsWith('/') ? baseUrl.trim().replace(/\/+$/, '') + path : path
}

export function directorySamples(samples: ExternalDirectoryUser[], field: ThirdPartyDirectoryConfig['externalIdField']) {
  const mask = (value: string) => value ? `${value.length > 1 ? value[0] : ''}***` : ''
  return samples.slice(0, 3).map(({ displayName, externalUserId, username, email, active }) => ({
    displayName: mask(displayName),
    username: mask(username),
    email: mask(email),
    active,
    externalUserId: field === 'userName' || /@|^\+?\d{7,}$/.test(externalUserId)
      ? mask(externalUserId)
      : externalUserId,
  }))
}

function canKeepEndpoint(url: string, previous?: string): boolean {
  const path = url.trim()
  return !path || path.startsWith('/') || path === previous?.trim()
}

export function canKeepDirectorySecret(directory: ThirdPartyDirectoryConfig, saved?: ThirdPartyDirectoryConfig): boolean {
  const current = directory.scim2
  const previous = saved?.scim2
  return current.authType !== 'reuse_sso_credentials' && previous?.hasSecret === true && current.authType === previous.authType
    && current.baseUrl.trim() === previous.baseUrl.trim()
    && (!directory.fetchGroups || canKeepEndpoint(current.groupsUrl, previous.groupsUrl))
    && (!directory.fetchRoles || canKeepEndpoint(current.rolesUrl, previous.rolesUrl))
    && (current.authType === 'bearer_token'
      || (current.tokenUrl.trim() === previous.tokenUrl.trim() && current.clientId.trim() === previous.clientId.trim()))
}

export function directoryPayload(directory: ThirdPartyDirectoryConfig, saved?: ThirdPartyDirectoryConfig): ThirdPartyDirectoryConfig {
  const scim2 = { ...directory.scim2 }
  const oauth = scim2.authType === 'oauth2_client_credentials'
  scim2.baseUrl = scim2.baseUrl.trim()
  scim2.groupsUrl = directory.fetchGroups ? scim2.groupsUrl.trim() : ''
  scim2.rolesUrl = directory.fetchRoles ? scim2.rolesUrl.trim() : ''
  scim2.tokenUrl = oauth ? scim2.tokenUrl.trim() : ''
  scim2.clientId = oauth ? scim2.clientId.trim() : ''
  scim2.scope = scim2.authType === 'bearer_token' ? '' : scim2.scope.trim()
  scim2.hasSecret = canKeepDirectorySecret(directory, saved)
  if (scim2.authType === 'reuse_sso_credentials' || !scim2.clientSecret?.trim()) delete scim2.clientSecret
  return { ...directory, scim2 }
}

export function createDraft(method: LoginMethod): LoginConfigDraft {
  return {
    method,
    name: '',
    logoUrl: '',
    appId: '',
    appKey: '',
    issuer: '',
    discovery: true,
    authorizationUrl: '',
    tokenUrl: '',
    jwksUrl: '',
    fetchUserInfo: false,
    userInfoUrl: '',
    clientId: '',
    authenticationMethod: 'client_secret_basic',
    usingSharedClient: false,
    hasSecretRef: false,
    secret: '',
    scope: method === 'oidc' ? 'openid profile email' : '',
    customCallbackParams: false,
    userIdField: '',
    directory: createDirectoryConfig(),
    showOnLogin: true,
    autoCreateUser: true,
    defaultPasswd: '',
    usernamePrefix: '',
    roleIdList: [],
    orgIdList: [],
    enabled: false,
  }
}

export function identifierOf(config: LoginConfigDraft): string {
  switch (config.method) {
    case 'wechat': return config.appId.trim()
    case 'dingtalk': return config.appKey.trim()
    case 'oauth2':
    case 'oidc': return config.clientId.trim()
  }
}

export function filterConfigs(items: LoginConfig[], method: MethodFilter, query: string | LoginSearchTerm[]): LoginConfig[] {
  const terms = typeof query === 'string' ? [{ value: query }] : query
  return items.filter(item => (method === 'all' || item.method === method)
    && matchesSearchTerms([item.name, identifierOf(item)].map(value => value.toLowerCase()), terms))
}

function matchesSearchTerms(values: string[], terms: LoginSearchTerm[]): boolean {
  return terms.reduce((matched, term, index) => {
    const current = term.terms
      ? matchesSearchTerms(values, term.terms)
      : values.some(value => value.includes(String(term.value ?? '').trim().toLowerCase()))
    return index === 0 ? current : term.type === 'or' ? matched || current : matched && current
  }, true)
}

const wechatProvider: ApplicationProvider = 'wechat-official-account'

function enumValue(value?: string | EnumValue): string {
  return typeof value === 'string' ? value : value?.value || ''
}

function methodOf({ provider, sso }: ThirdPartyApplication): LoginMethod | undefined {
  if (provider === wechatProvider) return 'wechat'
  if (provider === 'dingtalk-ent-app') return 'dingtalk'
  const type = enumValue(sso?.configuration?.type).toLowerCase()
  if (provider === 'third-party' && (type === 'oauth2' || type === 'oidc')) return type
  return undefined
}

/** 只接入后端已存在的登录 provider，不依赖是否已展示在登录页。 */
export function isSupportedApplication(application: ThirdPartyApplication): boolean {
  return methodOf(application) !== undefined
}

function hasSecretReference(ref: OAuth2ClientSettings['secretRef']): boolean {
  if (typeof ref === 'string') return ref.trim().length > 0
  return ref != null && typeof ref === 'object' && Object.keys(ref).length > 0
}

/** 将应用管理实体转换为当前页面的统一展示模型。 */
export function fromApplication(
  application: ThirdPartyApplication,
  includeSecret = false,
): LoginConfig | undefined {
  const method = methodOf(application)
  if (!method) return undefined

  const configuration = application.sso?.configuration || {}
  const oauth2 = method === 'oauth2' ? configuration.oauth2 : undefined
  const oidc = method === 'oidc' ? configuration.oidc : undefined
  const endpoints = oidc || oauth2
  const sharedClient = oidc?.useSharedClient ? application.configurations?.authentication : undefined
  const client = sharedClient ?? oidc?.client
  const authMethod = enumValue(client?.authenticationMethod)
  const authenticationMethod = authMethod === 'client_secret_post' || authMethod === 'none'
    ? authMethod
    : 'client_secret_basic'
  const hasSecretRef = hasSecretReference(client?.secretRef)
  let secret = ''
  if (includeSecret) {
    if (method === 'oidc') {
      if (authenticationMethod !== 'none' && !hasSecretRef) secret = client?.clientSecret || ''
    } else {
      secret = (method === 'oauth2' ? oauth2?.clientSecret : configuration.appSecret) || ''
    }
  }
  const timestamp = application.createTime

  return {
    ...createDraft(method),
    id: application.id,
    method,
    name: application.name,
    logoUrl: application.logoUrl || '',
    appId: configuration.appId || '',
    appKey: configuration.appKey || '',
    issuer: oidc?.issuer || '',
    discovery: oidc?.discovery ?? true,
    authorizationUrl: endpoints?.authorizationUrl || '',
    tokenUrl: endpoints?.tokenUrl || '',
    jwksUrl: oidc?.jwksUrl || '',
    fetchUserInfo: oidc?.fetchUserInfo ?? false,
    userInfoUrl: endpoints?.userInfoUrl || '',
    clientId: client?.clientId || oauth2?.clientId || '',
    authenticationMethod,
    usingSharedClient: Boolean(sharedClient),
    hasSecretRef,
    secret,
    scope: (method === 'oauth2' || method === 'oidc' ? endpoints?.scope : configuration.scope) || '',
    customCallbackParams: method === 'oauth2' && (oauth2?.customCallbackParams ?? true),
    userIdField: oauth2?.userProperty?.userId || '',
    directory: directoryDraft(method === 'oauth2' || method === 'oidc' ? application.configurations?.directory : undefined),
    showOnLogin: (application.integrationModes || [])
      .some(mode => enumValue(mode) === 'ssoClient'),
    // 历史缺失开关沿用后端 false 默认值，密码仅用于编辑详情。
    autoCreateUser: application.sso?.autoCreateUser ?? false,
    defaultPasswd: includeSecret ? application.sso?.defaultPasswd || '' : '',
    usernamePrefix: application.sso?.usernamePrefix || '',
    roleIdList: [...(application.sso?.roleIdList || [])],
    orgIdList: [...(application.sso?.orgIdList || [])],
    enabled: enumValue(application.state) === 'enabled',
    createdAt: timestamp ? new Date(timestamp).toLocaleString() : globalI18n.global.t('comm.table.empty-2'),
  }
}

function oidcClientPayload(draft: LoginConfigDraft, current?: OAuth2ClientSettings): OAuth2ClientSettings {
  const client = { ...current, clientId: draft.clientId.trim(), authenticationMethod: draft.authenticationMethod }
  if (draft.authenticationMethod !== 'none' && draft.secret.trim()) {
    client.clientSecret = draft.secret
    delete client.secretRef
  } else if (draft.authenticationMethod === 'none' || hasSecretReference(client.secretRef)) {
    delete client.clientSecret
  }
  return client
}

/** 构造现有应用管理保存契约，并保留页面未承载的既有 SSO 配置。 */
export function toApplicationPayload(
  draft: LoginConfigDraft,
  current?: ThirdPartyApplication,
): ThirdPartyApplicationPayload {
  const currentSso = current?.sso
  const currentConfiguration = currentSso?.configuration || {}
  let configurations = current?.configurations
  let provider: ApplicationProvider
  let configuration = { ...currentConfiguration }
  const integrationModes = (current?.integrationModes || [])
    .map(enumValue)
    .filter(mode => mode && mode !== 'ssoClient')
  if (draft.showOnLogin) integrationModes.push('ssoClient')

  if (draft.method === 'wechat') {
    provider = wechatProvider
    configuration = {
      ...configuration,
      appId: draft.appId.trim(),
      appSecret: draft.secret,
    }
  } else if (draft.method === 'dingtalk') {
    provider = 'dingtalk-ent-app'
    configuration = {
      ...configuration,
      appKey: draft.appKey.trim(),
      appSecret: draft.secret,
    }
  } else if (draft.method === 'oidc') {
    provider = 'third-party'
    const oidc: OidcConfiguration = {
      ...currentConfiguration.oidc,
      issuer: draft.issuer.trim(),
      discovery: draft.discovery,
      fetchUserInfo: draft.fetchUserInfo,
      scope: draft.scope.trim().replace(/[ \t\n\r\f\v]+/g, ' '),
    }
    if (!draft.discovery) {
      oidc.authorizationUrl = draft.authorizationUrl.trim()
      oidc.tokenUrl = draft.tokenUrl.trim()
      oidc.jwksUrl = draft.jwksUrl.trim()
      if (draft.fetchUserInfo) oidc.userInfoUrl = draft.userInfoUrl.trim()
    }
    if (oidc.useSharedClient && configurations?.authentication) {
      configurations = { ...configurations, authentication: oidcClientPayload(draft, configurations.authentication) }
    } else {
      if (oidc.useSharedClient) oidc.useSharedClient = false
      oidc.client = oidcClientPayload(draft, oidc.client)
    }
    configuration = { ...configuration, type: 'oidc', oidc }
  } else {
    provider = 'third-party'
    const currentOauth2 = currentConfiguration.oauth2 || {}
    const userProperty = currentOauth2.userProperty || {}
    configuration = {
      ...configuration,
      type: 'oauth2',
      oauth2: {
        ...currentOauth2,
        authorizationUrl: draft.authorizationUrl.trim(),
        tokenUrl: draft.tokenUrl.trim(),
        userInfoUrl: draft.userInfoUrl.trim(),
        clientId: draft.clientId.trim(),
        clientSecret: draft.secret,
        scope: draft.scope.trim(),
        customCallbackParams: draft.customCallbackParams,
        userProperty: {
          ...userProperty,
          userId: draft.userIdField.trim(),
          username: userProperty.username || draft.userIdField.trim(),
        },
        tokenRequestType: currentOauth2.tokenRequestType || 'POST_BODY',
      },
    }
  }

  const savedDirectory = configurations?.directory
  if (draft.method === 'oauth2' || draft.method === 'oidc') {
    if (draft.directory.enabled) {
      configurations = { ...configurations, directory: directoryPayload(draft.directory, savedDirectory) }
    } else if (savedDirectory) {
      configurations = { ...configurations, directory: { ...directoryDraft(savedDirectory), enabled: false } }
    }
  }

  const sso = {
    ...currentSso,
    configuration,
    autoCreateUser: draft.autoCreateUser,
    defaultPasswd: draft.defaultPasswd,
    roleIdList: [...draft.roleIdList],
    orgIdList: [...draft.orgIdList],
  }
  const usernamePrefix = draft.usernamePrefix.trim()
  if (usernamePrefix) sso.usernamePrefix = usernamePrefix
  else delete sso.usernamePrefix

  return {
    name: draft.name.trim(),
    provider,
    logoUrl: draft.logoUrl || undefined,
    description: current?.description,
    integrationModes,
    sso,
    state: draft.enabled ? 'enabled' : 'disabled',
    configurations,
    group: current?.group,
    code: current?.code,
  }
}
