import type { LoginMethod } from '../model'

const sections = ['basic', 'credentials', 'directory', 'accountBinding', 'defaultPermissions'] as const
export type LoginSection = typeof sections[number]
export type FieldError = { name: (string | number)[]; errors: string[] }

export function sectionsFor(method: LoginMethod) {
  return sections.filter(section => section !== 'directory' || method === 'oauth2' || method === 'oidc')
}

export function sectionErrors(fields: FieldError[]) {
  const counts = { basic: 0, credentials: 0, directory: 0, accountBinding: 0, defaultPermissions: 0 }
  for (const { name, errors } of fields) {
    if (!errors.length) continue
    const field = String(name[0])
    if (field === 'directory') counts.directory++
    else if (['method', 'name', 'logoUrl', 'showOnLogin'].includes(field)) counts.basic++
    else if (['autoCreateUser', 'usernamePrefix', 'defaultPasswd'].includes(field)) counts.accountBinding++
    else if (['roleIdList', 'orgIdList'].includes(field)) counts.defaultPermissions++
    else counts.credentials++
  }
  return counts
}
