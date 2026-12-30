import { computed, nextTick, onMounted, onScopeDispose, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { onlyMessage, randomString } from '@jetlinks-web-core/utils'
import { queryRoleGroup, saveRoleGroup, deleteRoleGroup } from '@authentication-manager-ui/api/system/role'
import { buildRoleNavigation, roleScopeKey, sortRoleGroups } from '../roleScope'
import type { RoleGroup, RoleNavigationNode, RoleScope } from '../roleScope'

/** 角色管理左树仅展示全局角色分组；选择范围由页面持有。 */
export function useRoleNavigation(props: { scope: RoleScope }, select: (scope: RoleScope) => void) {
  const { t } = useI18n()
  const groups = ref<RoleGroup[]>([])
  const groupLoading = ref(true)
  const groupError = ref(false)
  const searchValue = ref('')
  const expandedKeys = ref<string[]>(['global_role'])
  const editingId = ref('')
  const editName = ref('')
  const saving = ref(false)
  const inputRef = ref<{ focus: () => void }>()
  let groupSequence = 0
  let disposed = false
  onScopeDispose(() => { disposed = true; groupSequence++ })

  const selectedKeys = computed(() => [roleScopeKey(props.scope)])
  const canCreateGroup = computed(() => props.scope.kind !== 'application')
  const searchPlaceholder = computed(() => t('RoleLeft.index.507330-0'))
  const treeData = computed(() => {
    if (groupLoading.value && !groups.value.length) return []
    const nodes = buildRoleNavigation(groups.value, [], searchValue.value, {
      global: t('RoleLeft.index.507330-5'), applications: t('ProjectApplication.role.title'),
    })
    return nodes.filter(node => node.kind !== 'application-root')
  })

  const loadGroups = async () => {
    const sequence = ++groupSequence
    groupLoading.value = true
    groupError.value = false
    try {
      const response = await queryRoleGroup({ paging: false, sorts: [{ name: 'createTime', order: 'desc' }] })
      if (response.success === false) throw new Error(response.message)
      if (sequence !== groupSequence) return
      groups.value = sortRoleGroups(response.result || [])
      const scope = props.scope
      if (scope.kind === 'group' && !groups.value.some(group => group.id === scope.groupId)) {
        select({ kind: 'global' })
      }
    } catch {
      if (sequence === groupSequence) groupError.value = true
    } finally {
      if (sequence === groupSequence) groupLoading.value = false
    }
  }

  const selectNode = (node: RoleNavigationNode) => {
    if (editingId.value || saving.value) return
    if (node.scope) select(node.scope)
  }

  const onSelect = (_keys: unknown, info: { node: { key?: string | number } }) => {
    const nodes = treeData.value.flatMap(node => [node, ...(node.children || [])])
    const node = nodes.find(item => item.key === info.node.key)
    if (node) selectNode(node)
  }
  const focusEditor = () => nextTick(() => inputRef.value?.focus())
  const addGroup = () => {
    if (!canCreateGroup.value || editingId.value || groupError.value || groupLoading.value) return
    if (!expandedKeys.value.includes('global_role')) expandedKeys.value.push('global_role')
    const id = randomString()
    groups.value.splice(1, 0, { id, name: '', isNew: true })
    editingId.value = id
    editName.value = ''
    void focusEditor()
  }

  const editGroup = (group: RoleGroup) => {
    if (group.id === 'default_group' || editingId.value) return
    editingId.value = group.id
    editName.value = group.name
    void focusEditor()
  }

  const cancelEdit = () => {
    if (saving.value) return
    groups.value = groups.value.filter(group => group.id !== editingId.value || !group.isNew)
    editingId.value = ''
  }

  const saveGroup = async (group: RoleGroup) => {
    if (saving.value || editingId.value !== group.id || group.id === 'default_group') return
    if (!editName.value.trim()) { cancelEdit(); return }
    saving.value = true
    try {
      const response = await saveRoleGroup({ id: group.id, name: editName.value.trim() })
      if (response.success === false) throw new Error(response.message)
      if (disposed) return
      editingId.value = ''
      onlyMessage(t('RoleLeft.index.507330-6'))
      await loadGroups()
    } catch {
      if (!disposed) onlyMessage(t('RoleLeft.index.507330-7'), 'error')
    } finally {
      saving.value = false
    }
  }

  const removeGroup = async (group: RoleGroup) => {
    if (group.id === 'default_group') return
    const response = await deleteRoleGroup(group.id)
    if (response.success === false) return
    if (disposed) return
    onlyMessage(t('RoleLeft.index.507330-6'))
    await loadGroups()
  }

  const expandSearchResults = () => {
    if (searchValue.value.trim()) expandedKeys.value = ['global_role']
  }
  onMounted(() => { void loadGroups() })
  return { treeData, selectedKeys, expandedKeys, canCreateGroup, groupLoading,
    groupError, searchValue, searchPlaceholder, editingId, editName, saving, inputRef,
    loadGroups, selectNode, onSelect, addGroup, editGroup, cancelEdit, saveGroup, removeGroup, expandSearchResults }
}
