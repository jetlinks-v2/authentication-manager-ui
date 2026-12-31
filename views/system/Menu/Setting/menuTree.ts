import { cloneDeep } from 'lodash-es'
import { flattenMenus, resolveEffectiveMenuGroup } from './utils'
import type { MenuDrafts, MenuNode, MenuRecord } from './utils'

export interface MenuDrop {
  dragId: string
  targetId: string
  placement: 'inside' | 'before' | 'after'
}

const findNodeWithEffectiveGroup = (
  tree: MenuNode[],
  id: string,
  inheritedGroup = '',
): { node: MenuNode; effectiveGroup: string } | undefined => {
  for (const node of tree) {
    const effectiveGroup = resolveEffectiveMenuGroup(node, inheritedGroup || undefined) || ''
    if (node.id === id) return { node, effectiveGroup }
    const child = findNodeWithEffectiveGroup(node.children || [], id, effectiveGroup)
    if (child) return child
  }
}

/** 父级选择联动仅作用于当前 Tab，按 ID 区分同 code 的菜单。 */
export const selectMenu = (tree: MenuNode[], id: string, selected: boolean): MenuNode[] => {
  const result = cloneDeep(tree)
  const setSelected = (node: MenuNode, value: boolean) => {
    node.options = { ...node.options, show: value }
    node.children?.forEach(child => setSelected(child, value))
  }
  const target = findNodeWithEffectiveGroup(result, id)?.node
  if (target) setSelected(target, selected)
  const restoreParents = (nodes: MenuNode[]): boolean => {
    let shown = false
    for (const node of nodes) {
      const childShown = restoreParents(node.children || [])
      // 菜单管理入口始终保留，避免关闭当前系统的配置入口。
      if (childShown || (node.owner === 'iot' && node.code === 'system/Menu')) {
        node.options = { ...node.options, show: true }
      }
      shown ||= node.options?.show === true
    }
    return shown
  }
  restoreParents(result)
  return result
}

/** 拖拽显式更新父级；禁止跨业务应用/跨平台拖入，仅重排受影响的同组兄弟节点。 */
export const moveMenu = (tree: MenuNode[], drop: MenuDrop): MenuNode[] => {
  const result = cloneDeep(tree)
  const draggedEntry = findNodeWithEffectiveGroup(result, drop.dragId)
  const targetEntry = findNodeWithEffectiveGroup(result, drop.targetId)
  const dragged = draggedEntry?.node
  const target = targetEntry?.node
  if (!dragged || !target || dragged.owner !== target.owner || findNodeWithEffectiveGroup([dragged], target.id)) return result
  if (draggedEntry.effectiveGroup !== targetEntry.effectiveGroup) return result

  const groupKey = draggedEntry.effectiveGroup
  let removedFromSiblings: MenuNode[] | undefined
  let insertedIntoSiblings: MenuNode[] | undefined

  const remove = (nodes: MenuNode[]): boolean => {
    const index = nodes.findIndex(node => node.id === dragged.id)
    if (index >= 0) {
      nodes.splice(index, 1)
      removedFromSiblings = nodes
      return true
    }
    return nodes.some(node => remove(node.children || []))
  }
  remove(result)
  const insert = (nodes: MenuNode[]): boolean => {
    const index = nodes.findIndex(node => node.id === target.id)
    if (index >= 0) {
      if (drop.placement === 'inside') {
        target.children ||= []
        dragged.parentId = target.id
        target.children.unshift(dragged)
        insertedIntoSiblings = target.children
      } else {
        dragged.parentId = target.parentId ?? null
        nodes.splice(index + (drop.placement === 'after' ? 1 : 0), 0, dragged)
        insertedIntoSiblings = nodes
      }
      return true
    }
    return nodes.some(node => insert(node.children || []))
  }
  insert(result)

  const renumberSiblings = (siblings?: MenuNode[]) => {
    if (!siblings) return
    const isRootLevel = siblings === result
    const targetNodes = isRootLevel
      ? siblings.filter(node => (resolveEffectiveMenuGroup(node) || '') === groupKey)
      : siblings
    const step = isRootLevel && groupKey ? 10 : 1
    targetNodes.forEach((node, index) => {
      node.sortIndex = (index + 1) * step
    })
  }
  renumberSiblings(removedFromSiblings)
  if (insertedIntoSiblings && insertedIntoSiblings !== removedFromSiblings) {
    renumberSiblings(insertedIntoSiblings)
  }
  return result
}

/** 使用真实父级链校验层级和环，包含拆分 Tab 后未在展示树中出现的祖先。 */
export const hasValidMenuDepth = (drafts: MenuDrafts, preserved: MenuRecord[]): boolean => {
  const records = [...flattenMenus(drafts.iot), ...flattenMenus(drafts.app), ...preserved]
  const byId = new Map(records.map(menu => [menu.id, menu]))
  return records.every(menu => {
    let current: MenuRecord | undefined = menu
    const visited = new Set<string>()
    while (current) {
      if (visited.has(current.id) || visited.size === 3) return false
      visited.add(current.id)
      current = current.parentId ? byId.get(current.parentId) : undefined
    }
    return true
  })
}
