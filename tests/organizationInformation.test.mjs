import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { buildSync } from 'esbuild'
import * as vue from 'vue'
import { createDashboardLoader } from '../../../jetlinks-web-core/tests/helpers/dashboardRuntime.mjs'

const require = createRequire(import.meta.url)
function core(path) {
  const code = buildSync({ entryPoints: [resolve(import.meta.dirname, '../../../jetlinks-web-core/src', path)],
    bundle: true, platform: 'node', format: 'cjs', external: ['vue'], write: false }).outputFiles[0].text
  const module = { exports: {} }
  new Function('require', 'module', 'exports', code)(require, module, module.exports)
  return module.exports
}
const members = core('object-capability/metadata.ts'), editing = core('object-capability/editing.ts'), forms = core('entity-form/model.ts')
const field = (id, providerId = 'details') => ({ id, name: id, valueType: { type: 'string' }, expands: {
  edit: { providerId, command: 'update', inputPath: ['data', ...forms.entityFieldPath(id)] },
} })
const models = () => [
  { providerId: 'details', identity: true, metadata: { properties: [field('name'), field('parentId'), field('sortIndex')],
    expands: { entityEdit: { providerId: 'details', command: 'update', inputPath: ['data'] } },
    functions: [{ id: 'update', expands: { functionKind: 'action' } }] } },
  { providerId: 'entity-extension', metadata: { properties: [field('customFields.maintenance.note'), field('customFields.billing.note')],
    expands: { entityExtension: { sourceOperations: { maintenance: 'create', billing: 'update' } } } } },
]
const settle = () => new Promise(resolve => setImmediate(resolve))
async function host(overrides = {}, initialMode = 'update') {
  const calls = [], api = {
    models: async (...args) => { calls.push(['models', ...args]); return models() },
    properties: async (_, providerId, ids) => ids.map(property => ({ property, value: providerId + '/' + property })),
    command: async (...args) => { calls.push(['command', ...args]) }, ...overrides,
  }
  const { useOrganizationInformation } = createDashboardLoader({
    vue: { ...vue, onBeforeUnmount: vue.onScopeDispose },
    '../object-capability/api': { objectCapabilitiesApi: () => api },
    '../data-capability/request': { useDataCapabilityRequest: () => ({}) },
    '../object-capability/metadata': members,
    '../object-capability/editing': editing,
    './model': forms,
  })(fileURLToPath(new URL('../views/system/Department/information/useOrganizationInformation.ts', import.meta.url)))
  const scope = vue.effectScope(), id = vue.ref('one'), mode = vue.ref(initialMode), writable = vue.ref(true)
  const state = scope.run(() => useOrganizationInformation(id, mode, writable, vue.ref(true)))
  await settle()
  return { ...state, calls, id, mode, writable, stop: () => scope.stop() }
}

test('organization information keeps hierarchy out and delegates one sparse patch to the original command', async () => {
  const h = await host()
  try {
    assert.equal(h.error.value, '')
    assert.deepEqual(h.bindings.value.map(binding => binding.property.id), ['name', 'customFields.maintenance.note', 'customFields.billing.note'])
    assert.deepEqual(h.bindings.value.slice(1).map(binding => binding.operation), ['create', 'update'])
    assert.equal(h.values.value.customFields.maintenance.note, 'entity-extension/customFields.maintenance.note')
    const patch = { customFields: { maintenance: { note: null } } }
    await assert.rejects(h.save({ customFields: { maintenance: { secret: 'blocked' } } }), /not writable/)
    await assert.rejects(h.save({ customFields: { maintenance: null } }), /not writable/)
    assert.equal(h.calls.some(call => call[0] === 'command'), false)
    await h.save(patch)
    assert.deepEqual(h.calls.find(call => call[0] === 'command'), ['command', { type: 'org', id: 'one' }, 'details', 'update', { data: patch }, false])
    h.writable.value = false
    assert.ok(Object.values(h.access.value).every(value => value === 'read'))
    await assert.rejects(h.save(patch), /not writable/)
  } finally { h.stop() }
})

test('creation requests type metadata and keeps all bindings in create phase without instance reads', async () => {
  const h = await host({ properties: () => assert.fail('creation must not read an instance') }, 'create')
  try {
    assert.equal(h.calls[0][2], undefined)
    assert.ok(h.bindings.value.every(binding => binding.operation === 'create'))
    assert.deepEqual(h.values.value, {})
  } finally { h.stop() }
})

test('fields belonging to other delegates remain readable without expanding the owning save boundary', async () => {
  const conflicting = models()
  conflicting.push({ providerId: 'other', metadata: { properties: [field('customFields.other.note', 'other')],
    expands: { entityExtension: {} }, functions: [{ id: 'update', expands: { functionKind: 'action' } }] } })
  const h = await host({ models: async () => conflicting })
  try {
    assert.equal(h.error.value, '')
    assert.equal(h.bindings.value.length, 4)
    const other = h.bindings.value.find(binding => binding.property.id === 'customFields.other.note')
    assert.equal(h.access.value[other.key], 'read')
    const form = forms.createEntityForm({ point: 'entity:org:information', mode: 'update', bindings: h.bindings.value,
      values: h.values.value, access: h.access.value, contributions: [], basicLabel: 'Basic', extensionLabel: 'Additional', conflictMessage: 'Conflict', message: key => key })
    assert.deepEqual(form.toPatch({ [other.key]: 'blocked' }), {})
    await h.save({ name: 'allowed' })
    assert.deepEqual(h.calls.find(call => call[0] === 'command'), ['command', { type: 'org', id: 'one' }, 'details', 'update', { data: { name: 'allowed' } }, false])
  } finally { h.stop() }
})

