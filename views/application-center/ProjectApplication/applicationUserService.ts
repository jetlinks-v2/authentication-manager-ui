import {
  bindBusinessApplicationRoleUsers,
  bindBusinessApplicationUsers,
  getCurrentUserBusinessApplications,
  getCurrentUserDetail,
  queryBusinessApplicationUserRoles,
  queryBusinessApplicationUsers,
  queryUserDetails,
  unbindBusinessApplicationRoleUsers,
  unbindBusinessApplicationUsers,
  unbindCurrentUserFromBusinessApplication,
  type BusinessApplicationEntity,
  type BusinessApplicationUserRoleEntity,
  type PagerResult,
  type RoleInfo,
  type UserDetailEntity,
} from '@authentication-manager-ui/api/application-center/businessApplication'
import { listOf, resultOf } from './applicationModel'
import type { ApplicationUser } from './types'

const USER_ROLE_PAGE_SIZE = 100

const assertResponseSuccess = (response: unknown, fallbackMessage: string) => {
  if (typeof response === 'object' && response !== null && 'success' in response && (response as { success?: boolean }).success === false) {
    throw new Error(fallbackMessage)
  }
}

/**
 * 分页读取当前应用下成员的真实角色绑定（仅包含 applicationId 匹配的角色）。
 */
export const loadBusinessApplicationUserRoles = async (
  applicationId: string,
  userId?: string,
): Promise<Map<string, string[]>> => {
  const rolesByUser = new Map<string, string[]>()
  const seen = new Set<string>()
  let loaded = 0

  for (let pageIndex = 0; ; pageIndex++) {
    const response = await queryBusinessApplicationUserRoles(applicationId, {
      pageIndex,
      pageSize: USER_ROLE_PAGE_SIZE,
      ...(userId ? { terms: [{ column: 'userId', termType: 'eq', value: userId }] } : {}),
      sorts: [{ name: 'relationTime', order: 'asc' }, { name: 'roleId', order: 'asc' }],
    })
    assertResponseSuccess(response, 'Application user roles unavailable')

    const page = resultOf<PagerResult<BusinessApplicationUserRoleEntity>>(response)
    const rows = Array.isArray(page?.data) ? page.data : []
    for (const row of rows) {
      if (!row?.userId || !row?.roleId) continue
      const key = `${row.userId}:${row.roleId}`
      if (seen.has(key)) continue
      seen.add(key)
      const list = rolesByUser.get(row.userId)
      if (list) list.push(row.roleId)
      else rolesByUser.set(row.userId, [row.roleId])
    }

    loaded += rows.length
    const total = typeof page?.total === 'number' ? page.total : loaded
    const effectivePageSize = typeof page?.pageSize === 'number' && page.pageSize > 0
      ? page.pageSize
      : USER_ROLE_PAGE_SIZE
    if (!rows.length || loaded >= total || rows.length < effectivePageSize) {
      return rolesByUser
    }
  }
}

const syncMemberApplicationRoles = (
  member: UserDetailEntity,
  freshAppRoleIds: readonly string[],
  applicationRoleIds?: ReadonlySet<string>,
): UserDetailEntity => {
  const existingRoles = member.roleList || []
  const roleById = new Map<string, RoleInfo>(existingRoles.map(role => [role.id, role] as const))
  const preservedRoles = applicationRoleIds
    ? existingRoles.filter(role => !applicationRoleIds.has(role.id))
    : existingRoles.filter(role => !freshAppRoleIds.includes(role.id))
  const seen = new Set(preservedRoles.map(role => role.id))
  const mergedRoles: RoleInfo[] = [...preservedRoles]

  for (const roleId of freshAppRoleIds) {
    if (!roleId || seen.has(roleId)) continue
    seen.add(roleId)
    mergedRoles.push(roleById.get(roleId) || { id: roleId })
  }
  return { ...member, roleList: mergedRoles }
}

/**
 * 合并维度成员与当前可进入应用：后者是当前用户的访问事实，不能因用户资产范围缺失而丢失。
 * 通过通用详情查询补齐成员资料，并用 user-roles/_query 同步当前应用角色以避免认证缓存延迟。
 */
