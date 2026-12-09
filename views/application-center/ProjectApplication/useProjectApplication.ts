import { reactive } from 'vue'
import { useUserStore } from '@jetlinks-web-core/store/user'
import {
  createBusinessApplication,
  deleteBusinessApplication,
  getBusinessApplication,
  queryBusinessApplications,
  queryBusinessApplicationTemplates,
  updateBusinessApplication,
  type BusinessApplicationEntity,
  type BusinessApplicationRoleEntity,
  type BusinessApplicationTemplateEntity,
  type UserDetailEntity,
} from '@authentication-manager-ui/api/application-center/businessApplication'
import {
  buildApplicationTerms,
  hasApplicationProviderFilter,
  listOf,
  normalizeApplication,
  normalizeRole,
  normalizeTemplate,
  normalizeUser,
  resultOf,
} from './applicationModel'
import {
  buildApplicationConfiguration,
  buildInitialApplicationConfiguration,
} from './applicationConfiguration'
import {
  bindProjectUsersToBusinessApplication,
  loadBusinessApplicationUsers,
  unbindProjectUsersFromBusinessApplication,
  updateBoundBusinessApplicationUser,
} from './applicationUserService'
import {
  deleteBusinessApplicationRoleEntity,
  loadBusinessApplicationRoles,
  saveBusinessApplicationRole,
} from './applicationRoleService'
import type {
  ApplicationDetailState,
  ApplicationFilters,
  ApplicationRoleDraft,
  ApplicationTemplate,
  ApplicationUser,
  ProjectApplication,
  ProjectApplicationDraft,
} from './types'

const applications = reactive<ProjectApplication[]>([])
const templates = reactive<ApplicationTemplate[]>([])
const details = reactive<Record<string, ApplicationDetailState>>({})
const applicationEntities = new Map<string, BusinessApplicationEntity>()
const roleEntities = new Map<string, BusinessApplicationRoleEntity>()
const userEntities = new Map<string, UserDetailEntity>()
const updatingUserKeys = reactive(new Set<string>())
let applicationQuerySequence = 0
let templateQuery: Promise<ApplicationTemplate[]> | undefined

const replace = <T>(target: T[], values: T[]) => target.splice(0, target.length, ...values)

const ensureDetail = (applicationId: string) => {
  if (!details[applicationId]) details[applicationId] = { users: [], roles: [] }
  return details[applicationId]
}

const rememberApplications = (entities: BusinessApplicationEntity[]) => {
  entities.forEach(entity => applicationEntities.set(entity.id, entity))
  return entities.map(entity => normalizeApplication(entity, templates.find(item => item.id === entity.templateId)))
}

const upsertApplication = (entity: BusinessApplicationEntity) => {
  applicationEntities.set(entity.id, entity)
  const application = normalizeApplication(entity, templates.find(item => item.id === entity.templateId))
  const index = applications.findIndex(item => item.id === application.id)
  if (index < 0) applications.unshift(application)
  else applications.splice(index, 1, application)
  return application
}

