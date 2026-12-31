import { request } from '@jetlinks-web/core'
import type { AxiosResponseRewrite } from '@jetlinks-web/types'
import { getRequestBaseApi, getRequestHeaders } from '@jetlinks-web-core/utils'
import { langKey } from '@jetlinks-web-core/utils/consts'
import { Observable } from 'rxjs'
import { queryUserListNoPaging } from './user'

export type UserSyncAuthType = 'reuse_sso_credentials' | 'oauth2_client_credentials' | 'bearer_token' | 'query_token' | 'header_token'
export type UserSyncQueryMode = 'list_and_search' | 'exact_lookup'
export type UserSyncRequestMethod = 'GET' | 'POST'
export type UserSyncBodyType = 'json' | 'form'

export interface UserSyncEndpointRequest {
  method: UserSyncRequestMethod
  headers?: Record<string, string>
  bodyType: UserSyncBodyType
  body?: string
  formFields?: Record<string, string>
}

export interface UserSyncSsoCredentials {
  method: 'oauth2' | 'oidc' | 'wechat' | 'dingtalk'
  authenticationMethod: 'client_secret_basic' | 'client_secret_post' | 'none'
  discovery: boolean
  issuer: string
  tokenUrl: string
  clientId: string
  clientSecret?: string
  hasSecret: boolean
}

export interface UserSyncMapping {
  groupVariables?: Record<string, string>
  roleVariables?: Record<string, string>
  usersListPath: string
  usersTotalPath: string
  usernameField: string
  displayNameField: string
  emailField: string
  telephoneField: string
  activeField: string
  activeValue: string
  groupsListPath: string
  groupIdField: string
  groupNameField: string
  rolesListPath: string
  roleIdField: string
  roleNameField: string
}

export interface ThirdPartyUserSyncConfig {
  variables?: Record<string, string>
  enabled: boolean
  provider?: string
  usersUrl: string
  fetchGroups: boolean
  groupsUrl: string
  fetchRoles: boolean
  rolesUrl: string
  usersRequest?: UserSyncEndpointRequest
  groupsRequest?: UserSyncEndpointRequest
  rolesRequest?: UserSyncEndpointRequest
  authType: UserSyncAuthType
  tokenUrl: string
  clientId: string
  clientSecret?: string
  hasSecret: boolean
  tokenParamName: string
  scope: string
  externalIdField: string
  queryMode: UserSyncQueryMode
  pageSize: number
  timeoutSeconds: number
  mapping: UserSyncMapping
}

export interface UserSyncExternalUser {
  externalUserId: string
  username: string
  displayName: string
  active: boolean
  email: string
  telephone: string
  employeeNumber: string
  departmentNames: string[]
  roleNames?: string[]
  roles?: UserSyncExternalRole[]
  title: string
  bound: boolean
  boundUserId?: string
  boundUsername?: string
  boundOrgIds?: string[]
  boundRoleIds?: string[]
}

export interface UserSyncExternalGroup {
  id: string
  displayName: string
  memberCount: number
}

export interface UserSyncExternalRole {
  id: string
  displayName: string
  memberCount?: number
}

export interface ThirdPartyUserSyncTestResult {
  connected: boolean
  error?: string
  usersConnected?: boolean
  supportsGroups: boolean
  groups?: UserSyncExternalGroup[]
  supportsRoles?: boolean
  roles?: UserSyncExternalRole[]
  samples: UserSyncExternalUser[]
  message: string
}

export interface ThirdPartyUserSyncChannel {
  id: string
  health?: { status: 'healthy' | 'failed' | 'unknown'; error?: string; checkedAt?: number }
  name: string
  method: 'oauth2' | 'oidc'
  logoUrl?: string
  usernamePrefix: string
  hasDefaultPassword?: boolean
  orgIdList: string[]
  roleIdList: string[]
  userSync: ThirdPartyUserSyncConfig
}

export type PreProvisionChannel = ThirdPartyUserSyncChannel

export interface PreProvisionUserItem {
  mode: 'create' | 'bind_existing' | 'update_grants'
  externalUserId: string
  username?: string
  name?: string
  email?: string
  telephone?: string
  targetUserId?: string
  orgIdList: string[]
  roleIdList: string[]
  password?: string
}

export interface PreProvisionOptions {
  syncExternalOrganizations?: boolean
  syncExternalRoles?: boolean
}

export interface PreProvisionBatchResult {
  externalUserId: string
  displayName: string
  success: boolean
  userId?: string
  username?: string
  error?: string
}

