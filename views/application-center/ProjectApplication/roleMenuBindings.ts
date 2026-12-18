import { queryApplicationRoleMenuBindings, type ApplicationRoleMenuBinding } from '@authentication-manager-ui/api/application-center/businessApplication'

/** 完整读取实际绑定用于回显。分页不完整时由调用方改用角色授权详情。 */
export async function readRoleMenuBindings(applicationId: string, roleId: string): Promise<ApplicationRoleMenuBinding[]> {
  const bindings = new Map<string, ApplicationRoleMenuBinding>()
  let total: number | undefined
  for (let index = 0; ; index++) {
    const response = await queryApplicationRoleMenuBindings(applicationId, roleId, index)
    const page = response?.result
    if (!page || response.success !== true || !Array.isArray(page.data) || typeof page.total !== 'number'
      || !Number.isSafeInteger(page.total) || page.total < 0 || (total !== undefined && page.total !== total)
      || (page.pageIndex !== undefined && page.pageIndex !== index)) throw new Error('Incomplete application role bindings')
    total = page.total
    for (const row of page.data) {
      if (!row || typeof row.menuId !== 'string' || !row.menuId.trim() || bindings.has(row.menuId)
        || !Array.isArray(row.buttons) || !row.buttons.every(b => b && typeof b.id === 'string' && b.id && typeof b.granted === 'boolean')) {
        throw new Error('Invalid application role binding')
      }
      bindings.set(row.menuId, row)
    }
    if (bindings.size === total) return [...bindings.values()]
    if (!page.data.length || bindings.size > total) throw new Error('Incomplete application role bindings')
  }
}
