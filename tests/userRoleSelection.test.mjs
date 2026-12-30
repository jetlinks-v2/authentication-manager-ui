import assert from 'node:assert/strict'
import test from 'node:test'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { validateRules } from 'ant-design-vue/lib/form/utils/validateUtil.js'
import { build } from 'esbuild'
import { parse, compileScript } from 'vue/compiler-sfc'

const root = fileURLToPath(new URL('..', import.meta.url))
const core = fileURLToPath(new URL('../../../jetlinks-web-core/src', import.meta.url))
const { outputFiles } = await build({
  stdin: { resolveDir: root, contents: `
    export * from './views/system/User/useApplicationRoleSelection';
    export { resolveProjectValidationUsername } from './views/system/User/usernameValidation';
    export { default as Selector } from './views/system/User/components/ApplicationRoleSelector.vue';
    export { default as EditDialog } from './views/system/User/components/EditUserDialog.vue';
    export { default as DepartmentDialog } from './views/system/Department/positions/Detail/AddUserDialog.vue';
    export { default as UserPage } from './views/system/User/index.vue';
    export { effectScope, nextTick, reactive, ref, createRenderer, h, defineComponent } from 'vue';
    export { http } from '@jetlinks-web/core';
    export { applicationStore } from '@jetlinks-web-core/store';
    export { sessionFixture } from '@jetlinks-web-core/store/user';
    export { registryFixture } from '@jetlinks-web-core/utils/components-registry';
  ` },
  bundle: true, write: false, format: 'esm', platform: 'node',
  define: { 'import.meta.env': '{}' },
  alias: { '@authentication-manager-ui': root, '@jetlinks-web-core': core },
  plugins: [{ name: 'user-role-io', setup(plugin) {
    plugin.onResolve({ filter: /^vue$/ }, () => ({ path: import.meta.resolve('vue'), external: true }))
    plugin.onLoad({ filter: /\.vue$/ }, async args => {
      const { descriptor } = parse(await readFile(args.path, 'utf8'), { filename: args.path })
      const compiled = compileScript(descriptor, { id: args.path, inlineTemplate: true })
      const autoImports = ['ref', 'reactive', 'computed', 'watch', 'onMounted', 'nextTick']
        .filter(name => !compiled.bindings[name])
      return { loader: 'ts', contents: `import { ${autoImports.join(',')} } from 'vue';\n${compiled.content}` }
    })
    const fixtures = {
      '@jetlinks-web-core/components/DocumentHelp': `import { h } from 'vue'; export default {
        props: ['code', 'helpKey'], setup: props => () => h('span', { 'data-help-code': props.code, 'data-help-key': props.helpKey })
      };`,
      '@jetlinks-web/core': `export const http = { calls: [], handler: null }; export const request = Object.fromEntries(
        ['get','post','put','patch','remove'].map(method => [method, (url, data, config) => {
          http.calls.push({ method, url, data: data === undefined ? undefined : JSON.parse(JSON.stringify(data)), config });
          return http.handler(method, url, data, config);
        }])); export const ndJson = request;`,
      '@jetlinks-web/utils': `export const onlyMessage = () => {}; export const downloadFileByUrl = () => {};`,
      '@jetlinks-web-core/utils/comm': `import { sessionFixture } from '@jetlinks-web-core/store/user';
        export { onlyMessage } from '@jetlinks-web/utils';
        export const getRequestTenantDomain = () => sessionFixture.tenantDomain;`,
      '@jetlinks-web-core/utils': `import { sessionFixture } from '@jetlinks-web-core/store/user';
        export const getToken = () => sessionFixture.token;
        export const downloadFileByUrl = () => {};
        export const onlyMessage = (text, type = 'success') => sessionFixture.messages.push([type, text]);
        export const filterSelectNode = (value, node, key) => node[key].includes(value);`,
      '@jetlinks-web-core/components/ResponsiveToolbar': `import { defineComponent, h } from 'vue';
        export default defineComponent({
          setup: (_, { slots }) => () => h('div', { class: 'responsive-toolbar' }, [
            slots.leading?.(), slots.search?.(), slots.actions?.(), slots.selection?.(), slots.default?.(),
          ]),
        });`,
      '@jetlinks-web-core/utils/consts': `export const isSubApp = false; export const isCloud = false; export const edgeDefaultUrl = '/edge';`,
      '@jetlinks-web-core/utils/deployment': `import { sessionFixture } from '@jetlinks-web-core/store/user';
        export const isPrivateDeployment = () => Boolean(sessionFixture.privateDeployment);`,
      '@jetlinks-web-core/utils/project-runtime': `import { sessionFixture } from '@jetlinks-web-core/store/user';
        export const getLegacyApplicationPathCode = () => '';
        export const isProjectRuntime = () => sessionFixture.projectRuntime;`,
      '@jetlinks-web-core/utils/project-storage': `export const getProjectStorage = () => undefined;`,
      '@jetlinks-web-core/utils/validate': `export const passwordRegEx = () => true;`,
      '@jetlinks-web-core/utils/utils': `export const isNoCommunity = false;`,
      '@jetlinks-web-core/hooks': `export const useTabSaveSuccess = () => ({ onOpen() {} });`,
      '@jetlinks-web-core/store': `export const useMenuStore = () => ({ hasMenu: () => false });
        export const applicationStore = { scopeSupported: true };
        export const useBusinessApplicationStore = () => applicationStore;`,
      '@jetlinks-web-core/store/menu': `export const useMenuStore = () => ({ hasMenu: () => false, jumpPage: () => {} });`,
      'vue-router': `export const useRoute = () => ({ query: {} });`,
      '@jetlinks-web-core/store/user': `export const sessionFixture = { userInfo: {}, steps: [], messages: [], token: 'self-token', currentSession: true, isCurrentSession: () => sessionFixture.currentSession };
        export const useUserStore = () => sessionFixture;`,
      '@jetlinks-web-core/utils/components-registry': `export const registryFixture = new Map();
        export const componentsRegistry = { getRegistry: key => registryFixture.get(key) || [] };`,
      '@jetlinks-web-core/package': `import { sessionFixture } from '@jetlinks-web-core/store/user';
        export const clearVerifyCache = () => sessionFixture.steps.push('clear-verify');`,
      '@jetlinks-web-core/router': `import { sessionFixture } from '@jetlinks-web-core/store/user';
        export const jumpLogin = options => sessionFixture.steps.push(['navigate', options]);`,
      '@jetlinks-web-core/router/login-transition': `import { sessionFixture } from '@jetlinks-web-core/store/user';
        export const beginLogoutRequest = () => {
          sessionFixture.steps.push('begin');
          return success => sessionFixture.steps.push(['complete', success]);
        };`,
      'ant-design-vue': `export const TreeSelect = { SHOW_ALL: 'SHOW_ALL' };`,
      'vue-i18n': `export const useI18n = () => ({ t: key => key });`,
    }
    plugin.onResolve({ filter: /.*/ }, args => args.path in fixtures ? { path: args.path, namespace: 'fixture' } : undefined)
    plugin.onLoad({ filter: /.*/, namespace: 'fixture' }, args => ({ contents: fixtures[args.path], loader: 'ts', resolveDir: root }))
  } }],
})
const { useApplicationRoleSelection, Selector, EditDialog, UserPage, effectScope, nextTick,
  DepartmentDialog, resolveProjectValidationUsername,
  reactive, ref, createRenderer, h, defineComponent, http, applicationStore, sessionFixture, registryFixture } = await import(
  `data:text/javascript;base64,${Buffer.from(outputFiles[0].text).toString('base64')}`,
)
const success = result => ({ status: 200, success: true, result })
const flush = async () => { await new Promise(resolve => setImmediate(resolve)); await nextTick() }
const role = (id, applicationId) => ({ id, name: '管理员', ...(applicationId ? { applicationId } : {}) })
const roles = [role('global'), role('a-role', 'a'), role('b-role', 'b'), role('missing-role', 'missing')]
const group = { groupId: 'default_group', groupName: '默认', roles: roles.slice(0, 2) }
const applications = [{ id: 'a', name: '应用A' }, { id: 'b', name: '应用B' }]
const user = { id: 'user-1', name: '测试用户', username: 'tester', orgList: [{ id: 'org', name: '组织' }],
  positions: [{ id: 'position' }], roleList: [{ id: 'a-role', name: '管理员' }, { id: 'hidden', name: '保留角色' }] }