export interface UserSyncUserQuery {
  keyword?: string
  groupId?: string
  roleId?: string
  pageIndex: number
  pageSize: number
  queryMode: UserSyncQueryMode
  externalIdField?: ThirdPartyUserSyncConfig['externalIdField']
}

export interface UserSyncSnapshotUser extends UserSyncExternalUser {
  channelId: string
  channelName: string
  channelMethod: PreProvisionChannel['method']
  channelLogoUrl?: string
}

export interface UserSyncSnapshotQuery extends Pick<UserSyncUserQuery, 'keyword' | 'groupId' | 'roleId' | 'pageIndex' | 'pageSize'> {
  channelId?: string
  channelIds?: string[]
  queryMode?: UserSyncQueryMode
  syncStatus: 'all' | 'unbound' | 'bound'
}

export interface UserSyncSnapshotPage {
  data: UserSyncSnapshotUser[]
  total: number
  counts: Record<UserSyncSnapshotQuery['syncStatus'], number>
  groups: UserSyncExternalGroup[]
  roles?: UserSyncExternalRole[]
  channelStatuses: {
    channelId: string
    channelName: string
    status: 'success' | 'failed'
    error?: string
  }[]
  lastSyncedAt?: number
}

export interface PreProvisionAccount {
  id: string
  username: string
  name: string
  status?: number
}

export interface OtherChannelBinding {
  channelId: string
  channelName: string
  externalUserId: string
}

export interface ChannelBindingsResponse {
  current: Record<string, string>
  others: Record<string, OtherChannelBinding[]>
}

export type PreProvisionImportMode = 'bind_existing' | 'create'
export type PreProvisionSheetFormat = 'xlsx' | 'csv'
export type SyncListMatchState = 'none_in_list' | 'partial_in_list' | 'all_in_list'
export type SyncListRowStatus = 'not_in_list' | 'in_list_unbound' | 'in_list_bound'

export interface PreProvisionParsedRow {
  line: number
  externalUserId: string
  displayName: string
  username: string
  organizations?: string[]
  roles?: string[]
  syncListStatus?: SyncListRowStatus
  boundUserId?: string
  boundUsername?: string
  matchedOrgIds?: string[]
  missingOrganizations?: string[]
  matchedRoleIds?: string[]
  missingRoles?: string[]
}

export interface PreProvisionParseResult {
  rows: PreProvisionParsedRow[]
  skippedEmpty: number
  matchState?: SyncListMatchState
  notInListCount?: number
  inListUnboundCount?: number
  inListBoundCount?: number
  missingOrganizations?: string[]
  missingRoles?: string[]
}

export interface ManualImportItem {
  externalUserId: string
  username?: string
  displayName?: string
  organizations: string[]
  roles: string[]
}

export interface ManualImportRequest {
  items: ManualImportItem[]
  autoCreateOrganizations: boolean
  autoCreateRoles: boolean
}

export interface ManualImportResult {
  importedCount: number
  createdOrganizations: string[]
  createdRoles: string[]
  rows: UserSyncSnapshotUser[]
  resolvedOrgIdsByExternalId: Record<string, string[]>
  resolvedRoleIdsByExternalId: Record<string, string[]>
}

export type StreamImportStage = 'progress' | 'complete'

export interface StreamImportEvent {
  stage: StreamImportStage
  processed: number
  total: number
  successCount: number
  errorCount: number
  detailFile?: string
  createdOrganizations?: string[]
  createdRoles?: string[]
}

export interface StreamImportOptions {
  autoCreateOrganizations?: boolean
  autoCreateRoles?: boolean
}

export class StreamImportServerError extends Error {
  readonly status?: number

  constructor(message: string, status?: number) {
    super(message)
    this.name = 'StreamImportServerError'
    this.status = status
  }
}

type UserPage = { data: UserSyncExternalUser[]; total: number }
const userSyncPath = (appId: string) => `/application/sso/${encodeURIComponent(appId)}/user-sync`
const snapshotsPath = '/user/third-party/user-sync'

function resultOf<Result>(response: AxiosResponseRewrite<Result>): Result {
  if (response.success === false || response.result == null) throw new Error()
  return response.result
}

async function post<Result>(path: string, body: object): Promise<Result> {
  const response: AxiosResponseRewrite<Result> = await request.post(path, body)
  return resultOf(response)
}

export type InspectTarget = 'groups' | 'roles' | 'users'

