import { request } from '@jetlinks-web/core'
import type { PersonOrganization } from '@authentication-manager-ui/api/system/person'

interface SpaceNode { id: string; name: string; spaceKind?: string; bindCount?: number; children?: SpaceNode[] }
export interface SpaceRow extends Omit<SpaceNode, 'children'> { direct: string[]; owners: string[]; children?: SpaceRow[] }
interface SpaceGrant { assetId: string; grantedPermissions?: string[] }

export function flattenTree<T extends { children?: T[] }>(items: T[]): T[] {
  return items.flatMap(item => [item, ...flattenTree(item.children ?? [])])
}

function retryable<T>(load: () => Promise<T>) {
  let pending: Promise<T> | undefined
  return () => pending ??= load().catch(error => {
    pending = undefined
    throw error
  })
}

export function createSpaceDirectory(organizations: PersonOrganization[], signal: AbortSignal) {
  const organizationIds = [...new Set(flattenTree(organizations).map(org => org.id))]
  const options = { hiddenError: true, signal }
  const loadTree = retryable(async () => {
    const response = await request.post('/space/detail/_tree', {}, options)
    if (!response.success || !Array.isArray(response.result)) throw new Error('Space tree request failed')
    return response.result as SpaceNode[]
  })

  const loadRows = retryable(async () => {
    const tree = await loadTree()
    const ids = [...new Set(flattenTree(tree).map(space => space.id))]
    const grants = new Map<string, string[]>()
    // Share the bounded grant lookup between the table and the tab count.
    for (let offset = 0; offset < organizationIds.length && !signal.aborted; offset += 4) {
      await Promise.all(organizationIds.slice(offset, offset + 4).map(async orgId => {
        for (let index = 0; index < ids.length && !signal.aborted; index += 200) {
          const result = await request.post(`/assets/bindings/space/org/${encodeURIComponent(orgId)}/_query`, ids.slice(index, index + 200), options)
          if (!result.success || !Array.isArray(result.result)) throw new Error('Space ownership request failed')
          for (const grant of result.result as SpaceGrant[]) {
            if (grant.grantedPermissions?.length) grants.set(grant.assetId, [...(grants.get(grant.assetId) ?? []), orgId])
          }
        }
      }))
    }
    const attach = (items: SpaceNode[], inherited: string[] = []): SpaceRow[] => items.map(({ children, ...item }) => {
      const direct = grants.get(item.id) ?? []
      const owners = direct.length ? direct : inherited
      return { ...item, direct, owners, children: children?.length ? attach(children, owners) : undefined }
    })
    return attach(tree)
  })

  async function count(scope?: string[]) {
    if (!scope) return new Set(flattenTree(await loadTree()).map(row => row.id)).size
    const inScope = new Set(scope)
    return new Set(flattenTree(await loadRows()).filter(row => row.owners.some(id => inScope.has(id))).map(row => row.id)).size
  }

  const loadPaths = retryable(async () => {
    const paths = new Map<string, string>()
    const visit = (nodes: SpaceNode[], parent?: string) => {
      for (const node of nodes) {
        const path = parent ? `${parent} › ${node.name}` : node.name
        paths.set(node.id, path)
        visit(node.children ?? [], path)
      }
    }
    visit(await loadTree())
    return paths
  })
  return { count, loadRows, loadPaths }
}

export type SpaceDirectory = ReturnType<typeof createSpaceDirectory>
