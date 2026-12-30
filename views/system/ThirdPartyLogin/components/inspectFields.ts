import type { InspectResult, UserSyncMapping } from '@authentication-manager-ui/api/system/thirdPartyUserSync'

export type MappingStringKey = Exclude<keyof UserSyncMapping, 'groupVariables' | 'roleVariables'>
export type SuggestedMappingKey = 'externalIdField' | MappingStringKey

function readPath(sample: unknown, path: string): unknown {
  const key = path.trim().replace(/^\$\.?/, '')
  if (!key) return sample
  return key.split('.').reduce<unknown>((value, segment) =>
    value && typeof value === 'object' && Object.prototype.hasOwnProperty.call(value, segment)
      ? (value as Record<string, unknown>)[segment] : undefined, sample)
}

function scalar(value: unknown) {
  return value != null && typeof value !== 'object' && value !== '***' ? String(value) : ''
}

function option(value: string) {
  return { value, label: value || '$' }
}

function fields(records: unknown[], includeArrays = true) {
  const options = new Map<string, ReturnType<typeof option>>()
  function visit(value: unknown, path: string) {
    if (value == null || value === '***') return
    if (Array.isArray(value) && !includeArrays) return
    if (typeof value !== 'object' || Array.isArray(value)) {
      const key = path || '$'
      if (!options.has(key)) options.set(key, option(key))
      return
    }
    for (const [key, child] of Object.entries(value)) {
      if (!key.includes('.')) visit(child, path ? `${path}.${key}` : key)
    }
  }
  records.forEach(record => visit(record, ''))
  return [...options.values()]
}

export function inspectFields(result: InspectResult | undefined, listPath: string, activeField = 'active') {
  const sample = result?.rawSample
  const list = readPath(sample, listPath.trim() || (Array.isArray(sample) ? '' : 'Resources'))
  const records = Array.isArray(list) ? list : []
  const values = records.map(record => scalar(readPath(record, activeField.trim() || 'active'))).filter(Boolean)
  return {
    paths: (result?.detectedListPaths ?? []).map(path => option(path)),
    fields: fields(records),
    totals: fields([sample], false),
    activeValues: [...new Set(values)].map(value => ({ value, label: value })),
    example: (path: string) => path.trim() ? scalar(readPath(records[0], path)) : '',
  }
}

const fieldAliases: Record<SuggestedMappingKey, string[]> = {
  groupIdField: ['id', 'groupid', 'deptid', 'departmentid', 'orgid', 'code', 'login'],
  groupNameField: ['displayname', 'name', 'title', 'label', 'deptname', 'orgname'],
  roleIdField: ['id', 'roleid', 'code'],
  roleNameField: ['displayname', 'name', 'title', 'label', 'rolename'],
  externalIdField: ['id', 'externalid', 'uid', 'userid', 'sub'],
  usernameField: ['username', 'login', 'account', 'user_name'],
  displayNameField: ['displayname', 'name', 'nickname', 'realname', 'display_name'],
  emailField: ['emails', 'email', 'mail'],
  telephoneField: ['phonenumbers', 'telephone', 'phone', 'mobile', 'tel'],
  activeField: ['active', 'enabled', 'status'],
  activeValue: [],
  usersListPath: [],
  groupsListPath: [],
  rolesListPath: [],
  usersTotalPath: ['totalresults', 'total', 'totalcount', 'count'],
}

function matchAlias(candidates: { value: string }[], aliases: string[]) {
  for (const alias of aliases) {
    const exact = candidates.find(item => item.value.toLowerCase() === alias)
    if (exact) return exact.value
    const tail = candidates.find(item => item.value.toLowerCase().endsWith(`.${alias}`))
    if (tail) return tail.value
  }
  return ''
}

export function suggestMappings(
  target: 'groups' | 'roles' | 'users',
  result: InspectResult | undefined,
  currentListPath: string,
): Partial<Record<SuggestedMappingKey, string>> {
  if (!result?.connected) return {}
  const detectedPath = currentListPath.trim() || result.detectedListPaths?.[0] || ''
  const parsed = inspectFields(result, detectedPath)
  const listKey: MappingStringKey = target === 'groups' ? 'groupsListPath' : target === 'roles' ? 'rolesListPath' : 'usersListPath'
  const keys: SuggestedMappingKey[] = target === 'groups'
    ? ['groupIdField', 'groupNameField']
    : target === 'roles'
      ? ['roleIdField', 'roleNameField']
      : ['externalIdField', 'usernameField', 'displayNameField', 'emailField', 'telephoneField', 'activeField']
  const matched: Partial<Record<SuggestedMappingKey, string>> = {}
  if (detectedPath) matched[listKey] = detectedPath
  if (target === 'users') {
    const total = matchAlias(parsed.totals, fieldAliases.usersTotalPath)
    if (total) matched.usersTotalPath = total
  }
  for (const key of keys) {
    const value = matchAlias(parsed.fields, fieldAliases[key])
    if (value) matched[key] = value
  }
  return matched
}
