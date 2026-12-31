import type {
  UserSyncSnapshotUser, UserSyncExternalUser, PreProvisionAccount, PreProvisionBatchResult, PreProvisionChannel,
  PreProvisionOptions, PreProvisionParsedRow, PreProvisionUserItem, SyncListRowStatus,
  preProvisionExternalUsers, resetSyncedUserPasswords, unbindExternalUsers,
} from '@authentication-manager-ui/api/system/thirdPartyUserSync'
import { GRANT_MERGE_MODE, PRE_PROVISION_MODE, USER_STATUS } from '../ThirdPartyLogin/constants'

export const MAX_SYNC_BATCH_SIZE = 500
const RANDOM_PREFIX_CHARS = 'abcdefghijklmnopqrstuvwxyz0123456789'

export function isManageablePreProvisionAccount(user: PreProvisionAccount): boolean {
  return Boolean(user.id && user.username)
    && user.status !== USER_STATUS.disabled
    && String(user.username).trim().toLowerCase() !== 'admin'
}

export function filterManageablePreProvisionAccounts(accounts: PreProvisionAccount[]): PreProvisionAccount[] {
  return accounts
    .filter(isManageablePreProvisionAccount)
    .map(({ id, username, name }) => ({ id, username, name }))
}

export interface ExistingAccountIndex {
  byExact: Map<string, PreProvisionAccount>
  byLower: Map<string, PreProvisionAccount>
}

export interface ExistingAccountMatch {
  account: PreProvisionAccount
  bindable: boolean
}

export function buildExistingAccountIndex(accounts: readonly PreProvisionAccount[]): ExistingAccountIndex {
  const byExact = new Map<string, PreProvisionAccount>()
  const byLower = new Map<string, PreProvisionAccount>()
  for (const account of accounts) {
    const username = account.username?.trim()
    if (!account.id || !username) continue
    if (!byExact.has(username)) byExact.set(username, account)
    const lower = username.toLowerCase()
    if (!byLower.has(lower)) byLower.set(lower, account)
  }
  return { byExact, byLower }
}

export function findExistingPreProvisionAccount(
  username: string | undefined,
  index: ExistingAccountIndex,
  resolveUsername?: (raw: string) => string,
): ExistingAccountMatch | undefined {
  const raw = username?.trim()
  if (!raw) return undefined
  const target = (resolveUsername ? resolveUsername(raw) : raw).trim() || raw
  const matched = index.byExact.get(target) ?? index.byLower.get(target.toLowerCase())
  if (!matched) return undefined
  return { account: matched, bindable: isManageablePreProvisionAccount(matched) }
}

export function switchCreateRowToBindExisting(
  item: PreProvisionUserItem,
  targetUserId: string,
  errors?: Map<string, string | undefined>,
) {
  item.mode = PRE_PROVISION_MODE.bindExisting
  item.targetUserId = targetUserId
  errors?.delete(item.externalUserId)
}

export function chunkItems<T>(items: readonly T[], size = MAX_SYNC_BATCH_SIZE): T[][] {
  if (size <= 0) throw new RangeError('Chunk size must be positive')
  const chunks: T[][] = []
  for (let index = 0; index < items.length; index += size) {
    chunks.push(items.slice(index, index + size))
  }
  return chunks
}

export type UserIdentity = Pick<UserSyncExternalUser, 'externalUserId' | 'displayName' | 'username' | 'email' | 'telephone'> &
  Partial<Pick<UserSyncExternalUser, 'bound' | 'boundUserId' | 'boundUsername' | 'boundOrgIds' | 'boundRoleIds'>>
export type ManualUser = UserIdentity & {
  key: number
  organizationsText?: string
  rolesText?: string
  syncListStatus?: SyncListRowStatus
  missingOrganizations?: string[]
  missingRoles?: string[]
}
export type Grants = Pick<PreProvisionUserItem, 'orgIdList' | 'roleIdList'>

