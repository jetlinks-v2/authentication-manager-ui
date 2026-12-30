import { computed, onMounted, onScopeDispose, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { onlyMessage } from '@jetlinks-web-core/utils'
import { queryRoleGroup, saveRole_api, updateRole_api } from '@authentication-manager-ui/api/system/role'
import { createBusinessApplicationRole, updateBusinessApplicationRole } from '@authentication-manager-ui/api/application-center/businessApplication'
import type { BusinessApplicationRoleEntity } from '@authentication-manager-ui/api/application-center/businessApplication'
import type { RoleGroup, RoleScope } from '../../roleScope'

export interface RoleFormContext {
  scope: RoleScope
  mode: 'add' | 'edit'
  current?: BusinessApplicationRoleEntity
}

/** 表单只维护基本资料；应用归属仅在创建时提交，编辑不修改行对象或应用归属。 */
export function useRoleForm(context: RoleFormContext, saved: (id: string) => void) {
  const { t } = useI18n()
  const isApplication = computed(() => context.scope.kind === 'application')
  const form = ref({
    name: context.current?.name || '',
    description: context.current?.description || '',
    groupId: context.mode === 'edit' ? context.current?.groupId :
      context.scope.kind === 'group' ? context.scope.groupId : undefined,
  })
  const formRef = ref<{ validate: () => Promise<unknown> }>()
  const groupOptions = ref<{ label: string; value: string }[]>([])
  const groupLoading = ref(false)
  const groupError = ref(false)
  const saveError = ref(false)
  const loading = ref(false)
  let disposed = false
  onScopeDispose(() => { disposed = true })

  // 已选标签与可选分组分开，旧角色可以回显默认分组，候选仍由资产权限查询决定。
  const selectedGroup = computed<{ value: string; label?: string } | undefined>({
    get() {
      const value = form.value.groupId
      if (!value) return undefined
      const option = groupOptions.value.find(group => group.value === value)
      if (option) return option
      const legacyDefault = context.mode === 'edit' && context.current?.groupId === value
        && value === 'default_group' && !groupLoading.value && !groupError.value
      return { value, label: legacyDefault ? t('Role.index.263636-15') : undefined }
    },
    set(group) { form.value.groupId = group?.value },
  })

  const loadGroups = async () => {
    if (isApplication.value) return
    groupLoading.value = true
    groupError.value = false
    try {
      const response = await queryRoleGroup({ paging: false, sorts: [{ name: 'createTime', order: 'desc' }] })
      if (response.success === false) throw new Error(response.message)
      if (!disposed) groupOptions.value = (response.result || []).map((group: RoleGroup) => ({ label: group.i18nName || group.name, value: group.id }))
    } catch {
      if (!disposed) groupError.value = true
    } finally {
      if (!disposed) groupLoading.value = false
    }
  }

  const confirm = async () => {
    if (loading.value || groupLoading.value || groupError.value || disposed || !formRef.value) return
    loading.value = true
    saveError.value = false
    try {
      try { await formRef.value.validate() } catch { return }
      if (disposed) return
      const { name, description, groupId } = form.value
      // PATCH 只在换组时携带 groupId，以便保留原有（含空值或不可见）的归属。
      const writeGroup = !isApplication.value && (context.mode === 'add' || groupId !== context.current?.groupId)
      if (writeGroup && !groupOptions.value.some(group => group.value === groupId)) {
        saveError.value = true
        return
      }
      const data = { name, description, ...(writeGroup ? { groupId } : {}) }
      const response = context.mode === 'edit'
        ? await (isApplication.value ? updateBusinessApplicationRole : updateRole_api)({ ...data, id: context.current!.id })
        : await (context.scope.kind === 'application'
          ? createBusinessApplicationRole(context.scope.application.id, data)
          : saveRole_api(data))
      if (response.success === false) throw new Error(response.message)
      if (disposed) return
      onlyMessage(t('components.AddDialog.956922-10'))
      saved(context.current?.id || response.result?.id || '')
    } catch {
      if (!disposed) saveError.value = true
    } finally {
      if (!disposed) loading.value = false
    }
  }
  onMounted(loadGroups)
  return { isApplication, form, formRef, selectedGroup, groupOptions, groupLoading, groupError, saveError, loading, loadGroups, confirm }
}
