import i18n from '@jetlinks-web-core/locales'
import { getProjectIdFromPathname, getRequestTenantDomain } from '@jetlinks-web-core/utils'
import {
  createUserSyncConfig, fromApplication, isUserSyncTokenName, isUserSyncUrl, missingUserSyncDimension,
} from '../../views/system/ThirdPartyLogin/model'
import { filterManageablePreProvisionAccounts } from '../../views/system/User/preProvision'
import { queryThirdPartyApplications } from '../../api/system/thirdPartyLogin'
import { listPreProvisionAccounts as listAccounts } from '../../api/system/thirdPartyUserSync'
import type {
  UserSyncSnapshotPage,
  UserSyncSnapshotQuery,
  UserSyncSsoCredentials,
  ThirdPartyUserSyncTestResult,
  UserSyncUserQuery,
  UserSyncExternalGroup,
  UserSyncExternalRole,
  UserSyncExternalUser,
  PreProvisionAccount,
  PreProvisionBatchResult,
  PreProvisionChannel,
  PreProvisionOptions,
  PreProvisionUserItem,
  ThirdPartyUserSyncConfig,
} from '../../api/system/thirdPartyUserSync'

const globalI18n = i18n.global

export const MOCK_TEXT = {
  corp: '集团统一认证（OIDC）',
  dev: '研发平台认证（OAuth2）',
  partner: '伙伴门户认证（OIDC）',
  platform: '平台研发部',
  product: '产品设计部',
  operations: '运维中心',
  reviewer: '审核员',
  editor: '编辑员',
  connectionOk: '外部通讯录连接成功',
  connectionFailed: '外部通讯录连接失败',
  groupsConnectionFailed: '用户接口连接成功，组织接口连接失败',
  rolesConnectionFailed: '用户接口连接成功，角色接口连接失败',
  inactiveUser: '已停用的外部用户不能绑定',
  accountUnavailable: '目标账号不可用，请重新选择',
  accountBound: '该平台账号已绑定此渠道的其他用户',
  usernameConflict: '用户名已存在，请修改用户名或绑定已有账号',
} as const

export function sampleChannels(): PreProvisionChannel[] {
  const channel = (id: string, name: string, method: PreProvisionChannel['method'], enabled: boolean, fetchGroups: boolean): PreProvisionChannel => {
    const userSync = createUserSyncConfig()
    if (enabled) {
      userSync.enabled = true
      userSync.fetchGroups = fetchGroups
      userSync.fetchRoles = id === 'dev'
      userSync.usersUrl = `https://${id}.example.com/scim/v2/Users`
      if (fetchGroups) userSync.groupsUrl = `https://${id}.example.com/scim/v2/Groups`
      if (userSync.fetchRoles) userSync.rolesUrl = `https://${id}.example.com/scim/v2/Roles`
      userSync.authType = 'bearer_token'
      userSync.hasSecret = true
    }
    return { id, name, method, usernamePrefix: `${id}_`, orgIdList: [], roleIdList: [], userSync }
  }
  return [
    channel('corp', MOCK_TEXT.corp, 'oidc', true, false),
    channel('dev', MOCK_TEXT.dev, 'oauth2', true, true),
    channel('partner', MOCK_TEXT.partner, 'oidc', false, false),
  ]
}

const sampleAccounts = [
  { id: 'u-existing-01', username: 'zhangyu', name: '张宇' },
  { id: 'u-existing-02', username: 'linfeng', name: '林枫' },
  { id: 'u-existing-03', username: 'corp_liuyang', name: '刘洋' },
  { id: 'u-existing-04', username: 'chenxi', name: '陈曦' },
]

const departments = [
  { id: 'platform', name: () => MOCK_TEXT.platform },
  { id: 'product', name: () => MOCK_TEXT.product },
  { id: 'operations', name: () => MOCK_TEXT.operations },
]

