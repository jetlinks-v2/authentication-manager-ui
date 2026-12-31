import type { LoginMethod } from '../model'

const ssoSections = ['basic', 'credentials', 'accountBinding', 'defaultPermissions'] as const
const userSyncSections = ['connection', 'groups', 'roles', 'members'] as const
export type SsoSection = typeof ssoSections[number]
export type UserSyncSection = typeof userSyncSections[number]
export type LoginSection = SsoSection | 'userSync'
export type ConfigTab = 'sso' | 'userSync'
export type FieldError = { name: (string | number)[]; errors: string[] }

export function supportsUserSync(method: LoginMethod) {
  return method === 'oauth2' || method === 'oidc'
}

export function sectionsFor(_method: LoginMethod): SsoSection[] {
  return [...ssoSections]
}

export function userSyncSectionsFor(enabled: boolean): UserSyncSection[] {
  return enabled ? [...userSyncSections] : ['connection']
}

export function resolveConfigTab(tab: unknown, method: LoginMethod): ConfigTab {
  return tab === 'userSync' && supportsUserSync(method) ? 'userSync' : 'sso'
}

export function sectionErrors(fields: FieldError[]) {
  const counts = { basic: 0, credentials: 0, userSync: 0, accountBinding: 0, defaultPermissions: 0 }
  for (const { name, errors } of fields) {
    if (!errors.length) continue
    const field = String(name[0])
    if (field === 'userSync') counts.userSync++
    else if (['method', 'name', 'logoUrl', 'showOnLogin'].includes(field)) counts.basic++
    else if (['autoCreateUser', 'usernamePrefix', 'defaultPasswd'].includes(field)) counts.accountBinding++
    else if (['roleIdList', 'orgIdList'].includes(field)) counts.defaultPermissions++
    else counts.credentials++
  }
  return counts
}

export function userSyncSectionErrors(fields: FieldError[]) {
  const counts = { connection: 0, groups: 0, roles: 0, members: 0 }
  for (const { name, errors } of fields) {
    if (!errors.length || String(name[0]) !== 'userSync') continue
    const key = String(name[1] ?? '')
    const subKey = String(name[2] ?? '')
    if (['fetchGroups', 'groupsUrl', 'groupsRequest'].includes(key)
      || (key === 'mapping' && ['groupsListPath', 'groupIdField', 'groupNameField', 'groupVariables'].includes(subKey))) {
      counts.groups++
    } else if (['fetchRoles', 'rolesUrl', 'rolesRequest'].includes(key)
      || (key === 'mapping' && ['rolesListPath', 'roleIdField', 'roleNameField', 'roleVariables'].includes(subKey))) {
      counts.roles++
    } else if (['usersUrl', 'usersRequest', 'externalIdField', 'queryMode', 'mapping'].includes(key)) {
      counts.members++
    } else {
      counts.connection++
    }
  }
  return counts
}

export function tabErrors(counts: ReturnType<typeof sectionErrors>) {
  return {
    sso: counts.basic + counts.credentials + counts.accountBinding + counts.defaultPermissions,
    userSync: counts.userSync,
  }
}
