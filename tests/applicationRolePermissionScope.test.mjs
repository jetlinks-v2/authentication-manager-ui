import assert from 'node:assert/strict'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'

// Keep the role hook, API wrappers and shared editor real; replace only HTTP, notifications and app context.
const loadRoleModule = environment => build({
  stdin: {
    contents: `
      export * from './views/application-center/ProjectApplication/applicationRolePermissionScope';
      export { useApplicationRoleManagement } from './views/application-center/ProjectApplication/Detail/components/useApplicationRoleManagement';
      export { readRoleMenuBindings } from './views/application-center/ProjectApplication/roleMenuBindings';
      export { useRolePermission } from './views/system/Role/Detail/Permission/useRolePermission';
      export { useMenuAssetPermissionEditor } from '@jetlinks-web-core/hooks';
      export { reactive, ref, effectScope, nextTick } from 'vue';
      export { http } from '@jetlinks-web/core';
      export { notifications } from '@jetlinks-web/utils';
    `,
    resolveDir: fileURLToPath(new URL('..', import.meta.url)),
  },
  bundle: true,
  write: false,
  format: 'esm',
  define: { 'import.meta.env': JSON.stringify({ VITE_APP_ENVIRONMENT: environment }) },
  plugins: [{
    name: 'application-role-boundaries',
    setup(plugin) {
      plugin.onResolve({ filter: /^vue$/ }, () => ({ path: import.meta.resolve('vue'), external: true }))
      plugin.onResolve({ filter: /^@jetlinks-web-core\/hooks$/ }, () => ({
        path: fileURLToPath(new URL('../../../jetlinks-web-core/src/hooks/useMenuAssetPermissionEditor.ts', import.meta.url)),
      }))
      plugin.onResolve({ filter: /^(@jetlinks-web\/core|@jetlinks-web\/utils|vue-i18n|vue-router|@jetlinks-web-core\/utils\/utils|@authentication-manager-ui\/api\/system\/menu)$/ }, args => ({
        path: args.path, namespace: 'fixture',
      }))
      plugin.onLoad({ filter: /.*/, namespace: 'fixture' }, args => ({ contents: {
        '@jetlinks-web/core': `
          export const http = { calls: [], handler: null };
          const call = (method, url, data, config) => {
            http.calls.push({ method, url, data: structuredClone(data), config });
            return http.handler(method, url, data, config);
          };
          export const request = Object.fromEntries(['get', 'post', 'put', 'patch', 'remove'].map(method =>
            [method, (...args) => call(method, ...args)]));
        `,
        '@jetlinks-web/utils': `export const notifications = []; export const onlyMessage = (...args) => notifications.push(args);`,
        'vue-router': `export const useRoute = () => ({ params: { id: 'a' } }); export const useRouter = () => ({});`,
        'vue-i18n': `export const useI18n = () => ({ t: (key, params) => params?.menu
          ? [key, params.menu, params.asset].join('|') : key + (params?.name || '') });`,
        '@jetlinks-web-core/utils/utils': `export const isNoCommunity = true;`,
        '@authentication-manager-ui/api/system/menu': `export const getAssetsType = async () => ({ result: [{ id: 'device', name: '设备' }] });`,
      }[args.path] }))
    },
  }],
}).then(({ outputFiles }) => import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].text).toString('base64')}`))
const saas = await loadRoleModule('saas')
const { getApplicationRoleMenuCandidates, intersectRoleAssetPolicies, resolveApplicationRolePermissionScope, buildApplicationRolePermissionGrant, useMenuAssetPermissionEditor,
  readRoleMenuBindings, reactive, ref, effectScope, nextTick, http, notifications } = saas

const copy = value => structuredClone(value)
const menu = (id, extra = {}) => ({ id, name: id, owner: 'app', granted: true, buttons: [], ...extra })
const button = (id, granted = true) => ({ id, name: id, granted })
const policy = (supportId, extra = {}) => ({ assetType: 'device', accesses: [{ supportId }], ...extra })
const deviceMenu = (extra = {}) => menu('device', {
  assetTypes: ['device'], buttons: [button('view'), button('save')],
  assetAccesses: [{ assetType: 'device', supportId: 'ignore', granted: true }], ...extra,
})
const flush = async () => { await new Promise(resolve => setImmediate(resolve)); await nextTick() }
const deferred = () => {
  let resolve, reject
  const promise = new Promise((yes, no) => { resolve = yes; reject = no })
  return { promise, resolve, reject }
}
const flatten = menus => menus.flatMap(item => [item, ...flatten(item.children || [])])

function resolve(input = {}) {
  const sources = {
    isExternal: false, currentUserMenus: [deviceMenu()], templateMenus: [deviceMenu()],
    applicationMenus: input.templateMenus || [deviceMenu()],
    roleMenus: [deviceMenu()], effectiveAssetAccesses: [policy('tenant')], ...input,
  }
  return resolveApplicationRolePermissionScope({ ...sources, candidates: getApplicationRoleMenuCandidates(sources) })
}
function editorFor(scope) {
  const editor = useMenuAssetPermissionEditor({ defaultSupportIds: ['creator'] })
  editor.reset(scope)
  return editor
}

function fixture(t, { external = false, entry = 'system', runtime = saas } = {}) {
  const { http, notifications, useApplicationRoleManagement, useRolePermission } = runtime
  http.calls = []
  notifications.length = 0
  const api = {
    template: { menus: [deviceMenu()], assetAccesses: [policy('ignore')] },
    catalog: [{ assetType: 'device', accesses: [{ supportId: 'business_application' },
      { supportId: 'tenant', name: '当前租户' }, { supportId: 'ignore', name: '全部数据' }] }],
    applicationMenus: null, applicationFailure: false,
    userMenus: [deviceMenu()],
    roles: { a: { menus: [deviceMenu({ buttons: [button('view')] })], assetAccesses: [policy('ignore')] },
      b: { menus: [deviceMenu({ buttons: [button('save')] })], assetAccesses: [policy('ignore')] } },
    writes: [], beforeTemplate: null, templateFailure: null, beforeSave: null, saveFailure: null,
  }
  http.handler = async (method, url, data) => {
    if (method === 'get' && url === '/business-application-template/template/menus') {
      if (api.beforeTemplate) await api.beforeTemplate()
      if (api.templateFailure === 'throw') throw new Error('offline')
      if (api.templateFailure) return { success: false, message: api.templateFailure }
      return { success: true, result: copy(api.template) }
    }
    if (method === 'post' && url === '/menu/user-own/tree') return { success: true, result: copy(api.userMenus) }
    if (method === 'post' && url === '/menu/asset-accesses/grantable') return { success: true, result: copy(api.catalog) }
    if (method === 'get' && url === '/business-application/app/menus') return api.applicationFailure
      ? { success: false } : { success: true, result: { menus: copy(api.applicationMenus || api.template.menus),
        assetAccesses: copy(api.template.assetAccesses) } }
    const relation = url.match(/^\/business-application\/app\/roles\/(a|b)\/menus\/_query$/)
    if (method === 'post' && relation) {
      if (api.bindingPage) return api.bindingPage(data.pageIndex, relation[1])
      const dataRows = flatten(api.roles[relation[1]].menus).filter(m => m.granted === true)
        .map(m => ({ menuId: m.id, buttons: (m.buttons || []).map(b => ({ id: b.id, granted: b.granted === true })) }))
      return { success: true, result: { total: dataRows.length, data: dataRows } }
    }
    const role = url.match(/^\/business-application\/app\/roles\/(a|b)\/menus\/_grant(\/detail)?$/)
    if (method === 'get' && role?.[2]) return { success: true, result: copy(api.roles[role[1]]) }
    if (method === 'put' && role && !role[2]) {
      api.writes.push({ roleId: role[1], data: copy(data) })
      if (api.beforeSave) await api.beforeSave()
      if (api.saveFailure === 'throw') throw new Error('save offline')
      if (api.saveFailure) return { success: false, message: api.saveFailure }
      // Match MenuGrantService's replacement boundary: owners come from every submitted node,
      // while only granted nodes become bindings. Empty menus alone do not delete an owner's bindings.
      const owners = new Set(data.menus.map(menu => menu.owner).filter(Boolean))
      api.roles[role[1]] = { menus: copy([
        ...api.roles[role[1]].menus.filter(menu => menu.owner && !owners.has(menu.owner)),
        ...data.menus.filter(menu => menu.granted),
      ]), assetAccesses: copy(data.assetAccesses ?? api.roles[role[1]].assetAccesses) }
      return { success: true }
    }
    throw new Error(`Unexpected HTTP ${method} ${url}`)
  }
  const scope = effectScope()
  t.after(() => scope.stop())
  const props = reactive({ roles: [{ id: 'a', name: '角色A' }, { id: 'b', name: '角色B' }], users: [],
    scope: { applicationId: 'app', templateId: 'template', isExternal: external } })
  const state = scope.run(() => {
    if (entry === 'detail') return useApplicationRoleManagement(props, () => {})
    // Existing data-permission tests exercise the actual system role page entry and its default mode.
    const activeRoleId = ref('a')
    const system = useRolePermission({ get application() {
      return { scope: props.scope, role: props.roles.find(role => role.id === activeRoleId.value) }
    } })
    return { ...system.permissions, activeRoleId }
  })
  return { api, props, state, stop: () => scope.stop() }
}

function assertPolicy(payload, supportId) {
  assert.deepEqual(payload.assetAccesses.map(item => item.accesses.map(access => access.supportId)), [[supportId]])
  assert.deepEqual(payload.menus.find(item => item.id === 'device').assetAccesses,
    [{ assetType: 'device', supportId, granted: true }])
}

test('intersects menu IDs and buttons while retaining template metadata and mixed tree hierarchy', () => {
  const input = {
    templateMenus: [menu('root', { granted: false, buttons: [button('admin')] }),
      deviceMenu({ parentId: 'root', name: '模板设备', buttons: [button('view'), button('save'), button('delete', false)] }),
      menu('template-only'), menu('empty-ancestor', { granted: false })],
    currentUserMenus: [menu('root', { granted: false, children: [deviceMenu({ name: '用户设备', buttons: [button('view'), button('delete')] })] }),
      menu('published-only'), menu('empty-ancestor', { granted: false })],
    roleMenus: [deviceMenu(), menu('published-only')],
  }
  const before = copy(input)
  const result = resolve(input)
  assert.deepEqual(flatten(result.menus).map(item => item.id), ['root', 'device'])
  assert.equal(result.menus[0].buttons.length, 0)
  assert.equal(result.menus[0].children[0].name, '模板设备')
  assert.deepEqual(result.menus[0].children[0].buttons.map(item => item.id), ['view'])
  assert.deepEqual(input, before)
})

test('current application menus exclude other candidates even when user and template both allow them', () => {
  const result = resolve({ templateMenus: [deviceMenu(), menu('other-app')],
    currentUserMenus: [deviceMenu(), menu('other-app')], applicationMenus: [deviceMenu()] })
  assert.deepEqual(flatten(result.menus).map(item => item.id), ['device'])
  assert.deepEqual(resolve({ applicationMenus: [] }).menus, [])
})

test('data display uses effective values and never editor defaults or unsaved role changes', async t => {
  const { api, state } = fixture(t); await flush()
  assert.equal(state.inheritedAssetOptions.value.device[0].value, 'ignore')
  assert.equal(state.inheritedAssetOptions.value.device[0].label, '全部数据')
  state.editor.setAssetAccess('device', 'creator')
  assert.equal(state.inheritedAssetOptions.value.device[0].value, 'ignore')
  api.template.assetAccesses = [policy('business_application')]
  await state.loadPermissions()
  assert.equal(state.inheritedAssetOptions.value.device[0].label, 'Role.application.applicationData')
  await state.savePermissions()
  assertPolicy(api.writes[0].data, 'business_application')
  api.template.assetAccesses = []
  await state.loadPermissions()
  assert.equal(state.inheritedAssetOptions.value.device, undefined)
})

test('application scope is refreshed before saving and application query failure blocks grants', async t => {
  const { api, state } = fixture(t); await flush()
  api.applicationFailure = true
  await state.savePermissions()
  assert.equal(api.writes.length, 0)
  await state.loadPermissions()
  assert.equal(state.initialized.value, false); assert.equal(state.permissionError.value, true)
  api.applicationFailure = false; api.applicationMenus = []
  await state.loadPermissions()
  assert.equal(state.initialized.value, true); assert.deepEqual(state.editor.flatMenus.value, [])
})

test('effective policies exclude unrelated asset types and preserve configuration for the selected type', () => {
  const templatePolicies = [policy('tenant', { options: { scopeStrategy: 'SELECT' } }),
    { assetType: 'space', accesses: [{ supportId: 'tenant', configuration: { id: 'project' } }] }]
  const result = resolve({
    currentUserMenus: [deviceMenu({ assetAccesses: [{ assetType: 'device', supportId: 'creator' }] })],
    effectiveAssetAccesses: templatePolicies,
  })
  const editor = editorFor(result)
  assert.equal(editor.visibleAssets.value[0].selectedSupportId, 'tenant')
  const payload = buildApplicationRolePermissionGrant(editor.getSnapshot(), result)
  assert.deepEqual(payload.assetAccesses, [templatePolicies[0]])
  assert.deepEqual(payload.menus[0].assetAccesses, [{ assetType: 'device', supportId: 'tenant', granted: true }])
  payload.assetAccesses[0].accesses[0].supportId = 'ignore'
  assert.equal(templatePolicies[0].accesses[0].supportId, 'tenant')
})

test('empty template policies clear both independent and menu policies instead of reviving role all or defaults', () => {
  const result = resolve({ effectiveAssetAccesses: [] })
  const payload = buildApplicationRolePermissionGrant(editorFor(result).getSnapshot(), result)
  assert.deepEqual(payload.assetAccesses, [])
  assert.ok(payload.menus.every(menu => !menu.granted && !menu.assetAccesses.length))
})

test('internal roles exclude open-api and external candidates still respect the intersection', () => {
  const apiMenu = menu('api', { owner: 'iot', showPage: ['open-api'], buttons: [button('invoke')] })
  const input = { currentUserMenus: [deviceMenu(), apiMenu], templateMenus: [deviceMenu(), apiMenu, menu('template-only')] }
  assert.deepEqual(resolve(input).menus.map(item => item.id), ['device'])
  assert.deepEqual(resolve({ ...input, isExternal: true }).menus.map(item => item.id), ['device', 'api'])
})

test('role A is saved with tenant after the template changes from all while the page stays open', async t => {
  const { api, state } = fixture(t)
  await flush()
  assert.equal(state.initialized.value, true)
  assert.equal(state.editor.visibleAssets.value[0].selectedSupportId, 'ignore')
  state.editor.toggleButton(state.editor.menuTree.value[0], state.editor.menuTree.value[0].buttons[1], true)
  api.template.assetAccesses = [policy('tenant', { options: { scopeStrategy: 'SELECT' } })]
  await state.savePermissions()
  assert.equal(api.writes.length, 1)
  assertPolicy(api.writes[0].data, 'tenant')
  assert.deepEqual(api.writes[0].data.assetAccesses, api.template.assetAccesses)
  assert.deepEqual(api.writes[0].data.menus[0].buttons.map(item => item.id), ['view', 'save'])
  assertPolicy(api.roles.a, 'tenant')
  assert.equal(state.editor.visibleAssets.value[0].selectedSupportId, 'tenant')
  assert.equal(notifications.length, 1)
  assert.equal(http.calls.filter(call => call.url.endsWith('/template/menus')).length, 3)
  assert.equal(http.calls.filter(call => call.url.endsWith('/asset-accesses/grantable')).length, 3)
  const applicationCalls = http.calls.filter(call => call.url === '/business-application/app/menus')
  assert.equal(applicationCalls.length, 3)
  assert.ok(applicationCalls.every(call => call.config.applicationScope === false))
  assert.deepEqual(http.calls.find(call => call.url === '/menu/user-own/tree').data,
    { paging: false, terms: [{ column: 'owner', value: 'app' }] })
  assert.deepEqual(http.calls.find(call => call.method === 'put').config, { applicationScope: false })
})

test('reopening an old role uses the latest template and saving a cleared template removes old policies', async t => {
  const { api, state } = fixture(t)
  api.template.assetAccesses = [policy('tenant')]
  await flush()
  await state.loadPermissions()
  assert.equal(state.editor.visibleAssets.value[0].selectedSupportId, 'tenant')
  assert.equal(api.roles.a.assetAccesses[0].accesses[0].supportId, 'ignore')
  api.template.assetAccesses = []
  await state.savePermissions()
  assert.deepEqual(api.roles.a.assetAccesses, [])
  assert.deepEqual(api.roles.a.menus, [])
})

test('saving rechecks removed menus and buttons without selecting newly available menus', async t => {
  const { api, state } = fixture(t)
  api.template.menus.push(menu('removed'), menu('user-revoked'))
  api.userMenus.push(menu('removed'), menu('user-revoked'), menu('new'))
  await flush()
  await state.loadPermissions()
  state.editor.setMenusChecked(state.editor.menuTree.value, true)
  api.template.menus = [deviceMenu({ buttons: [button('view')] }), menu('new'), menu('user-revoked')]
  api.userMenus = [deviceMenu(), menu('new')]
  await state.savePermissions()
  assert.deepEqual(api.writes[0].data.menus.filter(item => item.granted).map(item => item.id), ['device'])
  assert.deepEqual(api.writes[0].data.menus[0].buttons.map(item => item.id), ['view'])
  assert.equal(state.editor.menuTree.value.find(item => item.id === 'new').granted, false)
})

test('failed refreshes never submit stale policies and preserve the draft for retry', async t => {
  const { api, state } = fixture(t)
  await flush()
  state.editor.setMenusChecked(state.editor.menuTree.value, true)
  const draft = state.editor.getSnapshot()
  for (const failure of ['throw', 'denied']) {
    api.templateFailure = failure
    await state.savePermissions()
    assert.equal(api.writes.length, 0)
    assert.deepEqual(state.editor.getSnapshot(), draft)
    assert.equal(state.savingPermissions.value, false)
    assert.equal(notifications.length, 0)
  }
  api.templateFailure = null
  api.template.assetAccesses = [policy('tenant')]
  await state.savePermissions()
  assertPolicy(api.roles.a, 'tenant')
})

test('save rejection reports no success and keeps legal menu edits for retry', async t => {
  const { api, state } = fixture(t)
  await flush()
  state.editor.setMenusChecked(state.editor.menuTree.value, true)
  api.template.assetAccesses = [policy('tenant')]
  for (const failure of ['throw', 'denied']) {
    api.saveFailure = failure
    await state.savePermissions()
    assert.equal(notifications.length, 0)
    assert.deepEqual(state.editor.getSnapshot().menus[0].buttons.map(item => item.id), ['view', 'save'])
  }
  api.saveFailure = null
  await state.savePermissions()
  assertPolicy(api.roles.a, 'tenant')
})

test('switching role during the template refresh cancels the stale save', async t => {
  const { api, state } = fixture(t)
  await flush()
  const gate = deferred()
  api.beforeTemplate = () => gate.promise
  const saving = state.savePermissions()
  state.activeRoleId.value = 'b'
  await nextTick()
  gate.resolve()
  await saving
  await flush()
  assert.equal(api.writes.length, 0)
  assert.deepEqual(state.editor.getSnapshot().menus[0].buttons.map(item => item.id), ['save'])
})

test('a pending write stays on its captured role and cannot overwrite the next role view', async t => {
  const { api, state } = fixture(t)
  await flush()
  const gate = deferred()
  api.beforeSave = () => gate.promise
  const saving = state.savePermissions()
  await flush()
  assert.equal(api.writes[0].roleId, 'a')
  state.activeRoleId.value = 'b'
  await flush()
  gate.resolve()
  await saving
  assert.deepEqual(state.editor.getSnapshot().menus[0].buttons.map(item => item.id), ['save'])
  assert.equal(notifications.length, 0)
})

test('duplicate clicks are ignored and disposing during refresh prevents a write', async t => {
  const { api, state, stop } = fixture(t)
  await flush()
  const gate = deferred()
  api.beforeTemplate = () => gate.promise
  const saving = state.savePermissions()
  await state.savePermissions()
  assert.equal(http.calls.filter(call => call.url.endsWith('/template/menus')).length, 2)
  stop()
  gate.resolve()
  await saving
  assert.equal(api.writes.length, 0)
})

test('external application role display continues to skip menu permission reads and writes', async t => {
  const { state } = fixture(t, { external: true, entry: 'detail' })
  await flush()
  await state.savePermissions()
  assert.deepEqual(http.calls, [])
  assert.equal(state.initialized.value, false)
})


test('navigation ancestors stay ungranted in the payload even when the editor selects a child', () => {
  const result = resolve({
    templateMenus: [menu('root', { granted: false }), deviceMenu({ parentId: 'root' })],
    currentUserMenus: [menu('root', { granted: false, children: [deviceMenu()] })],
  })
  const editor = editorFor(result)
  assert.equal(editor.menuTree.value[0].granted, true)
  const payload = buildApplicationRolePermissionGrant(editor.getSnapshot(), result)
  assert.equal(payload.menus.find(menu => menu.id === 'root').granted, false)
  assert.equal(payload.menus.find(menu => menu.id === 'device').granted, true)
})

test('revoking every menu or losing the entire intersection still removes prior owner bindings', async t => {
  const { api, state } = fixture(t)
  await flush()
  state.editor.setMenusChecked(state.editor.menuTree.value, false)
  await state.savePermissions()
  assert.deepEqual(api.roles.a.menus, [])
  assert.equal(api.writes[0].data.menus[0].owner, 'app')
  assert.equal(api.writes[0].data.menus[0].granted, false)
  state.editor.setMenusChecked(state.editor.menuTree.value, true)
  await state.savePermissions()
  assert.equal(api.roles.a.menus.length, 1)
  api.userMenus = []
  await state.savePermissions()
  assert.deepEqual(api.roles.a.menus, [])
})


const notificationPolicy = (assetType, ...ids) => ({ assetType, accesses: ids.map(supportId => ({ supportId })) })

test('notification candidates respect explicit template limits, wildcard fallback and server priorities', () => {
  const assetType = 'notifyConfig'
  const channel = menu('alarm-center-visual', { assetTypes: [assetType], assetAccesses: [
    { supportId: 'tenant', priority: 100 }, { supportId: 'peer', priority: 100 }, { supportId: 'wider', priority: 200 },
  ] })
  const tenant = notificationPolicy(assetType, 'tenant')
  const wildcard = notificationPolicy('*', 'ignore')
  const intersect = (...template) => intersectRoleAssetPolicies([channel], template, [tenant])
  assert.deepEqual(intersect(wildcard), [tenant])
  assert.deepEqual(intersect(wildcard, notificationPolicy(assetType)), [])
  assert.deepEqual(intersect(wildcard, notificationPolicy(assetType, 'peer')), [])
  assert.deepEqual(intersect(notificationPolicy(assetType, 'wider')), [tenant])
  assert.deepEqual(intersect(notificationPolicy(assetType, 'unknown')), [])
  assert.deepEqual(intersect({ assetType, accesses: [{ supportId: 'ignore', configuration: { id: 'a' } }] }), [])
})

for (const entry of ['detail', 'system']) {
  test(`${entry} saves a common notifyConfig scope even when the front end prefers tenant`, async t => {
    const { api, state } = fixture(t, { entry }); await flush()
    const alarm = menu('alarm-center-visual', { assetTypes: ['aiTriggerTask', 'notifyConfig'] })
    const ai = menu('ai-search-hub', { assetType: 'aiAgent' })
    const task = { assetType: 'aiTriggerTask', accesses: [{ supportId: 'creator' }] }
    const agent = { assetType: 'aiAgent', accesses: [{ supportId: 'org' }] }
    const notify = { ...notificationPolicy('notifyConfig', 'ignore'), options: { scopeStrategy: 'SELECT' } }
    api.template = { menus: [alarm, ai], assetAccesses: [task, agent, notify] }
    api.userMenus = [alarm, ai]
    api.catalog = [task, agent, notificationPolicy('notifyConfig', 'creator', 'org', 'ignore')]
    api.roles.a = { menus: [alarm, ai], assetAccesses: [notificationPolicy('notifyConfig', 'creator')] }
    await state.loadPermissions()
    assert.deepEqual(state.inheritedAssetOptions.value.notifyConfig.map(item => item.value), ['ignore'])
    await state.savePermissions()
    assert.equal(api.writes.length, 1)
    assert.deepEqual(api.writes[0].data.assetAccesses, [task, agent, notify])
    assert.deepEqual(api.roles.a.menus.find(m => m.id === alarm.id).assetAccesses,
      [{ assetType: 'aiTriggerTask', supportId: 'creator', granted: true },
        { assetType: 'notifyConfig', supportId: 'ignore', granted: true }])
    // The operator's grantable catalog narrows after loading. Never replay the saved ignore.
    api.catalog = [task, agent, notificationPolicy('notifyConfig', 'creator', 'org')]
    await state.savePermissions()
    assert.equal(api.writes.length, 2)
    assert.deepEqual(api.writes[1].data.assetAccesses, [task, agent,
      { ...notificationPolicy('notifyConfig', 'org'), options: notify.options }])
    const row = state.editor.visibleAssets.value.find(item => item.assetType === 'notifyConfig')
    assert.equal(row.selectedSupportId, 'org')
    assert.equal(row.fixedScope, undefined)
    assert.deepEqual(state.inheritedAssetOptions.value.notifyConfig.map(item => item.value), ['org'])
    assert.ok(notifications.every(([key]) => key.startsWith('ProjectApplication.role.permissionSuccess')))
  })

  test(`${entry} narrows unrestricted notification policies to tenant for alarms and message templates`, async t => {
    const { api, state } = fixture(t, { entry }); await flush()
    const alarms = [
      menu('alarm-center-visual', { assetTypes: ['aiTriggerTask', 'notifyConfig'] }),
      menu('alarm-center-device-alarm', { assetTypes: ['device', 'notifyConfig'] }),
      menu('messages', { assetType: 'notifyTemplate' }),
    ]
    const device = policy('org')
    const task = { assetType: 'aiTriggerTask', accesses: [{ supportId: 'creator' }] }
    const config = { ...notificationPolicy('notifyConfig', 'ignore'), options: { scopeStrategy: 'SELECT' } }
    api.template = { menus: alarms, assetAccesses: [device, task, config, notificationPolicy('notifyTemplate', 'ignore')] }
    api.userMenus = copy(alarms)
    api.catalog = [device, task, notificationPolicy('notifyConfig', 'creator', 'tenant', 'ignore'),
      notificationPolicy('notifyTemplate', 'tenant')]
    api.roles.a = { menus: alarms, assetAccesses: [notificationPolicy('notifyConfig', 'creator')] }
    await state.loadPermissions()
    assert.equal(state.editor.visibleAssets.value.find(row => row.assetType === 'notifyConfig').selectedSupportId, 'tenant')
    await state.savePermissions()
    assert.equal(api.writes.length, 1)
    const { data } = api.writes[0]
    assert.deepEqual(data.assetAccesses, [device, task,
      { ...notificationPolicy('notifyConfig', 'tenant'), options: config.options }, notificationPolicy('notifyTemplate', 'tenant')])
    assert.deepEqual(data.menus.map(row => row.assetAccesses.filter(access => access.assetType.startsWith('notify'))),
      ['notifyConfig', 'notifyConfig', 'notifyTemplate'].map(assetType => [{ assetType, supportId: 'tenant', granted: true }]))
    assert.deepEqual(state.inheritedAssetOptions.value.notifyConfig.map(item => item.value), ['tenant'])
    assert.deepEqual(config.accesses, [{ supportId: 'ignore' }])
  })
}

test('notification scope is rechecked before saving, and disabled scopes cannot be restored by role history', async t => {
  const { api, state } = fixture(t, { entry: 'detail' }); await flush()
  const channel = menu('alarm-center-visual', { assetType: 'notifyConfig' })
  const tenant = notificationPolicy('notifyConfig', 'tenant')
  const unrestricted = notificationPolicy('notifyConfig', 'ignore')
  api.template = { menus: [channel], assetAccesses: [unrestricted] }
  api.catalog = [tenant]
  api.userMenus = [channel]
  api.roles.a = { menus: [channel], assetAccesses: [tenant] }
  await state.loadPermissions()
  api.catalog = [{ assetType: 'notifyConfig', accesses: [{ supportId: 'tenant', disabled: true }] }]
  await state.savePermissions()
  assert.equal(api.writes.length, 0)
  assert.deepEqual(notifications.at(-1), [
    'ProjectApplication.role.missingGrantableScope|alarm-center-visual|ProjectApplication.role.notifyConfig', 'warning',
  ])
  api.catalog = [notificationPolicy('notifyConfig', 'tenant_member')]
  await state.savePermissions()
  assert.deepEqual(api.roles.a.assetAccesses, [notificationPolicy('notifyConfig', 'tenant_member')])
  api.template.assetAccesses = []
  await state.savePermissions()
  assert.equal(api.writes.length, 1)
  assert.deepEqual(notifications.at(-1), [
    'ProjectApplication.role.missingTemplateScope|alarm-center-visual|ProjectApplication.role.notifyConfig', 'warning',
  ])
  assert.equal(state.editor.flatMenus.value[0].granted, true)
  state.editor.setMenusChecked(state.editor.menuTree.value, false)
  await state.savePermissions()
  assert.deepEqual(api.roles.a, { menus: [], assetAccesses: [] })
})

test('private application roles accept tenant when the template narrows without elevating it to all data', async t => {
  const runtime = await loadRoleModule('')
  const { api, state } = fixture(t, { entry: 'detail', runtime }); await flush()
  const channel = menu('channel', { assetType: 'notifyConfig' })
  const unrestricted = notificationPolicy('notifyConfig', 'ignore')
  api.template = { menus: [channel], assetAccesses: [unrestricted] }
  api.catalog = [notificationPolicy('notifyConfig', 'tenant', 'ignore')]
  api.userMenus = [channel]
  api.roles.a = { menus: [channel], assetAccesses: [] }
  await state.loadPermissions()
  await state.savePermissions()
  assert.deepEqual(api.roles.a.assetAccesses, [unrestricted])
  api.template.assetAccesses = [notificationPolicy('notifyConfig', 'tenant')]
  await state.savePermissions()
  assert.equal(api.writes.length, 2)
  assert.deepEqual(api.roles.a.assetAccesses, [notificationPolicy('notifyConfig', 'tenant')])
  assert.deepEqual(api.roles.a.menus[0].assetAccesses, [{ assetType: 'notifyConfig', supportId: 'tenant', granted: true }])
  assert.equal(state.editor.visibleAssets.value[0].selectedSupportId, 'tenant')
  assert.deepEqual(state.inheritedAssetOptions.value.notifyConfig.map(item => item.value), ['tenant'])
})

test('notification application role never replays the rest of a legacy template policy', async t => {
  const { api, state } = fixture(t)
  const assetType = 'notifyTemplate'
  const channel = menu('notify', { assetTypes: [assetType], buttons: [button('view')] })
  const tenant = { supportId: 'tenant' }
  const all = { supportId: 'all' }
  api.template = { menus: [channel], assetAccesses: [{ assetType, accesses: [all, tenant] }] }
  api.userMenus = [channel]
  api.roles.a = { menus: [channel], assetAccesses: [{ assetType, accesses: [all] }] }
  api.catalog = [{ assetType, accesses: [all, tenant] }]
  await state.loadPermissions()
  assert.equal(state.editor.visibleAssets.value[0].selectedSupportId, 'tenant')
  assert.deepEqual(state.editor.visibleAssets.value[0].previousScopeLabels, ['all'])
  await state.savePermissions()
  assert.deepEqual(api.writes[0].data.assetAccesses, [{ assetType, accesses: [tenant] }])
  assert.deepEqual(api.writes[0].data.menus[0].assetAccesses, [{ assetType, supportId: 'tenant', granted: true }])
  api.template.assetAccesses[0].accesses = [all]
  await state.savePermissions()
  assert.equal(api.writes.length, 2)
  assert.deepEqual(api.roles.a.assetAccesses, [{ assetType, accesses: [all] }])
  assert.deepEqual(api.roles.a.menus[0].assetAccesses, [{ assetType, supportId: 'all', granted: true }])
  api.catalog = [notificationPolicy(assetType, 'org')]
  await state.savePermissions()
  assert.equal(api.writes.length, 2)
  assert.deepEqual(notifications.at(-1), [
    'ProjectApplication.role.unmatchedNotificationScope|notify|ProjectApplication.role.notifyTemplate', 'warning',
  ])
})

test('detail keeps legacy notification scopes only as history and saves the permitted deployment scope', async t => {
  const { api, state } = fixture(t, { entry: 'detail' }); await flush()
  const assetType = 'notifyConfig'
  const channel = menu('channel', { assetType })
  const tenant = { assetType, accesses: [{ supportId: 'tenant' }] }
  api.userMenus = [channel]
  api.template = { menus: [channel], assetAccesses: [tenant] }
  api.catalog = [tenant]
  api.roles.a = { menus: [{ ...channel, assetAccesses: [
    { supportId: 'all', granted: true }, { supportId: 'org', granted: false },
  ] }], assetAccesses: [] }
  await state.loadPermissions()
  assert.deepEqual(state.editor.visibleAssets.value[0].previousScopeLabels, ['all'])
  await state.savePermissions()
  assert.deepEqual(api.roles.a.assetAccesses, [tenant])
  assert.deepEqual(api.roles.a.menus[0].assetAccesses, [{ assetType, supportId: 'tenant', granted: true }])
})

// The real grantable catalog includes narrower choices; do not grant every returned option.
test('role display and both policy fields use the organization cap and refresh it before save', async t => {
  const { api, state } = fixture(t)
  api.template.menus[0].assetAccesses = ['creator', 'org', 'ignore'].map((supportId, priority) =>
    ({ assetType: 'device', supportId, priority }))
  api.template.assetAccesses = [policy('ignore')]
  api.catalog = [{ assetType: 'device', accesses: [{ supportId: 'creator' }, { supportId: 'org' }] }]
  await state.loadPermissions()
  assert.equal(state.inheritedAssetOptions.value.device[0].value, 'org')
  await state.savePermissions()
  assertPolicy(api.roles.a, 'org')
  api.catalog = [policy('creator')]
  await state.savePermissions()
  assertPolicy(api.roles.a, 'creator')
})

test('no common scope for one required type excludes that menu, not unrelated menus; old owner is revoked', async t => {
  const { api, state } = fixture(t)
  api.template.menus = [deviceMenu({ assetTypes: ['device', 'space'] }), menu('help', { owner: 'docs' })]
  api.userMenus = copy(api.template.menus)
  api.template.assetAccesses.push({ assetType: 'space', accesses: [{ supportId: 'ignore' }] })
  api.catalog = [policy('org')]
  await state.loadPermissions()
  assert.deepEqual(state.editor.flatMenus.value.map(item => item.id), ['help'])
  assert.deepEqual(state.blockedMenuNames.value, ['device'])
  state.editor.setMenusChecked(state.editor.menuTree.value, true)
  await state.savePermissions()
  assert.deepEqual(api.roles.a.menus.map(item => item.id), ['help'])
  assert.deepEqual(api.roles.a.assetAccesses, [])
})

test('malformed effective scope blocks the write and keeps the draft for retry', async t => {
  const { api, state } = fixture(t); await flush()
  const draft = state.editor.getSnapshot()
  api.catalog = null
  await state.savePermissions()
  assert.equal(api.writes.length, 0)
  assert.equal(state.refreshError.value, true)
  assert.deepEqual(state.editor.getSnapshot(), draft)
  api.catalog = [policy('org')]
  await state.savePermissions()
  assertPolicy(api.roles.a, 'org')
  assert.equal(state.refreshError.value, false)
})

// Template bounds are not inferred from the grantable list or from translated option labels.
test('narrow template with unrestricted operator retains only org; incomparable or configured supports cannot widen', () => {
  const menu = deviceMenu({ assetAccesses: [
    { assetType: 'device', supportId: 'org', priority: 100 },
    { assetType: 'device', supportId: 'peer', priority: 100 },
    { assetType: 'device', supportId: 'wider', priority: 200 },
  ] })
  const catalog = ids => [{ assetType: 'device', accesses: ids.map(supportId => ({ supportId })) }]
  const intersect = (template, ids) => intersectRoleAssetPolicies([menu], [template], catalog(ids))
  assert.deepEqual(intersect(policy('org'), ['creator', 'org', 'ignore']), [policy('org')])
  assert.deepEqual(intersect(policy('wider'), ['creator', 'org']), [policy('org')])
  assert.deepEqual(intersect(policy('peer'), ['creator', 'org']), [])
  assert.deepEqual(intersect(policy('ignore', { options: { custom: 'opaque' } }), ['org']), [])
})

const grantableCalls = () => http.calls.filter(call => call.url === '/menu/asset-accesses/grantable')

test('template policies keep their configuration, use explicit types before wildcards and require a grantable scope', () => {
  const menus = [deviceMenu({ assetAccesses: ['creator', 'org', 'tenant'].map((supportId, priority) =>
    ({ assetType: 'device', supportId, priority })) })]
  const catalog = [{ assetType: 'device', accesses: [{ supportId: 'creator' }, { supportId: 'org' }] }]
  const configured = policy('org', { accesses: [{ supportId: 'org', configuration: { ids: ['org-a'] } }],
    options: { scopeStrategy: 'SELECT' } })
  const wildcard = { assetType: '*', accesses: [{ supportId: 'ignore' }] }
  const intersect = template => intersectRoleAssetPolicies(menus, template, catalog)
  assert.deepEqual(intersect([wildcard]), [policy('org')])
  assert.deepEqual(intersect([wildcard, configured]), [configured])
  assert.deepEqual(intersect([policy('tenant')]), [policy('org')])
  assert.deepEqual(intersect([policy('unknown')]), [])
  assert.deepEqual(intersect([policy('tenant', { accesses: [{ supportId: 'tenant', configuration: { id: 'a' } }] })]), [])
  assert.deepEqual(intersect([wildcard, policy('tenant', { accesses: [] })]), [])
  assert.deepEqual(intersectRoleAssetPolicies(menus, [configured], []), [])
})

test('legacy menu access is not a third limit when the role has no independent policy', async t => {
  const { api, state } = fixture(t, { entry: 'system' }); await flush()
  api.roles.a = { menus: [deviceMenu({ assetAccesses: [
    { assetType: 'device', supportId: 'creator', granted: true, name: '本人创建', priority: 0 },
  ] })], assetAccesses: [] }
  api.template.assetAccesses = [policy('tenant')]
  await state.loadPermissions()
  assert.equal(state.inheritedAssetOptions.value.device[0].value, 'tenant')
  await state.savePermissions()
  assertPolicy(api.writes[0].data, 'tenant')
})

test('detail adds aiAgent and recalculates other selected types using the narrower side for each', async t => {
  const { api, state } = fixture(t, { entry: 'detail' }); await flush()
  const choices = assetType => ['creator', 'org', 'tenant', 'ignore'].map((supportId, priority) =>
    ({ assetType, supportId, priority }))
  const device = deviceMenu({ assetAccesses: choices('device') })
  const ai = menu('ai-search-hub', { assetType: 'aiAgent', assetAccesses: choices('aiAgent') })
  api.template = { menus: [device, ai], assetAccesses: [policy('tenant'),
    { assetType: 'aiAgent', accesses: [{ supportId: 'tenant' }], options: { scopeStrategy: 'SELECT' } }] }
  api.userMenus = copy(api.template.menus)
  api.catalog = [{ assetType: 'device', accesses: choices('device').slice(0, 2) },
    { assetType: 'aiAgent', accesses: choices('aiAgent') }]
  api.roles.a = { menus: [device], assetAccesses: [policy('creator')] }
  await state.loadPermissions()
  state.editor.toggleMenu(state.editor.flatMenus.value.find(row => row.id === 'ai-search-hub'), true)
  await state.savePermissions()
  assert.equal(api.writes.length, 1)
  assert.deepEqual(api.writes[0].data.assetAccesses, [policy('org'), api.template.assetAccesses[1]])
  assert.deepEqual(api.roles.a.menus.find(row => row.id === 'ai-search-hub').assetAccesses,
    [{ assetType: 'aiAgent', supportId: 'tenant', granted: true }])
  assert.deepEqual(state.inheritedAssetOptions.value.device.map(access => access.value), ['org'])
  assert.deepEqual(state.inheritedAssetOptions.value.aiAgent.map(access => access.value), ['tenant'])
})

test('both role entries replace a stored aiAgent creator policy with the shared tenant scope on save', async t => {
  for (const entry of ['detail', 'system']) {
    const { api, state, stop } = fixture(t, { entry }); await flush()
    const assetType = 'aiAgent'
    const ai = menu('ai-search-hub', { assetType, assetAccesses: [
      { assetType, supportId: 'creator', priority: 0 }, { assetType, supportId: 'tenant', priority: 100 },
    ] })
    const shared = { assetType, accesses: [{ supportId: 'tenant' }], options: { scopeStrategy: 'SELECT' } }
    api.template = { menus: [ai], assetAccesses: [shared] }
    api.userMenus = [ai]
    api.catalog = [{ assetType, accesses: [{ supportId: 'creator' }, { supportId: 'tenant' }] }]
    api.roles.a = { menus: [ai], assetAccesses: [{ assetType, accesses: [{ supportId: 'creator' }], options: { old: true } }] }
    await state.loadPermissions()
    assert.equal(state.inheritedAssetOptions.value.aiAgent[0].value, 'tenant', entry)
    assert.equal(api.roles.a.assetAccesses[0].accesses[0].supportId, 'creator', entry)
    await state.savePermissions()
    assert.equal(api.writes.length, 1, entry)
    assert.deepEqual(api.writes[0].data.assetAccesses, [shared], entry)
    assert.deepEqual(api.writes[0].data.menus[0].assetAccesses, [{ assetType, supportId: 'tenant', granted: true }], entry)
    assert.equal(state.inheritedAssetOptions.value.aiAgent[0].value, 'tenant', entry)
    stop()
  }
})

test('an old aiAgent grant cannot supply a missing template or operator scope', async t => {
  const { api, state } = fixture(t, { entry: 'detail' }); await flush()
  const ai = menu('ai-search-hub', { assetType: 'aiAgent' })
  const agent = { assetType: 'aiAgent', accesses: [{ supportId: 'tenant' }] }
  api.template.menus.push(ai)
  api.userMenus.push(ai)
  for (const missing of ['template', 'operator']) {
    api.template.assetAccesses = missing === 'template' ? [policy('tenant')] : [policy('tenant'), agent]
    api.catalog = missing === 'operator' ? [policy('tenant')] : [policy('tenant'), agent]
    api.roles.a = { menus: [deviceMenu(), ai], assetAccesses: [policy('creator'), agent] }
    await state.loadPermissions()
    assert.deepEqual(state.blockedMenuNames.value, ['ai-search-hub'], missing)
    await state.savePermissions()
    assert.deepEqual(api.writes.at(-1).data.menus.find(row => row.id === ai.id),
      { id: ai.id, owner: 'app', granted: false, buttons: [], assetAccesses: [] }, missing)
    assert.deepEqual(api.roles.a.menus.map(row => row.id), ['device'], missing)
    assert.deepEqual(api.roles.a.assetAccesses, [policy('tenant')], missing)
  }
})

test('detail refreshes asset bounds before save and keeps the draft when the directory cannot be read', async t => {
  const { api, state } = fixture(t, { entry: 'detail' }); await flush()
  const draft = state.editor.getSnapshot()
  api.catalog = null
  await state.savePermissions()
  assert.equal(api.writes.length, 0)
  assert.equal(state.refreshError.value, true)
  assert.deepEqual(state.editor.getSnapshot(), draft)
  api.catalog = [policy('tenant')]
  await state.savePermissions()
  assertPolicy(api.writes[0].data, 'tenant')
})

test('saving uses the latest operator and template scopes even if the stored role was narrowed concurrently', async t => {
  const { api, state } = fixture(t, { entry: 'detail' }); await flush()
  api.roles.a.assetAccesses = [policy('creator')]
  api.catalog = [policy('tenant')]
  await state.savePermissions()
  assertPolicy(api.writes[0].data, 'tenant')
  const before = state.editor.getSnapshot()
  delete api.roles.a.assetAccesses
  await state.savePermissions()
  assert.equal(api.writes.length, 1)
  assert.equal(state.refreshError.value, true)
  assert.deepEqual(state.editor.getSnapshot(), before)
})

test('switching roles while the asset refresh is pending never sends a stale write', async t => {
  const { api, state } = fixture(t, { entry: 'detail' }); await flush()
  const gate = deferred()
  api.beforeTemplate = () => gate.promise
  const saving = state.savePermissions()
  state.activeRoleId.value = 'b'
  gate.resolve()
  await saving; await flush()
  assert.deepEqual(api.writes, [])
  assert.deepEqual(state.editor.getSnapshot().menus[0].buttons.map(button => button.id), ['save'])
})

test('application detail intersects menu/buttons and assets on load, switch, save and reload', async t => {
  const { api, state } = fixture(t, { entry: 'detail' }); await flush()
  const wall = menu('wall', { name: '监控墙', assetTypes: ['device', 'space'],
    buttons: [button('view'), button('save'), button('delete', false)] })
  api.catalog = ['device', 'space'].map(assetType => ({ assetType, accesses: [{ supportId: 'tenant' }] }))
  api.template = { menus: [wall, menu('template-only'), menu('outside-app')],
    assetAccesses: ['device', 'space'].map(assetType => ({ assetType, accesses: [{ supportId: 'tenant' }] })) }
  api.userMenus = [{ ...wall, buttons: [button('view'), button('delete')] }, menu('outside-app'), menu('user-only')]
  api.applicationMenus = [wall, menu('template-only'), menu('user-only')]
  api.roles.b = { menus: [], assetAccesses: [] }
  state.activeRoleId.value = 'b'; await flush()
  const [row] = state.editor.flatMenus.value
  assert.deepEqual(state.editor.flatMenus.value.map(m => m.id), ['wall'])
  assert.deepEqual(state.blockedMenuNames.value, [])
  assert.equal(row.granted, false)
  assert.deepEqual(row.buttons.map(b => b.id), ['view'])
  state.editor.setMenusChecked([row], true)
  await state.savePermissions()
  assert.equal(api.writes.length, 1)
  const [{ data, roleId }] = api.writes
  assert.equal(roleId, 'b'); assert.deepEqual(data.assetAccesses, api.template.assetAccesses)
  assert.deepEqual(data.menus.filter(m => m.granted).map(m => [m.id, m.buttons.map(b => b.id), m.assetAccesses]),
    [['wall', ['view'], ['device', 'space'].map(assetType => ({ assetType, supportId: 'tenant', granted: true }))]])
  assert.equal(state.editor.flatMenus.value[0].granted, true)
  assert.equal(grantableCalls().length, 4)
})

// Saving rechecks asset bounds before one grant PUT; later reads refresh the persisted display.
async function saveDetailWithAssets(state) {
  const first = http.calls.length
  const roleId = state.activeRoleId.value
  await state.savePermissions()
  const writes = http.calls.slice(first).filter(call => call.method === 'put')
  assert.equal(writes.length, 1)
  assert.equal(writes[0].url, '/business-application/app/roles/' + roleId + '/menus/_grant')
  assert.ok(Array.isArray(writes[0].data.assetAccesses))
  assert.ok(http.calls.slice(first).findIndex(call => call.url.endsWith('/template/menus'))
    < http.calls.slice(first).indexOf(writes[0]))
}

test('detail submits the current selection even if no checkbox has changed', async t => {
  const { state, api } = fixture(t, { entry: 'detail' }); await flush()
  await saveDetailWithAssets(state)
  assert.equal(api.writes.length, 1)
  // Only load and reload need paginated bindings. Before the PUT, keep the user's selections.
  assert.equal(http.calls.filter(call => call.url.endsWith('/menus/_query')).length, 2)
  assert.deepEqual(api.roles.a.menus[0].buttons.map(({ id, granted }) => ({ id, granted })), [{ id: 'view', granted: true }])
  assert.equal(notifications.length, 1)
})

test('detail adds a menu alongside an existing grant, then saves a button-only edit', async t => {
  const { state, api } = fixture(t, { entry: 'detail' }); await flush()
  api.template.menus.push(menu('help'))
  api.userMenus.push(menu('help'))
  api.roles.a.menus.push(menu('hidden-from-template'))
  await state.loadPermissions()

  const find = id => state.editor.flatMenus.value.find(m => m.id === id)
  state.editor.toggleMenu(find('help'), true)
  await saveDetailWithAssets(state)
  const grantedIds = () => api.roles.a.menus.map(m => m.id).sort()
  assert.deepEqual(grantedIds(), ['device', 'help'])
  assert.deepEqual(api.roles.a.menus.find(m => m.id === 'device').buttons.map(({ id, granted }) => ({ id, granted })),
    [{ id: 'view', granted: true }])
  assert.equal(find('help').granted, true)

  const device = find('device')
  state.editor.toggleButton(device, device.buttons.find(b => b.id === 'save'), true)
  await saveDetailWithAssets(state)
  assert.deepEqual(grantedIds(), ['device', 'help'])
  assert.deepEqual(api.roles.a.menus.find(m => m.id === 'device').buttons.map(({ id, granted }) => ({ id, granted })),
    [{ id: 'view', granted: true }, { id: 'save', granted: true }])
  assert.equal(find('device').buttons.find(b => b.id === 'save').granted, true)
  for (const { data } of api.writes) {
    assert.deepEqual(Object.keys(data), ['menus', 'assetAccesses'])
    assert.ok(data.menus.every(m => Array.isArray(m.assetAccesses)))
    assert.deepEqual(data.assetAccesses, [policy('ignore')])
  }
  assert.deepEqual(api.roles.a.assetAccesses, [policy('ignore')])
  assert.ok(grantableCalls().length > 0)
})

test('detail replaces old bindings and clears the policies when their last menu is revoked', async t => {
  const { api, state } = fixture(t, { entry: 'detail' }); await flush()
  const help = menu('help')
  api.template.menus.push(help); api.userMenus.push(help)
  await state.loadPermissions()
  const row = id => state.editor.flatMenus.value.find(m => m.id === id)
  state.editor.setMenusChecked([row('device')], false)
  state.editor.setMenusChecked([row('help')], true)
  await state.savePermissions()
  assert.deepEqual(api.writes[0].data.menus.map(m => [m.id, m.granted]).sort(), [['device', false], ['help', true]])
  assert.ok(api.writes[0].data.menus.every(m => Array.isArray(m.assetAccesses)))
  assert.deepEqual(Object.keys(api.writes[0].data), ['menus', 'assetAccesses']); assert.deepEqual(api.roles.a.assetAccesses, [])
  state.editor.setMenusChecked([row('help')], false); await state.savePermissions()
  assert.deepEqual(api.roles.a.menus, []); assert.deepEqual(api.roles.a.assetAccesses, [])
})

test('detail revokes stale choices after bounds change without granting navigation-only parents', async t => {
  const { api, state } = fixture(t, { entry: 'detail' }); await flush()
  const parent = menu('root', { granted: false })
  api.template.menus = [parent, deviceMenu({ parentId: 'root' })]
  api.userMenus = copy(api.template.menus)
  await state.loadPermissions()
  const device = state.editor.flatMenus.value.find(m => m.id === 'device')
  state.editor.toggleButton(device, device.buttons.find(b => b.id === 'save'), true)
  api.userMenus = []
  await saveDetailWithAssets(state)
  assert.ok(api.writes[0].data.menus.every(m => !m.granted))
  assert.equal(api.writes[0].data.menus[0].granted, false)
  assert.deepEqual(api.writes[0].data.menus[0].buttons, [])
  assert.deepEqual(api.writes[0].data.assetAccesses, [])
})

test('detail can load the grant detail and save when the binding query is unavailable', async t => {
  const { api, state } = fixture(t, { entry: 'detail' }); await flush()
  api.bindingPage = () => ({ success: false, message: 'denied' })
  await state.loadPermissions()
  assert.equal(state.initialized.value, true)
  assert.ok(http.calls.some(call => call.url.endsWith('/roles/a/menus/_grant/detail')))
  state.editor.setMenusChecked(state.editor.flatMenus.value, false)
  await saveDetailWithAssets(state)
  assert.deepEqual(api.roles.a.menus, [])
  assert.equal(state.menuSaveFailed.value, false)
  assert.equal(notifications.length, 1)
})

test('detail checks all binding pages and rejects duplicate rows, drifting totals and missing counts', async t => {
  const { api } = fixture(t, { entry: 'detail' }); await flush()
  const row = menuId => ({ menuId, buttons: [] })
  const page = (total, ...data) => ({ success: true, result: { total, data } })
  api.bindingPage = idx => idx ? page(2, row('b')) : page(2, row('a'))
  assert.deepEqual((await readRoleMenuBindings('app', 'a')).map(r => r.menuId), ['a', 'b'])
  for (const last of [page(2, row('a')), page(3, row('b')), page(undefined, row('b')), page(2), page(2, { menuId: 'b' })]) {
    api.bindingPage = idx => idx ? last : page(2, row('a'))
    await assert.rejects(readRoleMenuBindings('app', 'a'))
  }
})

test('detail keeps selections on a rejected request and retries the same grant', async t => {
  const { state, api } = fixture(t, { entry: 'detail' }); await flush()
  state.editor.setMenusChecked(state.editor.flatMenus.value, false)
  const draft = state.editor.getSnapshot()
  for (const failure of ['denied', 'throw']) {
    api.saveFailure = failure
    await saveDetailWithAssets(state)
    assert.equal(state.menuSaveFailed.value, true)
    assert.deepEqual(state.editor.getSnapshot(), draft)
    assert.deepEqual(notifications, [])
  }
  api.saveFailure = null
  await saveDetailWithAssets(state)
  assert.deepEqual(api.writes[2], api.writes[0])
  assert.equal(state.menuSaveFailed.value, false)
  assert.deepEqual(api.roles.a.menus, [])
  assert.equal(notifications.length, 1)
})

test('switching roles and clicking Save immediately cannot send the previous draft', async t => {
  const { state, api } = fixture(t, { entry: 'detail' }); await flush()
  state.editor.setMenusChecked(state.editor.flatMenus.value, false)
  state.activeRoleId.value = 'b'
  await state.savePermissions()
  assert.deepEqual(api.writes, [])
  await flush()
  assert.deepEqual(state.editor.getSnapshot().menus[0].buttons.map(b => b.id), ['save'])
})

test('detail submits once, to the original role, when switching roles during a pending save', async t => {
  const { state, api } = fixture(t, { entry: 'detail' }); await flush()
  state.editor.setMenusChecked(state.editor.flatMenus.value, false)
  const gate = deferred()
  api.beforeSave = () => gate.promise
  const saving = state.savePermissions()
  await state.savePermissions()
  await flush()
  assert.deepEqual(api.writes.map(write => write.roleId), ['a'])
  state.activeRoleId.value = 'b'
  await flush()
  gate.resolve()
  await saving
  assert.deepEqual(api.writes.map(write => write.roleId), ['a'])
  assert.deepEqual(api.roles.a.menus, [])
  assert.deepEqual(state.editor.getSnapshot().menus[0].buttons.map(b => b.id), ['save'])
  assert.deepEqual(notifications, [])
})

test('detail shows a stored menu with no granted buttons as checked and lets the user explicitly revoke it', async t => {
  const { api, state } = fixture(t, { entry: 'detail' }); await flush()
  api.roles.a.menus[0].buttons = []; await state.loadPermissions()
  const [row] = state.editor.ownerGroups.value[0].menus
  assert.equal(row._granted, true); assert.ok(row.buttons.every(b => !b.granted))
  state.editor.toggleMenu(row, false); await state.savePermissions()
  assert.deepEqual(api.writes[0].data.menus, [{ id: 'device', owner: 'app', granted: false, buttons: [], assetAccesses: [] }])
  assert.deepEqual(api.writes[0].data.assetAccesses, [])
})

test('a successful grant is acknowledged even when reloading the role fails', async t => {
  const { api, state } = fixture(t, { entry: 'detail' }); await flush()
  state.editor.setMenusChecked(state.editor.flatMenus.value, false)
  api.beforeSave = () => { api.applicationFailure = true }
  await saveDetailWithAssets(state)
  assert.equal(api.writes.length, 1)
  assert.deepEqual(api.roles.a.menus, [])
  assert.equal(notifications.length, 1)
  assert.equal(state.permissionError.value, true)
  assert.equal(state.menuSaveFailed.value, false)
  api.applicationFailure = false
  await state.loadPermissions()
  assert.equal(state.initialized.value, true)
  assert.deepEqual(state.editor.getSnapshot().menus, [])
})
