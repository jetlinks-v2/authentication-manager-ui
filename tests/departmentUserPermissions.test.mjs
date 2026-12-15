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
  assert.match(descriptor.template.content, /<Person v-else-if="tab.key === 'person'" :key="departmentId" :org-id="departmentId"\s*\/>/)
  assert.match(descriptor.template.content, /<Information v-else-if="tab.key === 'information'" ref="information" :id="departmentId"/)
  assert.match(descriptor.scriptSetup.content, /tab.key === 'information' \|\| tab.key === 'person'/)
  assert.match(descriptor.template.content, /<Position\s+v-if="tab.key === 'position'"\s+:parentId="departmentId"/)
  assert.match(descriptor.template.content, /:department-id="departmentId"/)
  assert.doesNotMatch(descriptor.template.content, /<User\b/)
})

test('position details opens people management and allows an empty role selection', () => {
  const filename = new URL('../views/system/Department/positions/Detail/index.vue', import.meta.url)
  const { descriptor } = parse(readFileSync(filename, 'utf8'))
  assert.match(descriptor.scriptSetup.content, /key: 'person'/)
  assert.match(descriptor.scriptSetup.content, /formModel.roles \?\? \[\]/)
  assert.match(descriptor.template.content, /:position-id="formModel.id"/)
  assert.doesNotMatch(descriptor.template.content, /<User\b/)
  assert.doesNotMatch(descriptor.template.content.match(/<a-form-item\s+name="roles"[^>]*>/)?.[0] ?? '', /required/)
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
  assert.match(template, /v-if="canDelete"/)
  assert.match(template, /:has-permission="personPermissions.delete"/)
  assert.match(template, /title: t\('Department.person.deleteConfirm', \{ name: person.name \}\)/)
  assert.match(template, /onConfirm: \(\) => removePerson\(person\)/)
  assert.deepEqual(compileTemplate({ source: template, filename: filename.pathname, id: 'department-person' }).errors, [])
})

test('the personnel editor submits all selected positions and adding to a position uses the additive endpoint', async () => {
  const formFile = new URL('../views/system/Department/person/PersonForm.vue', import.meta.url)
  const { descriptor } = parse(readFileSync(formFile, 'utf8'))
  assert.match(descriptor.template.content, /v-model:value="draft.positionIds" mode="multiple"/)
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
    queryPersonUserCandidates, queryVisiblePersonPositions, updateOrgPerson } = module.exports
  const person = { name: 'Ada' }
  const positionIds = ['first', 'second']
  await createPerson(positionIds, person, ['account'])
  await updateOrgPerson('org', 'person', positionIds, person)
  await getPersonDetail('person', new AbortController().signal)
  await queryPersons({ orgId: 'org', excludePositionId: 'second' }, { pageIndex: 0 })
  await queryPersons({ excludePositionId: 'second' }, { pageIndex: 0 })
  await queryPersonUserCandidates({ pageIndex: 0 })
  await queryPersonByUser('account', 'second')
  await queryVisiblePersonPositions()
  assert.equal(await changePersonUsers('person', ['first', 'second'], true), 'success')
  assert.equal(await changePersonUsers('person', ['first', 'second'], false), 'success')
  assert.equal(await assignPerson('person', { orgId: 'org', positionId: 'second' }), true)
  assert.deepEqual(calls, [
    { method: 'POST', url: '/person/_create', data: { positionIds, person, userIds: ['account'] } },
    { method: 'PUT', url: '/person/organizations/org/person', data: { positionIds, person } },
    { method: 'GET', url: '/person/person/detail' },
    { method: 'POST', url: '/person/_query/detail', data: { pageIndex: 0, terms: [
      { column: 'id$person-position', value: { orgId: 'org', positionId: undefined }, type: 'and' },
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
    { method: 'POST', url: '/person/person/users/_bind', data: { userIds: ['first', 'second'] } },
    { method: 'POST', url: '/person/person/users/_unbind', data: { userIds: ['first', 'second'] } },
    { method: 'PUT', url: '/person/organizations/org/person/positions/second', data: undefined },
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
    './permissions': { personPermissions: {} },
    './usePersonCandidateOptions': { candidatePageSize: 30 },
  }
  const module = { exports: {} }
  new Function('require', 'module', 'exports', code)(name => dependencies[name], module, module.exports)
  return module.exports[filename]
}

test('new personnel can add a visible position in another organization and marks linked accounts unavailable', async () => {
  const selected = [
    { id: 'local', name: 'Manager', orgName: 'Org One' },
    { id: 'foreign', name: 'Manager', orgName: 'Org Two' },
  ]
  const requests = []
  const usePersonForm = loadPersonnelHook('usePersonForm', {
    queryVisiblePersonPositions: async () => ({ success: true, result: selected }),
    searchPersonUserCandidates: async () => ({ result: { total: 2, data: [
      { id: 'linked', username: 'linked-account', linked: true },
      { id: 'free', username: 'free-account', linked: false },
    ] } }),
    createPerson: async (...args) => { requests.push(args); return { success: true } },
  })
  const scope = vue.effectScope()
  try {
    const form = scope.run(() => usePersonForm(undefined, { orgId: 'org', positionId: 'local', positions: [] }, () => {}))
    await vue.nextTick()
    assert.deepEqual(form.positionOptions.value.map(({ label, disabled }) => [label, disabled]), [
      ['Org One / Manager', true], ['Org Two / Manager', false],
    ])
    assert.deepEqual(form.draft.positionIds, ['local'])
    const users = await form.findUsers('', 0)
    assert.deepEqual(users.data.map(({ value, disabled }) => [value, disabled]), [['linked', true], ['free', false]])
    form.draft.name = 'Ada'
    form.draft.positionIds.push('foreign')
    form.draft.userIds = ['free']
    await form.submit()
    assert.deepEqual(requests[0], [
      ['local', 'foreign'], { name: 'Ada', telephone: '', email: '', description: '' }, ['free'],
    ])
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
