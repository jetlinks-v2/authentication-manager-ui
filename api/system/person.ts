import { isAxiosError } from 'axios'
import { request, type AxiosService } from '@jetlinks-web/core'
import type { AxiosResponseRewrite } from '@jetlinks-web/types'
import type { RelatedObjectQuery } from '@jetlinks-web-core/types/relation'
import type { ConditionFilterTerm } from '@jetlinks-web-core/components/ConditionFilter'

export interface PersonDraft {
  name: string
  telephone: string
  email: string
  description: string
}

export interface PersonRecord extends Partial<PersonDraft> {
  id: string
  name: string
  positionIds?: string[]
  positionId?: string
  positions?: PersonPosition[]
  types?: PersonType[]
  organizations?: PersonOrganization[]
  organizationAssigned?: boolean
  departed?: boolean
  accounts?: PersonUser[]
  qualificationCount?: number
}

export interface PersonOrganization { id: string; name: string; parentId?: string; children?: PersonOrganization[] }
export interface NewPersonAccount { username: string; password: string }

export interface PersonType { id: string; name: string; writable?: boolean }

export interface PersonDetail extends Omit<PersonRecord, 'positionId' | 'positionIds'> {
  avatar?: string
  extensions?: Record<string, unknown>
  organization?: { id: string; name: string }
  positions: PersonPosition[]
}

/** Existing environments can still return the single-position projection during the UI rollout. */
export const personPositionIds = (person: PersonRecord): string[] =>
  person.positionIds ?? person.positions?.map(position => position.id) ?? (person.positionId ? [person.positionId] : [])

export interface PersonQualificationAttachment {
  id: string
  name: string
}

export interface PersonQualificationDraft {
  name: string
  type?: string
  certificateNo?: string
  issuerName?: string
  validFrom?: number
  validTo?: number
  state?: 'normal' | 'void'
  attachments?: PersonQualificationAttachment[]
  description?: string
}

export interface PersonQualification extends PersonQualificationDraft {
  id: string
  personId: string
}

export interface PersonScope {
  orgId: string
  positionId?: string
  excludePositionId?: string
  organizationIds?: string[]
  unassigned?: boolean
  departed?: boolean
}
export interface PersonPosition { id: string; name: string; orgId?: string; orgName?: string; fullName?: string }
export const personPositionName = (position: PersonPosition) =>
  (position.fullName && position.fullName !== position.name ? position.fullName : undefined)
    ?? (position.orgName ? position.orgName + ' / ' + position.name : position.name)

export interface PersonUser {
  id: string
  name?: string
  username: string
  linked?: boolean
  status?: number
}

export interface PersonQuery {
  includes?: string[]
  pageIndex?: number
  pageSize?: number
  sorts?: { name: string; order: 'asc' | 'desc' }[]
  terms?: ConditionFilterTerm[]
}

interface Page<T> {
  data: T[]
  total: number
  pageIndex: number
  pageSize: number
}

interface QueryOptions {
  signal?: AbortSignal
}

// The shared request export is untyped. Use its public HTTP method signatures here.
const api = request as Pick<AxiosService, 'get' | 'post' | 'put' | 'remove'>
const requestOptions = { hiddenError: true }
const orgPath = (id: string) => `/person/organizations/${encodeURIComponent(id)}`

async function queryPage<T>(path: string, query: PersonQuery | RelatedObjectQuery, options?: QueryOptions) {
  const response = await api.post<Page<T>>(path, query, { ...requestOptions, ...options })
  if (!response?.success) throw new Error(`Query failed: ${path}`)
  return response
}

export function buildPersonQuery({ orgId, positionId, excludePositionId, organizationIds, unassigned, departed }: Partial<PersonScope>, query: PersonQuery) {
  const terms: ConditionFilterTerm[] = query.terms?.length ? [{ terms: query.terms.map(mapPersonTypeTerm) }] : []
  if (positionId) terms.push({ column: 'id$person-position', value: { orgId, positionId }, type: 'and' })
  else if (unassigned) terms.push({ column: 'id$person-organization$none', value: true, type: 'and' })
  else if (organizationIds?.length || orgId) terms.push({
    column: 'id$person-organization', value: organizationIds?.length ? organizationIds : [orgId], type: 'and',
  })
  if (typeof departed === 'boolean') terms.push({ column: 'departed', value: departed, type: 'and' })
  if (excludePositionId) terms.push({ column: 'id$person-position$not', value: { positionId: excludePositionId }, type: 'and' })
  return { ...query, terms }
}

