import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import test from 'node:test'
import * as vue from 'vue'
import { createDashboardLoader } from '../../../jetlinks-web-core/tests/helpers/dashboardRuntime.mjs'

const moduleFile = name => fileURLToPath(new URL(`../views/system/Department/${name}.ts`, import.meta.url))
const settle = () => new Promise(resolve => setImmediate(resolve))

async function spaceDialog(t, parentId = '') {
  const requests = []
  const load = createDashboardLoader({
    'vue-i18n': { useI18n: () => ({ t: key => key }) },
    '@jetlinks-web-core/utils': {},
    '@jetlinks-web/core': { request: { post: async (path, body) => {
      requests.push({ path, body })
      return { success: true }
    } } },
  })
  const { useSpaceOwnership } = load(moduleFile('property/components/useSpaceOwnership'))
  const props = vue.reactive({
    parentId, organizations: [{ id: 'a', name: 'A', children: [{ id: 'b', name: 'B' }] }],
    directory: { loadRows: async () => [
      { id: 'park', name: 'Park', direct: ['a'], owners: ['a'], children: [
        { id: 'floor', name: 'Floor', direct: [], owners: ['a'] },
      ] },
      { id: 'office', name: 'Office', direct: [], owners: [] },
    ] },
  })
  const scope = vue.effectScope()
  t.after(() => scope.stop())
  const refresh = t.mock.fn()
  const dialog = scope.run(() => useSpaceOwnership(props, refresh))
  await settle()
  return { dialog, requests, refresh, props }
}

test('all organizations choose a target and multiple spaces in one session', async t => {
  const { dialog, requests, refresh } = await spaceDialog(t)
  dialog.openAssignment()
  assert.equal(dialog.assigning.value, true)
  assert.equal(dialog.canSubmit.value, false)
  dialog.changeDestination('a')
  assert.equal(dialog.assignOptions.value[0].disabled, true)
  assert.equal(dialog.assignOptions.value[0].children[0].disabled, false)
  const check = key => dialog.checkSpace([], { checked: true, node: { key } })
  check('park')
  check('office')
  dialog.spaceSearch.value = 'floor'
  assert.deepEqual(dialog.assignOptions.value.map(item => item.key), ['park'])
  check('floor')
  assert.deepEqual(dialog.selected.value, ['office', 'floor'])
  dialog.changeDestination('b')
  assert.deepEqual(dialog.selected.value, [])
  assert.equal(dialog.spaceSearch.value, '')
  await dialog.assign()
  assert.equal(requests.length, 0)
  check('park')
  check('office')
  await dialog.assign()
  assert.deepEqual(requests, [{ path: '/assets/bind/space', body: [
    { targetType: 'org', targetId: 'b', assetIdList: ['park', 'office'], permission: ['read'] },
  ] }])
  assert.equal(refresh.mock.callCount(), 1)
  assert.equal(dialog.assigning.value, false)
})

test('row preselection only applies to the first eligible target and a fixed organization opens directly', async t => {
  const { dialog, props } = await spaceDialog(t)
  dialog.openAssignment('park')
  dialog.changeDestination('a')
  assert.deepEqual(dialog.selected.value, [])
  dialog.openAssignment('floor')
  dialog.changeDestination('b')
  assert.deepEqual(dialog.selected.value, ['floor'])
  dialog.changeDestination('a')
  assert.deepEqual(dialog.selected.value, [])
  props.parentId = 'a'
  await vue.nextTick()
  assert.equal(dialog.assigning.value, false)
  dialog.openAssignment('floor')
  assert.equal(dialog.destination.value, 'a')
  assert.deepEqual(dialog.selected.value, ['floor'])
  dialog.checkSpace([], { checked: false, node: { key: 'floor' } })
  assert.equal(dialog.canSubmit.value, false)
})

test('overview stats use the unfiltered scope and discard responses from the previous organization', async () => {
  const pending = []
  const allowed = vue.ref(true)
  const page = total => ({ success: true, result: { total } })
  const load = createDashboardLoader({
    '@jetlinks-web-core/hooks': { usePermission: () => ({ hasPerm: allowed }) },
    '@jetlinks-web-core/store': { useMenuStore: () => ({ hasMenu: code => code === 'device/Product' }) },
    '@authentication-manager-ui/api/system/person': {
      queryPersons: (scope, query, options) => new Promise(resolve => pending.push({ scope, query, options, resolve })),
    },
    '@authentication-manager-ui/api/system/positions': {
      queryPage: async query => page(query.terms.length ? 2 : 6),
    },
    '@authentication-manager-ui/api/system/department': {
      getProductCount: async () => ({ success: false, result: 0 }),
      getDeviceCount: async () => ({ success: true, result: 0 }),
    },
    '@jetlinks-web/core': { request: {} },
  })
  const { useDepartmentOverview } = load(moduleFile('useDepartmentOverview'))
  const root = vue.effectScope()
  const selection = vue.ref({ id: '', title: '', ids: [], size: 0, unassigned: false })
  const orgs = vue.ref([{ id: 'a', name: 'A', children: [{ id: 'b', name: 'B' }] }])
  const tabs = vue.ref([{ key: 'person' }, { key: 'position' }, { key: 'property' }])
  const overview = root.run(() => useDepartmentOverview(selection, orgs, tabs))
  assert.deepEqual(pending.map(({ scope }) => scope.departed), [false, true])
  selection.value = { id: 'a', title: 'A', ids: ['a', 'b'], size: 2, unassigned: false }
  await settle()
  assert.equal(pending[0].options.signal.aborted, true)
  assert.equal(pending[2].options.signal.aborted, false)
  assert.deepEqual(pending[2].query, { pageSize: 1 })
  assert.deepEqual(pending[2].scope.organizationIds, ['a', 'b'])
  pending[2].resolve(page(6))
  pending[3].resolve(page(0))
  pending[0].resolve(page(100))
  pending[1].resolve(page(10))
  await settle()
  assert.deepEqual(overview.employmentCounts.value, { active: 6, departed: 0 })
  assert.deepEqual(overview.tabCounts.value, { person: 6, position: 2, property: undefined })
  selection.value = { id: '', title: 'Unassigned', ids: [], size: 2, unassigned: true }
  await settle()
  assert.equal(pending[4].scope.unassigned, true)
  assert.equal(overview.tabCounts.value.position, undefined)
  allowed.value = false
  await settle()
  assert.equal(pending[4].options.signal.aborted, true)
  assert.deepEqual(overview.employmentCounts.value, {})
  root.stop()
})