const editUserPath = '/user/detail/user-1/_edit'
function fixture({ catalog = roles, groups = [group], apps = applications, privateDeployment = false, projectRuntime = false, tenantDomain } = {}) {
  applicationStore.scopeSupported = true
  sessionFixture.privateDeployment = privateDeployment
  sessionFixture.projectRuntime = projectRuntime
  sessionFixture.tenantDomain = tenantDomain
  sessionFixture.userInfo = {}
  sessionFixture.steps = []
  http.calls = []
  http.handler = async (method, url) => {
    if (url === '/role/_query/no-paging') return success(structuredClone(catalog))
    if (url === '/role/group/detail/_query/tree') return success(structuredClone(groups))
    if (url.startsWith('/business-application/_query')) return success(structuredClone(apps))
    if (url === editUserPath) return success(structuredClone(user))
    if (url === '/user/detail/types') return success([])
    if (method === 'put' || url === '/user/detail/_create') return success('user-1')
    throw new Error(`Unexpected request: ${method} ${url}`)
  }
}
function hook(t) {
  const scope = effectScope()
  t.after(() => scope.stop())
  return { state: scope.run(useApplicationRoleSelection), stop: () => scope.stop() }
}
const flatten = nodes => nodes.flatMap(node => [node, ...flatten(node.children || [])])