export const loadBusinessApplicationUsers = async (
  applicationId: string,
  applicationRoleIds?: ReadonlySet<string>,
) => {
  const [memberResponse, currentApplicationResponse] = await Promise.all([
    queryBusinessApplicationUsers(applicationId),
    getCurrentUserBusinessApplications(),
  ])
  const members = listOf<UserDetailEntity>(memberResponse)
  const currentApplications = listOf<BusinessApplicationEntity>(currentApplicationResponse)
  const hasCurrentApplication = currentApplications.some(application => application.id === applicationId)
  const currentUser = hasCurrentApplication
    ? resultOf<UserDetailEntity>(await getCurrentUserDetail())
    : undefined
  const membersWithCurrentUser = currentUser?.id
    && currentUser.username !== 'admin'
    && !members.some(member => member.id === currentUser.id)
    ? [currentUser, ...members]
    : members
  const memberIds = membersWithCurrentUser.map(entity => entity.id).filter(Boolean)
  if (!memberIds.length) return members

  const [detailResponse, userRolesByUserId] = await Promise.all([
    queryUserDetails({
      pageIndex: 0,
      pageSize: memberIds.length,
      terms: [{ column: 'id', termType: 'in', value: memberIds }],
    }),
    loadBusinessApplicationUserRoles(applicationId).catch(() => undefined),
  ])
  const detailById = new Map(listOf<UserDetailEntity>(detailResponse)
    .map(entity => [entity.id, entity] as const))
  return membersWithCurrentUser.map(member => {
    const merged: UserDetailEntity = {
      ...member,
      ...detailById.get(member.id),
      ...(member.id === currentUser?.id ? currentUser : {}),
    }
    if (!userRolesByUserId) return merged
    const visibleInUserScope = detailById.has(member.id)
    // 当前用户若不在自身 user 资产范围内，user-roles/_query 会将其过滤，此时保留个人详情返回的角色。
    if (!visibleInUserScope && !userRolesByUserId.has(member.id)) return merged
    return syncMemberApplicationRoles(merged, userRolesByUserId.get(member.id) || [], applicationRoleIds)
  })
}

export const loadProjectUserDetail = async (userId: string) => {
  const detailResponse = await queryUserDetails({
    pageIndex: 0,
    pageSize: 1,
    terms: [{ column: 'id', termType: 'eq', value: userId }],
  })
  return listOf<UserDetailEntity>(detailResponse).find(entity => entity.id === userId)
}

export const loadBusinessApplicationUser = async (applicationId: string, userId: string) => {
  const [memberResponse, currentApplicationResponse] = await Promise.all([
    queryBusinessApplicationUsers(applicationId, {
      pageIndex: 0,
      pageSize: 1,
      terms: [{ column: 'id', termType: 'eq', value: userId }],
    }),
    getCurrentUserBusinessApplications(),
  ])
  const member = listOf<UserDetailEntity>(memberResponse).find(entity => entity.id === userId)
  const hasCurrentApplication = listOf<BusinessApplicationEntity>(currentApplicationResponse)
    .some(application => application.id === applicationId)
  const currentUser = hasCurrentApplication
    ? resultOf<UserDetailEntity>(await getCurrentUserDetail())
    : undefined
  const isCurrentUserMember = currentUser?.id === userId && currentUser.username !== 'admin'
  if (!member && !isCurrentUserMember) return undefined

  // The membership endpoint is the binding truth; generic detail keeps role/org/position updates lossless.
  const detail = await loadProjectUserDetail(userId)
  return {
    ...member,
    ...(detail || {}),
    ...(isCurrentUserMember ? currentUser : {}),
  }
}

export interface ProjectApplicationUserQuery {
  pageIndex?: number
  pageSize?: number
  terms?: Array<Record<string, unknown>>
  sorts?: Array<Record<string, unknown>>
}

/**
 * 加载可绑定用户；当前用户资料由身份接口补充，避免“自己创建的”用户范围遗漏本人。
 */
