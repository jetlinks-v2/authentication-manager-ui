import { request } from '@jetlinks-web/core'
import type { PersonOrganization } from '@authentication-manager-ui/api/system/person'
import { getPermission_api } from '@authentication-manager-ui/api/system/department'
import { flattenTree, type SpaceDirectory } from './spaceDirectory'
import type { AssetKind } from './useAssetAssignment'

interface AssetRow { id: string; name?: string; permission?: string[]; ownerIds?: string[] }
interface AssetBinding { targetId: string; assetId: string; grantedPermissions?: string[] }
interface SpaceBinding { spaceId: string; edgeDeviceId?: string; deviceId?: string }

async function loadDeviceSpaces(ids: string[], directory: SpaceDirectory) {
  const filter = { terms: [{ terms: [
    { column: 'deviceId', termType: 'in', value: ids },
    { column: 'edgeDeviceId', termType: 'in', value: ids, type: 'or' },
  ] }] }
  const [result, paths] = await Promise.all([
    request.post('/space/data-bind/_query/no-paging', filter, { hiddenError: true }), directory.loadPaths(),
  ])
  const byAsset = new Map<string, Set<string>>()
  if (!result.success || !Array.isArray(result.result)) return byAsset
  const visible = new Set(ids)
  for (const binding of result.result as SpaceBinding[]) {
    const path = paths.get(binding.spaceId)
    if (!path) continue
    for (const id of new Set([binding.deviceId, binding.edgeDeviceId])) {
      if (!id || !visible.has(id)) continue
      if (!byAsset.has(id)) byAsset.set(id, new Set())
      byAsset.get(id)?.add(path)
    }
  }
  return byAsset
}

export async function annotateOwnershipRows<
  T extends { result?: { data?: AssetRow[] } },
>(response: T, kind: AssetKind, organizations: PersonOrganization[], parentId?: string, directory?: SpaceDirectory) {
  const rows = response?.result?.data
  if (!rows?.length) return response
  const orgs = new Map(flattenTree(organizations).map(node => [node.id, node.name]))
  const ids = [...orgs.keys()]
  const direct = new Map<string, string[]>()
  const spaces = kind === 'device' && directory ? loadDeviceSpaces(rows.map(row => row.id), directory).catch(() => undefined) : undefined
  if (parentId) {
    const permissions = await readOrganizationPermissions(kind, rows.map(row => row.id), parentId)
    for (const row of rows) {
      row.permission = permissions.get(row.id)
      if (row.permission?.length) direct.set(row.id, [parentId])
    }
  } else if (ids.length) {
    for (let offset = 0; offset < rows.length; offset += 4) {
      await Promise.all(rows.slice(offset, offset + 4).map(async ({ id }) => {
        try {
          const result = await request.post(`/assets/bindings/${kind}/${encodeURIComponent(id)}/org/target/_query`, ids, { hiddenError: true })
          if (result.success && Array.isArray(result.result)) direct.set(id, [...new Set<string>(result.result.map((item: AssetBinding) => item.targetId))])
        } catch {
          // The base asset list remains available if relation details are not authorized.
        }
      }))
    }
  }
  const spaceLabels = await spaces
  return { ...response, result: { ...response.result, data: rows.map(row => ({ ...row,
    ownerIds: direct.get(row.id) ?? [],
    organizationLabel: direct.get(row.id)?.map(id => orgs.get(id)).filter(Boolean).join(' / '),
    spaceLabel: [...(spaceLabels?.get(row.id) ?? [])].join(' / '),
  })) } }
}

export async function readOrganizationPermissions(kind: AssetKind, ids: string[], orgId: string) {
  const permissions = new Map<string, string[]>()
  try {
    const result = await getPermission_api(kind, ids, orgId, { hiddenError: true })
    if (result.success && Array.isArray(result.result)) {
      for (const binding of result.result as AssetBinding[]) permissions.set(binding.assetId, binding.grantedPermissions ?? [])
    }
  } catch {
    // Relation controls remain unavailable when the current user cannot verify a binding.
  }
  return permissions
}

export function matchingOwner(rows: Pick<AssetRow, 'ownerIds'>[], preferred?: string) {
  const [first, ...rest] = rows
  if (!first) return undefined
  if (preferred && rows.every(row => row.ownerIds?.includes(preferred))) return preferred
  const common = (first.ownerIds ?? []).filter(id => rest.every(row => row.ownerIds?.includes(id)))
  return common.length === 1 ? common[0] : undefined
}