export interface InspectResult {
  connected: boolean
  rawSample: unknown
  detectedListPaths: string[]
  error: string | null
}

export function inspectUserSyncEndpoint(
  appId: string,
  target: InspectTarget,
  userSync: ThirdPartyUserSyncConfig,
  sso?: UserSyncSsoCredentials,
  sampleVariables?: Record<string, string>,
): Promise<InspectResult> {
  return post(`${userSyncPath(appId || '_draft')}/_inspect`, {
    target, userSync,
    ...(userSync.authType === 'reuse_sso_credentials' && sso ? { sso } : {}),
    ...(target === 'users' && sampleVariables ? { sampleVariables } : {}),
  })
}

export async function testUserSyncConnection(
  appId: string,
  userSync: ThirdPartyUserSyncConfig,
  sso?: UserSyncSsoCredentials,
): Promise<ThirdPartyUserSyncTestResult> {
  const reuse = userSync.authType === 'reuse_sso_credentials'
  return post(`${userSyncPath(appId || '_draft')}/_test`, reuse && sso ? { userSync, sso } : { userSync })
}

export async function queryUserSyncExternalUsers(appId: string, query: UserSyncUserQuery): Promise<UserPage> {
  return post(`${userSyncPath(appId)}/users/_query`, query)
}

export async function queryUserSyncExternalGroups(appId: string, query: Record<string, never>): Promise<UserSyncExternalGroup[]> {
  return post(`${userSyncPath(appId)}/groups/_query`, query)
}

export async function queryUserSyncSnapshots(query: UserSyncSnapshotQuery): Promise<UserSyncSnapshotPage> {
  return post(`${snapshotsPath}/users/_query`, query)
}

export async function refreshUserSyncSnapshots(query: Partial<UserSyncSnapshotQuery> = {}): Promise<UserSyncSnapshotPage> {
  return post(`${snapshotsPath}/_refresh`, query)
}

export async function preProvisionExternalUsers(
  appId: string, items: PreProvisionUserItem[], options?: PreProvisionOptions,
): Promise<PreProvisionBatchResult[]> {
  return post(`/user/third-party/${encodeURIComponent(appId)}/_pre-provision`, {
    items,
    syncExternalOrganizations: Boolean(options?.syncExternalOrganizations),
    syncExternalRoles: Boolean(options?.syncExternalRoles),
  })
}

export async function unbindExternalUsers(
  appId: string, externalUserIds: string[], options?: { disableUser?: boolean },
): Promise<PreProvisionBatchResult[]> {
  return post(`${snapshotsPath}/${encodeURIComponent(appId)}/_unbind`, {
    externalUserIds,
    disableUser: Boolean(options?.disableUser),
  })
}

export async function resetSyncedUserPasswords(
  appId: string, externalUserIds: string[], password: string,
): Promise<PreProvisionBatchResult[]> {
  return post(`${snapshotsPath}/${encodeURIComponent(appId)}/_reset-password`, {
    externalUserIds,
    password,
  })
}

export async function listPreProvisionChannels(options?: { hiddenError: boolean }): Promise<PreProvisionChannel[]> {
  const response: AxiosResponseRewrite<PreProvisionChannel[]> = await request.get(`${snapshotsPath}/channels`, undefined, options)
  return resultOf(response)
}

export async function listPreProvisionAccounts(): Promise<PreProvisionAccount[]> {
  const users: PreProvisionAccount[] = resultOf(await queryUserListNoPaging())
  return users
    .filter(user => Boolean(user.id && user.username))
    .map(({ id, username, name, status }) => status === undefined ? { id, username, name } : { id, username, name, status })
}

export async function listChannelBindings(appId: string): Promise<ChannelBindingsResponse> {
  const response: AxiosResponseRewrite<ChannelBindingsResponse> = await request.get(
    `${snapshotsPath}/${encodeURIComponent(appId)}/bindings`,
  )
  const data = resultOf(response)
  return { current: data?.current ?? {}, others: data?.others ?? {} }
}

export async function downloadPreProvisionTemplate(
  appId: string,
  format: PreProvisionSheetFormat,
  mode?: PreProvisionImportMode,
): Promise<Blob> {
  const blob: unknown = await request.get(
    `/user/third-party/${encodeURIComponent(appId)}/pre-provision/template.${format}`,
    mode ? { mode } : undefined,
    { hiddenError: true, responseType: 'blob' as const },
  )
  if (!(blob instanceof Blob) || !blob.size || /json|html/i.test(blob.type)) {
    throw new Error('Invalid spreadsheet')
  }
  return blob
}

