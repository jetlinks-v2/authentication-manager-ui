import i18n from '@jetlinks-web-core/locales'
import { getProjectIdFromPathname, getRequestTenantDomain } from '@jetlinks-web-core/utils'
import {
  createDirectoryConfig, fromApplication, isDirectoryGroupsUrl, isDirectoryRolesUrl, isDirectoryUrl, resolveDirectoryGroupsUrl,
} from '../../views/system/ThirdPartyLogin/model'
import { queryThirdPartyApplications } from './thirdPartyLogin'
import { listPreProvisionAccounts as listAccounts } from './thirdPartyDirectory'
import type {
  DirectorySnapshotPage,
  DirectorySnapshotQuery,
  DirectorySsoCredentials,
  DirectoryTestResult,
  DirectoryUserQuery,
  ExternalDirectoryGroup,
  ExternalDirectoryRole,
  ExternalDirectoryUser,
  PreProvisionAccount,
  PreProvisionBatchResult,
  PreProvisionChannel,
  PreProvisionOptions,
  PreProvisionUserItem,
  ThirdPartyDirectoryConfig,
} from './thirdPartyDirectory'

const globalI18n = i18n.global

export function sampleChannels(): PreProvisionChannel[] {
  const channel = (id: string, name: string, method: PreProvisionChannel['method'], enabled: boolean, fetchGroups: boolean): PreProvisionChannel => {
    const directory = createDirectoryConfig()
    if (enabled) {
      directory.enabled = true
      directory.fetchGroups = fetchGroups
      directory.fetchRoles = id === 'dev'
      directory.scim2.baseUrl = `https://${id}.example.com/scim/v2`
      directory.scim2.authType = 'bearer_token'
      directory.scim2.hasSecret = true
    }
    return { id, name, method, usernamePrefix: `${id}_`, orgIdList: [], roleIdList: [], directory }
  }
  return [
    channel('corp', globalI18n.t('Scim.corp'), 'oidc', true, false),
    channel('dev', globalI18n.t('Scim.dev'), 'oauth2', true, true),
    channel('partner', globalI18n.t('Scim.partner'), 'oidc', false, false),
  ]
}

const sampleAccounts = [
  { id: 'u-existing-01', username: 'zhangyu', name: '张宇' },
  { id: 'u-existing-02', username: 'linfeng', name: '林枫' },
  { id: 'u-existing-03', username: 'corp_liuyang', name: '刘洋' },
  { id: 'u-existing-04', username: 'chenxi', name: '陈曦' },
]

const departments = [
  { id: 'platform', name: () => globalI18n.t('Scim.platform') },
  { id: 'product', name: () => globalI18n.t('Scim.product') },
  { id: 'operations', name: () => globalI18n.t('Scim.operations') },
]

const roles = [
  { id: 'reviewer', name: () => globalI18n.t('Scim.reviewer') },
  { id: 'editor', name: () => globalI18n.t('Scim.editor') },
]

const people = [
  ['zhangsan', '张三'], ['liwen', '李雯'], ['wangyang', '王洋'], ['chenxi', '陈曦'],
  ['zhaoming', '赵明'], ['liuyang', '刘洋'], ['sunyue', '孙悦'], ['linhai', '林海'],
  ['zhouyu', '周雨'], ['huangjie', '黄杰'], ['zhengqi', '郑琪'], ['wuyi', '吴一'],
  ['xuning', '徐宁'], ['yangfan', '杨帆'], ['fenglin', '冯琳'], ['heqing', '何晴'],
  ['luyun', '陆云'], ['songtao', '宋涛'],
].map(([username, displayName], index) => ({
  id: `ext-u-${100086 + index}`,
  externalId: `E${20250001 + index}`,
  userName: username,
  displayName,
  active: username !== 'zhaoming',
  email: `${username}@example.com`,
  telephone: `1380000${1000 + index}`,
  department: departments[index % departments.length],
  role: roles[index % roles.length],
}))

const developmentUsers = people.map((person, index) => index < 6 ? person : {
  ...person, id: `dev-${person.id}`, externalId: `D${person.externalId.slice(1)}`,
  department: departments[(index + 1) % departments.length],
})
const channelUsers = (appId: string) => appId === 'dev' ? developmentUsers : people

type IdField = ThirdPartyDirectoryConfig['externalIdField']

function directoryUser(person: typeof people[number], field: IdField, fetchGroups: boolean, fetchRoles: boolean): ExternalDirectoryUser {
  return {
    externalUserId: person[field],
    username: person.userName,
    displayName: person.displayName,
    active: person.active,
    email: person.email,
    telephone: person.telephone,
    employeeNumber: person.externalId,
    departmentNames: fetchGroups ? [person.department.name()] : [],
    roleNames: fetchRoles ? [person.role.name()] : [],
    roles: fetchRoles ? [{ id: person.role.id, displayName: person.role.name() }] : [],
    title: '',
    bound: false,
  }
}

