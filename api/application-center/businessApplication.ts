import { request } from '@jetlinks-web/core'
import type { AxiosResponseRewrite } from '@jetlinks-web/types'
import type { AssetAccessPolicy, MenuPermissionNode } from '@jetlinks-web-core/hooks'
import type { BasicLayoutVariant } from '@jetlinks-web-core/layout/runtime/layoutVariant'

type RequestConfig = Record<string, unknown>

interface TypedRequest {
  get<T>(url: string, data?: unknown, config?: RequestConfig): Promise<AxiosResponseRewrite<T>>
  post<T>(url: string, data?: unknown, config?: RequestConfig): Promise<AxiosResponseRewrite<T>>
  put<T>(url: string, data?: unknown, config?: RequestConfig): Promise<AxiosResponseRewrite<T>>
  patch<T>(url: string, data?: unknown, config?: RequestConfig): Promise<AxiosResponseRewrite<T>>
  remove<T>(url: string, data?: unknown, config?: RequestConfig): Promise<AxiosResponseRewrite<T>>
}

// The installed shared package exposes request as untyped; keep the cast isolated at this API boundary.
const apiRequest = request as TypedRequest

export interface EnumValue {
  value: string
  text?: string
}

export interface BusinessApplicationConfiguration {
  defaultLanguage?: string
  customDomain?: string
  timezone?: string
  layoutVariant?: BasicLayoutVariant
  layout?: string
  redirectUri?: string
  [key: string]: unknown
}

export interface BusinessApplicationEntity {
  id: string
  templateId: string
  name: string
  icon?: string
  description?: string
  configuration?: BusinessApplicationConfiguration
  state?: string | EnumValue
  createTime?: number
  modifyTime?: number
}

export interface BusinessApplicationTemplateEntity {
  id: string
  name: string
  code: string
  provider?: string
  icon?: string
  coverImage?: string | null
  description?: string
  i18nName?: string
  i18nDescription?: string
  templateUrl?: string
  layoutVariant?: BasicLayoutVariant
  configuration?: BusinessApplicationConfiguration
  state?: string | EnumValue
  sortIndex?: number
}

export interface BusinessApplicationRoleEntity {
  id: string
  name: string
  description?: string
  state?: string | EnumValue
  groupId?: string
  applicationId?: string
  [key: string]: unknown
}

export interface AuthorizationDimension {
  id?: string
  type?: string | { id?: string }
  options?: Record<string, unknown>
}

export interface CurrentUserAuthorization {
  dimensions?: AuthorizationDimension[]
}

export interface RoleInfo {
  id: string
  name?: string
}

export interface RelationInfo {
  id: string
  name?: string
}

export interface UserDetailEntity {
  id: string
  name: string
  username: string
  password?: string
  telephone?: string
  email?: string
  status?: number | string | EnumValue
  roleList?: RoleInfo[]
  orgList?: RelationInfo[]
  positions?: RelationInfo[]
  [key: string]: unknown
}

export interface SaveBusinessApplicationUserRequest {
  user: Partial<UserDetailEntity>
  roleIdList: string[]
  orgIdList?: string[]
  positions?: string[]
  businessApplicationIdList?: string[]
}

export interface DeviceEntity {
  id: string
  name: string
  productId?: string
  productName?: string
  classifiedId?: string
  classifiedName?: string
  groupId?: string
  groupName?: string
  parentId?: string
  parentName?: string
  accessId?: string
  accessName?: string
  accessProvider?: string
  state?: string | EnumValue
}

export interface MediaChannelEntity {
  id?: string
  deviceId?: string
  deviceName?: string
  channelId?: string
  name?: string
  manufacturer?: string
  model?: string
  address?: string
  civilCode?: string
  provider?: string
  status?: string | EnumValue
  state?: string | EnumValue
  features?: Array<string | EnumValue>
  ptzType?: string | number | EnumValue
  channelType?: string | EnumValue
  photoUrl?: string
  others?: Record<string, unknown>
}

export interface MediaDeviceEntity {
  id: string
  name?: string
  provider?: string
  channelNumber?: number | string
  state?: string | EnumValue
}

export interface QueryPayload {
  paging?: boolean
  pageIndex?: number
  pageSize?: number
  terms?: Array<Record<string, unknown>>
  sorts?: Array<Record<string, unknown>>
  context?: Record<string, unknown>
}

export interface PagerResult<T> {
  data: T[]
  total?: number
  pageIndex?: number
  pageSize?: number
}

export const queryBusinessApplications = (data: QueryPayload) =>
  apiRequest.post<BusinessApplicationEntity[]>('/business-application/_query/no-paging?paging=false', data)

/** 概览只取有限条目，避免为单张卡片加载完整应用列表。 */
export const queryOverviewBusinessApplications = (data: QueryPayload) =>
  apiRequest.post<PagerResult<BusinessApplicationEntity>>('/business-application/_query', data)