export function emptyUser(key: number): ManualUser {
  return {
    key,
    externalUserId: '',
    displayName: '',
    username: '',
    email: '',
    telephone: '',
    organizationsText: '',
    rolesText: '',
  }
}

export function parseNameTokens(raw?: string): string[] {
  if (!raw?.trim()) return []
  const seen = new Set<string>()
  const result: string[] = []
  for (const part of raw.split(/[,，;；、\r\n]+/)) {
    const trimmed = part.trim()
    if (trimmed && !seen.has(trimmed)) {
      seen.add(trimmed)
      result.push(trimmed)
    }
  }
  return result
}

export function generateRandomPrefix(length = 6): string {
  const count = Math.max(1, length)
  let out = ''
  const randomValues = typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function'
    ? crypto.getRandomValues(new Uint8Array(count))
    : Array.from({ length: count }, () => Math.floor(Math.random() * 256))
  for (let index = 0; index < count; index++) {
    out += RANDOM_PREFIX_CHARS[randomValues[index] % RANDOM_PREFIX_CHARS.length]
  }
  return `${out}_`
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

export function toggleBatchSelectionRow(selected: UserSyncSnapshotUser[], row: UserSyncSnapshotUser, checked: boolean) {
  const key = userSelectionKey(row)
  const rest = selected.filter(item => userSelectionKey(item) !== key)
  return checked && canSelectForBatch(row) ? [...rest, row] : rest
}

export function toggleBatchSelectionPage(selected: UserSyncSnapshotUser[], page: UserSyncSnapshotUser[], checked: boolean) {
  const pageKeys = new Set(page.map(userSelectionKey))
  const rest = selected.filter(item => !pageKeys.has(userSelectionKey(item)))
  return checked ? [...rest, ...page.filter(canSelectForBatch)] : rest
}

export function snapshotUser(user: UserSyncExternalUser, channel: PreProvisionChannel): UserSyncSnapshotUser {
  return { ...user, channelId: channel.id, channelName: channel.name, channelMethod: channel.method, channelLogoUrl: channel.logoUrl }
}

export function manualUsers(rows: ManualUser[], channel: PreProvisionChannel, duplicates = duplicateIds(rows)) {
  if (duplicates.size || rows.some(row => !row.externalUserId.trim() || !row.displayName.trim())) return []
  return rows.map(row => {
    const roleNames = parseNameTokens(row.rolesText)
    return snapshotUser({
      externalUserId: row.externalUserId.trim(), displayName: row.displayName.trim(), username: row.username.trim(),
      email: row.email.trim(), telephone: row.telephone.trim(), active: true, bound: false,
      employeeNumber: '', departmentNames: parseNameTokens(row.organizationsText),
      ...(roleNames.length ? { roleNames } : {}), title: '',
    }, channel)
  })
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
      mode: PRE_PROVISION_MODE.create,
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
      mode: PRE_PROVISION_MODE.bindExisting,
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
    && !(current[0].organizationsText?.trim())
    && !(current[0].rolesText?.trim())
  let key = nextKeyStart
  const imported: ManualUser[] = parsed.map(row => ({
    key: ++key,
    externalUserId: row.externalUserId.trim(),
    displayName: (row.displayName || row.username || row.externalUserId).trim(),
    username: row.username.trim(),
    email: '',
    telephone: '',
    organizationsText: (row.organizations ?? []).join(', '),
    rolesText: (row.roles ?? []).join(', '),
    syncListStatus: row.syncListStatus,
    boundUserId: row.boundUserId,
    boundUsername: row.boundUsername,
    missingOrganizations: row.missingOrganizations ?? [],
    missingRoles: row.missingRoles ?? [],
  }))
  const base = hasOnlyBlankRow ? [] : current
  return { rows: [...base, ...imported], nextKey: key }
}

export function copyGrants(grants: Grants): Grants {
  return { orgIdList: [...grants.orgIdList], roleIdList: [...grants.roleIdList] }
}

export function baseUsername(user: UserIdentity): string {
  return user.username.trim() || user.externalUserId.trim()
}

export function effectiveChannelPrefix(channel: PreProvisionChannel, fallbackPrefix = ''): string {
  return channel.usernamePrefix?.trim() || fallbackPrefix.trim()
}

export function buildPrefixedUsername(
  user: UserIdentity,
  channel: PreProvisionChannel,
  options?: { enabled?: boolean; fallbackPrefix?: string },
): string {
  const base = baseUsername(user)
  if (options?.enabled === false) return base
  const prefix = effectiveChannelPrefix(channel, options?.fallbackPrefix ?? '')
  return `${prefix}${base}`
}

function defaultUsername(user: UserIdentity, channel: PreProvisionChannel) {
  return buildPrefixedUsername(user, channel, { enabled: true })
}

export function accountDrafts(
  users: UserIdentity[],
  channel: PreProvisionChannel,
  previous: PreProvisionUserItem[] = [],
  options?: { prefixEnabled?: boolean; fallbackPrefix?: string; initialGrantsByExternalId?: Record<string, Grants> },
) {
  const drafts = new Map(previous.map(item => [item.externalUserId, item]))
  const prefixEnabled = options?.prefixEnabled ?? true
  const fallbackPrefix = options?.fallbackPrefix ?? ''
  return users.map((user): PreProvisionUserItem => {
    const externalUserId = user.externalUserId.trim()
    const existing = drafts.get(externalUserId)
    if (existing) return existing
    const initialGrants = options?.initialGrantsByExternalId?.[externalUserId]
    if (user.bound && user.boundUserId) {
      return {
        externalUserId,
        mode: PRE_PROVISION_MODE.updateGrants,
        targetUserId: user.boundUserId,
        name: user.displayName.trim() || user.username.trim() || externalUserId,
        orgIdList: [...new Set([...(user.boundOrgIds ?? []), ...(initialGrants?.orgIdList ?? [])])],
        roleIdList: [...new Set([...(user.boundRoleIds ?? []), ...(initialGrants?.roleIdList ?? [])])],
      }
    }
    const grants = initialGrants && (initialGrants.orgIdList.length || initialGrants.roleIdList.length)
      ? copyGrants(initialGrants)
      : copyGrants(channel)
    return {
      externalUserId,
      mode: PRE_PROVISION_MODE.create,
      ...grants,
      username: buildPrefixedUsername(user, channel, { enabled: prefixEnabled, fallbackPrefix }),
      name: user.displayName.trim() || user.username.trim() || externalUserId,
      email: user.email.trim(),
      telephone: user.telephone.trim(),
    }
  })
}

export function applyPrefixToGroups(
  groups: SyncGroup[],
  users: UserSyncSnapshotUser[],
  options: { enabled: boolean; fallbackPrefix?: string; editedKeys?: Set<string> },
) {
  const snapshots = new Map(users.map(user => [userSelectionKey(user), user]))
  for (const { channel, items } of groups) {
    for (const item of items) {
      if (item.mode !== PRE_PROVISION_MODE.create) continue
      const key = userSelectionKey({ channelId: channel.id, externalUserId: item.externalUserId })
      if (options.editedKeys?.has(key)) continue
      const user = snapshots.get(key)
      if (!user) continue
      item.username = buildPrefixedUsername(user, channel, {
        enabled: options.enabled,
        fallbackPrefix: options.fallbackPrefix,
      })
    }
  }
}

export function applyBatchPasswordToGroups(
  groups: SyncGroup[],
  password: string,
  editedPasswordKeys?: Set<string>,
) {
  for (const { channel, items } of groups) {
    for (const item of items) {
      if (item.mode !== PRE_PROVISION_MODE.create) continue
      const key = userSelectionKey({ channelId: channel.id, externalUserId: item.externalUserId })
      if (editedPasswordKeys?.has(key)) continue
      item.password = password || undefined
    }
  }
}

export function canSubmit(item: PreProvisionUserItem) {
  if (item.mode === PRE_PROVISION_MODE.updateGrants) return !!item.targetUserId
  return item.mode === PRE_PROVISION_MODE.create ? !!(item.username?.trim() && item.name?.trim()) : !!item.targetUserId
}

export function toProvisionItem(item: PreProvisionUserItem): PreProvisionUserItem {
  const { externalUserId, mode } = item
  const common = { externalUserId, mode, ...copyGrants(item) }
  if (mode === PRE_PROVISION_MODE.updateGrants || mode === PRE_PROVISION_MODE.bindExisting) {
    return { ...common, targetUserId: item.targetUserId }
  }
  const payload: PreProvisionUserItem = {
    ...common,
    username: item.username?.trim(),
    name: item.name?.trim(),
    email: item.email?.trim() || undefined,
    telephone: item.telephone?.trim() || undefined,
  }
  if (item.password?.trim()) {
    payload.password = item.password
  }
  return payload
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
  { targetKeys, mergeMode = GRANT_MERGE_MODE.replace }: { targetKeys?: Set<string>; mergeMode?: 'replace' | 'append' } = {},
) {
  for (const { channel, items } of groups) {
    for (const item of items) {
      if (targetKeys && !targetKeys.has(userSelectionKey({ channelId: channel.id, externalUserId: item.externalUserId }))) continue
      if (mergeMode === GRANT_MERGE_MODE.append) {
        item.orgIdList = [...new Set([...item.orgIdList, ...grants.orgIdList])]
        item.roleIdList = [...new Set([...item.roleIdList, ...grants.roleIdList])]
      } else {
        Object.assign(item, copyGrants(grants))
      }
    }
  }
}

export function countEmptyGrantTargets(
  groups: SyncGroup[],
  sourceKey: string,
  sourceGrants: Grants,
  targetKeys?: Set<string>,
): number {
  const hasOrg = sourceGrants.orgIdList.length > 0
  const hasRole = sourceGrants.roleIdList.length > 0
  if (!hasOrg && !hasRole) return 0
  let count = 0
  for (const { channel, items } of groups) {
    for (const item of items) {
      const key = userSelectionKey({ channelId: channel.id, externalUserId: item.externalUserId })
      if (key === sourceKey) continue
      if (targetKeys && !targetKeys.has(key)) continue
      if ((hasOrg && !item.orgIdList.length) || (hasRole && !item.roleIdList.length)) {
        count++
      }
    }
  }
  return count
}

export function applyRowGrantsToEmptyRows(
  groups: SyncGroup[],
  sourceKey: string,
  sourceGrants: Grants,
  targetKeys?: Set<string>,
): number {
  const hasOrg = sourceGrants.orgIdList.length > 0
  const hasRole = sourceGrants.roleIdList.length > 0
  if (!hasOrg && !hasRole) return 0
  let updated = 0
  for (const { channel, items } of groups) {
    for (const item of items) {
      const key = userSelectionKey({ channelId: channel.id, externalUserId: item.externalUserId })
      if (key === sourceKey) continue
      if (targetKeys && !targetKeys.has(key)) continue
      let changed = false
      if (hasOrg && !item.orgIdList.length) {
        item.orgIdList = [...sourceGrants.orgIdList]
        changed = true
      }
      if (hasRole && !item.roleIdList.length) {
        item.roleIdList = [...sourceGrants.roleIdList]
        changed = true
      }
      if (changed) updated++
    }
  }
  return updated
}

export function syncGroups(
  users: UserSyncSnapshotUser[],
  channels: PreProvisionChannel[],
  options?: { prefixEnabled?: boolean; fallbackPrefix?: string; initialGrantsByKey?: Record<string, Grants> },
): SyncGroup[] {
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
    const initialGrantsByExternalId: Record<string, Grants> = {}
    if (options?.initialGrantsByKey) {
      for (const row of rows) {
        const grants = options.initialGrantsByKey[userSelectionKey(row)]
        if (grants) initialGrantsByExternalId[row.externalUserId.trim()] = grants
      }
    }
    groups.push({
      channel,
      items: accountDrafts(rows, channel, [], {
        prefixEnabled: options?.prefixEnabled,
        fallbackPrefix: options?.fallbackPrefix,
        initialGrantsByExternalId,
      }),
      results: [],
      errors: new Map(),
    })
  }
  return groups
}