function validCredentials(scim2: ThirdPartyDirectoryConfig['scim2'], sso?: DirectorySsoCredentials): boolean {
  if (scim2.authType !== 'reuse_sso_credentials') {
    if (!scim2.hasSecret && !scim2.clientSecret?.trim()) return false
    return scim2.authType === 'bearer_token'
      || (scim2.authType === 'oauth2_client_credentials' && isDirectoryUrl(scim2.tokenUrl) && !!scim2.clientId.trim())
  }
  if (!sso?.hasSecret || !sso.clientId.trim()) return false
  if (sso.method === 'oauth2') return isDirectoryUrl(sso.tokenUrl)
  return sso.method === 'oidc' && sso.authenticationMethod !== 'none'
    && isDirectoryUrl(sso.discovery ? sso.issuer : sso.tokenUrl)
}

function sampleGroups(records = people) {
  return departments.map(group => ({
    id: group.id, displayName: group.name(), memberCount: records.filter(person => person.department.id === group.id).length,
  }))
}

function sampleRoles(records = people) {
  return roles.map(role => ({
    id: role.id, displayName: role.name(), memberCount: records.filter(person => person.role.id === role.id).length,
  }))
}

export async function testDirectoryConnection(_appId: string, config: ThirdPartyDirectoryConfig, sso?: DirectorySsoCredentials): Promise<DirectoryTestResult> {
  const { baseUrl, groupsUrl = '' } = config.scim2
  const usersConnected = config.enabled && isDirectoryUrl(baseUrl) && validCredentials(config.scim2, sso)
  const resolvedGroupsUrl = usersConnected && config.fetchGroups && isDirectoryGroupsUrl(groupsUrl)
    ? resolveDirectoryGroupsUrl(baseUrl, groupsUrl) : undefined
  const supportsGroups = !!resolvedGroupsUrl && new URL(resolvedGroupsUrl).hostname !== 'groups-fail.example.com'
  const rolesUrl = config.scim2.rolesUrl?.trim()
  const resolvedRolesUrl = usersConnected && config.fetchRoles && rolesUrl && isDirectoryRolesUrl(rolesUrl)
    ? resolveDirectoryGroupsUrl(baseUrl, rolesUrl) : undefined
  const supportsRoles = usersConnected && config.fetchRoles && (!rolesUrl
    || (!!resolvedRolesUrl && new URL(resolvedRolesUrl).hostname !== 'roles-fail.example.com'))
  const connected = usersConnected && (!config.fetchGroups || supportsGroups) && (!config.fetchRoles || supportsRoles)
  const samples = usersConnected ? people.slice(0, 3).map(person => ({
    ...directoryUser(person, config.externalIdField, supportsGroups, supportsRoles),
    externalUserId: config.externalIdField === 'userName' ? `${person.userName[0]}***` : person[config.externalIdField],
    username: `${person.userName[0]}***`,
    displayName: `${person.displayName[0]}*`,
    email: `${person.email[0]}***@example.com`,
    telephone: `${person.telephone.slice(0, 3)}****${person.telephone.slice(-4)}`,
    employeeNumber: `E****${person.externalId.slice(-4)}`,
  })) : []
  return {
    connected, usersConnected, supportsGroups, resolvedGroupsUrl, samples,
    groups: supportsGroups ? sampleGroups() : [],
    supportsRoles, resolvedRolesUrl, roles: supportsRoles ? sampleRoles() : [],
    message: globalI18n.t(!usersConnected ? 'Scim.connectionFailed' : connected ? 'Scim.connectionOk'
      : config.fetchGroups && !supportsGroups ? 'Scim.groupsConnectionFailed' : 'Scim.rolesConnectionFailed'),
  }
}

interface PreviewChannel extends Pick<PreProvisionChannel, 'name' | 'method' | 'logoUrl'>,
  Pick<ThirdPartyDirectoryConfig, 'enabled' | 'fetchGroups' | 'fetchRoles' | 'externalIdField'> {
  exactOnly: boolean
  baseUrl: string
  snapshot?: { records: typeof people; syncedAt: number; status: 'success' | 'failed'; failNext: boolean }
}

function captureSnapshot(appId: string, failNext = false): PreviewChannel['snapshot'] {
  return { records: channelUsers(appId).map(person => ({ ...person })), syncedAt: Date.now(), status: 'success', failNext }
}

