import globalI18n from '@jetlinks-web-core/locales'
import type { InspectTarget, UserSyncEndpointRequest, UserSyncExternalUser, ThirdPartyUserSyncConfig } from '@authentication-manager-ui/api/system/thirdPartyUserSync'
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
  userSync: ThirdPartyUserSyncConfig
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

export function createEndpointRequest(): UserSyncEndpointRequest {
  return {
    method: 'GET',
    headers: {},
    bodyType: 'json',
    body: '',
    formFields: {},
  }
}

export function endpointRequestDraft(saved?: UserSyncEndpointRequest): UserSyncEndpointRequest {
  const draft = createEndpointRequest()
  if (!saved) return draft
  draft.method = saved.method === 'POST' ? 'POST' : 'GET'
  draft.bodyType = saved.bodyType === 'form' ? 'form' : 'json'
  draft.body = typeof saved.body === 'string' ? saved.body : ''
  draft.headers = { ...(saved.headers ?? {}) }
  draft.formFields = { ...(saved.formFields ?? {}) }
  return draft
}

export function createUserSyncConfig(): ThirdPartyUserSyncConfig {
  return {
    enabled: false,
    provider: 'default',
    variables: {},
    usersUrl: '',
    fetchGroups: false,
    groupsUrl: '',
    fetchRoles: false,
    rolesUrl: '',
    authType: 'reuse_sso_credentials',
    tokenUrl: '',
    clientId: '',
    hasSecret: false,
    tokenParamName: '',
    scope: '',
    externalIdField: 'id',
    queryMode: 'list_and_search',
    pageSize: 50,
    timeoutSeconds: 10,
    mapping: {
      groupVariables: {}, roleVariables: {},
      usersListPath: '', usersTotalPath: '', usernameField: '', displayNameField: '',
      emailField: '', telephoneField: '', activeField: '', activeValue: '',
      groupsListPath: '', groupIdField: '', groupNameField: '',
      rolesListPath: '', roleIdField: '', roleNameField: '',
    },
  }
}

export function userSyncDraft(saved?: ThirdPartyUserSyncConfig): ThirdPartyUserSyncConfig {
  const draft = createUserSyncConfig()
  if (!saved) return draft
  for (const key of Object.keys(draft) as (keyof ThirdPartyUserSyncConfig)[]) {
    if (key !== 'mapping' && key !== 'usersRequest' && key !== 'groupsRequest' && key !== 'rolesRequest' && saved[key] != null) {
      Object.assign(draft, { [key]: saved[key] })
    }
  }
  draft.provider = draft.provider?.trim() || 'default'
  draft.hasSecret = draft.authType !== 'reuse_sso_credentials' && !!(saved.hasSecret || saved.clientSecret?.trim())
  if (saved.usersRequest) draft.usersRequest = endpointRequestDraft(saved.usersRequest)
  if (saved.groupsRequest) draft.groupsRequest = endpointRequestDraft(saved.groupsRequest)
  if (saved.rolesRequest) draft.rolesRequest = endpointRequestDraft(saved.rolesRequest)
  for (const [key, value] of Object.entries(saved.mapping ?? {})) {
    if (value != null && Object.prototype.hasOwnProperty.call(draft.mapping, key)) Object.assign(draft.mapping, { [key]: value })
  }
  draft.variables = { ...saved.variables }
  draft.mapping.groupVariables = { ...saved.mapping?.groupVariables }
  draft.mapping.roleVariables = { ...saved.mapping?.roleVariables }
  return draft
}