export const loadProjectApplicationUserCandidates = async (
  excludedUserIds: string[],
  query: ProjectApplicationUserQuery,
) => {
  const pageIndex = Number(query.pageIndex ?? 0)
  const pageSize = Number(query.pageSize ?? 10)
  const appendCurrentUser = pageIndex === 0 && !(query.terms?.length)
  const response = await queryUserDetails({
    ...query,
    pageIndex,
    pageSize,
    sorts: query.sorts || [{ name: 'createTime', order: 'desc' }],
    terms: [
      ...(query.terms || []),
      // Filter bound members before pagination so the picker never offers an existing application member.
      ...(excludedUserIds.length
        ? [{ column: 'id', termType: 'nin', value: [...excludedUserIds] }]
        : []),
    ],
  })
  const result = resultOf<PagerResult<UserDetailEntity>>(response)
  const users = result?.data || []
  const currentUser = appendCurrentUser
    ? resultOf<UserDetailEntity>(await getCurrentUserDetail())
    : undefined
  const shouldAppendCurrentUser = !!currentUser?.id
    && currentUser.username !== 'admin'
    && !excludedUserIds.includes(currentUser.id)
    && !users.some(user => user.id === currentUser.id)
  const candidates = shouldAppendCurrentUser ? [currentUser!, ...users] : users
  return {
    success: true,
    result: {
      data: candidates.map(user => ({
        ...user,
        name: user.name || user.username || user.id,
        username: user.username || user.id,
      })),
      total: Number(result?.total ?? 0) + (shouldAppendCurrentUser ? 1 : 0),
      pageIndex: Number(result?.pageIndex ?? pageIndex),
      pageSize: Number(result?.pageSize ?? pageSize),
    },
  }
}

export const bindProjectUsersToBusinessApplication = async (
  applicationId: string,
  userIds: string[],
) => {
  await bindBusinessApplicationUsers(applicationId, userIds)
}

export const unbindProjectUsersFromBusinessApplication = async (
  applicationId: string,
  userIds: string[],
) => {
  const currentUser = resultOf<UserDetailEntity>(await getCurrentUserDetail())
  // 普通用户只能解除本人关系，避免通用接口继续校验其无权访问的 user 资产。
  if (userIds.length === 1 && userIds[0] === currentUser?.id) {
    await unbindCurrentUserFromBusinessApplication(applicationId)
    return
  }
  await unbindBusinessApplicationUsers(applicationId, userIds)
}

export interface UpdateBoundBusinessApplicationUserOptions {
  applicationId: string
  userId: string
  current: ApplicationUser
  patch: Partial<ApplicationUser>
  raw?: UserDetailEntity
  applicationRoleIds: ReadonlySet<string>
  currentUserId?: string
  onMutated?: () => void
}

/**
 * 增量维护成员在当前应用下的唯一应用角色，不调用全量用户更新接口，
 * 避免覆盖用户原有的平台/项目角色、其他应用角色、组织或岗位信息。
 */
export const updateBoundBusinessApplicationUser = async ({
  applicationId,
  userId,
  current,
  patch,
  raw,
  applicationRoleIds,
  currentUserId,
  onMutated,
}: UpdateBoundBusinessApplicationUserOptions): Promise<boolean> => {
  if (patch.roleId === undefined) return false

  // admin 及当前登录用户本人角色不可修改；在请求边界拦截，覆盖列表及自动绑定入口。
  if (
    current.username === 'admin'
    || raw?.username === 'admin'
    || (Boolean(currentUserId) && userId === currentUserId)
  ) return false

  const nextRoleId = typeof patch.roleId === 'string' ? patch.roleId.trim() : ''
  if (nextRoleId && !applicationRoleIds.has(nextRoleId)) {
    throw new Error('Selected role does not belong to current application')
  }

  const userRolesByUserId = await loadBusinessApplicationUserRoles(applicationId, userId)
  const existingAppRoleIds = userRolesByUserId.get(userId) || []
  const needBind = Boolean(nextRoleId) && !existingAppRoleIds.includes(nextRoleId)
  const rolesToUnbind = existingAppRoleIds.filter(roleId => roleId !== nextRoleId)

  if (!needBind && !rolesToUnbind.length) return false

  // 先增量绑定新角色再解绑旧角色，防止绑定失败时丢失成员当前应用权限。
  if (needBind) {
    const bindResponse = await bindBusinessApplicationRoleUsers(nextRoleId, [userId])
    assertResponseSuccess(bindResponse, 'Failed to bind application role')
    onMutated?.()
  }

  for (const oldRoleId of rolesToUnbind) {
    const unbindResponse = await unbindBusinessApplicationRoleUsers(oldRoleId, [userId])
    assertResponseSuccess(unbindResponse, 'Failed to unbind previous application role')
    onMutated?.()
  }

  return true
}