// Mount the real page/dialog/selector; replace visual controls and HTTP only.
const renderer = createRenderer({
  createElement: tag => ({ tag, props: {}, children: [], parent: null }),
  insert(child, parent, anchor) {
    if (child.parent) child.parent.children = child.parent.children.filter(node => node !== child)
    child.parent = parent
    const index = anchor ? parent.children.indexOf(anchor) : -1
    index < 0 ? parent.children.push(child) : parent.children.splice(index, 0, child)
  },
  remove(child) { if (child.parent) child.parent.children = child.parent.children.filter(node => node !== child) },
  setElementText(node, text) { node.text = text; node.children = [] },
  createText: text => ({ tag: '#text', text }), createComment: text => ({ tag: '#comment', text }),
  setText(node, text) { node.text = text }, parentNode: node => node.parent,
  nextSibling: node => node.parent?.children[node.parent.children.indexOf(node) + 1] || null,
  patchProp(node, key, previous, next) { node.props[key] = next },
})
const descendants = node => [node, ...(node.children || []).flatMap(descendants)]
const content = node => [node.tag === '#comment' ? '' : node.text || '', ...(node.children || []).map(content)].join('')
function mount(t, component, props = {}, validate = async () => {}) {
  const rootNode = { children: [] }
  const app = renderer.createApp(component, props)
  const passthrough = tag => defineComponent({ inheritAttrs: false, setup: (_, { attrs, slots }) => () => h(tag, attrs, slots.default?.()) })
  for (const name of ['a-modal', 'a-row', 'a-col', 'a-input', 'a-input-password', 'a-spin', 'a-skeleton', 'a-tooltip', 'a-flex', 'a-alert',
    'a-typography-text', 'j-ellipsis', 'j-permission-button', 'form-item-org', 'AIcon', 'j-page-container', 'FullPage', 'a-dropdown', 'a-button',
    'RegistryComponent', 'ConditionFilter', 'a-menu', 'a-menu-item', 'a-menu-divider', 'j-badge-status', 'StatusTag', 'TableActions', 'TableActionsItem',
    'CloudEmpty', 'BatchImport', 'form-item-role', 'form-item-position']) app.component(name, passthrough(name))
  app.component('a-form-item', defineComponent({ inheritAttrs: false, setup: (_, { attrs, slots }) =>
    () => h('a-form-item', attrs, [slots.label?.(), slots.default?.()]) }))
  app.component('a-form', defineComponent({ setup: (_, { attrs, slots, expose }) => {
    expose({ validate, clearValidate() {} })
    return () => h('form', attrs, slots.default?.())
  } }))
  app.component('a-tree-select', defineComponent({
    props: ['value', 'treeData', 'disabled', 'filterTreeNode', 'treeDefaultExpandedKeys', 'treeExpandAction'],
    emits: ['update:value', 'change'],
    setup: (props, { slots, emit }) => {
      const change = ids => { emit('update:value', ids); emit('change', ids) }
      return () => h('role-select', { ...props, change }, [
        ...(props.value || []).map(id => h('role-tag', { id }, slots.tagRender?.({
          value: id, label: flatten(props.treeData).find(role => role.id === id)?.name || id,
          onClose: () => change(props.value.filter(value => value !== id)),
        }))),
        ...flatten(props.treeData).map(role => h('role-option', { id: role.id }, slots.title?.(role))),
      ])
    },
  }))
  app.component('j-pro-table', defineComponent({ setup: (_, { attrs, slots, expose }) => {
    expose({ reload() {} })
    return () => h('table', attrs, [
      slots.headerLeftRender?.(),
      slots.headerRightRender?.(),
      h('role-cell', slots.roleList?.({ roleList: user.roleList })),
      h('username-cell', slots.username?.({ username: user.username })),
      h('empty-username-cell', slots.username?.({ username: '' })),
    ])
  } }))
  app.config.globalProperties.$t = key => key
  app.mount(rootNode)
  t.after(() => app.unmount())
  return {
    rootNode,
    find: (tag, predicate = () => true) => descendants(rootNode).find(node => node.tag === tag && predicate(node)),
  }
}

test('catalog, groups, labels and search options share application names and retain original IDs', async t => {
  fixture()
  const { state } = hook(t)
  await state.load()
  assert.deepEqual(state.roles.value.map(role => role.name), ['管理员', '应用A-管理员', '应用B-管理员', '管理员'])
  assert.equal(state.roleGroups.value[0].roles[1].name, '应用A-管理员')
  assert.equal(state.formatRoleName({ id: 'a-role', name: '管理员' }), '应用A-管理员')
  assert.equal(state.formatRoleName({ id: 'hidden', name: '保留角色' }), '保留角色')
  assert.deepEqual(await state.getRoleOptions(), roles.map((role, index) => ({ label: state.roles.value[index].name, value: role.id })))
  assert.equal(roles[1].name, '管理员')
})

test('disabled applications keep user roles and groups available without loading application names', async t => {
  fixture({ catalog: [role('global')], groups: [{ ...group, roles: [role('global')] }] })
  applicationStore.scopeSupported = false
  const { state } = hook(t)
  await state.load()
  assert.equal(http.calls.some(call => call.url.startsWith('/business-application/')), false)
  assert.deepEqual(state.roles.value.map(item => item.id), ['global'])
  assert.equal(state.roleGroups.value[0].roles[0].name, '管理员')
  assert.equal(state.unavailable.value, false)
})

test('missing or failed application metadata falls back without disabling role selection', async t => {
  fixture()
  const { state } = hook(t)
  await state.load()
  const handler = http.handler
  for (const response of [() => Promise.reject(new Error('forbidden')), () => success([]),
    () => success([{ id: 'a', name: '' }]), () => ({ success: false })]) {
    http.handler = (method, url) => url.startsWith('/business-application/_query') ? response() : handler(method, url)
    await state.load()
    assert.equal(state.unavailable.value, false)
    assert.equal(state.roles.value[1].name, '管理员')
    assert.deepEqual(state.roles.value.map(role => role.id), roles.map(role => role.id))
    const ui = mount(t, Selector, {
      roles: state.roles.value, roleGroups: state.roleGroups.value, applications: state.applications.value,
    })
    const { treeData } = ui.find('role-select').props
    const appRoot = treeData.find(node => node.id === 'application_roles')
    assert.deepEqual(appRoot.children.map(node => [node.id, node.name, node.disabled]), [
      ['a-role', '管理员', undefined], ['b-role', '管理员', undefined], ['missing-role', '管理员', undefined],
    ])
  }
})