export async function submitPreProvisionChunks(
  channelId: string,
  items: PreProvisionUserItem[],
  submit: typeof preProvisionExternalUsers,
  options?: PreProvisionOptions,
  chunkSize = MAX_SYNC_BATCH_SIZE,
): Promise<PreProvisionBatchResult[]> {
  const aggregated: PreProvisionBatchResult[] = []
  for (const chunk of chunkItems(items, chunkSize)) {
    const response = await submit(channelId, chunk, options).catch(() => [] as PreProvisionBatchResult[])
    aggregated.push(...response)
  }
  return aggregated
}

export interface UnbindExecutionResult {
  succeededKeys: string[]
  failedCount: number
  errors: string[]
}

async function executeChannelActionBatches(
  targets: UserSyncSnapshotUser[],
  execute: (channelId: string, externalUserIds: string[]) => Promise<PreProvisionBatchResult[]>,
  isCancelled?: () => boolean,
  chunkSize = MAX_SYNC_BATCH_SIZE,
): Promise<UnbindExecutionResult | undefined> {
  const byChannel = new Map<string, UserSyncSnapshotUser[]>()
  for (const user of targets) {
    const list = byChannel.get(user.channelId) ?? []
    list.push(user)
    byChannel.set(user.channelId, list)
  }
  const succeededKeys: string[] = []
  let failedCount = 0
  const errors: string[] = []
  for (const [channelId, users] of byChannel) {
    for (const chunk of chunkItems(users, chunkSize)) {
      if (isCancelled?.()) return undefined
      try {
        const results = await execute(channelId, chunk.map(user => user.externalUserId.trim()))
        if (isCancelled?.()) return undefined
        const resultMap = new Map(results.map(item => [item.externalUserId, item]))
        for (const user of chunk) {
          const item = resultMap.get(user.externalUserId.trim())
          if (item?.success) {
            succeededKeys.push(userSelectionKey(user))
          } else {
            failedCount++
            const reason = item?.error?.trim()
            if (reason && !errors.includes(reason)) errors.push(reason)
          }
        }
      } catch {
        if (isCancelled?.()) return undefined
        failedCount += chunk.length
      }
    }
  }
  return { succeededKeys, failedCount, errors }
}

export function executeUnbindBatches(
  targets: UserSyncSnapshotUser[],
  unbind: typeof unbindExternalUsers,
  options?: { disableUser?: boolean },
  isCancelled?: () => boolean,
  chunkSize = MAX_SYNC_BATCH_SIZE,
): Promise<UnbindExecutionResult | undefined> {
  return executeChannelActionBatches(
    targets,
    (channelId, ids) => unbind(channelId, ids, options),
    isCancelled,
    chunkSize,
  )
}

export function executeResetPasswordBatches(
  targets: UserSyncSnapshotUser[],
  resetPassword: typeof resetSyncedUserPasswords,
  password: string,
  isCancelled?: () => boolean,
  chunkSize = MAX_SYNC_BATCH_SIZE,
): Promise<UnbindExecutionResult | undefined> {
  return executeChannelActionBatches(
    targets,
    (channelId, ids) => resetPassword(channelId, ids, password),
    isCancelled,
    chunkSize,
  )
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
    const results = await submitPreProvisionChunks(channelId, group.items.map(toProvisionItem), submit, options)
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
