import { request } from '@jetlinks-web/core'
import type { AxiosResponseRewrite } from '@jetlinks-web/types'
import type { ThirdPartyPoint } from '@jetlinks-web-core/utils/thirdPartyLinkPoints'

type RequestConfig = Record<string, unknown>

interface TypedRequest {
  get<T>(url: string, data?: unknown, config?: RequestConfig): Promise<AxiosResponseRewrite<T>>
  post<T>(url: string, data?: unknown, config?: RequestConfig): Promise<AxiosResponseRewrite<T>>
  put<T>(url: string, data?: unknown, config?: RequestConfig): Promise<AxiosResponseRewrite<T>>
  remove<T>(url: string, data?: unknown, config?: RequestConfig): Promise<AxiosResponseRewrite<T>>
}

const apiRequest = request as TypedRequest

export interface EnumValue {
  value: string
  text?: string
}

export interface ApiServerConfig {
  secureKey?: string
  signature?: 'MD5' | 'SHA256'
  ipWhiteList?: string
  options?: Record<string, unknown>
}

export interface UserAuthorization {
  enabled: boolean
  redirectUri?: string
}

export interface ThirdPartyLink extends ThirdPartyPoint {
  url: string
}

export interface ThirdPartyLinkApplication {
  id: string
  name: string
  configurations: { thirdPartyLinks: ThirdPartyLink[] }
}

export interface ApiApplication {
  id: string
  name: string
  description?: string
  provider?: string
  integrationModes?: Array<string | EnumValue>
  apiServer?: ApiServerConfig
  configurations?: Record<string, unknown> & { userAuthorization?: UserAuthorization; thirdPartyLinks?: ThirdPartyLink[] }
  state?: string | EnumValue
  createTime?: number
  creatorId?: string
}

export interface ApiGroupOperation {
  id: string
  name?: string
  description?: string
  apiSpecIds?: string[]
  apiDetail?: ApiSpec[]
}

export interface ApiGroup {
  id: string
  name: string
  description?: string
  status?: string | EnumValue
  accessSupport?: string | EnumValue
  assetTypes: string[]
  operations?: ApiGroupOperation[]
}

export interface ApiSpec {
  id: string
  permissionId?: string
  actions?: string[]
  method?: string
  path?: string
  summary?: string
  description?: string
  appId?: string
  operationId?: string
  assetType?: string
}

export interface ApiGrantPermission {
  id: string
  actions: string[]
}

export interface ApiGroupGrant {
  id?: string
  targetType?: string
  targetId?: string
  groupId: string
  operationIds?: string[]
  assetAccesses?: Record<string, unknown>
  merge?: boolean
  priority?: number
}

export interface BusinessApplication {
  id: string
  name: string
  description?: string
  state?: string | EnumValue
}

export interface Pager<T> {
  data: T[]
  total?: number
  pageIndex?: number
  pageSize?: number
}

export interface AccessLog {
  id?: string
  ip?: string
  url?: string
  httpMethod?: string
  action?: string
  target?: string
  method?: string
  requestTime?: number
  responseTime?: number
  responseStatus?: number
  httpHeaders?: string | Record<string, unknown>
  parameters?: string | Record<string, unknown>
  exception?: string
  context?: Record<string, unknown>
}

export interface QueryPayload {
  includes?: string[]
  paging?: boolean
  pageIndex?: number
  pageSize?: number
  terms?: Array<Record<string, unknown>>
  sorts?: Array<Record<string, unknown>>
}

export const queryApiApplications = (data: QueryPayload) =>
  apiRequest.post<Pager<ApiApplication>>('/application/_query', data)

export const getApiApplication = (id: string) =>
  apiRequest.get<ApiApplication>(`/application/${encodeURIComponent(id)}`)

export const getThirdPartyLinkApplications = ({ code, key }: ThirdPartyPoint) =>
  apiRequest.get<ThirdPartyLinkApplication[]>('/application/sso/third-party-links', { code, key }, {
    projectContext: false, applicationScope: false, tenantDomain: false, orgScope: false, hiddenError: true,
  })

export const saveApiApplication = (data: {
  application: ApiApplication
  grants?: ApiGroupGrant[]
  businessApplicationIds?: string[]
}) => apiRequest.post<void>('/application/_save', [data])

export const updateApiApplication = (id: string, data: Partial<ApiApplication>) =>
  apiRequest.put<void>(`/application/${encodeURIComponent(id)}`, data)

export const deleteApiApplication = (id: string) =>
  apiRequest.remove<void>(`/application/${encodeURIComponent(id)}`)

export const queryBusinessApplications = (data: QueryPayload = { paging: false }) =>
  apiRequest.post<BusinessApplication[]>('/business-application/_query/no-paging?paging=false', data)

export const queryApiGroups = (data: QueryPayload = { paging: false }) =>
  apiRequest.post<ApiGroup[]>('/open/api/group/detail/_query/no-paging?specification=true', data)

// 接口分组授权对象类型：API 应用与业务应用模板。
export const API_CLIENT_TARGET = 'api-client'
export const TEMPLATE_GRANT_TARGET = 'business_application_template'

export const queryApiGrants = (targetId: string, targetType: string = API_CLIENT_TARGET) =>
  apiRequest.post<ApiGroupGrant[]>(`/open/api/group/${encodeURIComponent(targetType)}/${encodeURIComponent(targetId)}/grant/_query`)

export const queryApiGrantPermissionContext = () =>
  apiRequest.get<{ permissions: ApiGrantPermission[] }>('/authorize/context', undefined, { hiddenError: true })

export const saveApiGrants = (targetId: string, grants: ApiGroupGrant[], targetType: string = API_CLIENT_TARGET, config?: RequestConfig) =>
  apiRequest.put<void>(`/open/api/group/${encodeURIComponent(targetType)}/${encodeURIComponent(targetId)}/_grant`, grants, config)

export const queryAccessLogs = (data: QueryPayload) =>
  apiRequest.post<Pager<AccessLog>>('/logger/access/_query', data)