test('role or group errors protect edits and support a later successful load', async t => {
  fixture()
  const { state } = hook(t)
  const handler = http.handler
  for (const endpoint of ['/role/_query/no-paging', '/role/group/detail/_query/tree']) {
    http.handler = (method, url) => url === endpoint ? Promise.resolve({ success: false }) : handler(method, url)
    await assert.rejects(state.load())
    assert.equal(state.unavailable.value, true)
    assert.equal(state.loading.value, false)
    http.handler = handler
    await state.load()
    assert.equal(state.unavailable.value, false)
  }
})

test('overlapping list/filter requests are shared and disposed responses do not update state', async t => {
  fixture()
  let finish
  const handler = http.handler
  http.handler = (method, url) => url === '/role/_query/no-paging'
    ? new Promise(resolve => { finish = resolve }) : handler(method, url)
  const { state, stop } = hook(t)
  const first = state.loadRoleOptions()
  const second = state.loadRoleOptions()
  assert.equal(first, second)
  assert.equal(http.calls.filter(call => call.url === '/role/_query/no-paging').length, 1)
  stop()
  finish(success(roles))
  await first
  assert.deepEqual(state.roles.value, [])
})

test('dialog orders global groups and applications like role navigation, with unique selectable leaves', async t => {
  fixture({
    catalog: [...roles, role('global_role'), { ...role('custom-role'), groupId: 'custom' },
      { ...role('hidden-group-role'), groupId: 'not-visible' }],
    groups: [{ groupId: 'custom', groupName: '自定义', roles: [role('group-only')] },
      { ...group, roles: [roles[0], role('a-role'), role('missing-role', 'missing')] }],
    apps: [...applications].reverse(),
  })
  const ui = mount(t, EditDialog, { type: 'edit', data: { id: user.id }, visible: true })
  await flush()
  const { treeData, treeDefaultExpandedKeys, treeExpandAction, filterTreeNode } = ui.find('role-select').props
  const [globalRoot, appRoot, hidden] = treeData
  assert.deepEqual(treeData.map(node => node.name), ['RoleLeft.index.507330-5', 'ProjectApplication.role.title', '保留角色'])
  assert.deepEqual(globalRoot.children.map(node => node.id), ['group:default_group', 'group:custom', 'global_role', 'hidden-group-role'])
  assert.deepEqual(globalRoot.children[0].children.map(node => node.id), ['global'])
  assert.deepEqual(globalRoot.children[1].children.map(node => node.id), ['custom-role', 'group-only'])
  assert.deepEqual(appRoot.children.map(node => node.id), ['application:b', 'application:a', 'missing-role'])
  const [bRole, aRole] = appRoot.children.flatMap(node => node.children || [])
  assert.deepEqual([bRole.name, aRole.name], ['应用B-管理员', '应用A-管理员'])
  assert.ok(filterTreeNode('应用A', aRole))
  assert.ok(!filterTreeNode('应用A', bRole))
  assert.equal(appRoot.children[2].name, '管理员')
  const nodes = flatten(treeData)
  assert.equal(new Set(nodes.map(node => node.id)).size, nodes.length)
  assert.ok(nodes.filter(node => node.children).every(node => node.selectable === false && !node.disabled))
  assert.ok(nodes.filter(node => !node.children && node !== hidden).every(node => node.selectable !== false && !node.disabled))
  assert.equal(hidden.disabled, true)
  assert.equal(hidden.selectable, false)
  assert.deepEqual(treeDefaultExpandedKeys, [globalRoot.id, appRoot.id, 'application:a'])
  assert.equal(treeExpandAction, 'click')
  assert.equal(http.calls.filter(call => call.url === '/role/_query/no-paging').length, 1)
})

test('application roles can be selected and removed; unseen bindings stay protected', async t => {
  fixture()
  const { state } = hook(t)
  await state.load()
  const selected = ref(['a-role', 'hidden'])
  const ui = mount(t, defineComponent({ setup: () => () => h(Selector, {
    value: selected.value, roles: state.roles.value, roleGroups: state.roleGroups.value,
    applications: state.applications.value,
    extraData: [{ id: 'hidden', name: '保留角色' }], 'onUpdate:value': value => { selected.value = value },
  }) }))
  const nodes = flatten(ui.find('role-select').props.treeData)
  assert.ok(!nodes.find(node => node.id === 'a-role').disabled)
  assert.ok(!nodes.find(node => node.id === 'b-role').disabled)
  assert.equal(nodes.find(node => node.id === 'hidden').disabled, true)
  assert.equal(content(ui.find('role-tag', node => node.props.id === 'a-role')), '应用A-管理员')
  assert.equal(descendants(ui.find('role-tag', node => node.props.id === 'hidden')).some(node => node.props?.onClick), false)
  ui.find('role-select').props.change(['a-role', 'hidden', 'b-role'])
  await nextTick()
  const remove = descendants(ui.find('role-tag', node => node.props.id === 'a-role')).find(node => node.props?.onClick)
  remove.props.onClick({ stopPropagation() {} })
  await nextTick()
  assert.deepEqual(selected.value, ['hidden', 'b-role'])
  assert.equal(content(ui.find('role-tag', node => node.props.id === 'b-role')), '应用B-管理员')
  assert.equal(descendants(ui.rootNode).some(node => String(node.props?.class).includes('tag-blue')), false)
})

