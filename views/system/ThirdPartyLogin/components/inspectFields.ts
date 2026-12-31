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

export function formatFullFieldPath(listPath: string, fieldPath: string): string {
  const field = fieldPath.trim()
  if (!field) return ''
  const prefix = listPath.trim().replace(/^\$\.?/, '').replace(/\.$/, '')
  if (!prefix) return field
  if (field === '$') return prefix
  if (field === prefix || field.startsWith(`${prefix}.`)) return field
  return `${prefix}.${field}`
}

function candidateArrayPaths(result: InspectResult | undefined, currentListPath: string): string[] {
  const paths: string[] = []
  const add = (value: string) => {
    const normalized = value.trim().replace(/^\$\.?/, '').replace(/\.$/, '')
    if (!paths.includes(normalized)) paths.push(normalized)
  }
  if (currentListPath.trim()) add(currentListPath)
  for (const path of result?.detectedListPaths ?? []) add(path)
  if (!paths.length && result?.rawSample !== undefined) {
    add(Array.isArray(result.rawSample) ? '' : 'Resources')
  }
  return paths
}

function detectArrayPrefixInSample(sample: unknown, fullPath: string): { listPath: string; fieldPath: string } | null {
  if (!sample || typeof sample !== 'object') return null
  if (Array.isArray(sample)) return { listPath: '', fieldPath: fullPath }
  const segments = fullPath.split('.').filter(Boolean)
  let current: unknown = sample
  const prefix: string[] = []
  for (let i = 0; i < segments.length; i++) {
    const segment = segments[i]
    if (!current || typeof current !== 'object' || !Object.prototype.hasOwnProperty.call(current, segment)) {
      return null
    }
    current = (current as Record<string, unknown>)[segment]
    prefix.push(segment)
    if (Array.isArray(current)) {
      const rest = segments.slice(i + 1).join('.')
      return { listPath: prefix.join('.'), fieldPath: rest || '$' }
    }
  }
  return null
}

export function splitFullFieldPath(
  input: string,
  currentListPath: string,
  result?: InspectResult,
): { listPath: string; fieldPath: string } {
  const raw = input.trim().replace(/^\$\.?/, '')
  const fallbackList = currentListPath.trim()
  if (!raw) return { listPath: fallbackList, fieldPath: '' }

  const bracketIndex = raw.indexOf('[]')
  if (bracketIndex >= 0) {
    const listPath = raw.slice(0, bracketIndex).replace(/\.$/, '')
    const fieldPath = raw.slice(bracketIndex + 2).replace(/^\./, '')
    return { listPath, fieldPath: fieldPath || '$' }
  }

  if (result?.rawSample !== undefined) {
    const knownArrays = candidateArrayPaths(result, fallbackList)
      .filter(Boolean)
      .sort((a, b) => b.length - a.length)
    for (const arrayPath of knownArrays) {
      if (raw === arrayPath) return { listPath: arrayPath, fieldPath: '$' }
      if (raw.startsWith(`${arrayPath}.`)) {
        return { listPath: arrayPath, fieldPath: raw.slice(arrayPath.length + 1) }
      }
    }
    const detected = detectArrayPrefixInSample(result.rawSample, raw)
    if (detected) return detected
  }

  if (fallbackList) {
    if (raw === fallbackList) return { listPath: fallbackList, fieldPath: '$' }
    if (raw.startsWith(`${fallbackList}.`)) {
      return { listPath: fallbackList, fieldPath: raw.slice(fallbackList.length + 1) }
    }
  }

  return { listPath: fallbackList, fieldPath: raw }
}

export function inspectFields(result: InspectResult | undefined, listPath: string, activeField = 'active') {
  const sample = result?.rawSample
  const activeListPath = listPath.trim() || result?.detectedListPaths?.[0] || (Array.isArray(sample) ? '' : 'Resources')
  const activeList = readPath(sample, activeListPath)
  const activeRecords = Array.isArray(activeList) ? activeList : []
  const values = activeRecords
    .map(record => scalar(readPath(record, activeField.trim() || 'active')))
    .filter(Boolean)

  const fullFieldOptions = new Map<string, ReturnType<typeof option>>()
  const fullExamples = new Map<string, string>()
  const relativeFields = fields(activeRecords)

  if (sample !== undefined) {
    const arrayPaths = candidateArrayPaths(result, listPath)
    for (const arrayPath of arrayPaths) {
      const candidateList = readPath(sample, arrayPath)
      if (!Array.isArray(candidateList)) continue
      const candidateFields = fields(candidateList)
      for (const item of candidateFields) {
        const full = formatFullFieldPath(arrayPath, item.value)
        if (!fullFieldOptions.has(full)) {
          fullFieldOptions.set(full, option(full))
        }
        if (!fullExamples.has(full)) {
          const ex = item.value === '$' ? scalar(candidateList[0]) : scalar(readPath(candidateList[0], item.value))
          if (ex) fullExamples.set(full, ex)
        }
      }
    }
  }

  return {
    paths: (result?.detectedListPaths ?? []).map(path => option(path)),
    fields: relativeFields,
    fullFields: [...fullFieldOptions.values()],
    totals: fields([sample], false),
    activeValues: [...new Set(values)].map(value => ({ value, label: value })),
    example: (path: string) => {
      const key = path.trim()
      if (!key) return ''
      if (fullExamples.has(key)) return fullExamples.get(key) || ''
      return scalar(readPath(activeRecords[0], key))
    },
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
