import { request } from '@jetlinks-web/core'

export interface Page<T> {
  total: number
  data: T[]
}

interface QueryTerm {
  column?: string
  termType?: string
  value?: unknown
  type?: string
  terms?: QueryTerm[]
}

interface Query {
  pageIndex?: number
  pageSize?: number
  terms?: QueryTerm[]
  sorts?: { name: string; order: string }[]
}

export interface PersonnelRecord {
  id: string
  name: string
  userId: string
  userName: string
  userAccount?: string
  positionId?: string
  positionName?: string
  positionEnabled?: boolean
  createTime: number
  writable: boolean
  telephone?: string
  email?: string
  certificateTypes?: string[]
  userReadable?: boolean
  passwordResettable?: boolean
}

export interface PersonnelUser {
  id: string
  name: string
  username?: string
}

export interface PersonnelInput {
  name: string
  userId: string
  positionId?: string | null
}

export interface PersonnelPosition {
  id: string
  name: string
  code: string
  description?: string
  enabled: boolean
  version: number
  writable: boolean
  deletable: boolean
}

export interface PositionInput {
  name: string
  code: string
  description: string
  enabled: boolean
  expectedVersion: number
}

export interface QualificationCertificate {
  type: string
  number: string
  expiresOn: string
  enabled: boolean
}

export interface Qualifications {
  qualifications: { enabled: boolean; skills: string[]; certificates: QualificationCertificate[] }
  version: number
}

const root = '/personnel'
const positionRoot = root + '/business-positions'
const key = encodeURIComponent
const qualificationPath = (id: string) => `${root}/${key(id)}/qualifications`
const textBody = { headers: { 'Content-Type': 'text/plain' } }

async function result<T>(pending: Promise<{ result?: T; status?: number; success?: boolean; message?: string }>): Promise<T> {
  const response = await pending
  if (response.success === false || (response.status && response.status >= 400) || response.result === undefined) {
    throw new Error(response.message || 'Request failed')
  }
  return response.result
}

/** 宿主请求客户端为档案和账号操作携带当前登录身份及应用 Scope。 */
export const personnelApi = {
  list: (query: Query) => result<Page<PersonnelRecord>>(request.post(root + '/_query', query)),
  create: (input: PersonnelInput) => result<PersonnelRecord>(request.post(root, input)),
  update: (id: string, input: PersonnelInput) => result<PersonnelRecord>(request.put(`${root}/${key(id)}`, input)),
  rename: (id: string, name: string) => result<PersonnelRecord>(request.put(`${root}/${key(id)}/name`, { name })),
  users: (query: Query) => result<Page<PersonnelUser>>(request.post(root + '/users/_query', query)),
  qualification: (id: string) => result<Qualifications>(request.get(qualificationPath(id))),
  saveQualification: (id: string, input: Qualifications) => result<Qualifications>(request.put(qualificationPath(id), input)),
  validatePassword: (password: string) => request.post('/user/password/_validate', password, textBody),
  resetPassword: (id: string, password: string) => request.post(`/user/${key(id)}/password/_reset`, password, textBody),
}

export const positionApi = {
  list: (query: Query) => result<Page<PersonnelPosition>>(request.post(positionRoot + '/_query', query)),
  candidates: (query: Query, enabledOnly = true) => result<Page<PersonnelPosition>>(
    request.post(`${root}/positions/_query?enabledOnly=${enabledOnly}`, query)),
  save: (id: string, input: PositionInput) => result<PersonnelPosition>(
    id ? request.put(`${positionRoot}/${key(id)}`, input) : request.post(positionRoot, input)),
  remove: (row: Pick<PersonnelPosition, 'id' | 'version'>) => result<boolean>(
    request.remove(`${positionRoot}/${key(row.id)}?expectedVersion=${row.version}`)),
}

export function positionInput(row?: PersonnelPosition): PositionInput {
  return {
    name: row?.name || '',
    code: row?.code || '',
    description: row?.description || '',
    enabled: row?.enabled ?? true,
    expectedVersion: row?.version || 0,
  }
}

/** 岗位侧栏需要完整目录，分页中断时保留上一份结果以供重试。 */
export async function collectPages<T>(fetchPage: (pageIndex: number) => Promise<Page<T>>): Promise<T[]> {
  const rows: T[] = []
  for (let page = 0; ; page++) {
    const result = await fetchPage(page)
    rows.push(...result.data)
    if (rows.length >= result.total) return rows
    if (!result.data.length) throw new Error('Incomplete page result')
  }
}