function mountUsernameDialog(t, type, component = EditDialog) {
  const closed = []
  const ui = mount(t, component, {
    type, data: { id: user.id }, visible: true, 'onUpdate:visible': value => closed.push(value),
  }, () => validate())
  const field = () => ui.find('a-form-item', node => node.props.name === 'username')
  const input = () => descendants(field()).find(node => node.tag === 'a-input').props
  // Run the mounted field's rules in Ant's validator, including validateFirst on submit.
  const validate = trigger => {
    const { rules, validateFirst } = field().props
    const active = trigger ? rules.filter(rule => !rule.trigger || [rule.trigger].flat().includes(trigger)) : rules
    return validateRules(['username'], input().value, active, {}, validateFirst)
  }
  return { input, validate, submit: () => ui.find('a-modal').props.onOk(), closed }
}

test('adding a username keeps typed or pasted @ visible and blocks remote validation and save until corrected', async t => {
  fixture()
  const handler = http.handler
  http.handler = async (method, url) => url === '/user/username/_validate' ? success({ passed: true }) : handler(method, url)
  const { input, validate, submit, closed } = mountUsernameDialog(t, 'add')
  await flush()
  for (const value of ['a@', 'pasted@example.org']) {
    input()['onUpdate:value'](value)
    await nextTick()
    assert.equal(input().value, value)
    await submit() // No blur before save.
    for (const trigger of ['change', 'blur']) {
      await assert.rejects(validate(trigger), errors => errors[0].errors[0] === 'components.EditUserDialog.usernameNoAtSign')
    }
    assert.deepEqual(closed, [])
    assert.ok(!http.calls.some(call => ['/user/username/_validate', '/user/detail/_create'].includes(call.url)))
  }
  input()['onUpdate:value']('fullwidth＠name')
  await nextTick()
  await validate('change') // The new local rule only reserves the ASCII character.
  input()['onUpdate:value']('corrected')
  await nextTick()
  await validate('change')
  await submit()
  assert.equal(http.calls.find(call => call.url === '/user/username/_validate').data, 'corrected')
  assert.equal(http.calls.find(call => call.url === '/user/detail/_create').data.user.username, 'corrected')
  assert.deepEqual(closed, [false])
})

async function enterUsername(t, { component = EditDialog, ...context }, taken = []) {
  fixture(context)
  const handler = http.handler
  http.handler = async (method, url, data) => url === '/user/username/_validate'
    ? success({ passed: !taken.includes(data), reason: 'taken' })
    : handler(method, url, data)
  const dialog = mountUsernameDialog(t, 'add', component)
  await flush()
  dialog.input()['onUpdate:value']('sy002')
  await nextTick()
  return dialog
}

test('project username validation trims the domain and adds a nonempty suffix only once', () => {
  const project = { projectRuntime: true, tenantDomain: '  project-b  ' }
  assert.equal(resolveProjectValidationUsername('', project), '')
  assert.equal(resolveProjectValidationUsername('sy002', { ...project, tenantDomain: '   ' }), 'sy002')
  assert.equal(resolveProjectValidationUsername('sy002', project), 'sy002@project-b')
  assert.equal(resolveProjectValidationUsername('sy002@project-b', project), 'sy002@project-b')
})

test('private deployment takes precedence over project runtime when resolving usernames', () => {
  assert.equal(resolveProjectValidationUsername('sy002', {
    privateDeployment: true, projectRuntime: true, tenantDomain: 'project-b',
  }), 'sy002')
})

test('both dialogs validate the raw username in private deployments even with project context', async t => {
  for (const component of [EditDialog, DepartmentDialog]) {
    const { validate } = await enterUsername(t, {
      component, privateDeployment: true, projectRuntime: true, tenantDomain: 'project-b',
    })
    await validate('blur')
    assert.deepEqual(http.calls.filter(call => call.url === '/user/username/_validate').map(call => call.data),
      ['sy002'])
  }
})

test('both dialogs reject username validation with the response message when result is missing', async t => {
  for (const component of [EditDialog, DepartmentDialog]) {
    const { validate } = await enterUsername(t, { component, projectRuntime: true, tenantDomain: 'project-b' })
    http.handler = async () => ({ message: 'validation unavailable' })
    await assert.rejects(validate('blur'), errors => errors[0].errors[0] === 'validation unavailable')
  }
})

test('department user creation scopes only the validation request to the current project', async t => {
  for (const [projectRuntime, expected] of [[true, 'sy002@project-b'], [false, 'sy002']]) {
    const { input, validate, submit } = await enterUsername(t, {
      component: DepartmentDialog, projectRuntime, tenantDomain: 'project-b',
    })
    await validate('blur')
    assert.equal(input().value, 'sy002')
    await submit()
    await flush()
    assert.deepEqual(http.calls.filter(call => call.url === '/user/username/_validate').map(call => call.data),
      [expected, expected])
    assert.equal(http.calls.find(call => call.url === '/user/detail/_create').data.user.username, 'sy002')
  }
})

test('a username taken on the platform and in another project is available in the current project', async t => {
  const { input, validate, submit } = await enterUsername(t,
    { projectRuntime: true, tenantDomain: 'project-b' }, ['sy002', 'sy002@project-a'])
  await validate('blur')
  await submit()
  assert.deepEqual(http.calls.filter(call => call.url === '/user/username/_validate').map(call => call.data),
    ['sy002@project-b', 'sy002@project-b'])
  assert.equal(input().value, 'sy002')
  assert.equal(http.calls.find(call => call.url === '/user/detail/_create').data.user.username, 'sy002')
})

