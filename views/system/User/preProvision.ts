import type {
  DirectorySnapshotUser, ExternalDirectoryUser, PreProvisionBatchResult, PreProvisionChannel,
  PreProvisionOptions, PreProvisionUserItem, preProvisionExternalUsers,
} from '@authentication-manager-ui/api/system/thirdPartyDirectory'

export type UserIdentity = Pick<ExternalDirectoryUser, 'externalUserId' | 'displayName' | 'username' | 'email' | 'telephone'>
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

export function selectable(user: ExternalDirectoryUser) {
  return user.active && !user.bound && !!user.externalUserId.trim()
}

export function externalRoleNames(user: ExternalDirectoryUser) {
  return user.roleNames?.length ? user.roleNames : user.roles?.map(role => role.displayName) ?? []
}

export function externalSyncAvailability(users: ExternalDirectoryUser[]) {
  return {
    organizations: users.some(user => user.departmentNames?.some(name => name.trim())),
    roles: users.some(user => externalRoleNames(user).some(name => name.trim())),
  }
}

export function userSelectionKey(user: Pick<DirectorySnapshotUser, 'channelId' | 'externalUserId'>) {
  return `${user.channelId}::${user.externalUserId}`
}

export function updateSelection(selected: DirectorySnapshotUser[], page: DirectorySnapshotUser[], keys: (string | number)[]) {
  const visible = new Set(page.map(userSelectionKey))
  const checked = new Set(keys)
  return [
    ...selected.filter(user => !visible.has(userSelectionKey(user))),
    ...page.filter(user => checked.has(userSelectionKey(user)) && selectable(user)),
  ]
}

export function snapshotUser(user: ExternalDirectoryUser, channel: PreProvisionChannel): DirectorySnapshotUser {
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

export function copyGrants(grants: Grants): Grants {
  return { orgIdList: [...grants.orgIdList], roleIdList: [...grants.roleIdList] }
}

export function accountDrafts(users: UserIdentity[], channel: PreProvisionChannel, previous: PreProvisionUserItem[] = []) {
  const drafts = new Map(previous.map(item => [item.externalUserId, item]))
  return users.map((user): PreProvisionUserItem => {
    const externalUserId = user.externalUserId.trim()
    return drafts.get(externalUserId) ?? {
      externalUserId, mode: 'create', ...copyGrants(channel),
      username: channel.usernamePrefix + (user.username.trim() || externalUserId),
      name: user.displayName.trim(), email: user.email.trim(), telephone: user.telephone.trim(),
    }
  })
}

export function canSubmit(item: PreProvisionUserItem) {
  return item.mode === 'create' ? !!(item.username?.trim() && item.name?.trim()) : !!item.targetUserId
}

export function toProvisionItem(item: PreProvisionUserItem): PreProvisionUserItem {
  const { externalUserId, mode } = item
  const common = { externalUserId, mode, ...copyGrants(item) }
  return mode === 'bind_existing' ? { ...common, targetUserId: item.targetUserId } : {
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

export function applyGrants(groups: SyncGroup[], grants: Grants) {
  for (const group of groups) {
    for (const item of group.items) Object.assign(item, copyGrants(grants))
  }
}

export function syncGroups(users: DirectorySnapshotUser[], channels: PreProvisionChannel[]): SyncGroup[] {
  const byChannel = new Map<string, DirectorySnapshotUser[]>()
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

export function retryGroups(groups: SyncGroup[]): SyncGroup[] {
  return groups.flatMap(({ channel, items, results }) => {
    const failed = failedItems(items, results)
    const errors = new Map(results.filter(result => !result.success).map(result => [result.externalUserId, result.error]))
    return failed.length ? [{ channel, items: failed, errors, results: [] }] : []
  })
}