export function queryPersons(scope: Partial<PersonScope>, query: PersonQuery, options?: QueryOptions) {
  return queryPage<PersonRecord>('/person/_query/detail', buildPersonQuery(scope, query), options)
}

function mapPersonTypeTerm(term: ConditionFilterTerm): ConditionFilterTerm {
  if (term.terms?.length) return { ...term, terms: term.terms.map(mapPersonTypeTerm) }
  if (term.column !== 'types') return term
  const { termType, type, value } = term
  if (termType === 'isnull') return { column: 'id$person-type$none', value: true, type }
  return { column: termType === 'all' ? 'id$person-type$all' : 'id$person-type', value, type }
}

export const queryPersonTypes = (signal?: AbortSignal) =>
  api.get<PersonType[]>('/person/types', undefined, { ...requestOptions, signal })

export const getPersonDetail = (id: string, signal: AbortSignal) =>
  api.get<PersonDetail>(`/person/${encodeURIComponent(id)}/detail`, undefined, { ...requestOptions, signal })

const qualificationPath = '/person-qualification'
const qualificationById = (id: string) => `${qualificationPath}/${encodeURIComponent(id)}`

/** The qualification query is always scoped to the person selected in the drawer. */
export const queryPersonQualifications = (personId: string, pageIndex: number, pageSize: number, signal: AbortSignal) =>
  api.post<Page<PersonQualification>>(`${qualificationPath}/_query`, {
    pageIndex,
    pageSize,
    terms: [{ column: 'personId', termType: 'eq', value: personId }],
    sorts: [{ name: 'createTime', order: 'desc' }, { name: 'id', order: 'asc' }],
  }, { ...requestOptions, signal })

export const createPersonQualification = (personId: string, draft: PersonQualificationDraft) =>
  api.post<PersonQualification>(qualificationPath, { ...draft, personId }, requestOptions)

export const updatePersonQualification = (id: string, draft: Partial<PersonQualificationDraft>) =>
  api.put<boolean>(qualificationById(id), draft, requestOptions)

export const deletePersonQualification = (id: string) =>
  api.remove<PersonQualification>(qualificationById(id), undefined, requestOptions)

export async function downloadPersonQualificationAttachment(id: string) {
  // Use the authenticated file request and the stored ID so legacy URLs and access keys stay out of the browser link.
  const response: unknown = await api.get(`/file/${encodeURIComponent(id)}`, { attachment: true }, {
    ...requestOptions, responseType: 'blob',
  })
  if (!(response instanceof Blob)) throw new Error('Unable to read the qualification attachment')
  return response
}

export const deletePerson = (id: string) =>
  api.remove<PersonRecord>(`/person/${encodeURIComponent(id)}`, undefined, requestOptions)

export const createPerson = (positionIds: string[], person: PersonDraft, userIds: string[], typeIds?: string[],
  organizationIds?: string[], account?: NewPersonAccount) =>
  api.post<PersonRecord>('/person/_create', {
    positionIds, person, userIds, ...(typeIds && { typeIds }), ...(organizationIds && { organizationIds }), ...(account && { account }),
  }, requestOptions)

export async function updatePersonProfile(id: string, person: PersonDraft, organizationIds?: string[], positionIds?: string[],
  typeIds?: string[], expectedTypeIds?: string[]) {
  const response = await api.put<void>(`/person/${encodeURIComponent(id)}/profile`,
    { person, organizationIds, positionIds, typeIds, expectedTypeIds }, requestOptions)
  if (response && Number(response.status) === 409) return 'conflict'
  return !response || response.success
}

export const setPersonDeparted = (id: string, departed: boolean) =>
  api.put<void>(`/person/${encodeURIComponent(id)}/employment`, { departed }, requestOptions)

export const queryEligiblePersonPositions = (organizationIds: string[], signal?: AbortSignal) =>
  api.post<PersonPosition[]>('/person/eligible-positions', { organizationIds }, { ...requestOptions, signal })