test('a duplicate in the current project blocks direct submit and reports the server reason on blur', async t => {
  const { validate, submit, closed } = await enterUsername(t,
    { projectRuntime: true, tenantDomain: 'project-a' }, ['sy002@project-a'])
  await submit()
  assert.deepEqual(closed, [])
  assert.ok(!http.calls.some(call => call.url === '/user/detail/_create'))
  await assert.rejects(validate('blur'), errors => errors[0].errors[0] === 'taken')
})

test('username validation keeps the original name outside projects or without a project domain', async t => {
  for (const context of [{ projectRuntime: false, tenantDomain: 'tenant' }, { projectRuntime: true }]) {
    const { validate } = await enterUsername(t, context)
    await validate('blur')
    assert.equal(http.calls.find(call => call.url === '/user/username/_validate').data, 'sy002')
  }
})

test('editing a legacy username containing @ still saves the unchanged username', async t => {
  fixture()
  const handler = http.handler
  http.handler = async (method, url) => url === editUserPath ? success({ ...user, username: 'old@example.org' }) : handler(method, url)
  const { input, submit } = mountUsernameDialog(t, 'edit')
  await flush()
  assert.equal(input().disabled, true)
  await submit()
  assert.equal(http.calls.find(call => call.method === 'put').data.user.username, 'old@example.org')
  assert.ok(!http.calls.some(call => call.url === '/user/username/_validate'))
})

test('editing sends changed role IDs while preserving hidden roles, organization and position bindings', async t => {
  fixture()
  const ui = mount(t, EditDialog, { type: 'edit', data: { id: 'user-1' }, visible: true })
  await flush()
  ui.find('role-select').props.change(['hidden', 'b-role'])
  await nextTick()
  ui.find('a-modal').props.onOk()
  await flush()
  const saved = http.calls.find(call => call.method === 'put')
  assert.equal(saved.url, '/user/detail/user-1/_update')
  assert.deepEqual(saved.data.roleIdList, ['hidden', 'b-role'])
  assert.deepEqual(saved.data.orgIdList, ['org'])
  assert.deepEqual(saved.data.positions, ['position'])
  assert.equal('businessApplicationIdList' in saved.data, false)
  assert.equal(JSON.stringify(saved.data).includes('应用B-管理员'), false)
})

test('saving only the user name submits direct assignments from the edit endpoint', async t => {
  fixture()
  const ui = mount(t, EditDialog, { type: 'edit', data: {
    id: user.id, roleList: [{ id: 'derived-role' }], orgList: [{ id: 'derived-org' }], positions: [{ id: 'derived-position' }],
  }, visible: true })
  await flush()
  const nameInput = descendants(ui.find('a-form-item', node => node.props.name === 'name'))
    .find(node => node.tag === 'a-input')
  nameInput.props['onUpdate:value']('Renamed')
  await nextTick()
  await ui.find('a-modal').props.onOk()
  const saved = http.calls.find(call => call.url === '/user/detail/user-1/_update').data
  assert.equal(saved.user.name, 'Renamed')
  assert.deepEqual(saved.roleIdList, ['a-role', 'hidden'])
  assert.deepEqual(saved.orgIdList, ['org'])
  assert.deepEqual(saved.positions, ['position'])
  assert.ok(http.calls.some(call => call.url === editUserPath))
  assert.ok(!http.calls.some(call => call.url === '/user/detail/user-1'))
})

test('a failed edit detail request cannot submit empty assignments', async t => {
  fixture()
  const handler = http.handler
  http.handler = async (method, url) => url === editUserPath ? { success: false } : handler(method, url)
  const ui = mount(t, EditDialog, { type: 'edit', data: { id: user.id }, visible: true })
  await flush()
  assert.equal(ui.find('a-alert').props.message, 'components.EditUserDialog.detailLoadFailed')
  assert.equal(ui.find('a-modal').props['ok-button-props'].disabled, true)
  await ui.find('a-modal').props.onOk()
  assert.ok(!http.calls.some(call => call.method === 'put'))
})

test('add and edit dialogs show a plain role label without document help', async t => {
  for (const type of ['add', 'edit']) {
    fixture()
    const ui = mount(t, EditDialog, { type, data: type === 'edit' ? { id: user.id } : {}, visible: true })
    await flush()
    const field = ui.find('a-form-item', node => node.props.name === 'roleIdList')
    assert.equal(descendants(field).some(node => node.props?.['data-help-key'] !== undefined), false)
    assert.equal(field.props.label, 'components.EditUserDialog.939453-12')
  }
})

test('new users can receive roles from multiple applications through the existing create request', async t => {
  fixture()
  const ui = mount(t, EditDialog, { type: 'add', data: {}, visible: true })
  await flush()
  ui.find('role-select').props.change(['a-role', 'b-role'])
  await nextTick()
  ui.find('a-modal').props.onOk()
  await flush()
  const saved = http.calls.find(call => call.url === '/user/detail/_create').data
  assert.deepEqual(saved.roleIdList, ['a-role', 'b-role'])
  assert.equal('businessApplicationIdList' in saved, false)
})

test('admin and project owners remain read-only including the custom selected-tag close button', async t => {
  for (const identity of [{ username: 'admin' }, { typeId: 'projectOwner' }, { type: { value: 'projectOwner' } }]) {
    fixture()
    const handler = http.handler
    http.handler = (method, url) => url === editUserPath ? Promise.resolve(success({ ...user, ...identity })) : handler(method, url)
    const ui = mount(t, EditDialog, { type: 'edit', data: { id: 'user-1' }, visible: true })
    await flush()
    assert.equal(ui.find('role-select').props.disabled, true)
    assert.equal(descendants(ui.find('role-tag', node => node.props.id === 'a-role')).some(node => node.props?.onClick), false)
  }
})

