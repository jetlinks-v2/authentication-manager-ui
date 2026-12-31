import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const menus = JSON.parse(readFileSync(new URL('../baseMenu.json', import.meta.url), 'utf8'))
function findUserMenu(items) {
  for (const item of items) {
    if (item.code === 'system/User') return item
    const child = findUserMenu(item.children || [])
    if (child) return child
  }
}

test('平台用户新增和修改分开授权，导入同时依赖两者', () => {
  const { buttons } = findUserMenu(menus)
  function writes(id) {
    return buttons.find(button => button.id === id).permissions
      .filter(item => item.permission === 'user')
      .flatMap(item => item.actions)
      .filter(action => ['create', 'update', 'save'].includes(action))
  }
  assert.deepEqual(writes('add'), ['create'])
  assert.deepEqual(writes('update'), ['update'])
  assert.deepEqual(writes('action'), ['update'])
  assert.deepEqual(writes('import'), ['create', 'update'])
  for (const id of ['view', 'delete', 'export']) assert.deepEqual(writes(id), [])
})