/** 获取当前用户可进入的业务应用，用于补充维度成员查询不可见的本人应用关系。 */
export const getCurrentUserBusinessApplications = () =>
  apiRequest.get<BusinessApplicationEntity[]>('/business-application/me')

/** 获取当前用户认证维度，用于识别不受角色资产范围影响的已分配应用角色。 */
export const getCurrentUserAuthorization = () =>
  apiRequest.get<CurrentUserAuthorization>('/authorize/me')

export const getBusinessApplication = (id: string) =>
  apiRequest.get<BusinessApplicationEntity>(`/business-application/${id}`)

/** 可靠受理当前接入信息的重新投递，不轮换凭据。 */
export const syncBusinessApplicationCredential = (id: string) =>
  apiRequest.post<void>(`/business-application/${encodeURIComponent(id)}/credential/_sync`)

/** 使用当前登录身份授权目标应用，不继承来源页面的租户和应用范围；准入由后端校验目标应用成员关系。 */
export const getBusinessApplicationRedirect = (id: string) =>
  apiRequest.get<{ location: string }>(
    `/business-application/${encodeURIComponent(id)}/_redirect`,
    undefined,
    { applicationScope: false, tenantDomain: false },
  )

export const createBusinessApplication = (data: Partial<BusinessApplicationEntity>) =>
  apiRequest.post<unknown>('/business-application', data)

export const updateBusinessApplication = (id: string, data: Partial<BusinessApplicationEntity>) =>
  apiRequest.put<unknown>(`/business-application/${id}`, data)

export const deleteBusinessApplication = (id: string) =>
  apiRequest.remove<void>(`/business-application/${id}`)

export const queryBusinessApplicationTemplates = (data: QueryPayload = { paging: false }) =>
  apiRequest.post<BusinessApplicationTemplateEntity[]>(
    '/business-application-template/_query/no-paging?paging=false',
    data,
  )

/** 应用模板菜单与实例专属菜单构成授权候选，资产策略仍沿用模板。 */
export const getBusinessApplicationMenus = (id: string) =>
  apiRequest.get<{ menus: MenuPermissionNode[]; assetAccesses: AssetAccessPolicy[] }>(
    `/business-application/${encodeURIComponent(id)}/menus`, undefined, { applicationScope: false })

/**
 * 查询应用角色的现有菜单与数据权限授权。
 *
 * 该入口以目标应用的有效菜单为范围，不依赖当前管理员的运行时菜单集合。
 */
export const getBusinessApplicationRoleMenuGrantDetail = (applicationId: string, roleId: string) =>
  apiRequest.get<{ menus: MenuPermissionNode[]; assetAccesses: AssetAccessPolicy[] }>(
    `/business-application/${encodeURIComponent(applicationId)}/roles/${encodeURIComponent(roleId)}/menus/_grant/detail`,
    undefined,
    { applicationScope: false },
  )

export interface ApplicationRoleMenuBinding {
  menuId: string
  buttons: Array<{ id: string; granted: boolean }>
  merge?: boolean
  priority?: number
}

/** 分页读取实际绑定，而不是受模板裁剪的角色详情。旧绑定可能不在当前菜单候选内。 */
export const queryApplicationRoleMenuBindings = (applicationId: string, roleId: string, pageIndex: number) =>
  apiRequest.post<PagerResult<ApplicationRoleMenuBinding>>(
    `/business-application/${encodeURIComponent(applicationId)}/roles/${encodeURIComponent(roleId)}/menus/_query`,
    { pageIndex, pageSize: 100, sorts: [{ name: 'menuId', order: 'asc' }] }, { applicationScope: false },
  )

/**
 * 在目标应用范围内保存角色菜单与数据权限授权。
 *
 * 后端会验证角色归属、应用有效菜单和模板资产策略。
 */
export const saveBusinessApplicationRoleMenuGrant = (applicationId: string, roleId: string, data: unknown) =>
  apiRequest.put<void>(
    `/business-application/${encodeURIComponent(applicationId)}/roles/${encodeURIComponent(roleId)}/menus/_grant`,
    data,
    { applicationScope: false },
  )

/** 模板菜单与独立资产策略一并返回，供角色加载及保存前刷新授权上限。 */
export const getBusinessApplicationTemplateMenus = (id: string) =>
  apiRequest.get<{ menus: MenuPermissionNode[]; assetAccesses: AssetAccessPolicy[] }>(
    `/business-application-template/${encodeURIComponent(id)}/menus`)

export const queryBusinessApplicationRoles = (
  applicationId: string,
  data: QueryPayload = { pageIndex: 0, pageSize: 500 },
) => apiRequest.post<PagerResult<BusinessApplicationRoleEntity>>('/role/_query/', {
  ...data,
  terms: [
    { column: 'applicationId', termType: 'eq', value: applicationId },
    ...(data.terms || []),
  ],
})

export const createBusinessApplicationRole = (
  applicationId: string,
  data: Partial<BusinessApplicationRoleEntity>,
) => apiRequest.post<BusinessApplicationRoleEntity>('/role', {
  ...data,
  applicationId,
  state: data.state || 'enabled',
})