test('user table role cells and filter options show the same names and filtering still submits role IDs', async t => {
  fixture()
  const ui = mount(t, UserPage)
  await flush()
  assert.equal(content(ui.find('role-cell')), '应用A-管理员,保留角色')
  const column = ui.find('ConditionFilter').props.columns.find(column => column.dataIndex === 'roleList')
  assert.deepEqual((await column.search.options()).find(option => option.value === 'b-role'), { label: '应用B-管理员', value: 'b-role' })
  ui.find('ConditionFilter').props.onChange({ filter: { terms: [{ column: 'roleList', termType: 'eq', value: 'b-role' }] } })
  await nextTick()
  assert.deepEqual(ui.find('table').props.params.terms, [{ column: 'id$in-dimension$role', value: 'b-role' }])
})

test('user table username cells render copyable full username and omit copy control when empty', async t => {
  fixture()
  const ui = mount(t, UserPage)
  await flush()
  const usernameCell = ui.find('username-cell')
  assert.equal(content(usernameCell), 'tester')
  const copyControl = descendants(usernameCell).find(node => node.tag === 'a-typography-text')
  assert.deepEqual(copyControl?.props.copyable, { text: 'tester' })
  const emptyCell = ui.find('empty-username-cell')
  assert.equal(content(emptyCell), 'comm.table.empty')
  assert.equal(descendants(emptyCell).some(node => node.tag === 'a-typography-text'), false)
})

test('saving from the user page refreshes the role directory for roles created while editing', async t => {
  fixture()
  const ui = mount(t, UserPage)
  await flush()
  const handler = http.handler
  http.handler = (method, url) => url === '/role/_query/no-paging'
    ? Promise.resolve(success([...roles, role('new-app-role', 'a')])) : handler(method, url)
  ui.find('j-permission-button', node => node.props.hasPermission === 'system/User:add').props.onClick()
  await flush()
  ui.find('role-select').props.change(['new-app-role'])
  await nextTick()
  const beforeSave = http.calls.filter(call => call.url === '/role/_query/no-paging').length
  ui.find('a-modal').props.onOk()
  await flush()
  assert.equal(http.calls.filter(call => call.url === '/role/_query/no-paging').length, beforeSave + 1)
  assert.deepEqual(http.calls.find(call => call.url === '/user/detail/_create').data.roleIdList, ['new-app-role'])
})

test('edge contact visibility applies to table, filter and dialogs while edits preserve stored contacts', async t => {
  fixture()
  const registryKey = 'system/User:user-fields'
  const contactKeys = ['telephone', 'email']
  const shared = mount(t, UserPage)
  assert.ok(contactKeys.every(key => shared.find('table').props.columns.some(column => column.key === key)))

  registryFixture.set(registryKey, [{ mode: 'hide', target: 'contact' }])
  t.after(() => registryFixture.delete(registryKey))
  const edge = mount(t, UserPage)
  for (const tag of ['table', 'ConditionFilter']) {
    const keys = edge.find(tag).props.columns.map(column => column.key)
    assert.ok(contactKeys.every(key => !keys.includes(key)))
    assert.ok(keys.includes('username'))
  }
  edge.find('j-permission-button', node => node.props.hasPermission === 'system/User:add').props.onClick()
  await flush()
  assert.ok(edge.find('a-form-item', node => node.props.name === 'name'))
  assert.ok(contactKeys.every(key => !edge.find('a-form-item', node => node.props.name === key)))

  const contact = { telephone: '13800000000', email: 'user@example.test' }
  const handler = http.handler
  http.handler = (method, url) => url === editUserPath
    ? Promise.resolve(success({ ...user, ...contact })) : handler(method, url)
  const editing = mount(t, EditDialog, { type: 'edit', data: { id: user.id }, visible: true, hideContactFields: true })
  await flush()
  assert.ok(contactKeys.every(key => !editing.find('a-form-item', node => node.props.name === key)))
  await editing.find('a-modal').props.onOk()
  const saved = http.calls.find(call => call.method === 'put').data.user
  for (const key of contactKeys) assert.equal(saved[key], contact[key])
})

function mountResetDialog(t, targetId = user.id, validate) {
  fixture()
  sessionFixture.userInfo.id = user.id
  sessionFixture.token = 'self-token'
  sessionFixture.currentSession = true
  sessionFixture.messages.length = 0
  const events = []
  const ui = mount(t, EditDialog, {
    type: 'reset', visible: true, data: { id: targetId },
    onConfirm: () => events.push('confirm'),
    'onUpdate:visible': value => events.push(['visible', value]),
  }, validate)
  return { events, modal: () => ui.find('a-modal').props }
}

test('resetting the current user coordinates before the request, ignores duplicate submit and skips refresh', async t => {
  const { events, modal } = mountResetDialog(t)
  const handler = http.handler
  let finish
  const resetResponse = new Promise(resolve => { finish = resolve })
  http.handler = async (method, url) => {
    if (!url.endsWith('/password/_reset')) return handler(method, url)
    sessionFixture.steps.push('request')
    return resetResponse
  }
  const submit = modal().onOk()
  await flush()
  await modal().onOk()
  assert.deepEqual(sessionFixture.steps, ['begin', 'request'])
  assert.equal(http.calls.filter(call => call.url.endsWith('/password/_reset')).length, 1)
  finish(success(null))
  await submit
  assert.deepEqual(events, [['visible', false]])
  assert.deepEqual(sessionFixture.steps, [
    'begin', 'request', 'clear-verify',
    ['navigate', { reason: 'logout', destination: 'source-page', expiredToken: 'self-token' }],
    ['complete', true],
  ])
  const resetCall = http.calls.find(call => call.url.endsWith('/password/_reset'))
  assert.equal(resetCall?.config?.expectedToken, 'self-token')
})

