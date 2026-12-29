import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import test from 'node:test'
import { build, transformSync } from 'esbuild'
import { parse, compileTemplate } from 'vue/compiler-sfc'
import * as vue from 'vue'

const root = fileURLToPath(new URL('../', import.meta.url))
const { outputFiles } = await build({
  stdin: { contents: `export { default as getMenus } from './baseMenu';
    export * from './views/system/Menu/Setting/utils';`, resolveDir: root },
  bundle: true, write: false, format: 'esm', platform: 'node',
  define: { 'import.meta.env': '{}', window: '{}' },
  plugins: [{
    name: 'menu-constants',
    setup(plugin) {
      plugin.onResolve({ filter: /Announcement\/managementContext$/ }, () => ({ path: 'announcement-context', namespace: 'menu-test' }))
      plugin.onLoad({ filter: /.*/, namespace: 'menu-test' }, () => ({ contents: 'export const isSaasAnnouncementManagement = () => false' }))
      plugin.onResolve({ filter: /^@jetlinks-web-core\/utils\/consts$/ }, () => ({
        path: fileURLToPath(new URL('../../../jetlinks-web-core/src/utils/consts.ts', import.meta.url)),
      }))
    },
  }],
})
const { getMenus, flattenMenus, createMenuDrafts, synchronizeMenuDefinitions, buildMenuPayloads } =
  await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].text).toString('base64')}`)
const department = flattenMenus(getMenus()).find(menu => menu.code === 'system/Department')
const button = id => department.buttons.find(item => item.id === id)
const permits = (item, resource, action) => item.permissions.some(permission =>
  permission.permission === resource && permission.actions.includes(action))

test('organization member actions include the existing backend save guards', () => {
  assert.equal(permits(button('view'), 'role', 'query'), true)
  assert.equal(permits(button('view'), 'user', 'save'), false)
  for (const id of ['bind-user', 'bind']) {
    for (const resource of ['user', 'organization']) {
      assert.equal(permits(button(id), resource, 'query'), true, `${id}: ${resource}/query`)
      assert.equal(permits(button(id), resource, 'save'), true, `${id}: ${resource}/save`)
    }
  }
  assert.equal(permits(button('bind-user'), 'organization', 'bind-user'), true)
  assert.equal(permits(button('bind'), 'organization', 'unbind-user'), true)
  assert.equal(permits(button('bind-user'), 'role', 'query'), true)
  assert.equal(permits(button('bind-user'), 'role-group', 'query'), true)
  assert.equal(permits(button('bind-user'), 'user', 'delete'), false)
  assert.equal(button('add-user'), undefined)
  assert.deepEqual(department.assetTypes, ['organization', 'user', 'role', 'roleGroup', 'person'])
  assert.equal(department.assetType, '')
})

test('the default people tab and assets follow the selected organization', () => {
  const filename = new URL('../views/system/Department/index.vue', import.meta.url)
  const { descriptor } = parse(readFileSync(filename, 'utf8'))
  assert.match(descriptor.scriptSetup.content, /activeKey = ref<[^>]+>\('person'\)/)
  assert.match(descriptor.template.content, /<Person v-else-if="tab.key === 'person'"[^>]*:org-id="scope.id"/)
  assert.match(descriptor.template.content, /:unassigned="scope.unassigned"/)
  assert.match(descriptor.template.content, /<Position\s+v-if="tab.key === 'position'"\s+:parent-id="scope.id"/)
  assert.match(descriptor.template.content, /:department-id="scope.id"/)
  assert.match(descriptor.template.content, /<Information ref="information" :id="informationTarget.id"/)
  assert.match(descriptor.template.content, /@view="informationTarget = \$event"/)
  assert.doesNotMatch(descriptor.scriptSetup.content, /key: 'information'/)
  assert.doesNotMatch(descriptor.template.content, /<User\b/)
})

test('position details opens people management and allows an empty role selection', () => {
  const filename = new URL('../views/system/Department/positions/Detail/index.vue', import.meta.url)
  const formFilename = new URL('../views/system/Department/positions/Detail/PositionForm.vue', import.meta.url)
  const { descriptor } = parse(readFileSync(filename, 'utf8'))
  const { descriptor: formDescriptor } = parse(readFileSync(formFilename, 'utf8'))
  assert.match(descriptor.scriptSetup.content, /key: 'person'/)
  assert.match(formDescriptor.scriptSetup.content, /formModel.roles \?\? \[\]/)
  assert.match(descriptor.template.content, /:position-id="record\.id"/)
  assert.doesNotMatch(descriptor.template.content, /<User\b/)
  assert.doesNotMatch(formDescriptor.template.content.match(/<a-form-item\s+name="roles"[^>]*>/)?.[0] ?? '', /required/)
})

test('people permissions separate reading, editing, deleting and account maintenance', () => {
  assert.deepEqual(button('view-person').permissions, [
    { permission: 'person', actions: ['query'] },
    { permission: 'organization', actions: ['query'] },
    { permission: 'position', actions: ['query'] },
  ])
  assert.deepEqual(button('save-person').permissions, [{ permission: 'person', actions: ['save'] }])
  assert.deepEqual(button('delete-person').permissions, [{ permission: 'person', actions: ['delete'] }])
  assert.deepEqual(button('view-person-users').permissions, [
    { permission: 'user', actions: ['query'] },
    { permission: 'relation', actions: ['query'] },
  ])
  assert.deepEqual(button('bind-person-user').permissions, [
    { permission: 'person', actions: ['save'] },
    { permission: 'user', actions: ['query', 'save'] },
    { permission: 'relation', actions: ['query'] },
  ])
})

test('the shared people list gates deletion separately and confirms the selected record', () => {
  const filename = new URL('../views/system/Department/person/index.vue', import.meta.url)
  const { descriptor } = parse(readFileSync(filename, 'utf8'))
  const template = descriptor.template.content
  assert.match(template, /v-if="person\.departed"/)
  assert.match(template, /:has-permission="personPermissions.delete"/)
  assert.match(template, /title: t\('Department.person.deleteConfirm', \{ name: person.name \}\)/)
  assert.match(template, /onConfirm: \(\) => removePerson\(person\)/)
  assert.deepEqual(compileTemplate({ source: template, filename: filename.pathname, id: 'department-person' }).errors, [])
})

test('the personnel editor supports position and label selections, and API writes preserve omitted fields', async () => {
  const formFile = new URL('../views/system/Department/person/PersonForm.vue', import.meta.url)
  const { descriptor } = parse(readFileSync(formFile, 'utf8'))
  assert.match(descriptor.template.content, /<PersonSelectionField v-model:value="draft.organizationIds"/)
  assert.match(descriptor.template.content, /checkable check-strictly\s+:checked-keys="draft.organizationIds"/)
  assert.match(descriptor.template.content, /:disabled="!draft.organizationIds.length \|\| loadingPositions \|\| positionLoadFailed"/)
  assert.doesNotMatch(descriptor.template.content, /tree-checkable/)
  assert.match(descriptor.template.content, /v-model:value="draft.positionIds" mode="multiple"/)
  assert.match(descriptor.template.content, /<a-select v-model:value="selectedTypeIds" mode="multiple" :options="typeOptions"[^>]*allow-clear[^>]*show-search option-filter-prop="label"/)
  assert.doesNotMatch(descriptor.template.content, /<a-tree-select|name="description"|<a-select v-if="person"/)
  assert.match(descriptor.template.content, /<template v-if="!person">\s*<a-form-item class="person-form__account"/)
  assert.deepEqual(compileTemplate({
    source: descriptor.template.content, filename: formFile.pathname, id: 'person-positions',
  }).errors, [])

  const calls = []
  const request = {
    get: url => { calls.push({ method: 'GET', url }); return { success: true } },
    post: (url, data) => { calls.push({ method: 'POST', url, data }); return { success: true } },
    put: (url, data) => { calls.push({ method: 'PUT', url, data }); return undefined },
  }
  const source = readFileSync(new URL('../api/system/person.ts', import.meta.url), 'utf8')
  const { code } = transformSync(source, { loader: 'ts', format: 'cjs' })
  const module = { exports: {} }
  new Function('require', 'module', 'exports', code)(id => {
    if (id === '@jetlinks-web/core') return { request }
    if (id === 'axios') return { isAxiosError: () => false }
    throw new Error(id)
  }, module, module.exports)
  const { assignPerson, changePersonUsers, createPerson, getPersonDetail, queryPersonByUser, queryPersons,
    queryPersonTypes, queryPersonUserCandidates, queryVisiblePersonPositions, updateOrgPerson, queryEligiblePersonPositions } = module.exports
  const person = { name: 'Ada' }
  const positionIds = ['first', 'second']
  await createPerson(positionIds, person, ['account'], undefined, ['org'])
  await updateOrgPerson('org', 'person', positionIds, person)
  await getPersonDetail('person', new AbortController().signal)
  await queryPersons({ orgId: 'org', excludePositionId: 'second' }, { pageIndex: 0 })
  await queryPersons({ excludePositionId: 'second' }, { pageIndex: 0 })
  await queryPersonUserCandidates({ pageIndex: 0 })
  await queryPersonByUser('account', 'second')
  await queryVisiblePersonPositions()
  await queryEligiblePersonPositions(['org', 'other'])
  assert.equal(await changePersonUsers('person', ['first', 'second'], true), 'success')
  assert.equal(await changePersonUsers('person', ['first', 'second'], false), 'success')
  assert.equal(await assignPerson('person', { orgId: 'org', positionId: 'second' }), true)
  await queryPersonTypes()
  const typeIds = ['builtin:owner', 'builtin:shop-staff']
  await createPerson(positionIds, person, [], typeIds, ['org'])
  await updateOrgPerson('org', 'person', undefined, person, [])
  await queryPersons({ orgId: 'org' }, { terms: [
    { terms: [
      { column: 'types', termType: 'all', value: typeIds },
      { column: 'types', termType: 'isnull', type: 'or' },
    ] },
    { column: 'types', termType: 'in', value: ['builtin:visitor'], type: 'and' },
  ] })
  assert.deepEqual(calls, [
    { method: 'POST', url: '/person/_create', data: { positionIds, person, userIds: ['account'], organizationIds: ['org'] } },
    { method: 'PUT', url: '/person/organizations/org/person', data: { positionIds, person } },
    { method: 'GET', url: '/person/person/detail' },
    { method: 'POST', url: '/person/_query/detail', data: { pageIndex: 0, terms: [
      { column: 'id$person-organization', value: ['org'], type: 'and' },
      { column: 'id$person-position$not', value: { positionId: 'second' }, type: 'and' },
    ] } },
    { method: 'POST', url: '/person/_query/detail', data: { pageIndex: 0, terms: [
      { column: 'id$person-position$not', value: { positionId: 'second' }, type: 'and' },
    ] } },
    { method: 'POST', url: '/user/detail/_query', data: { pageIndex: 0, includes: ['id', 'name', 'username', 'linked'] } },
    { method: 'POST', url: '/relation/objects/related/_query', data: {
      subject: { type: 'user', id: 'account' }, relatedType: 'person', relationId: 'user', reverse: true,
      query: { pageIndex: 0, pageSize: 1, includes: ['id', 'name'],
        terms: [{ column: 'id$person-position$not', value: { positionId: 'second' }, type: 'and' }] },
    } },
    { method: 'POST', url: '/position/_query/detail/no-paging', data: {
      paging: false, includes: ['id', 'name', 'orgId'],
      sorts: [{ name: 'name', order: 'asc' }, { name: 'id', order: 'asc' }],
    } },
    { method: 'POST', url: '/person/eligible-positions', data: { organizationIds: ['org', 'other'] } },
    { method: 'POST', url: '/person/person/users/_bind', data: { userIds: ['first', 'second'] } },
    { method: 'POST', url: '/person/person/users/_unbind', data: { userIds: ['first', 'second'] } },
    { method: 'PUT', url: '/person/organizations/org/person/positions/second', data: undefined },
    { method: 'GET', url: '/person/types' },
    { method: 'POST', url: '/person/_create', data: { positionIds, person, userIds: [], typeIds, organizationIds: ['org'] } },
    { method: 'PUT', url: '/person/organizations/org/person', data: { positionIds: undefined, person, typeIds: [] } },
    { method: 'POST', url: '/person/_query/detail', data: { terms: [
      { terms: [
        { terms: [
          { column: 'id$person-type$all', value: typeIds, type: undefined },
          { column: 'id$person-type$none', value: true, type: 'or' },
        ] },
        { column: 'id$person-type', value: ['builtin:visitor'], type: 'and' },
      ] },
      { column: 'id$person-organization', value: ['org'], type: 'and' },
    ] } },
  ])
})

test('real member template keeps the existing create, bind and unbind permission identifiers', () => {
  const filename = new URL('../views/system/Department/user/index.vue', import.meta.url)
  const { descriptor } = parse(readFileSync(filename, 'utf8'))
  const compiled = compileTemplate({ source: descriptor.template.content, filename: filename.pathname, id: 'department-user' })
  assert.deepEqual(compiled.errors, [])
  const permissions = []
  const visit = node => {
    if (node.tag === 'j-permission-button') {
      const binding = node.props.find(prop => prop.name === 'bind' && prop.arg?.content === 'hasPermission')
      permissions.push(binding.exp.loc.source)
    }
    node.children?.forEach(visit)
  }
  visit(descriptor.template.ast)
  assert.deepEqual(permissions, [
    '`${permission}:bind-user`', '`${permission}:bind-user`',
    '`${permission}:bind`', '`${permission}:bind`',
  ])
})

function loadPersonnelHook(filename, api) {
  const path = new URL(`../views/system/Department/person/${filename}.ts`, import.meta.url)
  const { code } = transformSync(readFileSync(path, 'utf8'), { loader: 'ts', format: 'cjs' })
  const apiCode = transformSync(readFileSync(new URL('../api/system/person.ts', import.meta.url), 'utf8'), { loader: 'ts', format: 'cjs' }).code
  const actualApi = { exports: {} }
  new Function('require', 'module', 'exports', apiCode)(name => ({
    '@jetlinks-web/core': { request: {} },
    axios: { isAxiosError: () => false },
  }[name]), actualApi, actualApi.exports)
  const dependencies = {
    vue,
    'vue-i18n': { useI18n: () => ({ t: (key, values) => values?.name ? `${key}: ${values.name}` : key }) },
    '@jetlinks-web/utils': { onlyMessage: () => {} },
    '@jetlinks-web-core/store/auth': { useAuthStore: () => ({ hasPermission: () => true }) },
    '@authentication-manager-ui/api/system/person': { ...actualApi.exports, ...api },
    '@authentication-manager-ui/api/system/department': {
      getTreeData_api: async () => ({ success: true, result: [{ id: 'org', name: 'Org One' }, { id: 'other', name: 'Org Two' }] }),
    },
    './permissions': { personPermissions: {} },
    './usePersonCandidateOptions': { candidatePageSize: 30 },
  }
  const module = { exports: {} }
  new Function('require', 'module', 'exports', code)(name => dependencies[name], module, module.exports)
  return module.exports[filename]
}

test('position choices are loaded after organization selection and the write keeps the two relations separate', async () => {
  const selected = [
    { id: 'local', name: 'Manager', orgName: 'Org One' },
    { id: 'foreign', name: 'Manager', orgName: 'Org Two' },
  ]
  const requests = []
  const usePersonForm = loadPersonnelHook('usePersonForm', {
    queryEligiblePersonPositions: async ids => {
      assert.deepEqual(ids, ['org', 'other'])
      return { success: true, result: selected }
    },
    searchPersonUserCandidates: async () => ({ result: { total: 2, data: [
      { id: 'linked', username: 'linked-account', linked: true },
      { id: 'free', username: 'free-account', linked: false },
    ] } }),
    createPerson: async (...args) => { requests.push(args); return { success: true } },
  })
  const scope = vue.effectScope()
  try {
    const form = scope.run(() => usePersonForm(undefined, { orgId: '', positions: [] }, () => {}, () => []))
    assert.deepEqual(form.positionOptions.value, [])
    form.draft.organizationIds = ['org', 'other']
    await vue.nextTick()
    assert.deepEqual(form.positionOptions.value.map(({ label }) => label), ['Org One / Manager', 'Org Two / Manager'])
    assert.deepEqual(form.draft.positionIds, [])
    const users = await form.findUsers('', 0)
    assert.deepEqual(users.data.map(({ value, disabled }) => [value, disabled]), [['linked', true], ['free', false]])
    form.draft.name = 'Ada'
    form.draft.positionIds.push('local', 'foreign')
    form.accountMode.value = 'existing'
    form.draft.userIds = ['free']
    await form.submit()
    assert.deepEqual(requests[0], [
      ['local', 'foreign'], { name: 'Ada', telephone: '', email: '', description: '' }, ['free'], undefined,
      ['org', 'other'], undefined,
    ])
  } finally {
    scope.stop()
  }
})

test('editing profile labels only shows available IDs and distinguishes unchanged, replace and clear', async () => {
  const writes = []
  const usePersonForm = loadPersonnelHook('usePersonForm', {
    updatePersonProfile: async (...args) => { writes.push(args); return true },
  })
  const scope = vue.effectScope()
  try {
    const customer = { id: 'cloud-jetlinks:customer', name: 'Customer' }
    const manager = { id: 'cloud-jetlinks:project-manager', name: 'Project Manager' }
    const person = { id: 'person', name: 'Ada', positionIds: ['local'],
      types: [{ id: 'builtin:owner', name: 'Owner' }, customer] }
    const types = vue.ref()
    const form = scope.run(() => usePersonForm(person, { orgId: 'org', positions: [] }, () => {}, () => types.value))
    assert.deepEqual(form.selectedTypeIds.value, [])
    types.value = [customer, manager]
    assert.deepEqual(form.selectedTypeIds.value, [customer.id])
    assert.deepEqual(form.historicalTypes.value.map(type => type.id), ['builtin:owner'])
    await form.submit()
    assert.equal(writes[0][4], undefined)
    assert.equal(writes[0][5], undefined)
    form.selectedTypeIds.value = [manager.id]
    await form.submit()
    assert.deepEqual(writes[1][4], [manager.id])
    assert.deepEqual(writes[1][5], [customer.id])
    form.selectedTypeIds.value = []
    await form.submit()
    assert.deepEqual(writes[2][4], [])
    assert.deepEqual(writes[2][5], [customer.id])
  } finally {
    scope.stop()
  }
})

test('stale classification changes keep the editor open and preserve the submitted selection', async () => {
  let saved = false
  const usePersonForm = loadPersonnelHook('usePersonForm', {
    updatePersonProfile: async () => 'conflict',
  })
  const scope = vue.effectScope()
  try {
    const history = { id: 'retired', name: 'Retired', writable: false }
    const person = { id: 'p', name: 'Ada', types: [history] }
    const form = scope.run(() => usePersonForm(person, { orgId: '', positions: [] },
      () => { saved = true }, () => [{ id: 'employee', name: 'Employee' }]))
    form.selectedTypeIds.value = ['employee']
    await form.submit()
    assert.equal(saved, false)
    assert.equal(form.saveError.value, 'Department.person.profileConflict')
    assert.deepEqual(form.selectedTypeIds.value, ['employee'])
    assert.deepEqual(form.historicalTypes.value, [history])
  } finally {
    scope.stop()
  }
})

test('adding a person from a specific organization preselects it; adding from all organizations requires a selection', async () => {
  const reads = []
  const writes = []
  const usePersonForm = loadPersonnelHook('usePersonForm', {
    queryEligiblePersonPositions: async ids => {
      reads.push(ids)
      return { success: true, result: [{ id: 'position', name: 'Operator', orgId: ids[0] }] }
    },
    createPerson: async (...args) => { writes.push(args); return { success: true } },
  })
  const scope = vue.effectScope()
  try {
    const types = [{ id: 'owner', name: 'Owner' }, { id: 'visitor', name: 'Visitor' }]
    const all = scope.run(() => usePersonForm(undefined, { orgId: '', positions: [] }, () => {}, () => types))
    const specific = scope.run(() => usePersonForm(undefined, { orgId: 'org', positions: [] }, () => {}, () => types))
    await vue.nextTick()
    assert.deepEqual(all.draft.organizationIds, [])
    assert.deepEqual(all.positionOptions.value, [])
    await all.submit()
    assert.deepEqual(writes, [])
    assert.deepEqual(specific.draft.organizationIds, ['org'])
    assert.deepEqual(reads, [['org']])
    assert.equal(specific.positionOptions.value.length, 1)

    all.draft.name = 'Ada'
    all.draft.organizationIds = ['org', 'other']
    all.selectedTypeIds.value = ['owner', 'visitor']
    await new Promise(resolve => setImmediate(resolve))
    assert.deepEqual(reads.at(-1), ['org', 'other'])
    await all.submit()
    assert.deepEqual(writes[0][3], ['owner', 'visitor'])
    assert.deepEqual(writes[0][4], ['org', 'other'])
    assert.equal(writes[0][1].description, '')

    specific.draft.positionIds = ['position']
    specific.draft.organizationIds = []
    assert.deepEqual(specific.draft.positionIds, [])
    assert.deepEqual(specific.positionOptions.value, [])
  } finally {
    scope.stop()
  }
})

test('adding an existing account resolves its personnel record before adding the target position', async () => {
  const requests = []
  const usePersonTransfer = loadPersonnelHook('usePersonTransfer', {
    queryPersons: async (scope) => {
      assert.deepEqual(scope, { excludePositionId: 'target' })
      return { result: { data: [], total: 0 } }
    },
    queryPersonByUser: async (...args) => {
      requests.push(args)
      return { result: { data: [{ id: 'existing-person' }] } }
    },
    assignPerson: async (...args) => { requests.push(args); return true },
  })
  const scope = vue.effectScope()
  try {
    const context = { orgId: 'target-org', positionId: 'target' }
    const modal = scope.run(() => usePersonTransfer(context, () => {}))
    await modal.findPeople('', 0)
    modal.source.value = 'user'
    await vue.nextTick()
    modal.selected.value = 'existing-account'
    await modal.submit()
    assert.deepEqual(requests, [['existing-account', 'target'], ['existing-person', context]])
  } finally {
    scope.stop()
  }
})

test('synchronizing an existing organization menu preserves settings and saves all related assets', () => {
  const saved = structuredClone(department)
  saved.assetType = 'organization'
  delete saved.assetTypes
  saved.sortIndex = 77
  saved.options = { show: true }
  saved.buttons = [{ id: 'bind-user', permissions: [{ permission: 'organization', actions: ['bind-user'] }] }]
  const { drafts } = createMenuDrafts([department], [saved])
  const synced = synchronizeMenuDefinitions(drafts, [department])
  const payload = buildMenuPayloads(synced, []).iot.find(menu => menu.id === department.id)
  assert.equal(payload.owner, 'iot')
  assert.equal(payload.options.show, true)
  assert.equal(payload.sortIndex, 77)
  assert.deepEqual(payload.assetTypes, ['organization', 'user', 'role', 'roleGroup', 'person'])
  assert.equal(payload.buttons.some(item => item.id === 'add-user'), false)
  assert.equal(permits(payload.buttons.find(item => item.id === 'bind-user'), 'role-group', 'query'), true)
  assert.equal(permits(payload.buttons.find(item => item.id === 'bind-user'), 'user', 'save'), true)
  assert.equal(permits(payload.buttons.find(item => item.id === 'bind-person-user'), 'person', 'save'), true)
  assert.equal(permits(payload.buttons.find(item => item.id === 'delete-person'), 'person', 'delete'), true)
  assert.equal(saved.buttons.length, 1)
  assert.equal(saved.assetTypes, undefined)
})