function createPreview() {
  let channels = new Map<string, PreviewChannel>()
  const bindings = new Map<string, Map<string, PreProvisionAccount>>()
  const created: PreProvisionAccount[] = []

  function setChannels(entries: PreProvisionChannel[]) {
    const current = new Map<string, PreviewChannel>()
    for (const { id, name, method, logoUrl, directory } of entries) {
      const { enabled, fetchGroups, fetchRoles, externalIdField, scim2 } = directory
      const previous = channels.get(id)
      const cached = previous?.baseUrl === scim2.baseUrl ? previous.snapshot : undefined
      const exactOnly = scim2.queryMode === 'exact_lookup'
      current.set(id, {
        name, method, logoUrl, enabled, fetchGroups, fetchRoles, externalIdField, baseUrl: scim2.baseUrl, exactOnly,
        snapshot: enabled && !exactOnly
          ? cached ?? captureSnapshot(id, /^https:\/\/fail-once\.example\.com(?:\/|$)/i.test(scim2.baseUrl.trim())) : undefined,
      })
      if (!bindings.has(id)) {
        const initial = new Map<string, PreProvisionAccount>()
        if (enabled) initial.set(people[3][externalIdField], sampleAccounts[3])
        bindings.set(id, initial)
      }
    }
    channels = current
  }

  function groups(appId: string, records = channelUsers(appId)) {
    const channel = channels.get(appId)
    if (!channel?.enabled || !channel.fetchGroups) return []
    return sampleGroups(records)
  }

  function users(appId: string, query: DirectoryUserQuery, records = channelUsers(appId)) {
    const channel = channels.get(appId)
    const keyword = query.keyword?.trim().toLowerCase() || ''
    const exact = channel?.exactOnly || query.queryMode === 'exact_lookup'
    if (!channel?.enabled || (exact && !keyword)) return { data: [], total: 0 }
    const field = query.externalIdField ?? channel.externalIdField
    const matches = records.filter(person => {
      if (query.groupId && (!channel.fetchGroups || person.department.id !== query.groupId)) return false
      const identifiers = [person.userName, person.email, person[field]]
      if (exact) return identifiers.some(value => value.toLowerCase() === keyword)
      return [...identifiers, person.displayName, person.externalId].some(value => value.toLowerCase().includes(keyword))
    })
    const start = query.pageIndex * query.pageSize
    const data = matches.slice(start, start + query.pageSize).map(person => {
      const user = directoryUser(person, field, channel.fetchGroups, channel.fetchRoles)
      const account = bindings.get(appId)?.get(user.externalUserId)
      return account ? { ...user, bound: true, boundUserId: account.id, boundUsername: account.username } : user
    })
    return { data, total: matches.length }
  }

  function snapshots(query: DirectorySnapshotQuery): DirectorySnapshotPage {
    const page: DirectorySnapshotPage = {
      data: [], total: 0, counts: { all: 0, unbound: 0, bound: 0 }, groups: [], channelStatuses: [],
    }
    const { syncStatus = 'all', pageIndex, pageSize } = query
    const start = pageIndex * pageSize
    const groupCounts = new Map<string, ExternalDirectoryGroup>()
    const roleCounts = new Map<string, ExternalDirectoryRole>()
    for (const [channelId, channel] of channels) {
      const { snapshot, name: channelName, method, logoUrl } = channel
      if (!snapshot || (query.channelId && query.channelId !== channelId)) continue
      if (query.channelIds?.length && !query.channelIds.includes(channelId)) continue
      page.channelStatuses.push(snapshot.status === 'failed'
        ? { channelId, channelName, status: 'failed', error: globalI18n.t('Scim.connectionFailed') }
        : { channelId, channelName, status: 'success' })
      page.lastSyncedAt = Math.max(page.lastSyncedAt ?? 0, snapshot.syncedAt)
      if (query.queryMode !== 'exact_lookup') {
        for (const group of groups(channelId, snapshot.records)) {
          group.memberCount += groupCounts.get(group.id)?.memberCount ?? 0
          groupCounts.set(group.id, group)
        }
        if (channel.fetchRoles) {
          for (const role of sampleRoles(snapshot.records)) {
            role.memberCount += roleCounts.get(role.id)?.memberCount ?? 0
            roleCounts.set(role.id, role)
          }
        }
      }
      const { data } = users(channelId, {
        keyword: query.keyword, groupId: query.groupId, queryMode: query.queryMode ?? 'list_and_search',
        pageIndex: 0, pageSize: snapshot.records.length,
      }, snapshot.records)
      for (const user of data) {
        if (query.roleId && !user.roles?.some(role => role.id === query.roleId)) continue
        const status = user.bound ? 'bound' : 'unbound'
        page.counts.all++
        page.counts[status]++
        if (syncStatus !== 'all' && status !== syncStatus) continue
        page.total++
        if (page.total <= start || page.data.length >= pageSize) continue
        page.data.push({ ...user, channelId, channelName, channelMethod: method, channelLogoUrl: logoUrl })
      }
    }
    page.groups = [...groupCounts.values()]
    page.roles = [...roleCounts.values()]
    return page
  }

  function refresh(channelIds?: string[]) {
    for (const [channelId, channel] of channels) {
      const { snapshot } = channel
      if (!snapshot || (channelIds?.length && !channelIds.includes(channelId))) continue
      if (snapshot.failNext) {
        snapshot.failNext = false
        snapshot.status = 'failed'
      } else {
        channel.snapshot = captureSnapshot(channelId)
      }
    }
    return snapshots({ pageIndex: 0, pageSize: 12, syncStatus: 'all' })
  }

  function accounts(existing = sampleAccounts) {
    return [...existing, ...created].map(account => ({ ...account }))
  }

  function provision(appId: string, items: PreProvisionUserItem[], accounts: PreProvisionAccount[], options: PreProvisionOptions = {}) {
    if ([options.syncExternalOrganizations, options.syncExternalRoles].some(value => value !== undefined && typeof value !== 'boolean')) {
      throw new TypeError(globalI18n.t('Scim.invalidEntry'))
    }
    const channel = channels.get(appId)
    const linked = bindings.get(appId)
    return items.map((item): PreProvisionBatchResult => {
      const externalUserId = item.externalUserId.trim()
      const person = channel?.enabled ? channelUsers(appId).find(entry => entry[channel.externalIdField] === externalUserId) : undefined
      const displayName = item.name?.trim() || person?.displayName || externalUserId
      const failure = (error: string) => ({ externalUserId, displayName, success: false, error })
      if (!channel || !linked || !externalUserId || (channel.enabled && !person)) return failure(globalI18n.t('Scim.invalidEntry'))
      if (person && !person.active) return failure(globalI18n.t('Scim.inactiveUser'))
      if (linked.has(externalUserId)) return failure(globalI18n.t('Scim.alreadyBound'))

      let account: PreProvisionAccount
      if (item.mode === 'bind_existing') {
        const target = accounts.find(entry => entry.id === item.targetUserId)
        if (!target) return failure(globalI18n.t('Scim.accountUnavailable'))
        if ([...linked.values()].some(entry => entry.id === target.id)) return failure(globalI18n.t('Scim.accountBound'))
        account = target
      } else {
        const username = item.username?.trim()
        if (!username || !item.name?.trim()) return failure(globalI18n.t('Scim.invalidEntry'))
        if ([...accounts, ...created].some(entry => entry.username.toLowerCase() === username.toLowerCase())) {
          return failure(globalI18n.t('Scim.usernameConflict'))
        }
        account = { id: `scim-${created.length + 1}`, username, name: displayName }
        created.push(account)
      }
      linked.set(externalUserId, account)
      return { externalUserId, displayName, success: true, userId: account.id, username: account.username }
    })
  }

  return { setChannels, users, groups, snapshots, refresh, accounts, provision }
}