test('the explicit entity delegate supports a root payload and rejects mismatched field paths', async () => {
  const root = models()
  root[0].metadata.expands.entityEdit.inputPath = []
  for (const model of root) for (const property of model.metadata.properties || []) property.expands.edit.inputPath = forms.entityFieldPath(property.id)
  root[1].metadata.properties[1].expands.edit.inputPath = ['different', 'note']
  const h = await host({ models: async () => root })
  try {
    const billing = h.bindings.value.find(binding => binding.property.id === 'customFields.billing.note')
    assert.equal(h.access.value[billing.key], 'read')
    await h.save({ name: 'root input' })
    assert.deepEqual(h.calls.find(call => call[0] === 'command'), ['command', { type: 'org', id: 'one' }, 'details', 'update', { name: 'root input' }, false])
  } finally { h.stop() }
})

test('field edit declarations cannot manufacture a missing entity delegate', async () => {
  const missing = models()
  delete missing[0].metadata.expands.entityEdit
  const h = await host({ models: async () => missing })
  try {
    assert.ok(Object.values(h.access.value).every(value => value === 'read'))
    await assert.rejects(h.save({ name: 'blocked' }), /not writable/)
    assert.equal(h.calls.some(call => call[0] === 'command'), false)
  } finally { h.stop() }
})

test('existing hierarchy edits can omit untouched extensions during metadata failure, while drafts and creation stay protected', async t => {
  const state = { bindings: vue.ref([{ key: 'report' }]), values: vue.ref({}), access: vue.ref({}), loading: vue.ref(true), error: vue.ref(''), load() {}, save() {} }
  const patch = { customFields: { maintenance: { report: 'draft' } } }
  let form, setDirty, collected = {}
  const Extension = vue.defineComponent({ emits: ['dirty-change'], setup(_props, { expose, emit }) {
    setDirty = value => emit('dirty-change', value)
    expose({ collect: () => collected }); return () => null
  } })
  const Shell = vue.defineComponent({ inheritAttrs: false, setup: (_props, { slots }) => () => vue.h('div', slots.default?.()) })
  const Information = createDashboardLoader({
    './useOrganizationInformation': { useOrganizationInformation: () => state },
    '@jetlinks-web-core/entity-form': { EntityFormExtensions: Extension },
    '../../../../contracts/organization': { ORGANIZATION_INFORMATION_POINT: 'entity:org:information' },
    'vue-i18n': { useI18n: () => ({ t: key => key }) },
    'ant-design-vue': { Alert: Shell, Button: Shell, Empty: Shell, Spin: Shell, Modal: {} },
  })(fileURLToPath(new URL('../views/system/Department/information/index.vue', import.meta.url))).default
  const props = vue.reactive({ id: 'existing', mode: 'update', includeBasic: false })
  const app = vue.createRenderer({ createElement: () => ({}), createText: () => ({}), createComment: () => ({}), insert() {}, remove() {}, setText() {}, setElementText() {}, patchProp() {}, parentNode: () => null, nextSibling: () => null })
    .createApp({ setup: () => () => vue.h(Information, { ...props, ref: value => { form = value } }) })
  app.mount({}); t.after(() => app.unmount())
  assert.deepEqual(form.collect(), {})
  state.loading.value = false; state.error.value = 'metadata unavailable'
  assert.deepEqual(form.collect(), {})
  collected = patch; setDirty(true)
  assert.equal(form.collect(), undefined)
  state.error.value = ''
  assert.deepEqual(form.collect(), patch)
  setDirty(false); state.error.value = 'metadata unavailable'; collected = undefined
  assert.equal(form.collect(), undefined, 'pending editor validation must not be bypassed')
  collected = patch
  assert.equal(form.collect(), undefined, 'an unconfirmed change is protected before dirty notifications flush')
  collected = {}
  setDirty(false); props.mode = 'create'; state.loading.value = true
  await vue.nextTick()
  assert.equal(form.collect(), undefined)
  state.loading.value = false; state.error.value = 'metadata unavailable'
  assert.equal(form.collect(), undefined)
})

test('late model responses cannot replace the newly selected organization', async () => {
  let finishOld
  const h = await host({ models: (_, id) => id === 'one' ? new Promise(resolve => { finishOld = resolve }) : Promise.resolve(models()) })
  try {
    h.id.value = 'two'
    await settle()
    finishOld([])
    await settle()
    assert.equal(h.bindings.value.length, 3)
    assert.equal(h.error.value, '')
  } finally { h.stop() }
})

test('organization menu exposes relation transport permissions for the owning actions', () => {
  const menu = JSON.parse(readFileSync(new URL('../baseMenu.json', import.meta.url), 'utf8'))
  function find(value) {
    if (!value || typeof value !== 'object') return
    if (value.code === 'system/Department') return value
    return Object.values(value).map(find).find(Boolean)
  }
  const department = find(menu)
  for (const id of ['view', 'add', 'update']) {
    const permission = department.buttons.find(button => button.id === id).permissions.find(permission => permission.permission === 'relation')
    assert.deepEqual(permission.actions, id === 'update' ? ['query', 'save'] : ['query'])
  }
})