const roles = [
  { id: 'reviewer', name: () => MOCK_TEXT.reviewer },
  { id: 'editor', name: () => MOCK_TEXT.editor },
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

type IdField = ThirdPartyUserSyncConfig['externalIdField']

function sampleId(person: typeof people[number], field: IdField) {
  if (field === 'login') return person.userName
  return field === 'externalId' || field === 'userName' ? person[field] : person.id
}

function userSyncUser(person: typeof people[number], field: IdField, fetchGroups: boolean, fetchRoles: boolean): UserSyncExternalUser {
  return {
    externalUserId: sampleId(person, field),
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

function validCredentials(config: ThirdPartyUserSyncConfig, sso?: UserSyncSsoCredentials): boolean {
  if (config.authType !== 'reuse_sso_credentials') {
    if (!config.hasSecret && !config.clientSecret?.trim()) return false
    if (config.authType === 'query_token' || config.authType === 'header_token') {
      return isUserSyncTokenName(config.tokenParamName, config.authType === 'header_token')
    }
    return config.authType === 'bearer_token'
      || (config.authType === 'oauth2_client_credentials' && isUserSyncUrl(config.tokenUrl, 'token') && !!config.clientId.trim())
  }
  if (!sso?.hasSecret || !sso.clientId.trim()) return false
  if (sso.method === 'oauth2') return isUserSyncUrl(sso.tokenUrl)
  return sso.method === 'oidc' && sso.authenticationMethod !== 'none'
    && isUserSyncUrl(sso.discovery ? sso.issuer : sso.tokenUrl)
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

export async function testUserSyncConnection(_appId: string, config: ThirdPartyUserSyncConfig, sso?: UserSyncSsoCredentials): Promise<ThirdPartyUserSyncTestResult> {
  const usersConnected = config.enabled && (config.provider?.trim().toLowerCase() || 'default') === 'default'
    && isUserSyncUrl(config.usersUrl, 'users', config) && !missingUserSyncDimension(config) && validCredentials(config, sso)
  const supportsGroups = usersConnected && config.fetchGroups && isUserSyncUrl(config.groupsUrl, 'list', config)
    && new URL(config.groupsUrl.replace(/\{\w+\}/g, 'placeholder')).hostname !== 'groups-fail.example.com'
  const supportsRoles = usersConnected && config.fetchRoles && isUserSyncUrl(config.rolesUrl, 'list', config)
    && new URL(config.rolesUrl.replace(/\{\w+\}/g, 'placeholder')).hostname !== 'roles-fail.example.com'
  const connected = usersConnected && (!config.fetchGroups || supportsGroups) && (!config.fetchRoles || supportsRoles)
  const samples = usersConnected ? people.slice(0, 3).map(person => ({
    ...userSyncUser(person, config.externalIdField, supportsGroups, supportsRoles),
    externalUserId: config.externalIdField === 'userName' ? `${person.userName[0]}***` : sampleId(person, config.externalIdField),
    username: `${person.userName[0]}***`,
    displayName: `${person.displayName[0]}*`,
    email: `${person.email[0]}***@example.com`,
    telephone: `${person.telephone.slice(0, 3)}****${person.telephone.slice(-4)}`,
    employeeNumber: `E****${person.externalId.slice(-4)}`,
  })) : []
  return {
    connected, usersConnected, supportsGroups, samples,
    groups: supportsGroups ? sampleGroups() : [],
    supportsRoles, roles: supportsRoles ? sampleRoles() : [],
    message: !usersConnected ? MOCK_TEXT.connectionFailed : connected ? MOCK_TEXT.connectionOk
      : config.fetchGroups && !supportsGroups ? MOCK_TEXT.groupsConnectionFailed : MOCK_TEXT.rolesConnectionFailed,
  }
}

interface PreviewChannel extends Pick<PreProvisionChannel, 'name' | 'method' | 'logoUrl'>,
  Pick<ThirdPartyUserSyncConfig, 'enabled' | 'fetchGroups' | 'fetchRoles' | 'externalIdField'> {
  exactOnly: boolean
  usersUrl: string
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
    for (const { id, name, method, logoUrl, userSync } of entries) {
      const { enabled, fetchGroups, fetchRoles, externalIdField, usersUrl } = userSync
      const previous = channels.get(id)
      const cached = previous?.usersUrl === usersUrl ? previous.snapshot : undefined
      const exactOnly = userSync.queryMode === 'exact_lookup'
      current.set(id, {
        name, method, logoUrl, enabled, fetchGroups, fetchRoles, externalIdField, usersUrl, exactOnly,
        snapshot: enabled && !exactOnly
          ? cached ?? captureSnapshot(id, /^https:\/\/fail-once\.example\.com(?:\/|$)/i.test(usersUrl.trim())) : undefined,
      })
      if (!bindings.has(id)) {
        const initial = new Map<string, PreProvisionAccount>()
        if (enabled) initial.set(sampleId(people[3], externalIdField), sampleAccounts[3])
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

  function users(appId: string, query: UserSyncUserQuery, records = channelUsers(appId)) {
    const channel = channels.get(appId)
    const keyword = query.keyword?.trim().toLowerCase() || ''
    const exact = channel?.exactOnly || query.queryMode === 'exact_lookup'
    if (!channel?.enabled || (exact && !keyword)) return { data: [], total: 0 }
    const field = query.externalIdField ?? channel.externalIdField
    const matches = records.filter(person => {
      if (query.groupId && (!channel.fetchGroups || person.department.id !== query.groupId)) return false
      if (query.roleId && (!channel.fetchRoles || person.role.id !== query.roleId)) return false
      const identifiers = [person.userName, person.email, sampleId(person, field)]
      if (exact) return identifiers.some(value => value.toLowerCase() === keyword)
      return [...identifiers, person.displayName, person.externalId].some(value => value.toLowerCase().includes(keyword))
    })
    const start = query.pageIndex * query.pageSize
    const data = matches.slice(start, start + query.pageSize).map(person => {
      const user = userSyncUser(person, field, channel.fetchGroups, channel.fetchRoles)
      const account = bindings.get(appId)?.get(user.externalUserId)
      return account ? { ...user, bound: true, boundUserId: account.id, boundUsername: account.username } : user
    })
    return { data, total: matches.length }
  }

  function snapshots(query: UserSyncSnapshotQuery): UserSyncSnapshotPage {
    const page: UserSyncSnapshotPage = {
      data: [], total: 0, counts: { all: 0, unbound: 0, bound: 0 }, groups: [], channelStatuses: [],
    }
    const { syncStatus = 'all', pageIndex, pageSize } = query
    const start = pageIndex * pageSize
    const groupCounts = new Map<string, UserSyncExternalGroup>()
    const roleCounts = new Map<string, UserSyncExternalRole>()
    for (const [channelId, channel] of channels) {
      const { snapshot, name: channelName, method, logoUrl } = channel
      if (!snapshot || (query.channelId && query.channelId !== channelId)) continue
      if (query.channelIds?.length && !query.channelIds.includes(channelId)) continue
      page.channelStatuses.push(snapshot.status === 'failed'
        ? { channelId, channelName, status: 'failed', error: MOCK_TEXT.connectionFailed }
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
        keyword: query.keyword, groupId: query.groupId, roleId: query.roleId, queryMode: query.queryMode ?? 'list_and_search',
        pageIndex: 0, pageSize: snapshot.records.length,
      }, snapshot.records)
      for (const user of data) {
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

  function refresh(query: UserSyncSnapshotQuery) {
    const { channelIds } = query
    for (const [channelId, channel] of channels) {
      const { snapshot } = channel
      if (!snapshot || (query.channelId && query.channelId !== channelId)) continue
      if (channelIds?.length && !channelIds.includes(channelId)) continue
      if (snapshot.failNext) {
        snapshot.failNext = false
        snapshot.status = 'failed'
      } else {
        channel.snapshot = captureSnapshot(channelId)
      }
    }
    return snapshots(query)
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
      const person = channel?.enabled ? channelUsers(appId).find(entry => sampleId(entry, channel.externalIdField) === externalUserId) : undefined
      const displayName = item.name?.trim() || person?.displayName || externalUserId
      const failure = (error: string) => ({ externalUserId, displayName, success: false, error })
      if (!channel || !linked || !externalUserId || (channel.enabled && !person)) return failure(globalI18n.t('Scim.invalidEntry'))
      if (person && !person.active) return failure(MOCK_TEXT.inactiveUser)
      if (linked.has(externalUserId)) return failure(globalI18n.t('Scim.alreadyBound'))

      let account: PreProvisionAccount
      if (item.mode === 'bind_existing') {
        const target = accounts.find(entry => entry.id === item.targetUserId)
        if (!target) return failure(MOCK_TEXT.accountUnavailable)
        if ([...linked.values()].some(entry => entry.id === target.id)) return failure(MOCK_TEXT.accountBound)
        account = target
      } else {
        const username = item.username?.trim()
        if (!username || !item.name?.trim()) return failure(globalI18n.t('Scim.invalidEntry'))
        if ([...accounts, ...created].some(entry => entry.username.toLowerCase() === username.toLowerCase())) {
          return failure(MOCK_TEXT.usernameConflict)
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

export function userSyncPreview() {
  const scope = JSON.stringify([getRequestTenantDomain(), getProjectIdFromPathname()])
  let preview = previews.get(scope)
  if (!preview) {
    preview = createPreview()
    previews.set(scope, preview)
  }
  return preview
}

export async function listPreProvisionChannels(): Promise<PreProvisionChannel[]> {
  const preview = userSyncPreview()
  const applications = await queryThirdPartyApplications().then(response => response.result.data).catch(() => [])
  const channels: PreProvisionChannel[] = []
  for (const application of applications) {
    const config = fromApplication(application)
    if (!config?.enabled || (config.method !== 'oauth2' && config.method !== 'oidc')) continue
    const { id, name, method, logoUrl, usernamePrefix, orgIdList, roleIdList, userSync } = config
    channels.push({ id, name, method, logoUrl, usernamePrefix, orgIdList, roleIdList, userSync })
  }
  if (!channels.length) channels.push(...sampleChannels())
  preview.setChannels(channels)
  return channels
}

export async function listPreProvisionAccounts() {
  const preview = userSyncPreview()
  const accounts = filterManageablePreProvisionAccounts(await listAccounts().catch(() => []))
  return preview.accounts(accounts.length ? accounts : undefined)
}

export async function queryUserSyncExternalUsers(appId: string, query: UserSyncUserQuery) {
  return userSyncPreview().users(appId, query)
}

export async function queryUserSyncExternalGroups(appId: string) {
  return userSyncPreview().groups(appId)
}

export async function queryUserSyncSnapshots(query: UserSyncSnapshotQuery) {
  return userSyncPreview().snapshots(query)
}

export async function refreshUserSyncSnapshots(query: Partial<UserSyncSnapshotQuery> = {}): Promise<UserSyncSnapshotPage> {
  return userSyncPreview().refresh({ pageIndex: 0, pageSize: 12, syncStatus: 'all', ...query })
}

export async function preProvisionExternalUsers(appId: string, items: PreProvisionUserItem[], options?: PreProvisionOptions) {
  return userSyncPreview().provision(appId, items, await listPreProvisionAccounts(), options)
}
