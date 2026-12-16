import { computed, ref, shallowRef } from 'vue'
import { useAuthStore } from '@jetlinks-web-core/store/auth'
import { getDetails_api, save_api } from '@authentication-manager-ui/api/system/basis'
import { getRoleListNoPaging_api } from '@authentication-manager-ui/api/system/role'

const scope = 'user-register'

interface Role {
  id: string
  name: string
  state: string | { value: string }
  businessType?: string
  applicationId?: string
}

interface RegisterProperties {
  defaultRoleIds?: string[]
}

export function useRegisterDefaultRoles() {
  const auth = useAuthStore()
  const saved = shallowRef<RegisterProperties>()
  const options = shallowRef<{ value: string; label: string }[]>([])
  const draft = ref<string[]>([])
  const loading = ref(false)
  const loadFailed = ref(false)
  const editing = ref(false)
  const saving = ref(false)
  const saveFailed = ref(false)
  const configured = computed(() => saved.value?.defaultRoleIds !== undefined)
  const canEdit = computed(() => !!saved.value && auth.hasPermission('system/Basis:update'))
  const names = computed(() => new Map(options.value.map(role => [role.value, role.label])))
  const unavailable = computed(() => draft.value.filter(id => !names.value.has(id)))

  async function load() {
    if (loading.value || editing.value) return
    loading.value = true
    loadFailed.value = false
    saved.value = undefined
    try {
      const [config, roles] = await Promise.all([getDetails_api([scope]), getRoleListNoPaging_api()])
      if (!config.success || !Array.isArray(config.result) || !roles.success || !Array.isArray(roles.result)) {
        throw new Error()
      }
      const scopes: { scope: string; properties: RegisterProperties }[] = config.result
      const properties = scopes.find(item => item.scope === scope)?.properties
      if (!properties || typeof properties !== 'object' || Array.isArray(properties)) throw new Error()
      const ids = properties.defaultRoleIds
      if (ids !== undefined && (!Array.isArray(ids) || ids.some(id => typeof id !== 'string'))) throw new Error()
      options.value = roles.result
        .filter((role: Role) => (typeof role.state === 'string' ? role.state : role.state?.value) === 'enabled'
          && role.businessType !== 'organization' && !role.applicationId)
        .map((role: Role) => ({ value: role.id, label: role.name }))
      saved.value = properties
      draft.value = [...(ids ?? [])]
    } catch {
      loadFailed.value = true
    } finally {
      loading.value = false
    }
  }

  function edit() {
    if (canEdit.value) editing.value = true
  }

  function cancel() {
    if (saving.value) return
    draft.value = [...(saved.value?.defaultRoleIds ?? [])]
    editing.value = false
    saveFailed.value = false
  }

  async function save() {
    if (!canEdit.value || !editing.value || saving.value) return false
    saving.value = true
    saveFailed.value = false
    const properties = { ...saved.value, defaultRoleIds: [...draft.value] }
    try {
      const response = await save_api([{ scope, properties }])
      if (!response.success) throw new Error()
      saved.value = properties
      editing.value = false
      return true
    } catch {
      saveFailed.value = true
      return false
    } finally {
      saving.value = false
    }
  }

  return {
    options, names, draft, unavailable, configured, canEdit, loading, loadFailed, editing, saving, saveFailed,
    load, edit, cancel, save,
  }
}