export const useProjectApplication = () => {
  /** 加载当前用户有权管理的应用，无需项目上下文。 */
  const loadApplications = async (filters: ApplicationFilters) => {
    // Only the latest filter request may replace the shared ledger state.
    const sequence = ++applicationQuerySequence
    if (hasApplicationProviderFilter(filters.terms)) {
      await loadTemplates()
      if (sequence !== applicationQuerySequence) return applications
    }
    const response = await queryBusinessApplications({
      paging: false,
      terms: buildApplicationTerms(filters, templates),
      sorts: [{ name: 'createTime', order: 'desc' }],
    })
    const nextApplications = rememberApplications(listOf<BusinessApplicationEntity>(response))
    if (sequence === applicationQuerySequence) replace(applications, nextApplications)
    return applications
  }

  /** 初次加载与类型筛选共用在途模板请求；失败释放后允许重试。 */
  const loadTemplates = (): Promise<ApplicationTemplate[]> => {
    if (templateQuery) return templateQuery
    const refreshTemplates = async () => {
      const response = await queryBusinessApplicationTemplates({
        paging: false,
        sorts: [{ name: 'sortIndex', order: 'asc' }],
      })
      const values = listOf<BusinessApplicationTemplateEntity>(response)
        .map(normalizeTemplate)
        .sort((left, right) => left.sortIndex - right.sortIndex)
      replace(templates, values)
      // 模板与应用并行加载时，模板完成后补齐现有列表的实现类型。
      replace(applications, applications.map(application => {
        const entity = applicationEntities.get(application.id)
        return entity ? normalizeApplication(entity, values.find(item => item.id === entity.templateId)) : application
      }))
      return templates
    }
    templateQuery = refreshTemplates().finally(() => { templateQuery = undefined })
    return templateQuery
  }

  const loadApplication = async (id: string) => {
    const entity = resultOf<BusinessApplicationEntity>(await getBusinessApplication(id))
    return entity?.id ? upsertApplication(entity) : undefined
  }

  /** 根据模板创建应用，并兼容后端仅返回 ID 或需重新查询的响应。 */
  const createApplication = async (draft: ProjectApplicationDraft) => {
    const template = templates.find(item => item.id === draft.templateId)
    const response = await createBusinessApplication({
      templateId: draft.templateId,
      name: draft.name,
      icon: draft.icon,
      description: draft.description,
      // 创建时形成模板配置快照，模板后续变更不反向影响已有应用。
      configuration: template?.provider === 'third-party'
        ? {}
        : buildInitialApplicationConfiguration(template),
      state: 'enabled',
    })
    const result = resultOf<unknown>(response)
    if (typeof result === 'string') {
      const created = await loadApplication(result)
      if (created) return created
    }
    if (typeof result === 'object' && result !== null && 'id' in result) {
      const created = await loadApplication(String(result.id))
      if (created) return created
    }

    await loadApplications({ terms: [] })
    const created = applications.find(item => item.name === draft.name && item.templateId === draft.templateId)
    if (!created) throw new Error('Created business application could not be loaded')
    return created
  }

  const updateApplication = async (id: string, patch: Partial<ProjectApplication>) => {
    const current = applications.find(item => item.id === id) || await loadApplication(id)
    if (!current) return undefined
    // 保存前读取最新事实；业务应用仍基于完整配置更新自身负责的运行时字段。
    const raw = resultOf<BusinessApplicationEntity>(await getBusinessApplication(id))
    const latest = normalizeApplication(raw, templates.find(item => item.id === raw.templateId))
    const next = { ...latest, ...patch }

    // templateId is immutable and must never re-enter update payloads.
    await updateBusinessApplication(id, {
      id,
      name: next.name,
      icon: next.icon,
      description: next.description,
      state: next.status,
      // 第三方跳转和通知由模板管理，实例基本信息与启停不重写配置。
      ...(latest.provider === 'third-party' ? {} : { configuration: buildApplicationConfiguration(raw.configuration, next) }),
    })
    return loadApplication(id)
  }

  const removeApplication = async (id: string) => {
    await deleteBusinessApplication(id)
    const application = applications.find(item => item.id === id)
    const detail = details[id]
    detail?.roles.forEach(role => roleEntities.delete(role.id))
    detail?.users.forEach(user => userEntities.delete(`${id}:${user.id}`))
    applicationEntities.delete(id)
    delete details[id]

    const index = applications.findIndex(item => item.id === id)
    if (index >= 0) applications.splice(index, 1)
    return application
  }

  const loadRoles = async (applicationId: string) => {
    const entities = await loadBusinessApplicationRoles(applicationId)
    entities.forEach(entity => roleEntities.set(entity.id, entity))
    const detail = ensureDetail(applicationId)
    replace(detail.roles, entities.map(normalizeRole))
    return detail.roles
  }

  const loadUsers = async (applicationId: string) => {
    const applicationRoleIds = new Set(ensureDetail(applicationId).roles.map(role => role.id))
    const entities = await loadBusinessApplicationUsers(applicationId, applicationRoleIds)
    entities.forEach(entity => userEntities.set(`${applicationId}:${entity.id}`, entity))
    const detail = ensureDetail(applicationId)
    replace(detail.users, entities.map(entity => normalizeUser(entity, applicationRoleIds)))
    return detail.users
  }

  const loadDetail = async (applicationId: string) => {
    ensureDetail(applicationId)
    await loadRoles(applicationId)
    // 设备资产由独立页签按需加载，基础详情只加载角色和成员。
    await loadUsers(applicationId)
    return details[applicationId]
  }

  const addUsers = async (applicationId: string, userIds: string[]) => {
    await bindProjectUsersToBusinessApplication(applicationId, userIds)
    await loadUsers(applicationId)
  }

  const unbindUser = async (applicationId: string, userId: string) => {
    await unbindProjectUsersFromBusinessApplication(applicationId, [userId])
    userEntities.delete(`${applicationId}:${userId}`)
    await loadUsers(applicationId)
  }

  const getUpdatingUserIds = (applicationId: string) => {
    const prefix = `${applicationId}:`
    const ids: string[] = []
    updatingUserKeys.forEach(key => {
      if (key.startsWith(prefix)) ids.push(key.slice(prefix.length))
    })
    return ids
  }

  const updateUser = async (applicationId: string, userId: string, patch: Partial<ApplicationUser>) => {
    const current = ensureDetail(applicationId).users.find(item => item.id === userId)
    const key = `${applicationId}:${userId}`
    if (!current || updatingUserKeys.has(key)) return false
    const applicationRoleIds = new Set(ensureDetail(applicationId).roles.map(role => role.id))
    const currentUserId = String(useUserStore().userInfo?.id || '')
    const nextRoleId = typeof patch.roleId === 'string' ? patch.roleId.trim() : undefined
    let mutated = false
    let failed = false
    updatingUserKeys.add(key)
    try {
      const changed = await updateBoundBusinessApplicationUser({
        applicationId,
        userId,
        current,
        patch,
        raw: userEntities.get(key),
        applicationRoleIds,
        currentUserId,
        onMutated: () => { mutated = true },
      })
      // 远端已被并发改到目标值但本地行仍为旧值时，补一次刷新对齐服务端状态。
      if (!changed && nextRoleId !== undefined && current.roleId !== nextRoleId
        && current.username !== 'admin' && (!currentUserId || userId !== currentUserId)) {
        await loadUsers(applicationId)
      }
      return changed
    } catch (error) {
      failed = true
      throw error
    } finally {
      try {
        if (mutated) {
          if (failed) await loadUsers(applicationId).catch(() => undefined)
          else await loadUsers(applicationId)
        }
      } finally {
        updatingUserKeys.delete(key)
      }
    }
  }

  const saveRole = async (applicationId: string, draft: ApplicationRoleDraft, roleId?: string) => {
    await saveBusinessApplicationRole(applicationId, draft, roleId, roleId ? roleEntities.get(roleId) : undefined)
    await loadRoles(applicationId)
  }

  const removeRole = async (applicationId: string, roleId: string) => {
    await deleteBusinessApplicationRoleEntity(roleId)
    await loadRoles(applicationId)
    await loadUsers(applicationId)
  }

  return {
    applications,
    templates,
    details,
    loadApplications,
    loadTemplates,
    loadApplication,
    createApplication,
    updateApplication,
    removeApplication,
    loadDetail,
    addUsers,
    unbindUser,
    getUpdatingUserIds,
    updateUser,
    saveRole,
    removeRole,
  }
}
