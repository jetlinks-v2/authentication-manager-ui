import { computed, onScopeDispose, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { getRoleDetails_api } from '@authentication-manager-ui/api/system/role'
import { getBusinessApplication } from '@authentication-manager-ui/api/application-center/businessApplication'
import type { BusinessApplicationEntity, BusinessApplicationRoleEntity } from '@authentication-manager-ui/api/application-center/businessApplication'
import { getApplicationTemplate } from '@authentication-manager-ui/api/application-center/applicationTemplate'
import type { ApplicationRoleScope } from '@authentication-manager-ui/components/ApplicationRolePermissions/useApplicationRolePermissions'

export interface ApplicationRoleDetail {
  role: BusinessApplicationRoleEntity
  application: BusinessApplicationEntity
  scope: ApplicationRoleScope
}

type RoleDetail = { kind: 'global'; role: BusinessApplicationRoleEntity }
  | { kind: 'application'; context: ApplicationRoleDetail }

/** 从角色真实归属加载详情；刷新页面或直接访问时也不会把应用角色当作全局角色授权。 */
export function useRoleDetail() {
  const route = useRoute()
  const { t } = useI18n()
  // 路由更新可能早于详情页卸载，其他页面的 id 不属于当前角色。
  const roleId = computed(() => {
    if (route.name !== 'system/Role/Detail') return undefined
    const id = route.params.id
    return typeof id === 'string' && id.trim() ? id : undefined
  })
  const detail = ref<RoleDetail>()
  const status = ref<'loading' | 'ready' | 'not-found' | 'error'>('loading')
  const activeKey = computed(() => route.query?.tab === 'user' ? 'user' : 'permission')
  let sequence = 0
  onScopeDispose(() => { sequence++ })
  const application = computed(() => detail.value?.kind === 'application' ? detail.value.context : undefined)
  const tabs = computed(() => [
    { key: 'permission', label: t('Detail.index.386725-0') },
    { key: 'user', label: t('Detail.index.386725-1') },
  ])

  const load = async () => {
    const current = ++sequence
    const id = roleId.value
    detail.value = undefined
    status.value = id ? 'loading' : 'not-found'
    if (!id) return
    let readingRole = true
    try {
      const response = await getRoleDetails_api(id)
      if (current !== sequence) return
      const role: BusinessApplicationRoleEntity = response.result
      if (Number(response.status) === 404 || (response.success !== false && !role?.id)) {
        status.value = 'not-found'
        return
      }
      if (response.success === false || !role?.id) {
        status.value = 'error'
        return
      }
      readingRole = false
      if (!role.applicationId) {
        detail.value = { kind: 'global', role }
        status.value = 'ready'
        return
      }
      const appResponse = await getBusinessApplication(role.applicationId)
      if (current !== sequence) return
      const app = appResponse.result
      if (appResponse.success === false || !app?.templateId) {
        status.value = 'error'
        return
      }
      const templateResponse = await getApplicationTemplate(app.templateId)
      if (current !== sequence) return
      if (templateResponse.success === false || !templateResponse.result?.id) {
        status.value = 'error'
        return
      }
      detail.value = { kind: 'application', context: { role, application: app,
        scope: { applicationId: app.id, templateId: app.templateId, isExternal: templateResponse.result.provider === 'third-party' } } }
      status.value = 'ready'
    } catch (error) {
      const failure = error as { response?: { status?: number }; status?: number }
      if (current === sequence) status.value = readingRole && Number(failure?.response?.status ?? failure?.status) === 404
        ? 'not-found' : 'error'
    }
  }
  watch(roleId, load, { immediate: true, flush: 'sync' })
  return { loading: computed(() => status.value === 'loading'), error: computed(() => status.value === 'error'),
    detail, application, status, activeKey, tabs, load }
}