export async function updateOrgPerson(orgId: string, id: string, positionIds: string[] | undefined, person: PersonDraft, typeIds?: string[]) {
  const response = await api.put<void>(`${orgPath(orgId)}/${encodeURIComponent(id)}`,
    { positionIds, person, ...(typeIds && { typeIds }) }, requestOptions)
  return !response || response.success
}

export const isPersonUserConflict = (error: unknown) => isAxiosError(error) && error.response?.status === 409

export const queryPersonPositions = (orgId: string, signal?: AbortSignal) =>
  api.post<PersonPosition[]>('/position/_query/no-paging', {
    paging: false, includes: ['id', 'name'], terms: [{ column: 'orgId', value: orgId, termType: 'eq' }],
    sorts: [{ name: 'name', order: 'asc' }, { name: 'id', order: 'asc' }],
  }, { ...requestOptions, signal })

export const queryVisiblePersonPositions = (signal?: AbortSignal) =>
  api.post<PersonPosition[]>('/position/_query/detail/no-paging', {
    paging: false, includes: ['id', 'name', 'orgId'],
    sorts: [{ name: 'name', order: 'asc' }, { name: 'id', order: 'asc' }],
  }, { ...requestOptions, signal })

export const queryPositionPersonCounts = (positionIds: string[]) =>
  api.post<Record<string, number>>('/position/_counts', positionIds, requestOptions)

export const queryOrgPersonCounts = (organizationIds: string[]) =>
  api.post<Record<string, number>>('/organization/_counts', organizationIds, requestOptions)

export async function assignPerson(id: string, scope: PersonScope) {
  if (!scope.positionId) return false
  const response = await api.put<void>(
    `${orgPath(scope.orgId)}/${encodeURIComponent(id)}/positions/${encodeURIComponent(scope.positionId)}`,
    undefined, requestOptions,
  )
  return !response || response.success
}

export const queryPersonUsers = (personId: string, query: PersonQuery, options?: QueryOptions) =>
  queryPage<PersonUser>('/relation/objects/related/_query', {
    subject: { type: 'person', id: personId },
    relatedType: 'user',
    relationId: 'user',
    reverse: false,
    query: { ...query, includes: ['id', 'name', 'username'] },
  }, options)

export const queryPersonUserCandidates = (query: PersonQuery, options?: QueryOptions) =>
  queryPage<PersonUser>('/user/detail/_query', { ...query, includes: ['id', 'name', 'username', 'linked'] }, options)

export function searchPersonUserCandidates(keyword: string, pageIndex: number, pageSize: number) {
  return queryPersonUserCandidates({
    pageIndex, pageSize, sorts: [{ name: 'username', order: 'asc' }, { name: 'id', order: 'asc' }],
    terms: keyword ? [{ terms: [
      { column: 'name', termType: 'like', value: `%${keyword}%` },
      { type: 'or', column: 'username', termType: 'like', value: `%${keyword}%` },
    ] }] : [],
  })
}

export const queryPersonByUser = (userId: string, targetPositionId: string) =>
  queryPage<PersonRecord>('/relation/objects/related/_query', {
    subject: { type: 'user', id: userId }, relatedType: 'person', relationId: 'user', reverse: true,
    query: {
      pageIndex: 0, pageSize: 1, includes: ['id', 'name'],
      terms: [{ column: 'id$person-position$not', value: { positionId: targetPositionId }, type: 'and' }],
    },
  })

export type PersonUserWrite = 'success' | 'conflict' | 'failed'

export async function changePersonUsers(personId: string, userIds: string[], bind: boolean): Promise<PersonUserWrite> {
  const path = `/person/${encodeURIComponent(personId)}/users/${bind ? '_bind' : '_unbind'}`
  try {
    const response: AxiosResponseRewrite<void> | '' | undefined = await api.post<void>(path, { userIds }, requestOptions)
    // The association endpoints return Mono<Void>, so an empty HTTP success body is valid.
    if (!response || response.success) return 'success'
    return bind && Number(response.status) === 409 ? 'conflict' : 'failed'
  } catch (error) {
    if (bind && isPersonUserConflict(error)) return 'conflict'
    return 'failed'
  }
}
