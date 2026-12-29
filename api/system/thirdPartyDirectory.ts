import { request } from '@jetlinks-web/core'
import type { AxiosResponseRewrite } from '@jetlinks-web/types'
import type { LoginConfigDraft } from '../../views/system/ThirdPartyLogin/model'
import { queryUserListNoPaging } from './user'

export type DirectoryProtocol = 'scim2'
export type DirectoryAuthType = 'reuse_sso_credentials' | 'oauth2_client_credentials' | 'bearer_token'
export type DirectoryQueryMode = 'list_and_search' | 'exact_lookup'

export type DirectorySsoCredentials = Pick<LoginConfigDraft,
  'method' | 'authenticationMethod' | 'discovery' | 'issuer' | 'tokenUrl' | 'clientId'
> & { clientSecret?: string; hasSecret: boolean }

export interface ThirdPartyDirectoryConfig {
  enabled: boolean
  protocol: DirectoryProtocol
  externalIdField: 'id' | 'externalId' | 'userName'
  fetchGroups: boolean
  fetchRoles: boolean
  scim2: {
    baseUrl: string
    groupsUrl: string
    rolesUrl: string
    authType: DirectoryAuthType
    tokenUrl: string
    clientId: string
    clientSecret?: string
    hasSecret: boolean
    scope: string
    queryMode: DirectoryQueryMode
    pageSize: number
    timeoutSeconds: number
  }
}

export interface ExternalDirectoryUser {
  externalUserId: string
  username: string
  displayName: string
  active: boolean
  email: string
  telephone: string
  employeeNumber: string
  departmentNames: string[]
  roleNames?: string[]
  roles?: ExternalDirectoryRole[]
  title: string
  bound: boolean
  boundUserId?: string
  boundUsername?: string
}

export interface ExternalDirectoryGroup {
  id: string
  displayName: string
  memberCount: number
}

export interface ExternalDirectoryRole {
  id: string
  displayName: string
  memberCount?: number
}

export interface DirectoryTestResult {
  connected: boolean
  usersConnected?: boolean
  supportsGroups: boolean
  resolvedGroupsUrl?: string
  groups?: ExternalDirectoryGroup[]
  supportsRoles?: boolean
  resolvedRolesUrl?: string
  roles?: ExternalDirectoryRole[]
  samples: ExternalDirectoryUser[]
  message: string
}

export interface PreProvisionChannel {
  id: string
  name: string
  method: 'oauth2' | 'oidc'
  logoUrl?: string
  usernamePrefix: string
  orgIdList: string[]
  roleIdList: string[]
  directory: ThirdPartyDirectoryConfig
}

export interface PreProvisionUserItem {
  mode: 'create' | 'bind_existing'
  externalUserId: string
  username?: string
  name?: string
  email?: string
  telephone?: string
  targetUserId?: string
  orgIdList: string[]
  roleIdList: string[]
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

export interface DirectoryUserQuery {
  keyword?: string
  groupId?: string
  pageIndex: number
  pageSize: number
  queryMode: DirectoryQueryMode
  externalIdField?: ThirdPartyDirectoryConfig['externalIdField']
}

export interface DirectorySnapshotUser extends ExternalDirectoryUser {
  channelId: string
  channelName: string
  channelMethod: PreProvisionChannel['method']
  channelLogoUrl?: string
}

export interface DirectorySnapshotQuery extends Pick<DirectoryUserQuery, 'keyword' | 'groupId' | 'pageIndex' | 'pageSize'> {
  roleId?: string
  channelId?: string
  channelIds?: string[]
  queryMode?: DirectoryQueryMode
  syncStatus: 'all' | 'unbound' | 'bound'
}

export interface DirectorySnapshotPage {
  data: DirectorySnapshotUser[]
  total: number
  counts: Record<DirectorySnapshotQuery['syncStatus'], number>
  groups: ExternalDirectoryGroup[]
  roles?: ExternalDirectoryRole[]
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
}

type UserPage = { data: ExternalDirectoryUser[]; total: number }
const directoryPath = (appId: string) => `/application/sso/${encodeURIComponent(appId)}/directory`
const snapshotsPath = '/user/third-party/directory'

function resultOf<Result>(response: AxiosResponseRewrite<Result>): Result {
  if (response.success === false || response.result == null) throw new Error()
  return response.result
}

async function post<Result>(path: string, body: object): Promise<Result> {
  const response: AxiosResponseRewrite<Result> = await request.post(path, body)
  return resultOf(response)
}

export async function testDirectoryConnection(
  appId: string,
  directory: ThirdPartyDirectoryConfig,
  sso?: DirectorySsoCredentials,
): Promise<DirectoryTestResult> {
  const reuse = directory.scim2.authType === 'reuse_sso_credentials'
  return post(`${directoryPath(appId || '_draft')}/_test`, reuse && sso ? { directory, sso } : { directory })
}

export async function queryExternalDirectoryUsers(appId: string, query: DirectoryUserQuery): Promise<UserPage> {
  return post(`${directoryPath(appId)}/users/_query`, query)
}

export async function queryExternalDirectoryGroups(appId: string, query: Record<string, never>): Promise<ExternalDirectoryGroup[]> {
  return post(`${directoryPath(appId)}/groups/_query`, query)
}

export async function queryDirectorySnapshots(query: DirectorySnapshotQuery): Promise<DirectorySnapshotPage> {
  return post(`${snapshotsPath}/users/_query`, query)
}

export async function refreshDirectorySnapshots(channelIds?: string[]): Promise<DirectorySnapshotPage> {
  return post(`${snapshotsPath}/_refresh`, { channelIds })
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

export async function listPreProvisionChannels(): Promise<PreProvisionChannel[]> {
  const response: AxiosResponseRewrite<PreProvisionChannel[]> = await request.get(`${snapshotsPath}/channels`)
  return resultOf(response)
}

export async function listPreProvisionAccounts(): Promise<PreProvisionAccount[]> {
  const users: (PreProvisionAccount & { status?: number })[] = resultOf(await queryUserListNoPaging())
  return users.filter(user => user.id && user.username && user.status !== 0)
    .map(({ id, username, name }) => ({ id, username, name }))
}