test('self password reset aborts navigation when another tab switches session while request is in flight', async t => {
  const { events, modal } = mountResetDialog(t)
  const handler = http.handler
  let finish
  const resetResponse = new Promise(resolve => { finish = resolve })
  http.handler = async (method, url) => {
    if (!url.endsWith('/password/_reset')) return handler(method, url)
    sessionFixture.steps.push('request')
    return resetResponse
  }
  const submit = modal().onOk()
  await flush()
  sessionFixture.token = 'new-tab-token'
  finish(success(null))
  await submit
  assert.deepEqual(events, [])
  assert.deepEqual(sessionFixture.steps, ['begin', 'request', ['complete', false]])
})

test('self password reset aborts before sending when no current token exists', async t => {
  const { events, modal } = mountResetDialog(t)
  sessionFixture.token = undefined
  const callsBefore = http.calls.length
  await modal().onOk()
  await flush()
  assert.equal(http.calls.length, callsBefore)
  assert.deepEqual(events, [])
  assert.deepEqual(sessionFixture.steps, [])
  assert.deepEqual(sessionFixture.messages, [['warning', 'PersonalCenter.identityFailed']])
})

test('self password reset notifies user to retry when canceled by a session token refresh', async t => {
  const { events, modal } = mountResetDialog(t)
  const handler = http.handler
  http.handler = async (method, url) => {
    if (!url.endsWith('/password/_reset')) return handler(method, url)
    sessionFixture.token = 'refreshed-session-token'
    throw new Error('session_changed')
  }
  await modal().onOk()
  await flush()
  assert.deepEqual(events, [])
  assert.deepEqual(sessionFixture.steps, ['begin', ['complete', false]])
  assert.deepEqual(sessionFixture.messages, [['warning', 'PersonalCenter.identityFailed']])
})

test('self password reset aborts before sending when another tab already replaced the session before submit', async t => {
  const { events, modal } = mountResetDialog(t)
  sessionFixture.token = 'other-tab-token-b'
  sessionFixture.currentSession = false
  const callsBefore = http.calls.length
  await modal().onOk()
  await flush()
  assert.equal(http.calls.length, callsBefore)
  assert.deepEqual(events, [])
  assert.deepEqual(sessionFixture.steps, [])
  assert.deepEqual(sessionFixture.messages, [['warning', 'PersonalCenter.identityFailed']])
})

test('resetting another user keeps the current session, binds expectedToken and emits confirm to refresh', async t => {
  const { events, modal } = mountResetDialog(t, 'other-user')
  const handler = http.handler
  http.handler = (method, url) => url === '/user/other-user/password/_reset' ? success(null) : handler(method, url)
  await modal().onOk()
  assert.deepEqual(events, ['confirm', ['visible', false]])
  assert.deepEqual(sessionFixture.steps, [])
  const resetCall = http.calls.find(call => call.url === '/user/other-user/password/_reset')
  assert.equal(resetCall?.config?.expectedToken, 'self-token')
  assert.equal(resetCall?.config?.allowSameAccountReloginReplay, false)
})

test('resetting another user aborts before sending when another tab already replaced the session', async t => {
  const { events, modal } = mountResetDialog(t, 'other-user')
  sessionFixture.token = 'other-tab-token-b'
  sessionFixture.currentSession = false
  const callsBefore = http.calls.length
  await modal().onOk()
  await flush()
  assert.equal(http.calls.length, callsBefore)
  assert.deepEqual(events, [])
  assert.deepEqual(sessionFixture.steps, [])
  assert.deepEqual(sessionFixture.messages, [['warning', 'PersonalCenter.identityFailed']])
})

test('empty user IDs do not count as a self reset', async t => {
  const { events, modal } = mountResetDialog(t, '')
  sessionFixture.userInfo.id = ''
  await modal().onOk()
  assert.deepEqual(events, [])
  assert.deepEqual(sessionFixture.steps, [])
  assert.equal(http.calls.some(call => call.url.endsWith('/password/_reset')), false)
})

for (const [name, response] of [
  ['unsuccessful response', () => ({ status: 200, success: false })],
  ['verification cancelled', () => Promise.reject(new Error('verify_canceled'))],
]) {
  test(`self reset with ${name} releases the coordinator without closing or navigating`, async t => {
    const { events, modal } = mountResetDialog(t)
    const handler = http.handler
    http.handler = (method, url) => url.endsWith('/password/_reset') ? response() : handler(method, url)
    await modal().onOk()
    await nextTick()
    assert.equal(modal().confirmLoading, false)
    assert.deepEqual(events, [])
    assert.deepEqual(sessionFixture.steps, ['begin', ['complete', false]])
  })
}

test('form validation failure does not register navigation or submit a reset', async t => {
  const { events, modal } = mountResetDialog(t, user.id, async () => { throw new Error('invalid') })
  await modal().onOk()
  assert.deepEqual(events, [])
  assert.deepEqual(sessionFixture.steps, [])
  assert.equal(http.calls.some(call => call.url.endsWith('/password/_reset')), false)
})
