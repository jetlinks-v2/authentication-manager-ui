import type {
  UserSyncSnapshotUser, UserSyncExternalUser, PreProvisionAccount, PreProvisionBatchResult, PreProvisionChannel,
  PreProvisionOptions, PreProvisionParsedRow, PreProvisionUserItem, preProvisionExternalUsers,
} from '@authentication-manager-ui/api/system/thirdPartyUserSync'

export type UserIdentity = Pick<UserSyncExternalUser, 'externalUserId' | 'displayName' | 'username' | 'email' | 'telephone'> &
  Partial<Pick<UserSyncExternalUser, 'bound' | 'boundUserId' | 'boundUsername' | 'boundOrgIds' | 'boundRoleIds'>>
export type ManualUser = UserIdentity & { key: number }
export type Grants = Pick<PreProvisionUserItem, 'orgIdList' | 'roleIdList'>

export function emptyUser(key: number): ManualUser {
  return { key, externalUserId: '', displayName: '', username: '', email: '', telephone: '' }
}

export function duplicateIds(users: UserIdentity[]) {
  const seen = new Set<string>()
  const duplicates = new Set<string>()
  for (const user of users) {
    const id = user.externalUserId.trim()
    if (id && seen.has(id)) duplicates.add(id)
    seen.add(id)
  }
  return duplicates
}

export function selectable(user: UserSyncExternalUser) {
  return user.active && !!user.externalUserId.trim() && (!user.bound || !!user.boundUserId)
}

export function unbindable(user: UserSyncExternalUser) {
  return Boolean(user.bound && user.externalUserId.trim())
}

export function canSelectForBatch(user: UserSyncExternalUser) {
  return selectable(user) || unbindable(user)
}

export function externalRoleNames(user: UserSyncExternalUser) {
  return user.roleNames?.length ? user.roleNames : user.roles?.map(role => role.displayName) ?? []
}

export function externalSyncAvailability(users: UserSyncExternalUser[]) {
  return {
    organizations: users.some(user => user.departmentNames?.some(name => name.trim())),
    roles: users.some(user => externalRoleNames(user).some(name => name.trim())),
  }
}

export function userSelectionKey(user: Pick<UserSyncSnapshotUser, 'channelId' | 'externalUserId'>) {
  return `${user.channelId}::${user.externalUserId.trim()}`
}

export function updateSelection(selected: UserSyncSnapshotUser[], page: UserSyncSnapshotUser[], keys: (string | number)[]) {
  const visible = new Set(page.map(userSelectionKey))
  const checked = new Set(keys)
  return [
    ...selected.filter(user => !visible.has(userSelectionKey(user))),
    ...page.filter(user => checked.has(userSelectionKey(user)) && selectable(user)),
  ]
}

export function updateBatchSelection(selected: UserSyncSnapshotUser[], page: UserSyncSnapshotUser[], keys: (string | number)[]) {
  const visible = new Set(page.map(userSelectionKey))
  const checked = new Set(keys)
  return [
    ...selected.filter(user => !visible.has(userSelectionKey(user))),
    ...page.filter(user => checked.has(userSelectionKey(user)) && canSelectForBatch(user)),
  ]
}

export function snapshotUser(user: UserSyncExternalUser, channel: PreProvisionChannel): UserSyncSnapshotUser {
  return { ...user, channelId: channel.id, channelName: channel.name, channelMethod: channel.method, channelLogoUrl: channel.logoUrl }
}

export function manualUsers(rows: ManualUser[], channel: PreProvisionChannel, duplicates = duplicateIds(rows)) {
  if (duplicates.size || rows.some(row => !row.externalUserId.trim() || !row.displayName.trim())) return []
  return rows.map(row => snapshotUser({
    externalUserId: row.externalUserId.trim(), displayName: row.displayName.trim(), username: row.username.trim(),
    email: row.email.trim(), telephone: row.telephone.trim(), active: true, bound: false,
    employeeNumber: '', departmentNames: [], title: '',
  }, channel))
}

export function manualCreateItems(
  rows: ManualUser[],
  channel: PreProvisionChannel,
  grants: Grants,
  duplicates = duplicateIds(rows),
): PreProvisionUserItem[] {
  if (!rows.length || duplicates.size || rows.some(row => !row.externalUserId.trim() || !row.displayName.trim())) {
    return []
  }
  return rows.map(row => {
    const externalUserId = row.externalUserId.trim()
    const username = row.username.trim() || `${channel.usernamePrefix || ''}${externalUserId}`
    return {
      mode: 'create',
      externalUserId,
      username,
      name: row.displayName.trim(),
      ...copyGrants(grants),
    }
  })
}

export function bindDuplicateIds(
  inputs: Record<string, string>,
  boundMap: Record<string, string>,
): Set<string> {
  const seen = new Set<string>()
  const duplicates = new Set<string>()
  for (const boundId of Object.values(boundMap)) {
    const id = boundId?.trim()
    if (id) seen.add(id)
  }
  for (const [userId, raw] of Object.entries(inputs)) {
    if (boundMap[userId]) continue
    const id = raw?.trim()
    if (!id) continue
    if (seen.has(id)) duplicates.add(id)
    seen.add(id)
  }
  return duplicates
}