function syncOrigin(value: string): string | undefined {
  const address = value?.trim()
  const authority = address?.match(/^https?:\/\/([^/?#]+)/i)?.[1]
  if (!authority || authority.endsWith(':') || /[{}@%]/.test(authority)) return
  const expanded = address.replace(/\{[A-Za-z][A-Za-z0-9_]*\}/g, 'placeholder')
  if (/[{}<>"|^`#\s\\]|%(?![\da-f]{2})/i.test(expanded)) return
  try {
    const url = new URL(expanded)
    if (url.port === '0' || url.pathname.startsWith('//')) return
    const privateIPv4 = /^(?:10\.\d+|172\.(?:1[6-9]|2\d|3[01])|192\.168)\.\d+\.\d+$/.test(url.hostname)
    if (url.protocol === 'https:' || privateIPv4) return url.origin
  } catch {
    return
  }
}

export const listVariables = ['page', 'pageSize']
export const userVariables = [...listVariables, 'keyword']

export function validVariableNames(names: string[]) {
  return new Set(names).size === names.length && names.every(name =>
    /^[A-Za-z][A-Za-z0-9_]*$/.test(name) && !userVariables.includes(name))
}

function endpointContainsToken(request: UserSyncEndpointRequest | undefined, token: string): boolean {
  if (!request) return false
  if (Object.values(request.headers ?? {}).some(value => typeof value === 'string' && value.includes(token))) return true
  if (request.method !== 'POST') return false
  if (request.bodyType === 'form') {
    return Object.values(request.formFields ?? {}).some(value => typeof value === 'string' && value.includes(token))
  }
  return typeof request.body === 'string' && request.body.includes(token)
}

function allowedTemplateVariables(kind: 'users' | 'list', config?: ThirdPartyUserSyncConfig): Set<string> | undefined {
  const sources = [config?.variables]
  if (kind === 'users') sources.push(config?.mapping?.groupVariables, config?.mapping?.roleVariables)
  const entries = sources.flatMap(source => Object.entries(source ?? {}))
  const names = entries.map(([name]) => name)
  if (!validVariableNames(names) || entries.some(([, value]) => !value?.trim())) return undefined
  return new Set([...names, ...(kind === 'list' ? listVariables : userVariables)])
}

export function hasOnlyAllowedVariables(text: string, kind: 'users' | 'list', config?: ThirdPartyUserSyncConfig): boolean {
  const allowed = allowedTemplateVariables(kind, config)
  if (!allowed) return false
  return [...(text || '').matchAll(/\{(\w+)\}/g)].every(match => allowed.has(match[1]))
}

export function replaceUnquotedNumericPlaceholders(template: string): string {
  let out = ''
  let inString = false
  let escaped = false
  for (let i = 0; i < template.length; i++) {
    const ch = template[i]
    if (inString) {
      out += ch
      if (escaped) escaped = false
      else if (ch === '\\') escaped = true
      else if (ch === '"') inString = false
      continue
    }
    if (ch === '"') {
      inString = true
      out += ch
      continue
    }
    if (template.startsWith('{page}', i)) {
      out += '1'
      i += '{page}'.length - 1
    } else if (template.startsWith('{pageSize}', i)) {
      out += '50'
      i += '{pageSize}'.length - 1
    } else {
      out += ch
    }
  }
  return out
}

export function isUserSyncJsonBody(body: string, kind: 'users' | 'list', config?: ThirdPartyUserSyncConfig): boolean {
  const trimmed = (body || '').trim()
  if (!trimmed) return true
  if (!hasOnlyAllowedVariables(trimmed, kind, config)) return false
  try {
    JSON.parse(replaceUnquotedNumericPlaceholders(trimmed))
    return true
  } catch {
    return false
  }
}

export function isUserSyncHeaderName(name: string, config?: ThirdPartyUserSyncConfig): boolean {
  const trimmed = (name || '').trim()
  if (!isUserSyncTokenName(trimmed, true)) return false
  const lower = trimmed.toLowerCase()
  const authHeader = config?.authType === 'header_token'
    ? (config.tokenParamName || '').trim().toLowerCase()
    : config?.authType === 'query_token' ? '' : 'authorization'
  return !authHeader || lower !== authHeader
}

export function isUserSyncUrl(value: string, kind: 'users' | 'list' | 'token' = 'users', config?: ThirdPartyUserSyncConfig): boolean {
  if (!syncOrigin(value)) return false
  if (kind === 'token') return !value.includes('{')
  return hasOnlyAllowedVariables(value, kind, config)
}

function needsUpstream(config: ThirdPartyUserSyncConfig, source: 'group' | 'role', samples?: Record<string, string>) {
  const names = Object.keys(config.mapping[`${source}Variables`] ?? {})
  return names.some(name => {
    const token = `{${name}}`
    const used = config.usersUrl.includes(token) || endpointContainsToken(config.usersRequest, token)
    return used && (!samples || !Object.prototype.hasOwnProperty.call(samples, name) || !samples[name].trim())
  })
}

export function missingUserSyncDimension(config: ThirdPartyUserSyncConfig) {
  if (needsUpstream(config, 'group') && (!config.fetchGroups || !isUserSyncUrl(config.groupsUrl, 'list', config))) return 'groupId'
  if (needsUpstream(config, 'role') && (!config.fetchRoles || !isUserSyncUrl(config.rolesUrl, 'list', config))) return 'roleId'
}

const reservedHeaders = new Set([
  'host', 'content-length', 'transfer-encoding', 'connection', 'upgrade',
  'te', 'trailer', 'expect', 'proxy-authorization', 'proxy-connection',
])

export function isUserSyncTokenName(value: string, header: boolean): boolean {
  const name = value?.trim()
  return !!name && /^[A-Za-z0-9_.~-]+$/.test(name) && !(header && reservedHeaders.has(name.toLowerCase()))
}

export function userSyncSamples(samples: UserSyncExternalUser[], _field?: ThirdPartyUserSyncConfig['externalIdField']) {
  const mask = (value: string) => value ? `${value.length > 1 ? value[0] : ''}***` : ''
  return samples.slice(0, 3).map(({ displayName, externalUserId, username, email, active, departmentNames }) => ({
    displayName,
    username,
    departmentNames: Array.isArray(departmentNames) ? departmentNames : [],
    email: mask(email),
    active,
    externalUserId,
  }))
}

function sameOrigin(address: string, previous: string): boolean {
  const origin = syncOrigin(address)
  return !!origin && origin === syncOrigin(previous)
}

export function canKeepUserSyncSecret(
  current: ThirdPartyUserSyncConfig, saved?: ThirdPartyUserSyncConfig, target?: InspectTarget, samples?: Record<string, string>,
): boolean {
  const groups = target === 'users' ? needsUpstream(current, 'group', samples) : target ? target === 'groups' : current.fetchGroups
  const roles = target === 'users' ? needsUpstream(current, 'role', samples) : target ? target === 'roles' : current.fetchRoles
  return !!saved?.hasSecret && current.authType !== 'reuse_sso_credentials' && current.authType === saved.authType
    && (current.provider?.trim() || 'default').toLowerCase() === (saved.provider?.trim() || 'default').toLowerCase()
    && (target === 'groups' || target === 'roles' || sameOrigin(current.usersUrl, saved.usersUrl))
    && (!groups || sameOrigin(current.groupsUrl, saved.fetchGroups ? saved.groupsUrl : saved.usersUrl))
    && (!roles || sameOrigin(current.rolesUrl, saved.fetchRoles ? saved.rolesUrl : saved.usersUrl))
    && (current.authType !== 'oauth2_client_credentials' || sameOrigin(current.tokenUrl, saved.tokenUrl))
}

function endpointRequestPayload(request?: UserSyncEndpointRequest): UserSyncEndpointRequest | undefined {
  const normalized = endpointRequestDraft(request)
  const headers = Object.fromEntries(
    Object.entries(normalized.headers ?? {})
      .map(([key, value]) => [key.trim(), value ?? ''])
      .filter(([key]) => Boolean(key)),
  )
  const isPost = normalized.method === 'POST'
  const body = isPost && normalized.bodyType === 'json' ? (normalized.body ?? '').trim() : ''
  const formFields = isPost && normalized.bodyType === 'form'
    ? Object.fromEntries(
      Object.entries(normalized.formFields ?? {})
        .map(([key, value]) => [key.trim(), value ?? ''])
        .filter(([key]) => Boolean(key)),
    )
    : {}
  if (!isPost && !Object.keys(headers).length) return undefined
  return {
    method: normalized.method,
    headers,
    bodyType: normalized.bodyType,
    ...(body ? { body } : {}),
    ...(Object.keys(formFields).length ? { formFields } : {}),
  }
}

export function userSyncPayload(userSync: ThirdPartyUserSyncConfig, saved?: ThirdPartyUserSyncConfig): ThirdPartyUserSyncConfig {
  if (!userSync.enabled && saved) return { ...userSyncDraft(saved), enabled: false }
  const config = userSyncDraft(userSync)
  const oauth = config.authType === 'oauth2_client_credentials'
  const reuse = config.authType === 'reuse_sso_credentials'
  const namedToken = config.authType === 'query_token' || config.authType === 'header_token'
  config.usersUrl = config.usersUrl.trim()
  config.groupsUrl = config.fetchGroups ? config.groupsUrl.trim() : ''
  config.rolesUrl = config.fetchRoles ? config.rolesUrl.trim() : ''
  const usersRequest = endpointRequestPayload(config.usersRequest)
  const groupsRequest = config.fetchGroups ? endpointRequestPayload(config.groupsRequest) : undefined
  const rolesRequest = config.fetchRoles ? endpointRequestPayload(config.rolesRequest) : undefined
  if (usersRequest) config.usersRequest = usersRequest
  else delete config.usersRequest
  if (groupsRequest) config.groupsRequest = groupsRequest
  else delete config.groupsRequest
  if (rolesRequest) config.rolesRequest = rolesRequest
  else delete config.rolesRequest
  config.tokenUrl = oauth ? config.tokenUrl.trim() : ''
  config.clientId = oauth ? config.clientId.trim() : ''
  config.scope = oauth || reuse ? config.scope.trim() : ''
  config.tokenParamName = namedToken ? config.tokenParamName.trim() : ''
  config.externalIdField = config.externalIdField.trim() || 'id'
  config.variables = Object.fromEntries(
    Object.entries(config.variables ?? {}).map(([name, value]) => [name, value.trim()]),
  )
  for (const key of Object.keys(config.mapping) as (keyof typeof config.mapping)[]) {
    if (key === 'groupVariables' || key === 'roleVariables') {
      const active = key === 'groupVariables' ? config.fetchGroups : config.fetchRoles
      config.mapping[key] = active
        ? Object.fromEntries(Object.entries(config.mapping[key] ?? {}).map(([name, path]) => [name, path.trim()]))
        : {}
      continue
    }
    config.mapping[key] = config.mapping[key]?.trim() ?? ''
  }
  if (!reuse && userSync.clientSecret?.trim()) config.clientSecret = userSync.clientSecret
  config.hasSecret = !!config.clientSecret || canKeepUserSyncSecret(config, saved)
  return config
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
    userSync: createUserSyncConfig(),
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
    userSync: userSyncDraft(method === 'oauth2' || method === 'oidc' ? application.sso?.userSync : undefined),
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
  const configurations = current?.configurations && { ...current.configurations }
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
      configurations.authentication = oidcClientPayload(draft, configurations.authentication)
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

  const sso = {
    ...currentSso,
    configuration,
    autoCreateUser: draft.autoCreateUser,
    defaultPasswd: draft.defaultPasswd,
    roleIdList: [...draft.roleIdList],
    orgIdList: [...draft.orgIdList],
  }
  if (draft.method === 'oauth2' || draft.method === 'oidc') {
    const saved = currentSso?.userSync
    if (draft.userSync.enabled || (saved && Object.keys(saved).length)) {
      sso.userSync = userSyncPayload(draft.userSync, saved && userSyncDraft(saved))
    }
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