export const updateBusinessApplicationRole = (data: Partial<BusinessApplicationRoleEntity>) =>
  apiRequest.patch<BusinessApplicationRoleEntity>('/role', data)

export interface BusinessApplicationUserRoleEntity {
  userId: string
  roleId: string
  relationTime?: number
}

export const deleteBusinessApplicationRole = (roleId: string) =>
  apiRequest.remove<void>(`/role/${roleId}`)

/** 增量绑定用户至指定角色，不覆盖用户既有的平台/项目或其他应用角色。 */
export const bindBusinessApplicationRoleUsers = (roleId: string, userIds: string[]) =>
  apiRequest.post<void>(`/role/${encodeURIComponent(roleId)}/users/_bind`, userIds)

/** 增量解绑指定角色下的用户，不影响用户其他角色关系。 */
export const unbindBusinessApplicationRoleUsers = (roleId: string, userIds: string[]) =>
  apiRequest.post<void>(`/role/${encodeURIComponent(roleId)}/users/_unbind`, userIds)

/** 分页查询应用成员在当前应用下的真实角色关系投影。 */
export const queryBusinessApplicationUserRoles = (
  applicationId: string,
  data: QueryPayload = { pageIndex: 0, pageSize: 100 },
) => apiRequest.post<PagerResult<BusinessApplicationUserRoleEntity>>(
  `/business-application/${encodeURIComponent(applicationId)}/user-roles/_query`,
  data,
)

export const queryBusinessApplicationUsers = (
  applicationId: string,
  data: QueryPayload = { pageIndex: 0, pageSize: 500 },
) => apiRequest.post<PagerResult<UserDetailEntity>>(
  `/user/detail/business_application/${applicationId}/_query`,
  data,
)

export const bindBusinessApplicationUsers = (applicationId: string, userIds: string[]) =>
  apiRequest.post<void>(`/business-application/${applicationId}/users/_bind`, userIds)

/** 将当前登录用户绑定到应用；服务端从认证上下文确定绑定对象。 */
export const bindCurrentUserToBusinessApplication = (applicationId: string) =>
  apiRequest.post<void>(`/business-application/${applicationId}/users/me/_bind`)

/** 解绑当前登录用户；服务端从认证上下文确定解绑对象。 */
export const unbindCurrentUserFromBusinessApplication = (applicationId: string) =>
  apiRequest.post<number>(`/business-application/${applicationId}/users/me/_unbind`)

export const unbindBusinessApplicationUsers = (applicationId: string, userIds: string[]) =>
  apiRequest.post<number>(`/business-application/${applicationId}/users/_unbind`, userIds)

export const queryUserDetails = (data: QueryPayload) =>
  apiRequest.post<PagerResult<UserDetailEntity>>('/user/detail/_query', data)

/** 获取当前登录用户详情，不受通用用户资产范围影响。 */
export const getCurrentUserDetail = () => apiRequest.get<UserDetailEntity>('/user/detail')

export const createBusinessApplicationUser = (data: SaveBusinessApplicationUserRequest) =>
  apiRequest.post<string>('/user/detail/_create', data)

export const updateBusinessApplicationUser = (
  userId: string,
  data: SaveBusinessApplicationUserRequest,
) => apiRequest.put<string>(`/user/detail/${userId}/_update`, data)

export const queryDevices = (data: QueryPayload) =>
  apiRequest.post<DeviceEntity[]>('/device/instance/_query/no-paging?paging=false', data)

export const queryDeviceDetails = (data: QueryPayload) =>
  apiRequest.post<PagerResult<DeviceEntity>>('/device/instance/detail/_query', data)

export const queryMediaChannels = (data: QueryPayload) =>
  apiRequest.post<MediaChannelEntity[]>('/media/channel/_query/no-paging?paging=false', data)

export const queryMediaDevices = (data: QueryPayload) =>
  apiRequest.post<PagerResult<MediaDeviceEntity>>('/media/device/_query', data)

export const queryMediaDeviceChannels = (gatewayId: string, data: QueryPayload) =>
  apiRequest.post<PagerResult<MediaChannelEntity>>(
    `/media/device/${encodeURIComponent(gatewayId)}/channel/_query`,
    data,
  )

/** Bind a selected device batch to one business application with the full device permission set. */
export const bindBusinessApplicationDevices = (applicationId: string, ids: string[]) =>
  apiRequest.post<void>('/assets/bind/device', {
    targetType: 'business_application',
    targetId: applicationId,
    assetType: 'device',
    assetIdList: ids,
    permission: ['read', 'save', 'delete', 'share'],
  })

export const unbindBusinessApplicationDevice = (applicationId: string, id: string) =>
  apiRequest.post<void>('/assets/unbind/device', [{
    targetType: 'business_application',
    targetId: applicationId,
    assetType: 'device',
    assetIdList: [id],
  }])