test('ownership totals include only authorized complete counts and preserve real zeros', () => {
  const load = createDashboardLoader({ '@jetlinks-web-core/hooks': {}, '@jetlinks-web-core/store': {},
    '@authentication-manager-ui/api/system/person': {}, '@authentication-manager-ui/api/system/positions': {},
    '@authentication-manager-ui/api/system/department': {}, '@jetlinks-web/core': {} })
  const { readDepartmentCount, sumOwnershipCounts } = load(moduleFile('useDepartmentOverview'))
  assert.equal(readDepartmentCount({ success: true, result: { total: 0 } }), 0)
  assert.equal(readDepartmentCount({ success: false, result: 0 }), undefined)
  assert.equal(readDepartmentCount({ success: true, result: {} }), undefined)
  assert.equal(sumOwnershipCounts(['space', 'device'], { space: 4, device: 0, product: 9 }), 4)
  assert.equal(sumOwnershipCounts(['space', 'device'], { space: 4 }), undefined)
  assert.equal(sumOwnershipCounts([], {}), undefined)
})

test('space list and counts share the same requests and respect inherited ownership', async () => {
  const requests = []
  const load = createDashboardLoader({ '@jetlinks-web/core': { request: { post: async path => {
    requests.push(path)
    if (path === '/space/detail/_tree') return { success: true, result: [
      { id: 'parent', children: [{ id: 'inherited' }, { id: 'overridden' }] }, { id: 'unassigned' },
    ] }
    const assetId = path.includes('/a/') ? 'parent' : 'overridden'
    return { success: true, result: [{ assetId, grantedPermissions: ['read'] }] }
  } } } })
  const { createSpaceDirectory } = load(moduleFile('property/components/spaceDirectory'))
  const controller = new AbortController()
  const directory = createSpaceDirectory([{ id: 'a' }, { id: 'b' }], controller.signal)
  assert.equal(await directory.count(), 4)
  assert.deepEqual(requests, ['/space/detail/_tree'])
  const [count, rows] = await Promise.all([directory.count(['a']), directory.loadRows()])
  assert.equal(count, 2)
  assert.deepEqual(rows[0].children.map(row => row.owners), [['a'], ['b']])
  assert.equal(requests.length, 3)
})

test('assignment filters use visible organization targets or explicit absence of an organization binding', () => {
  const load = createDashboardLoader({ '@jetlinks-web-core/hooks': {}, '@jetlinks-web-core/store': {},
    '@authentication-manager-ui/api/system/person': {}, '@authentication-manager-ui/api/system/positions': {},
    '@authentication-manager-ui/api/system/department': {}, '@jetlinks-web/core': {} })
  const { ownershipAssetTerm } = load(moduleFile('property/components/useAssetAssignment'))
  assert.deepEqual(ownershipAssetTerm('device', ['a', 'b'], 'assigned'), { column: 'id', termType: 'dim-assets',
    value: { assetType: 'device', targets: [{ type: 'org', id: 'a' }, { type: 'org', id: 'b' }] } })
  assert.deepEqual(ownershipAssetTerm('product', ['a'], 'unassigned'), { column: 'id', termType: 'dim-assets',
    value: { assetType: 'product', targetType: 'org', not: true } })
})

test('batch permission and unbind actions require a confirmed common target', () => {
  const load = createDashboardLoader({ '@authentication-manager-ui/api/system/department': {}, '@jetlinks-web/core': {} })
  const { matchingOwner } = load(moduleFile('property/components/ownershipLabels'))
  assert.equal(matchingOwner([{ ownerIds: ['a', 'b'] }, { ownerIds: ['b'] }]), 'b')
  assert.equal(matchingOwner([{ ownerIds: ['a', 'b'] }]), undefined)
  assert.equal(matchingOwner([{ ownerIds: ['a', 'b'] }], 'a'), 'a')
  assert.equal(matchingOwner([{ ownerIds: ['a'] }, { ownerIds: ['b'] }], 'a'), undefined)
  assert.equal(matchingOwner([{ ownerIds: ['a'] }, {}]), undefined)
})
