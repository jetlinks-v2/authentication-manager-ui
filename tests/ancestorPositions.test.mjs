import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import test from 'node:test'
import { effectScope, reactive, ref, nextTick } from 'vue'
import { createDashboardLoader } from '../../../jetlinks-web-core/tests/helpers/dashboardRuntime.mjs'

const source = fileURLToPath(new URL('../views/system/Department/positions/useAncestorPositions.ts', import.meta.url))
const settle = () => new Promise(resolve => setImmediate(resolve))
function setup(t) {
  const requests = []
  const people = []
  const scope = effectScope()
  t.after(() => scope.stop())
  const hooks = createDashboardLoader({
    '@authentication-manager-ui/api/system/positions': {
      queryPositionDetailNoPage: query => new Promise(resolve => requests.push({ query, resolve })),
      queryPageNoPage: async () => ({ success: true, result: [{ id: 'p', createTime: 123 }] }),
    },
    '@authentication-manager-ui/api/system/person': {
      queryPersons: (filter, page, options) => new Promise(resolve => people.push({ filter, page, options, resolve })),
    },
  })(source)
  const props = reactive({ orgId: 'child', organizations: [
    { id: 'root', name: 'Root', children: [{ id: 'parent', name: 'Parent', children: [{ id: 'child' }] }] },
    { id: 'other', parentId: 'hidden' },
  ] })
  return { hooks, scope, props, requests, people }
}

test('organization display path uses the viewed node and its visible parents only', t => {
  const { props, hooks } = setup(t)
  assert.equal(hooks.organizationDisplayPath(props, 'Team'), 'Root/Parent/Team')
  props.orgId = 'other'
  assert.equal(hooks.organizationDisplayPath(props, 'Office'), 'Office')
})

test('ancestors use the organization path, deduplicate by ID and keep namesakes', async t => {
  const { scope, props, requests, hooks } = setup(t)
  const state = scope.run(() => hooks.useAncestorPositions(props))
  assert.deepEqual(requests[0].query.terms, [{ column: 'orgId', termType: 'in', value: ['parent', 'root'] }])
  requests[0].resolve({ success: true, result: [
    { id: 'a', name: 'Guard', orgId: 'root' }, { id: 'b', name: 'Guard', orgId: 'parent' },
    { id: 'b', name: 'Guard', orgId: 'parent' }, { id: 'c', orgId: 'child' }, { id: 'd', orgId: 'other' },
  ] })
  await settle()
  assert.deepEqual(state.positions.value.map(row => row.id), ['b', 'a'])
  state.selectedId.value = 'b'
  assert.equal(state.visibleOwner.value, true)
  state.reload()
  await nextTick()
  requests[1].resolve({ success: true, result: [{ id: 'b', orgId: 'parent', name: 'Updated' }] })
  await settle()
  assert.equal(state.selected.value.name, 'Updated')
  props.orgId = 'root'
  await nextTick()
  assert.equal(state.selected.value, undefined)
  assert.equal(requests.length, 2)
  assert.deepEqual(state.positions.value, [])
})

test('late responses cannot replace a new selection and invisible owners stay read-only', async t => {
  const { scope, props, requests, hooks } = setup(t)
  const state = scope.run(() => hooks.useAncestorPositions(props))
  props.orgId = 'other'
  await nextTick()
  requests[1].resolve({ success: true, result: [{ id: 'v', orgId: 'hidden' }] })
  requests[0].resolve({ success: true, result: [{ id: 'old', orgId: 'parent' }] })
  await settle()
  state.selectedId.value = 'v'
  assert.equal(state.selected.value.id, 'v')
  assert.equal(state.visibleOwner.value, false)
})

test('person queries respect read permission, page by position and ignore stale results', async t => {
  const { scope, people, hooks } = setup(t)
  const allowed = ref(false)
  const state = scope.run(() => hooks.usePositionPeople('p', () => allowed.value))
  await settle()
  assert.equal(state.createdAt.value, 123)
  assert.equal(people.length, 0)
  allowed.value = true
  await nextTick()
  assert.deepEqual(people[0].filter, { positionId: 'p' })
  state.page.value = 2
  await nextTick()
  assert.equal(people[0].options.signal.aborted, true)
  assert.equal(people[1].page.pageIndex, 1)
  people[1].resolve({ result: { data: [{ id: 'last' }], total: 11 } })
  people[0].resolve({ result: { data: [{ id: 'first' }], total: 11 } })
  await settle()
  assert.equal(state.people.value[0].id, 'last')
  allowed.value = false
  await nextTick()
  assert.deepEqual(state.people.value, [])
  assert.equal(state.total.value, undefined)
})