export function manualBindItems(
  accounts: PreProvisionAccount[],
  inputs: Record<string, string>,
  boundMap: Record<string, string>,
  duplicates = bindDuplicateIds(inputs, boundMap),
): PreProvisionUserItem[] {
  if (duplicates.size) return []
  const items: PreProvisionUserItem[] = []
  for (const account of accounts) {
    if (boundMap[account.id]) continue
    const externalUserId = inputs[account.id]?.trim()
    if (!externalUserId) continue
    items.push({
      mode: 'bind_existing',
      externalUserId,
      targetUserId: account.id,
      name: account.name || account.username,
      username: account.username,
      orgIdList: [],
      roleIdList: [],
    })
  }
  return items
}

export interface ParsedBindSummary {
  matched: number
  alreadyBound: number
  notFound: string[]
}

export function applyParsedBindRows(
  parsed: PreProvisionParsedRow[],
  accounts: PreProvisionAccount[],
  boundMap: Record<string, string>,
  inputs: Record<string, string>,
): ParsedBindSummary {
  const byUsername = new Map<string, PreProvisionAccount>()
  for (const account of accounts) {
    byUsername.set(account.username.trim().toLowerCase(), account)
  }
  let matched = 0
  let alreadyBound = 0
  const notFound: string[] = []
  for (const row of parsed) {
    const username = row.username.trim()
    const externalUserId = row.externalUserId.trim()
    if (!externalUserId) continue
    const account = username ? byUsername.get(username.toLowerCase()) : undefined
    if (!account) {
      if (username) notFound.push(username)
      continue
    }
    if (boundMap[account.id]) {
      alreadyBound++
      continue
    }
    inputs[account.id] = externalUserId
    matched++
  }
  return { matched, alreadyBound, notFound }
}

export function mergeParsedCreateRows(
  current: ManualUser[],
  parsed: PreProvisionParsedRow[],
  nextKeyStart: number,
): { rows: ManualUser[]; nextKey: number } {
  const hasOnlyBlankRow = current.length === 1
    && !current[0].externalUserId.trim()
    && !current[0].displayName.trim()
    && !current[0].username.trim()
  let key = nextKeyStart
  const imported: ManualUser[] = parsed.map(row => ({
    key: ++key,
    externalUserId: row.externalUserId.trim(),
    displayName: row.displayName.trim(),
    username: row.username.trim(),
    email: '',
    telephone: '',
  }))
  const base = hasOnlyBlankRow ? [] : current
  return { rows: [...base, ...imported], nextKey: key }
}

export function copyGrants(grants: Grants): Grants {
  return { orgIdList: [...grants.orgIdList], roleIdList: [...grants.roleIdList] }
}

function defaultUsername(user: UserIdentity, channel: PreProvisionChannel) {
  return channel.usernamePrefix + (user.username.trim() || user.externalUserId.trim())
}

export function accountDrafts(users: UserIdentity[], channel: PreProvisionChannel, previous: PreProvisionUserItem[] = []) {
  const drafts = new Map(previous.map(item => [item.externalUserId, item]))
  return users.map((user): PreProvisionUserItem => {
    const externalUserId = user.externalUserId.trim()
    const existing = drafts.get(externalUserId)
    if (existing) return existing
    if (user.bound && user.boundUserId) {
      return {
        externalUserId,
        mode: 'update_grants',
        targetUserId: user.boundUserId,
        name: user.displayName.trim(),
        orgIdList: [...(user.boundOrgIds ?? [])],
        roleIdList: [...(user.boundRoleIds ?? [])],
      }
    }
    return {
      externalUserId, mode: 'create', ...copyGrants(channel),
      username: defaultUsername(user, channel),
      name: user.displayName.trim(), email: user.email.trim(), telephone: user.telephone.trim(),
    }
  })
}

export function canSubmit(item: PreProvisionUserItem) {
  if (item.mode === 'update_grants') return !!item.targetUserId
  return item.mode === 'create' ? !!(item.username?.trim() && item.name?.trim()) : !!item.targetUserId
}

export function toProvisionItem(item: PreProvisionUserItem): PreProvisionUserItem {
  const { externalUserId, mode } = item
  const common = { externalUserId, mode, ...copyGrants(item) }
  if (mode === 'update_grants' || mode === 'bind_existing') return { ...common, targetUserId: item.targetUserId }
  return {
    ...common, username: item.username?.trim(), name: item.name?.trim(),
    email: item.email?.trim() || undefined, telephone: item.telephone?.trim() || undefined,
  }
}

export function failedItems(items: PreProvisionUserItem[], results: PreProvisionBatchResult[]) {
  const failed = new Set(results.filter(result => !result.success).map(result => result.externalUserId))
  return items.filter(item => failed.has(item.externalUserId))
}