const previews = new Map<string, ReturnType<typeof createPreview>>()

export function directoryPreview() {
  const scope = JSON.stringify([getRequestTenantDomain(), getProjectIdFromPathname()])
  let preview = previews.get(scope)
  if (!preview) {
    preview = createPreview()
    previews.set(scope, preview)
  }
  return preview
}

export async function listPreProvisionChannels(): Promise<PreProvisionChannel[]> {
  const preview = directoryPreview()
  const applications = await queryThirdPartyApplications().then(response => response.result.data).catch(() => [])
  const channels: PreProvisionChannel[] = []
  for (const application of applications) {
    const config = fromApplication(application)
    if (!config?.enabled || (config.method !== 'oauth2' && config.method !== 'oidc')) continue
    const { id, name, method, logoUrl, usernamePrefix, orgIdList, roleIdList, directory } = config
    channels.push({ id, name, method, logoUrl, usernamePrefix, orgIdList, roleIdList, directory })
  }
  if (!channels.length) channels.push(...sampleChannels())
  preview.setChannels(channels)
  return channels
}

export async function listPreProvisionAccounts() {
  const preview = directoryPreview()
  const accounts = await listAccounts().catch(() => [])
  return preview.accounts(accounts.length ? accounts : undefined)
}

export async function queryExternalDirectoryUsers(appId: string, query: DirectoryUserQuery) {
  return directoryPreview().users(appId, query)
}

export async function queryExternalDirectoryGroups(appId: string) {
  return directoryPreview().groups(appId)
}

export async function queryDirectorySnapshots(query: DirectorySnapshotQuery) {
  return directoryPreview().snapshots(query)
}

export async function refreshDirectorySnapshots(channelIds?: string[]): Promise<DirectorySnapshotPage> {
  return directoryPreview().refresh(channelIds)
}

export async function preProvisionExternalUsers(appId: string, items: PreProvisionUserItem[], options?: PreProvisionOptions) {
  return directoryPreview().provision(appId, items, await listPreProvisionAccounts(), options)
}