export async function parsePreProvisionFile(
  appId: string,
  file: File,
  mode?: PreProvisionImportMode,
): Promise<PreProvisionParseResult> {
  const form = new FormData()
  form.append('file', file, file.name)
  const query = mode ? `?mode=${encodeURIComponent(mode)}` : ''
  const response: AxiosResponseRewrite<PreProvisionParseResult> = await request.post(
    `/user/third-party/${encodeURIComponent(appId)}/pre-provision/_parse${query}`,
    form,
  )
  return resultOf(response)
}

export async function importManualExternalUsers(
  appId: string,
  payload: ManualImportRequest,
): Promise<ManualImportResult> {
  return post(`/user/third-party/${encodeURIComponent(appId)}/pre-provision/_import`, payload)
}

function resolveStreamUrl(path: string, baseURL?: string): string {
  if (!baseURL || /^([a-z][a-z\d+.-]*:)?\/\//i.test(path)) return path
  return baseURL.replace(/\/+$/, '') + (path.startsWith('/') ? path : '/' + path)
}

function parseStreamEvent(line: string): StreamImportEvent {
  const response: StreamImportEvent | { result?: StreamImportEvent; success?: boolean; status?: number; message?: string } = JSON.parse(line)
  if (!('stage' in response) && (response.success === false || (response.status ?? 200) >= 400)) {
    throw new StreamImportServerError(response.message?.trim() || '', response.status)
  }
  const event = 'stage' in response ? response : response.result
  if (!event || !['progress', 'complete'].includes(event.stage)
    || !Number.isInteger(event.total) || event.total < 1
    || !Number.isInteger(event.processed) || event.processed < 0 || event.processed > event.total
    || !Number.isInteger(event.successCount) || event.successCount < 0
    || !Number.isInteger(event.errorCount) || event.errorCount < 0) {
    throw new Error('Invalid import progress')
  }
  return event
}

export function streamImportManualExternalUsers(
  appId: string,
  file: File,
  options: StreamImportOptions = {},
) {
  const form = new FormData()
  form.append('file', file, file.name)
  const params = new URLSearchParams({
    autoCreateOrganizations: String(Boolean(options.autoCreateOrganizations)),
    autoCreateRoles: String(Boolean(options.autoCreateRoles)),
  })
  const path = `/user/third-party/${encodeURIComponent(appId)}/pre-provision/_import-stream?${params.toString()}`
  return new Observable<StreamImportEvent>(subscriber => {
    const controller = new AbortController()
    let finished = false
    const headers = new Headers(getRequestHeaders({ url: path }))
    headers.set('Accept', 'application/x-ndjson')
    let lang: string | null = null
    try {
      lang = typeof localStorage !== 'undefined' ? localStorage.getItem(langKey) : null
    } catch {
      // 忽略受限运行环境下的本地存储访问异常。
    }
    if (lang) headers.set(langKey, lang)
    headers.delete('Content-Type')

    async function readStream() {
      const response = await fetch(resolveStreamUrl(path, getRequestBaseApi()), {
        method: 'POST', headers, body: form, signal: controller.signal,
      })
      if (!response.ok) {
        // RxJS 会在 error 后同步清理订阅，须先读完错误响应体。
        const body = await response.text().catch(() => '')
        finished = true
        let serverMessage = ''
        try {
          serverMessage = JSON.parse(body)?.message?.trim() || ''
        } catch {
          // 非 JSON 响应由页面按状态码提示。
        }
        throw new StreamImportServerError(serverMessage, response.status)
      }

      const reader = response.body?.getReader()
      if (!reader) throw new Error('No readable stream available')
      const decoder = new TextDecoder()
      let buffer = ''
      try {
        while (!subscriber.closed) {
          const { value, done } = await reader.read()
          finished = done
          buffer += decoder.decode(value, { stream: !done })
          const lines = buffer.split('\n')
          buffer = done ? '' : lines.pop()!
          for (const line of lines) {
            if (subscriber.closed) return
            const data = line.trim().replace(/^data:\s*/, '')
            if (data) subscriber.next(parseStreamEvent(data))
          }
          if (done) {
            subscriber.complete()
            return
          }
        }
      } finally {
        reader.releaseLock()
      }
    }

    readStream().catch(error => {
      if (!subscriber.closed) subscriber.error(error)
    })
    return () => {
      if (!finished) controller.abort()
    }
  })
}