export interface SyncGroup {
  channel: PreProvisionChannel
  items: PreProvisionUserItem[]
  results: PreProvisionBatchResult[]
  errors: Map<string, string | undefined>
}

export interface ProvisionRow {
  key: string
  user: UserSyncSnapshotUser
  item: PreProvisionUserItem
  error?: string
  initialUsername?: string
}

export function provisionRows(groups: SyncGroup[], users: UserSyncSnapshotUser[]): ProvisionRow[] {
  const snapshots = new Map(users.map(user => [userSelectionKey(user), user]))
  const rows: ProvisionRow[] = []
  for (const { channel, items, errors } of groups) {
    for (const item of items) {
      const key = userSelectionKey({ channelId: channel.id, externalUserId: item.externalUserId })
      const user = snapshots.get(key)
      if (!user) continue
      rows.push({ key, user, item, error: errors.get(item.externalUserId), initialUsername: defaultUsername(user, channel) })
    }
  }
  return rows
}

export function filterProvisionRows(
  rows: ProvisionRow[],
  filters: { channelId?: string; department?: string; role?: string; keyword?: string },
) {
  const department = filters.department?.trim()
  const role = filters.role?.trim()
  const keyword = filters.keyword?.trim().toLowerCase()
  return rows.filter(({ user, initialUsername }) => {
    if (filters.channelId && user.channelId !== filters.channelId) return false
    if (department && !user.departmentNames?.some(name => name.trim() === department)) return false
    if (role && !externalRoleNames(user).some(name => name.trim() === role)) return false
    return !keyword || [user.displayName, user.username, user.externalUserId, user.employeeNumber, user.email, initialUsername]
      .some(value => value?.toLowerCase().includes(keyword))
  })
}

export function sameDepartmentKeys(users: UserSyncSnapshotUser[], sourceUser: UserSyncSnapshotUser): Set<string> {
  const departments = new Set(sourceUser.departmentNames?.map(name => name.trim()).filter(Boolean))
  const keys = new Set<string>()
  for (const user of users) {
    if (user.departmentNames?.some(name => departments.has(name.trim()))) keys.add(userSelectionKey(user))
  }
  return keys
}

export function applyGrants(
  groups: SyncGroup[],
  grants: Grants,
  { targetKeys, mergeMode = 'replace' }: { targetKeys?: Set<string>; mergeMode?: 'replace' | 'append' } = {},
) {
  for (const { channel, items } of groups) {
    for (const item of items) {
      if (targetKeys && !targetKeys.has(userSelectionKey({ channelId: channel.id, externalUserId: item.externalUserId }))) continue
      if (mergeMode === 'append') {
        item.orgIdList = [...new Set([...item.orgIdList, ...grants.orgIdList])]
        item.roleIdList = [...new Set([...item.roleIdList, ...grants.roleIdList])]
      } else {
        Object.assign(item, copyGrants(grants))
      }
    }
  }
}

export function syncGroups(users: UserSyncSnapshotUser[], channels: PreProvisionChannel[]): SyncGroup[] {
  const byChannel = new Map<string, UserSyncSnapshotUser[]>()
  for (const user of users) {
    const rows = byChannel.get(user.channelId)
    if (rows) rows.push(user)
    else byChannel.set(user.channelId, [user])
  }
  const groups: SyncGroup[] = []
  for (const [id, rows] of byChannel) {
    const channel = channels.find(option => option.id === id)
    if (!channel || rows.some(row => !selectable(row)) || duplicateIds(rows).size) return []
    groups.push({ channel, items: accountDrafts(rows, channel), results: [], errors: new Map() })
  }
  return groups
}

export async function submitGroups(
  groups: SyncGroup[],
  submit: typeof preProvisionExternalUsers,
  failureMessage: string,
  options?: PreProvisionOptions,
) {
  const successful: string[] = []
  for (const group of groups) {
    const channelId = group.channel.id
    const results = await submit(channelId, group.items.map(toProvisionItem), options).catch(() => [])
    const byId = new Map(results.map(result => [result.externalUserId, result]))
    group.results = group.items.map(({ externalUserId, name }) => {
      const result = byId.get(externalUserId)
      if (result?.success) successful.push(userSelectionKey({ channelId, externalUserId }))
      return result ?? { externalUserId, displayName: name || externalUserId, success: false, error: failureMessage }
    })
  }
  return successful
}

export function removeFromGroups(groups: SyncGroup[], key: string): SyncGroup[] {
  return groups.flatMap(group => {
    const items = group.items.filter(item => userSelectionKey({ channelId: group.channel.id, externalUserId: item.externalUserId }) !== key)
    return items.length ? [{ ...group, items }] : []
  })
}

export function retryGroups(groups: SyncGroup[]): SyncGroup[] {
  return groups.flatMap(({ channel, items, results }) => {
    const failed = failedItems(items, results)
    const errors = new Map(results.filter(result => !result.success).map(result => [result.externalUserId, result.error]))
    return failed.length ? [{ channel, items: failed, errors, results: [] }] : []
  })
}
