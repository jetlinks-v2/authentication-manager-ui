import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import test from 'node:test'
import { build } from 'esbuild'
import { Form } from 'ant-design-vue'
import { createRenderer, h, nextTick, reactive } from 'vue'
import { compileScript, compileStyleAsync, parse } from 'vue/compiler-sfc'

const moduleRoot = fileURLToPath(new URL('..', import.meta.url))
const { outputFiles } = await build({
  entryPoints: [fileURLToPath(new URL('../views/system/ThirdPartyLogin/Save/ConfigForm.vue', import.meta.url))],
  bundle: true, write: false, platform: 'node', format: 'esm',
  plugins: [{
    name: 'login-form-boundaries',
    setup(plugin) {
      plugin.onResolve({ filter: /\/api\/system\/thirdPartyUserSync$/ }, args => ({ path: args.path, namespace: 'inspect' }))
      plugin.onLoad({ filter: /.*/, namespace: 'inspect' }, () => ({
        contents: 'export const inspectUserSyncEndpoint = (...args) => globalThis.inspectEndpoint(...args)',
      }))
      plugin.onResolve({ filter: /^@authentication-manager-ui\/api\/system\/documentHelp$/ }, () => ({
        path: fileURLToPath(new URL('../api/system/documentHelp.ts', import.meta.url)),
      }))
      plugin.onResolve({ filter: /^@authentication-manager-ui\/api\/system\/thirdPartyLogin$/ }, args => ({ path: args.path, namespace: 'ssoTestApi' }))
      plugin.onLoad({ filter: /.*/, namespace: 'ssoTestApi' }, () => ({
        contents: `
          export const startApplicationSsoTestLogin = (...args) => globalThis.startSsoTestLogin ? globalThis.startSsoTestLogin(...args) : Promise.resolve({ success: true, result: {} })
          export const getApplicationSsoTestLoginResult = (...args) => globalThis.getSsoTestLoginResult ? globalThis.getSsoTestLoginResult(...args) : Promise.resolve({ success: true, result: { status: 'PENDING' } })
          export const deleteApplicationSsoTestLogin = (...args) => globalThis.deleteSsoTestLogin ? globalThis.deleteSsoTestLogin(...args) : Promise.resolve({ success: true })
        `,
      }))
      plugin.onResolve({ filter: /^\.\.\/components\/SsoLoginSandboxPreview\.vue$/ }, args => ({ path: args.path, namespace: 'ssoSandboxPreview' }))
      plugin.onLoad({ filter: /.*/, namespace: 'ssoSandboxPreview' }, () => ({
        contents: `
          import { h } from "vue"
          export default {
            props: ["showOnLogin", "methods"],
            emits: ["test"],
            setup(props, { emit }) {
              return () => h("div", { class: "sso-sandbox-preview-stub" }, props.showOnLogin
                ? (props.methods || []).map(item => h("button", { key: item.key, type: "button", class: "method-button", onClick: () => emit("test") }, item.label))
                : [])
            },
          }
        `,
      }))
      plugin.onResolve({ filter: /^vue$/ }, () => ({ path: import.meta.resolve('vue'), external: true }))
      plugin.onLoad({ filter: /\.vue$/ }, async ({ path }) => {
        const { descriptor } = parse(await readFile(path, 'utf8'), { filename: path })
        return { contents: compileScript(descriptor, { id: path, inlineTemplate: true }).content, loader: 'ts', resolveDir: dirname(path) }
      })
      plugin.onResolve({ filter: /^@jetlinks-web-core\/utils\/validate$/ }, () => ({
        path: fileURLToPath(new URL('../../../jetlinks-web-core/src/utils/validate.ts', import.meta.url)),
      }))
      plugin.onResolve({ filter: /^@jetlinks-web-core\/utils\/documentHelpContent$/ }, () => ({
        path: fileURLToPath(new URL('../../../jetlinks-web-core/src/utils/documentHelpContent.ts', import.meta.url)),
      }))
      plugin.onResolve({ filter: /^(vue-i18n|ant-design-vue|@jetlinks-web\/core|@jetlinks-web-core\/locales|@jetlinks-web-core\/api\/comm|@jetlinks-web-core\/api\/document|@jetlinks-web-core\/components|@jetlinks-web-core\/store\/system|@jetlinks-web-core\/utils|\.\.\/methodIcons)$/ }, args => ({ path: args.path, namespace: 'fixture' }))
      plugin.onLoad({ filter: /.*/, namespace: 'fixture' }, ({ path }) => ({
        contents: path === 'vue-i18n' ? 'import { ref } from "vue"; export const useI18n = () => ({ t: key => key, te: () => false, locale: globalThis.testLocale || ref("zh") })'
          : path === '@jetlinks-web/core' ? 'export const request = { get: (url, params, options) => url === "/system/config/document-help" && globalThis.fetchDocumentHelp ? globalThis.fetchDocumentHelp(url, params, options) : Promise.resolve({ success: true, result: {} }) }'
          : path === '@jetlinks-web-core/locales' ? 'export default { global: { t: key => key } }'
          : path === 'ant-design-vue' ? 'import { h } from "vue"; export const message = { success() {}, error() {} }; export const Popover = { setup: (_, { slots }) => () => h("div", slots.default?.()) }'
          : path === '@jetlinks-web-core/store/system' ? 'export const useSystemStore = () => ({ layout: { title: "Demo Project", logo: "/logo.png" }, systemInfo: { front: {} } })'
          : path === '@jetlinks-web-core/utils' ? 'export const onlyMessage = () => {}'
            : path === '@jetlinks-web-core/api/document' ? 'export const getDocumentHelpSettings = () => Promise.resolve({ success: true, result: {} })'
            : path === '@jetlinks-web-core/components' ? 'import { h } from "vue"; export const MarkdownPreview = { props: ["content"], setup: p => () => h("div", { class: "markdown-preview" }, p.content) }; export const StatusTag = { props: ["text", "status"], setup: p => () => h("span", { class: "status-tag" }, p.text) }'
            : path === '../methodIcons' ? 'export const methodIcons = {}'
              : 'export const getFileReadUrl = value => value; export const fileUpload = () => { throw new Error("Unexpected upload") }',
        resolveDir: moduleRoot,
      }))
    },
  }],
})
const { default: ConfigForm } = await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].text).toString('base64')}`)

const node = tag => ({ tag, children: [], props: {}, style: {}, querySelector() { return null } })
const renderer = createRenderer({
  createElement: node,
  createText: text => ({ ...node('#text'), text }),
  createComment: text => ({ ...node('#comment'), text }),
  insert(child, parent, anchor) {
    if (child.parent) {
      const siblings = child.parent.children
      siblings.splice(siblings.indexOf(child), 1)
    }
    child.parent = parent
    const index = anchor ? parent.children.indexOf(anchor) : -1
    parent.children.splice(index < 0 ? parent.children.length : index, 0, child)
  },
  remove(child) {
    const siblings = child.parent?.children
    if (siblings) siblings.splice(siblings.indexOf(child), 1)
  },
  setText(element, text) { element.text = text },
  setElementText(element, text) { element.text = text },
  patchProp(element, key, _, value) { element.props[key] = value },
  parentNode: element => element.parent,
  nextSibling(element) {
    const siblings = element.parent?.children || []
    return siblings[siblings.indexOf(element) + 1] || null
  },
})
const walk = root => [root, ...root.children.flatMap(walk)]
const textOf = root => (root.text || '') + root.children.map(textOf).join('')
const settle = async () => { await new Promise(setImmediate); await nextTick() }

async function mount(t, editing, testConnection, extra = {}) {
  const previousWindow = globalThis.window
  // Ant Form uses responsive breakpoints; validation and field registration remain real.
  globalThis.window = { matchMedia: () => ({ matches: false, addListener() {}, removeListener() {} }) }
  const props = reactive({ open: false, method: 'oauth2', editing, initialTab: 'sso', canSyncUsers: false, ...extra })
  const saves = []
  let goSyncCount = 0
  const app = renderer.createApp({ setup: () => () => props.open ? h(ConfigForm, {
    method: props.method, editing: props.editing, initialTab: props.initialTab, canSyncUsers: props.canSyncUsers,
    callbackBasePath: props.callbackBasePath, testConnection,
    onSave: draft => saves.push(JSON.parse(JSON.stringify(draft))),
    onCancel: () => { props.open = false },
    'onGo-sync': () => { goSyncCount++ },
  }) : null })
  app.config.globalProperties.$t = key => key
  app.component('a-form', Form)
  app.component('a-alert', { setup: (_, { attrs, slots }) => () => h('a-alert', attrs, slots.description?.()) })
  // Keep Ant's real registration/validation; omit DOM-only error animations in this renderer.
  app.component('a-form-item', {
    inheritAttrs: false,
    setup: (_, { attrs, slots }) => () => h('div', { 'data-field': attrs.name }, [
      h(Form.Item, { ...attrs, noStyle: true }, slots),
      attrs.extra,
    ]),
  })
  app.component('EqualHeightColumns', {
    setup: (_, { slots }) => () => h('div', [slots.left(), slots.right()]),
  })
  app.component('QuickFilterSidebar', { setup: (_, { attrs }) => () => h('nav', attrs) })
  app.component('a-tabs', {
    props: ['activeKey'], emits: ['update:activeKey'],
    setup: (p, { emit, attrs, slots }) => () => h('a-tabs', {
      ...attrs, activeKey: p.activeKey,
      setActiveKey: value => emit('update:activeKey', value),
    }, slots.default?.()),
  })
  app.component('a-tab-pane', {
    setup: (_, { attrs, slots }) => () => h('a-tab-pane', attrs, [slots.tab?.(), slots.default?.()]),
  })
  app.component('a-badge', {
    props: ['count'],
    setup: (p, { attrs, slots }) => () => h('a-badge', { ...attrs, count: p.count }, slots.default?.()),
  })
  app.component('a-steps', {
    props: ['current'],
    emits: ['change'],
    setup: (p, { emit, attrs, slots }) => () => h('div', {
      ...attrs,
      class: 'a-steps',
      current: p.current,
      setCurrent: value => emit('change', value),
    }, slots.default?.()),
  })
  app.component('a-step', {
    setup: (_, { attrs, slots }) => () => h('div', attrs, [slots.title?.(), slots.default?.()]),
  })
  app.component('a-popover', {
    setup: (_, { attrs, slots }) => () => h('div', attrs, [slots.default?.(), slots.content?.()]),
  })
  for (const name of ['a-collapse', 'a-collapse-panel', 'a-spin', 'BasisSection', 'StickyActionBar', 'a-upload', 'a-radio-button', 'a-row', 'a-col', 'a-tag', 'a-table', 'j-badge-status', 'AIcon']) {
    app.component(name, { setup: (_, { attrs, slots }) => () => h('div', attrs, slots.default?.()) })
  }
  for (const name of ['a-auto-complete', 'a-input', 'a-input-password', 'a-textarea', 'a-switch', 'a-select', 'a-radio-group', 'form-item-role', 'form-item-org']) {
    app.component(name, {
      props: ['value', 'checked'], emits: ['update:value', 'update:checked'],
      setup: (p, { emit, attrs, slots }) => () => h(name, {
        ...attrs, value: p.value, checked: p.checked,
        setValue: value => emit('update:value', value),
        setChecked: value => emit('update:checked', value),
      }, [slots.default?.(), slots.addonAfter?.()]),
    })
  }
  for (const name of ['a-button', 'j-permission-button']) {
    app.component(name, { setup: (_, { attrs, slots }) => () => h('button', attrs, slots.default?.()) })
  }
  const root = node('root')
  app.mount(root)
  t.after(() => { app.unmount(); globalThis.window = previousWindow })
  props.open = true
  await settle()
  const find = predicate => walk(root).find(predicate)
  const byTag = tag => find(item => item.tag === tag)
  const button = key => find(item => item.tag === 'button' && textOf(item) === key)
  const field = name => {
    const container = find(item => String(item.props['data-field']) === String(name))
    return container && walk(container).find(item => item.props.setValue)
  }
  return {
    root, props, saves, get goSyncCount() { return goSyncCount }, find, byTag, button, field,
    tab: () => byTag('a-tabs')?.props.activeKey,
    async setTab(value) {
      byTag('a-tabs').props.setActiveKey(value)
      await settle()
    },
    tabBadge(label) {
      const pane = walk(root).find(item => item.tag === 'a-tab-pane' && textOf(item).includes(label))
      return Number(pane && walk(pane).find(item => item.tag === 'a-badge')?.props.count || 0)
    },
    async set(name, value) {
      const control = field(name)
      assert.ok(control, `${name} must be rendered`)
      if (control.tag === 'a-switch') control.props.setChecked(value)
      else control.props.setValue(value)
      await settle()
    },
    password: () => find(item => item.props.placeholder === 'ThirdPartyLogin.defaultPasswdPlaceholder'),
    async setAutoCreate(value) {
      const field = find(item => item.props['data-field'] === 'autoCreateUser')
      assert.ok(field, 'auto-create must be rendered')
      const control = walk(field).find(item => item.tag === 'a-switch')
      control.props.setChecked(value)
      await settle()
    },
    async save() { await button('ThirdPartyLogin.save').props.onClick(); await settle() },
    async cancel() { await button('ThirdPartyLogin.cancel').props.onClick(); await settle() },
  }
}

const existing = (overrides = {}) => ({
  id: 'existing', method: 'wechat', name: 'Example', appId: 'example-app', secret: 'app-secret-fixture',
  autoCreateUser: true, defaultPasswd: 'ExistingPass123', usernamePrefix: 'external-',
  roleIdList: ['role-1'], orgIdList: ['org-1'], ...overrides,
})

const callbackSwitch = form => form.find(item => item.props['aria-label'] === 'ThirdPartyLogin.customCallbackParams')

const oidc = (overrides = {}) => existing({
  method: 'oidc', issuer: 'https://issuer.test', discovery: true, fetchUserInfo: false,
  clientId: 'oidc-client', authenticationMethod: 'client_secret_basic', scope: 'openid',
  ...overrides,
})

test('navigation keeps SSO steps focused and isolates external directory in its own tab', async t => {
  const form = await mount(t)
  const ssoStepsBar = () => form.find(item => item.props['data-steps'] === 'sso')
  const ssoSteps = () => walk(ssoStepsBar()).filter(item => item.props['data-step'])
  const keys = () => ssoSteps().map(item => item.props['data-step'])
  const counts = () => ssoSteps().map(item => Number(walk(item).find(child => child.tag === 'a-badge')?.props.count || 0))
  const activeStepKey = () => ssoSteps().find(item => String(item.props.class || '').includes('is-open'))?.props['data-step']
  for (const method of ['wechat', 'dingtalk', 'oauth2', 'oidc']) {
    await form.set('method', method)
    assert.deepEqual(keys(), ['basic', 'credentials', 'accountBinding', 'defaultPermissions'])
    assert.equal(Boolean(form.byTag('a-tabs')), ['oauth2', 'oidc'].includes(method))
  }
  await form.setTab('userSync')
  assert.equal(form.tab(), 'userSync')
  const toggle = form.find(item => item.props['aria-label'] === 'ScimConfig.enabled')
  toggle.props.setChecked(true)
  await settle()
  await form.save()
  assert.equal(form.tab(), 'userSync')
  assert.equal(form.tabBadge('ThirdPartyLogin.userSync'), 1)
  assert.equal(form.tabBadge('ThirdPartyLogin.tabSso'), 5)
  assert.deepEqual(counts(), [1, 3, 1, 0])
  await form.set(['userSync', 'authType'], 'oauth2_client_credentials')
  await form.save()
  assert.equal(form.tabBadge('ThirdPartyLogin.userSync'), 4)
  await form.set(['userSync', 'authType'], 'reuse_sso_credentials')
  assert.equal(form.tabBadge('ThirdPartyLogin.userSync'), 1)
  await form.setTab('sso')
  await form.set('name', 'Example')
  await form.save()
  assert.equal(activeStepKey(), 'credentials')
  toggle.props.setChecked(false)
  await form.setAutoCreate(false)
  assert.equal(form.tabBadge('ThirdPartyLogin.userSync'), 0)
  assert.deepEqual(counts(), [0, 3, 0, 0])
  await form.setTab('userSync')
  await form.set('method', 'wechat')
  assert.equal(form.byTag('a-tabs'), undefined)
  assert.deepEqual(counts(), [0, 0, 0, 0])
  assert.equal(form.saves.length, 0)
})

test('initialTab opens external directory directly when supported and exposes Sync Users shortcut', async t => {
  const form = await mount(t, oidc({ userSync: { enabled: true, usersUrl: 'https://scim.test' } }), undefined, {
    initialTab: 'userSync', canSyncUsers: true,
  })
  assert.equal(form.tab(), 'userSync')
  const ssoSteps = walk(form.find(item => item.props['data-steps'] === 'sso')).filter(item => item.props['data-step'])
  assert.deepEqual(ssoSteps.map(item => item.props['data-step']), ['basic', 'credentials', 'accountBinding', 'defaultPermissions'])
  const allSteps = walk(form.root).filter(item => item.props['data-step'])
  assert.deepEqual(allSteps.slice(4).map(item => item.props['data-step']), ['connection', 'groups', 'roles', 'members'])
  assert.deepEqual(walk(form.root).filter(item => String(item.props.class || '').includes('variable-picker__token')).map(textOf), ['{page}', '{pageSize}', '{keyword}'])
  await form.set(['userSync', 'mapping', 'usernameField'], 'login')
  assert.equal(form.field(['userSync', 'mapping', 'usernameField']).props.value, 'login')
  const goSync = form.button('ThirdPartyLogin.goSyncUsers')
  assert.ok(goSync)
  goSync.props.onClick()
  assert.equal(form.goSyncCount, 1)

  const wechatForm = await mount(t, existing({ method: 'wechat' }), undefined, { initialTab: 'userSync', canSyncUsers: true })
  assert.equal(wechatForm.byTag('a-tabs'), undefined)
  assert.equal(wechatForm.button('ThirdPartyLogin.goSyncUsers'), undefined)
})

const sync = key => ['userSync', key]

test('directory preview and inspection show server details without optional endpoints', async t => {
  const error = 'HTTP 401 Unauthorized https://example.com/users'
  globalThis.inspectEndpoint = async () => ({ connected: false, error })
  t.after(() => { delete globalThis.inspectEndpoint })
  const form = await mount(t, oidc({ userSync: {
    enabled: true, authType: 'bearer_token', hasSecret: true, usersUrl: 'https://example.com/users',
  } }), async () => ({ connected: false, samples: [], error }), { initialTab: 'userSync' })
  await form.button('ScimConfig.test').props.onClick()
  await settle()
  assert.ok(textOf(form.byTag('a-alert')).includes(error))
  await form.button('ScimConfig.inspect').props.onClick()
  await settle()
  assert.ok(form.find(item => item.tag === 'a-alert' && item.props.message === error))
})

test('inspection keeps separate samples, updates options and reuses credentials only for visited origins', async t => {
  const calls = []
  globalThis.inspectEndpoint = async (...args) => {
    calls.push(args)
    const rawSample = args[1] === 'groups'
      ? { data: { list: [{ id: 0, info: { login: 'ops' }, token: '***' }] }, other: [{ code: 'alt' }] }
      : [{ uid: 1, active: false, username: 'bob' }, { active: true }]
    return { connected: true, rawSample, detectedListPaths: args[1] === 'groups' ? ['data.list', 'other'] : [''] }
  }
  t.after(() => { delete globalThis.inspectEndpoint })
  const form = await mount(t, oidc({ userSync: {
    enabled: true, authType: 'bearer_token', hasSecret: true, usersUrl: 'https://example.com/users',
    fetchGroups: true, groupsUrl: 'https://example.com/groups', fetchRoles: true, rolesUrl: 'https://example.com/roles',
    mapping: { groupVariables: { org: 'info.login' } },
  } }), undefined, { initialTab: 'userSync' })
  const inspect = async target => {
    const area = form.find(item => item.props['data-section'] === target)
    await walk(area).find(item => item.tag === 'button' && textOf(item) === 'ScimConfig.inspect').props.onClick()
    await settle()
  }
  const mapping = key => ['userSync', 'mapping', key]
  const options = key => form.field(mapping(key)).props.options.map(item => item.value)
  await form.set(sync('usersUrl'), '')
  await form.set(sync('rolesUrl'), 'https://other.test/roles')
  await inspect('groups')
  assert.equal(calls[0][0], 'existing')
  assert.equal(calls[0][2].hasSecret, true)
  assert.deepEqual(options('groupIdField'), ['data.list.id', 'data.list.info.login', 'other.code'])
  await form.set(mapping('groupIdField'), 'other.code')
  assert.equal(form.field(mapping('groupIdField')).props.value, 'other.code')
  await form.set(mapping('groupIdField'), 'data.list.info.login')
  assert.equal(form.field(mapping('groupIdField')).props.value, 'data.list.info.login')
  await form.setTab('sso')
  await form.setTab('userSync')
  await form.set(sync('usersUrl'), 'https://example.com/')
  form.find(item => String(item.props.class || '').includes('variable-tag') && walk(item).some(child => child.props.class === 'variable-picker__token' && textOf(child) === '{org}')).props.onClick()
  await settle()
  await inspect('members')
  assert.equal(calls[1][2].usersUrl, 'https://example.com/{org}')
  assert.equal(calls[1][2].hasSecret, true)
  assert.deepEqual(calls[1][4], { org: 'ops' })
  assert.deepEqual(options('activeValue'), ['false', 'true'])
  assert.equal(form.field(sync('externalIdField')).props.options[0].label, 'uid')
  await form.save()
  assert.equal(form.saves.length, 0)
  await form.set(sync('usersUrl'), 'https://example.com/{roleId}')
  await inspect('members')
  assert.equal(calls.length, 2)
})

test('list inspection ignores unfinished duplicate exports; members, preview and save require valid exports', async t => {
  const calls = []
  globalThis.inspectEndpoint = async (...args) => {
    calls.push(args)
    return { connected: true, rawSample: [{ id: 0 }], detectedListPaths: [''] }
  }
  t.after(() => { delete globalThis.inspectEndpoint })
  const previews = []
  const form = await mount(t, oidc({ userSync: {
    enabled: true, usersUrl: 'https://example.com/', variables: { tenant: 'fixed' },
    fetchGroups: true, groupsUrl: 'https://example.com/groups/', fetchRoles: true, rolesUrl: 'https://example.com/roles/',
    mapping: { groupVariables: { tenant: '' } },
  } }), async (_, config) => {
    previews.push(config)
    return { usersConnected: true, samples: [] }
  }, { initialTab: 'userSync' })
  const section = target => walk(form.find(item => item.props['data-section'] === target))
  const tag = (target, name) => section(target).find(item => String(item.props.class || '').includes('variable-tag')
    && walk(item).some(child => child.props.class === 'variable-picker__token' && textOf(child) === `{${name}}`))
  const inspect = async target => {
    await section(target).find(item => item.tag === 'button' && textOf(item) === 'ScimConfig.inspect').props.onClick()
    await settle()
  }
  for (const target of ['groups', 'roles']) {
    assert.equal(tag(target, 'keyword'), undefined)
    assert.equal(tag(target, 'tenant').props.title, 'fixed')
    tag(target, 'tenant').props.onClick()
    await settle()
    assert.equal(form.field(sync(`${target}Url`)).props.value, `https://example.com/${target}/{tenant}`)
    await inspect(target)
  }
  await inspect('members')
  await form.button('ScimConfig.test').props.onClick()
  await form.save()
  assert.deepEqual(calls.map(call => call[1]), ['groups', 'roles'])
  assert.equal(previews.length, 0)
  assert.equal(form.saves.length, 0)
  section('groups').find(item => item.props.placeholder === 'ScimConfig.variableName').props.setValue('groupId')
  section('groups').find(item => item.props.placeholder === 'ScimConfig.fieldPath').props.setValue('id')
  await settle()
  assert.equal(tag('groups', 'groupId'), undefined)
  assert.equal(tag('members', 'groupId').props.title, '0')
  tag('members', 'groupId').props.onClick()
  await settle()
  await inspect('members')
  assert.deepEqual(calls[2][4], { groupId: '0' })
  await form.button('ScimConfig.test').props.onClick()
  await form.save()
  for (const config of [calls[2][2], previews[0], form.saves[0].userSync]) {
    assert.deepEqual(config.mapping.groupVariables, { groupId: 'id' })
    assert.equal(config.usersUrl, 'https://example.com/{groupId}')
  }
})

test('variable rows reject duplicates within and across sources before saving', async t => {
  const form = await mount(t, oidc({ userSync: {
    enabled: true, usersUrl: 'https://example.com/{org}', fetchGroups: true, groupsUrl: 'https://example.com/groups',
    mapping: { groupVariables: { org: 'login' } },
  } }))
  const add = async name => {
    form.button('ScimConfig.addVariable').props.onClick()
    await settle()
    const last = key => walk(form.root).filter(item => item.props.placeholder === `ScimConfig.${key}` && item.props.value === '').at(0)
    last('variableName').props.setValue(name)
    last('fixedValue').props.setValue('fixed')
    await settle()
  }
  await add('org')
  await form.save()
  assert.equal(form.saves.length, 0)
  form.field(sync('variables')).props.setValue('tenant')
  await add('tenant')
  await form.save()
  assert.equal(form.saves.length, 0)
  form.button('ScimConfig.removeVariable').props.onClick()
  await settle()
  await form.save()
  assert.deepEqual(form.saves[0].userSync.variables, { tenant: 'fixed' })
})

test('user URL templates require the matching switch and absolute endpoint on save and preview', async t => {
  const previews = []
  const form = await mount(t, oidc({ userSync: {
    enabled: true, mapping: { groupVariables: { groupId: 'id' }, roleVariables: { roleId: 'id' } },
  } }), async (_, config) => {
    previews.push(config)
    return { connected: true, samples: [] }
  })
  const submit = async () => {
    await form.button('ScimConfig.test').props.onClick()
    await form.save()
  }
  for (const url of ['', '/Users', 'https://{groupId}.example.com/Users', 'http://example.com/Users']) {
    await form.set(sync('usersUrl'), url)
    await submit()
  }
  assert.equal(previews.length, 0)
  assert.equal(form.saves.length, 0)
  for (const [variable, toggle, endpoint] of [['groupId', 'fetchGroups', 'groupsUrl'], ['roleId', 'fetchRoles', 'rolesUrl']]) {
    const count = previews.length
    await form.set(sync('usersUrl'), `https://example.com/{${variable}}/members?page={page}&size={pageSize}&q={keyword}`)
    await submit()
    await form.set(sync(toggle), true)
    for (const url of ['', '/list', 'https://example.com/{roleId}']) {
      await form.set(sync(endpoint), url)
      await submit()
    }
    assert.equal(previews.length, count)
    assert.equal(form.saves.length, count)
    await form.set(sync(endpoint), 'https://example.com/list')
    await submit()
    assert.equal(previews.length, count + 1)
    assert.equal(form.saves.length, count + 1)
    await form.set(sync(toggle), false)
    await submit()
    assert.equal(previews.length, count + 1)
    assert.equal(form.saves.length, count + 1)
  }
})

for (const [authType, tokenParamName] of [['query_token', 'access_token'], ['header_token', 'X-Api-Key']]) {
  test(`${authType} validates the name and password, retains only same-origin secrets and previews mappings`, async t => {
    const previews = []
    const userSync = {
      enabled: true, usersUrl: 'https://gitee.com/api/v5/users', authType, tokenParamName, hasSecret: true,
      mapping: { usernameField: 'login' },
    }
    const form = await mount(t, oidc({ userSync }), async (_, config, sso) => {
      assert.equal(sso, undefined)
      previews.push(config)
      return { connected: true, samples: [] }
    })
    const preview = () => form.button('ScimConfig.test').props.onClick()
    assert.equal(form.field(sync('tokenParamName')).props.placeholder, tokenParamName)
    assert.equal(form.field(sync('clientSecret')).tag, 'a-input-password')
    assert.equal(form.field(sync('clientSecret')).props.placeholder, 'ThirdPartyLogin.keepSecretPlaceholder')
    assert.equal(form.field(['userSync', 'mapping', 'usernameField']).props.value, 'login')
    await form.set(sync('usersUrl'), 'https://gitee.com:443/api/v5/members?page={page}')
    await form.set(sync('externalIdField'), 'uid')
    await preview()
    assert.equal(previews[0].hasSecret, true)
    assert.equal(previews[0].clientSecret, undefined)
    assert.equal(previews[0].mapping.usernameField, 'login')
    assert.equal(previews[0].externalIdField, 'uid')
    assert.deepEqual(userSync.mapping, { usernameField: 'login' })
    for (const name of ['', 'bad:name', ...(authType === 'header_token' ? ['HOST', 'Content-Length'] : [])]) {
      await form.set(sync('tokenParamName'), name)
      await preview()
      await form.save()
    }
    await form.set(sync('tokenParamName'), tokenParamName)
    await form.set(sync('usersUrl'), 'https://other.test/users')
    await preview()
    await form.save()
    assert.equal(previews.length, 1)
    assert.equal(form.saves.length, 0)
    await form.set(sync('clientSecret'), 'fresh')
    await preview()
    await form.save()
    assert.equal(previews[1].clientSecret, 'fresh')
    assert.equal(form.saves[0].userSync.tokenParamName, tokenParamName)
    await form.set(sync('authType'), 'bearer_token')
    assert.equal(form.field(sync('clientSecret')).props.value, undefined)
    assert.ok(!form.field(sync('tokenParamName')))
  })
}

test('user sync edit retains a secret by indicator only and requires new input on origin change', async t => {
  const userSync = {
    enabled: true, provider: 'default', fetchRoles: true,
    usersUrl: 'https://scim.test/v2/Users', rolesUrl: 'https://scim.test/Roles', authType: 'bearer_token', hasSecret: true,
  }
  const previews = []
  const form = await mount(t, oidc({ userSync }), async (_id, config) => {
    previews.push(config)
    return { connected: true, samples: [] }
  })
  assert.equal(form.field(sync('rolesUrl')).props.value, 'https://scim.test/Roles')
  await form.set(sync('rolesUrl'), 'https://scim.test/Teams')
  assert.equal(form.field(sync('clientSecret')).props.value, undefined)
  await form.button('ScimConfig.test').props.onClick()
  assert.equal(previews[0].clientSecret, undefined)
  await form.save()
  assert.equal(form.saves.length, 1)
  assert.equal(form.saves[0].userSync.rolesUrl, 'https://scim.test/Teams')
  assert.equal(form.saves[0].userSync.clientSecret, undefined)
  assert.equal(form.saves[0].userSync.hasSecret, true)
  await form.set(sync('rolesUrl'), 'https://other.test/Roles')
  assert.equal(form.field(sync('clientSecret')).props.value, undefined)
  await form.button('ScimConfig.test').props.onClick()
  await form.save()
  assert.equal(previews.length, 1)
  assert.equal(form.saves.length, 1)
  await form.set(sync('clientSecret'), 'replacement')
  await form.button('ScimConfig.test').props.onClick()
  assert.equal(previews[1].clientSecret, 'replacement')
  assert.equal(userSync.rolesUrl, 'https://scim.test/Roles')
  assert.equal(userSync.clientSecret, undefined)
})

test('SCIM reuse sends only current SSO metadata and new input, invalidating the preview after changes', async t => {
  const requests = []
  const form = await mount(t, oidc({ secret: '', hasSecretRef: true }), async (...args) => {
    requests.push(args)
    return { connected: true, supportsGroups: false, samples: [] }
  })
  form.find(item => item.props['aria-label'] === 'ScimConfig.enabled').props.setChecked(true)
  await settle()
  assert.equal(form.field(sync('authType')).props.value, 'reuse_sso_credentials')
  assert.equal(form.field(sync('scope')).props.value, '')
  for (const name of ['tokenUrl', 'clientId', 'clientSecret']) assert.ok(!form.field(sync(name)))
  await form.set(sync('usersUrl'), 'https://scim.test/v2')
  await form.set(sync('scope'), 'scim.read')
  for (const secret of ['', 'first', 'replacement', '   ']) {
    await form.set('secret', secret)
    assert.ok(!form.byTag('a-alert'))
    await form.button('ScimConfig.test').props.onClick()
    await settle()
    const [id, config, credentials] = requests.at(-1)
    assert.equal(id, 'existing')
    assert.equal(config.scope, 'scim.read')
    assert.equal(config.clientSecret, undefined)
    assert.deepEqual(credentials, {
      method: 'oidc', authenticationMethod: 'client_secret_basic', discovery: true,
      issuer: 'https://issuer.test', tokenUrl: '', clientId: 'oidc-client', hasSecret: secret !== '   ',
      ...(secret.trim() ? { clientSecret: secret } : {}),
    })
    assert.equal(form.byTag('a-alert').props.type, 'success')
  }
  await form.set('name', 'Renamed')
  assert.ok(form.byTag('a-alert'))
  await form.set('issuer', 'https://other.test')
  assert.ok(!form.byTag('a-alert'))
})

test('SCIM never echoes a loaded login secret or reference and keeps group feedback separate from user samples', async t => {
  const requests = []
  const editing = existing({ method: 'oauth2', tokenUrl: 'https://login.test/token', clientId: 'client',
    userSync: { enabled: true, fetchGroups: true, usersUrl: 'https://scim.test/v2/Users', groupsUrl: 'https://scim.test/v2/Teams' },
  })
  const form = await mount(t, editing, async (...args) => {
    requests.push(args)
    const supportsGroups = requests.length === 1
    return {
      connected: supportsGroups, usersConnected: true, supportsGroups,
      groups: supportsGroups ? [{ id: 'ops', displayName: 'Operations', memberCount: 2 }] : [],
      samples: [{ displayName: 'Alice', username: 'alice', departmentNames: ['Operations'], externalUserId: 'ext-1', active: true }],
    }
  })
  await form.button('ScimConfig.test').props.onClick()
  await settle()
  assert.deepEqual(requests[0][2], {
    method: 'oauth2', authenticationMethod: 'client_secret_basic', discovery: true, issuer: '',
    tokenUrl: 'https://login.test/token', clientId: 'client', hasSecret: true,
  })
  assert.ok(!JSON.stringify(requests).includes(editing.secret))
  const feedback = () => textOf(form.byTag('a-alert'))
  assert.match(feedback(), /ScimConfig.groupSamples.*Operations \(2\)/s)
  assert.ok(!feedback().includes('ScimConfig.groupsSupported'))
  assert.ok(!feedback().includes('ThirdPartyLogin.disabled'))
  await form.set('secret', 'fresh')
  await form.button('ScimConfig.test').props.onClick()
  await settle()
  assert.equal(requests[1][2].clientSecret, 'fresh')
  assert.equal(form.byTag('a-alert').props.type, 'warning')
  assert.match(feedback(), /ScimConfig.groupsUnsupported/)
  assert.ok(feedback().includes('https://scim.test/v2/Teams'))
  assert.ok(!feedback().includes('Operations'))
  assert.deepEqual(form.find(item => item.props.class === 'user-sync-samples').props['data-source'], [
    { key: 0, displayName: 'Alice', username: 'alice', departmentNames: ['Operations'], externalUserId: 'ext-1', email: '', active: true },
  ])
})

test('SCIM keeps each optional endpoint in its own sync row after its switch', async t => {
  const form = await mount(t, oidc({ userSync: { enabled: true, usersUrl: 'https://scim.test' } }))
  const rows = () => walk(form.root)
    .filter(item => String(item.props.class || '').includes('sync-row'))
    .map(row => row.children.flatMap(child => child.props['data-field']?.slice(-1) ?? []))
  assert.deepEqual(rows(), [['fetchGroups'], ['fetchRoles']])
  await form.set(['userSync', 'fetchRoles'], true)
  assert.deepEqual(rows(), [['fetchGroups'], ['fetchRoles', 'rolesUrl']])
  await form.set(['userSync', 'fetchGroups'], true)
  assert.deepEqual(rows(), [['fetchGroups', 'groupsUrl'], ['fetchRoles', 'rolesUrl']])
  await form.set(['userSync', 'fetchRoles'], false)
  assert.deepEqual(rows(), [['fetchGroups', 'groupsUrl'], ['fetchRoles']])
})

test('SCIM validates only enabled role and group paths and clears their section errors independently', async t => {
  const requests = []
  const form = await mount(t, oidc({ userSync: { enabled: true, usersUrl: 'https://scim.test' } }), async (_, config) => {
    requests.push(config)
    return { connected: true, supportsGroups: false, samples: [] }
  })
  const count = () => String(form.tabBadge('ThirdPartyLogin.userSync'))
  for (const [toggle, field] of [['fetchGroups', 'groupsUrl'], ['fetchRoles', 'rolesUrl']]) {
    assert.equal(form.field(['userSync', toggle]).props.checked, false)
    assert.ok(!form.field(sync(field)))
    await form.set(['userSync', toggle], true)
    await form.set(sync(field), '//invalid')
  }
  await form.save()
  assert.equal(form.saves.length, 0)
  assert.equal(form.tab(), 'userSync')
  assert.equal(count(), '2')
  await form.set(['userSync', 'fetchGroups'], false)
  assert.equal(count(), '1')
  await form.button('ScimConfig.test').props.onClick()
  assert.equal(requests.length, 0)
  await form.set(['userSync', 'fetchRoles'], false)
  assert.equal(count(), '0')
  await form.button('ScimConfig.test').props.onClick()
  assert.equal(requests[0].rolesUrl, '')
  assert.ok(!textOf(form.byTag('a-alert')).includes('ThirdPartyLogin.disabled'))
  await form.set(['userSync', 'fetchRoles'], true)
  assert.equal(form.field(sync('rolesUrl')).props.value, '//invalid')
})

test('role URLs require absolute HTTPS or private IPv4 HTTP', async t => {
  const form = await mount(t, oidc({ userSync: { enabled: true, fetchRoles: true, usersUrl: 'https://scim.test' } }))
  for (const address of ['', '/Roles', 'http://example.com/Roles']) {
    await form.set(sync('rolesUrl'), address)
    await form.save()
  }
  assert.equal(form.saves.length, 0)
  const urls = ['https://roles.example/Roles', 'http://192.168.32.172:19090/scim/v2/Roles']
  for (const url of urls) {
    await form.set(sync('rolesUrl'), url)
    await form.save()
  }
  assert.deepEqual(form.saves.map(saved => saved.userSync.rolesUrl), urls)
})

test('SCIM previews organization and role endpoints independently, degrading only optional endpoints', async t => {
  const result = {
    connected: true, usersConnected: true, supportsGroups: false, supportsRoles: true,
    roles: [{ id: 'ops', displayName: 'Ops', memberCount: 3 }, { id: 'dev', displayName: 'Dev', memberCount: 0 }],
    samples: [{ externalUserId: 'ext-1', displayName: 'Alice' }],
  }
  const form = await mount(t, oidc({ userSync: { enabled: true, fetchRoles: true, usersUrl: 'https://scim.test' } }), async () => result)
  const preview = async type => {
    await form.button('ScimConfig.test').props.onClick()
    await settle()
    const alert = form.byTag('a-alert')
    assert.equal(alert.props.type, type)
    return textOf(alert)
  }
  await form.set(sync('rolesUrl'), 'https://scim.test/initial')
  const inline = await preview('success')
  assert.match(inline, /ScimConfig.roleSamples.*Ops \(3\).*Dev/s)
  assert.doesNotMatch(inline, /Dev \(/)
  await form.set(sync('rolesUrl'), 'https://scim.test/Roles')
  assert.ok(!form.byTag('a-alert'))
  await form.set(['userSync', 'fetchGroups'], true)
  await form.set(sync('groupsUrl'), 'https://scim.test/Groups')
  result.connected = false
  assert.match(await preview('warning'), /groupsUnsupported.*ScimConfig.roleSamples.*Ops/s)
  result.supportsGroups = true
  result.supportsRoles = false
  const degraded = await preview('warning')
  assert.match(degraded, /rolesUnsupported.*https:\/\/scim.test\/Roles/s)
  assert.doesNotMatch(degraded, /Ops/)
  assert.ok(form.find(item => item.props.class === 'user-sync-samples'))
  result.usersConnected = false
  await preview('error')
  assert.ok(!form.find(item => item.props.class === 'user-sync-samples'))
})

test('OIDC without a secret disables reuse on entry and on changes without replacing a Bearer selection', async t => {
  const form = await mount(t, oidc({ authenticationMethod: 'none', userSync: { enabled: true } }))
  const auth = () => form.field(sync('authType')).props
  assert.deepEqual(auth().options.map(option => option.value), ['reuse_sso_credentials', 'oauth2_client_credentials', 'bearer_token', 'query_token', 'header_token'])
  assert.equal(auth().options[0].disabled, true)
  assert.equal(auth().value, 'oauth2_client_credentials')
  assert.match(textOf(form.root), /ScimConfig.reuseDisabled/)
  for (const name of ['tokenUrl', 'clientId', 'clientSecret', 'scope']) assert.ok(form.field(sync(name)))
  await form.set('authenticationMethod', 'client_secret_basic')
  assert.equal(auth().options[0].disabled, false)
  await form.set(sync('authType'), 'reuse_sso_credentials')
  await form.set('authenticationMethod', 'none')
  assert.equal(auth().value, 'oauth2_client_credentials')
  await form.set(sync('clientSecret'), 'separate-secret')
  await form.set(sync('authType'), 'bearer_token')
  for (const name of ['tokenUrl', 'clientId', 'scope']) assert.ok(!form.field(sync(name)))
  assert.equal(form.field(sync('clientSecret')).props.value, undefined)
  await form.set('authenticationMethod', 'client_secret_post')
  await form.set('authenticationMethod', 'none')
  assert.equal(auth().value, 'bearer_token')
})

test('login, SCIM and provisioning locale keys and placeholders stay aligned', async () => {
  const readKeys = async lang => {
    const catalog = JSON.parse(await readFile(`${moduleRoot}locales/lang/${lang}.json`, 'utf8'))
    return Object.fromEntries(Object.entries(catalog)
      .filter(([key]) => /^(ThirdPartyLogin|ScimConfig|Scim|PreProvision)\./.test(key))
      .map(([key, text]) => [key, text.match(/\{[^{}]+\}/g)?.sort() || []]))
  }
  const zh = await readKeys('zh')
  assert.deepEqual(zh['ThirdPartyLogin.editTitle'], ['{name}'])
  for (const lang of ['en', 'ja']) assert.deepEqual(await readKeys(lang), zh)
})

test('the method picker uses four columns and wraps only in narrow content areas', async t => {
  const form = await mount(t)
  const labels = walk(form.field('method')).filter(item => item.props.class === 'method-picker__label')
  assert.deepEqual(labels.map(textOf), ['oauth2', 'oidc', 'wechat', 'dingtalk'].map(method => `ThirdPartyLogin.${method}`))
  for (const label of labels) assert.ok(label.children.some(child => child.tag === 'span' && textOf(child)))
  const filename = 'views/system/ThirdPartyLogin/Save/ConfigForm.vue'
  const { descriptor } = parse(await readFile(`${moduleRoot}${filename}`, 'utf8'), { filename })
  const [style] = descriptor.styles
  assert.equal(style.lang, 'less')
  assert.equal(style.scoped, true)
  const { code, errors } = await compileStyleAsync({ filename, source: style.content, preprocessLang: style.lang, id: 'config' })
  assert.deepEqual(errors, [])
  assert.match(code, /grid-template-columns: repeat\(4, minmax\(0, 1fr\)\)/)
  assert.match(code, /@container \(max-width: 28rem\)[\s\S]+grid-template-columns: repeat\(2, minmax\(0, 1fr\)\)/)
  assert.match(code, /\.method-picker__label[^{}]*span[^{}]*\{[^}]*text-overflow: ellipsis/)
  assert.match(code, /\.icon-preview\s*\{[^}]*var\(--bg-hover\)/)
})

test('all login translations mention OIDC icons and include validation and shared client messages', async () => {
  for (const lang of ['zh', 'en', 'ja']) {
    const messages = JSON.parse(await readFile(`${moduleRoot}locales/lang/${lang}.json`, 'utf8'))
    assert.match(messages['ThirdPartyLogin.iconHint'], /OIDC/)
    for (const key of ['scopeWhitespaceInvalid', 'secretBlankInvalid', 'sharedClientNotice']) {
      assert.ok(messages[`ThirdPartyLogin.${key}`]?.trim(), `${lang}: ${key}`)
    }
  }
})

test('only shared OIDC shows the Open API warning before the client ID', async t => {
  const form = await mount(t, oidc({ usingSharedClient: true }))
  const alert = form.byTag('a-alert')
  assert.equal(alert?.props.type, 'warning')
  assert.equal(alert.props.message, 'ThirdPartyLogin.sharedClientNotice')
  const nodes = walk(form.root)
  assert.ok(nodes.indexOf(alert) < nodes.indexOf(form.field('clientId')))
  for (const editing of [oidc({ usingSharedClient: false }), existing({ method: 'oauth2', usingSharedClient: true })]) {
    await form.cancel()
    form.props.editing = editing
    form.props.open = true
    await settle()
    assert.ok(!form.byTag('a-alert'))
  }
})

test('switching between OAuth2 and OIDC keeps the name but resets credentials and callback settings', async t => {
  const form = await mount(t)
  assert.match(textOf(form.field('method')), /ThirdPartyLogin\.oidc/)
  await form.set('name', 'Example')
  await form.set('method', 'oauth2')
  await form.set('authorizationUrl', 'https://example.test/authorize')
  await form.set('clientId', 'oauth-client')
  await form.set('secret', 'oauth-secret')
  callbackSwitch(form).props.setChecked(true)
  await form.set('method', 'oidc')
  assert.equal(form.field('name').props.value, 'Example')
  assert.equal(form.field('clientId').props.value, '')
  assert.equal(form.field('secret').props.value, '')
  assert.equal(form.field('discovery').props.checked, true)
  assert.equal(form.field('fetchUserInfo').props.checked, false)
  assert.equal(form.field('scope').props.value, 'openid profile email')
  assert.equal(form.field('authenticationMethod').props.value, 'client_secret_basic')
  assert.deepEqual(form.field('authenticationMethod').props.options.map(option => option.value),
    ['client_secret_basic', 'client_secret_post', 'none'])
  assert.ok(!form.field('userIdField'))
  assert.ok(!callbackSwitch(form))
  assert.match(textOf(form.root), /ThirdPartyLogin\.callbackHint/)
  await form.set('issuer', 'https://issuer.test')
  await form.set('clientId', 'oidc-client')
  await form.set('secret', 'oidc-secret')
  await form.setAutoCreate(false)
  await form.save()
  assert.equal(form.saves[0].customCallbackParams, false)
  assert.equal(form.saves[0].authorizationUrl, '')
  await form.set('method', 'oauth2')
  assert.ok(!form.field('issuer'))
  assert.equal(form.field('scope').props.value, '')
  assert.equal(form.field('clientId').props.value, '')
  assert.equal(form.field('secret').props.value, '')
  assert.equal(callbackSwitch(form).props.checked, false)
})

test('OIDC discovery validates the issuer, client ID and exact openid scope token, not manual URLs', async t => {
  const form = await mount(t, oidc({ fetchUserInfo: true, userInfoUrl: 'unused' }))
  assert.ok(!form.byTag('a-radio-group'))
  assert.match(textOf(form.root), /ThirdPartyLogin\.discoveryHint/)
  for (const name of ['authorizationUrl', 'tokenUrl', 'jwksUrl', 'userInfoUrl']) {
    assert.ok(!form.field(name), `${name} must be hidden`)
  }
  for (const [name, values] of Object.entries({
    issuer: ['', 'urn:issuer', 'ftp://issuer.test'], clientId: ['  '], scope: ['', 'profile', 'not-openid openid2', 'OpenID'],
  })) {
    const original = form.field(name).props.value
    for (const value of values) {
      await form.set(name, value)
      await form.save()
      assert.equal(form.saves.length, 0, `${name} must reject ${value}`)
    }
    await form.set(name, original)
  }
  await form.set('scope', 'profile\topenid  email')
  await form.save()
  assert.equal(form.saves.length, 1)
  assert.equal(form.saves[0].userInfoUrl, 'unused')
})

test('OIDC rejects non-ASCII whitespace anywhere in scope before trimming', async t => {
  const form = await mount(t, oidc())
  for (const scope of ['profile\u3000openid', 'openid\u00a0email', '\ufeffopenid', 'openid email\u2028']) {
    await form.set('scope', scope)
    await form.save()
    assert.equal(form.saves.length, 0, JSON.stringify(scope))
  }
  await form.set('scope', 'profile\t\nopenid\r\f\vemail')
  await form.save()
  assert.equal(form.saves.length, 1)
})

test('manual OIDC requires a nonblank issuer and HTTP(S) endpoints only while visible', async t => {
  const form = await mount(t, oidc({
    discovery: false, issuer: 'urn:issuer', authorizationUrl: 'https://issuer.test/auth',
    tokenUrl: 'https://issuer.test/token', jwksUrl: 'https://issuer.test/keys',
  }))
  assert.ok(!form.field('userInfoUrl'))
  await form.save()
  assert.equal(form.saves.length, 1)
  await form.set('issuer', '   ')
  await form.save()
  assert.equal(form.saves.length, 1)
  await form.set('issuer', 'urn:issuer')
  await form.set('fetchUserInfo', true)
  await form.set('userInfoUrl', 'http://issuer.test/user')
  for (const name of ['authorizationUrl', 'tokenUrl', 'jwksUrl', 'userInfoUrl']) {
    const original = form.field(name).props.value
    for (const value of ['', 'ftp://issuer.test', 'invalid']) {
      await form.set(name, value)
      await form.save()
      assert.equal(form.saves.length, 1, `${name} must reject ${value}`)
    }
    await form.set(name, original)
  }
  await form.save()
  assert.equal(form.saves[1].userInfoUrl, 'http://issuer.test/user')
  await form.set('discovery', true)
  await form.save()
  assert.equal(form.saves.length, 2, 'discovery requires a URL issuer')
  await form.set('discovery', false)
  assert.equal(form.field('userInfoUrl').props.value, 'http://issuer.test/user')
  await form.set('userInfoUrl', '')
  await form.set('fetchUserInfo', false)
  await form.save()
  assert.equal(form.saves.length, 3)
})

test('OIDC requires secrets for Basic and POST but not for none or a saved reference', async t => {
  const form = await mount(t, oidc({ secret: '' }))
  for (const method of ['client_secret_basic', 'client_secret_post']) {
    await form.set('authenticationMethod', method)
    await form.save()
    assert.equal(form.saves.length, 0)
  }
  await form.set('authenticationMethod', 'none')
  assert.ok(!form.field('secret'))
  await form.save()
  assert.equal(form.saves[0].authenticationMethod, 'none')
  await form.set('authenticationMethod', 'client_secret_post')
  await form.set('secret', 'new-secret')
  await form.save()
  assert.equal(form.saves[1].secret, 'new-secret')
  await form.cancel()
  form.props.editing = oidc({ secret: '', hasSecretRef: true })
  form.props.open = true
  await settle()
  assert.equal(form.field('secret').props.placeholder, 'ThirdPartyLogin.keepSecretPlaceholder')
  await form.save()
  assert.equal(form.saves[2].secret, '')
  assert.equal(form.saves[2].hasSecretRef, true)
  for (const value of ['   ', '\t\u3000']) {
    await form.set('secret', value)
    await form.save()
    assert.equal(form.saves.length, 3, 'only an empty field keeps the reference')
  }
  await form.set('secret', 'replacement')
  await form.save()
  assert.equal(form.saves[3].secret, 'replacement')
})

test('WeChat and DingTalk still require their own identifier and secret', async t => {
  const form = await mount(t)
  await form.set('name', 'Example')
  for (const [method, identifier] of [['wechat', 'appId'], ['dingtalk', 'appKey']]) {
    await form.set('method', method)
    await form.setAutoCreate(false)
    assert.ok(!form.field('authenticationMethod'))
    const count = form.saves.length
    await form.set(identifier, 'client')
    await form.save()
    assert.equal(form.saves.length, count)
    await form.set('secret', 'secret')
    await form.set(identifier, '')
    await form.save()
    assert.equal(form.saves.length, count)
    await form.set(identifier, 'client')
    await form.save()
    assert.equal(form.saves[count].method, method)
  }
})

test('the callback switch is only visible for OAuth2 and resets when changing methods', async t => {
  const form = await mount(t)
  const methods = form.byTag('a-radio-group')
  assert.equal(methods.props.value, 'oauth2')
  assert.equal(callbackSwitch(form).props.checked, false)
  callbackSwitch(form).props.setChecked(true)
  await settle()
  assert.equal(callbackSwitch(form).props.checked, true)
  methods.props.setValue('dingtalk')
  await settle()
  assert.equal(callbackSwitch(form), undefined)
  methods.props.setValue('oauth2')
  await settle()
  assert.equal(callbackSwitch(form).props.checked, false)
})

test('editing OAuth2 shows the saved switch and submits explicit false', async t => {
  const form = await mount(t, existing({
    method: 'oauth2', customCallbackParams: true, clientId: 'example', userIdField: 'id',
    authorizationUrl: 'https://example.test/authorize', tokenUrl: 'https://example.test/token',
    userInfoUrl: 'https://example.test/user',
  }))
  assert.equal(callbackSwitch(form).props.checked, true)
  callbackSwitch(form).props.setChecked(false)
  await settle()
  await form.save()
  assert.equal(form.saves[0].customCallbackParams, false)
})

test('the configuration page copies the provider callback rather than the external authorization link', async t => {
  const form = await mount(t, existing())
  const writes = []
  window.isSecureContext = true
  window.navigator = { clipboard: { writeText: value => writes.push(value) } }
  assert.equal(form.button('ThirdPartyLogin.copy').props.disabled, true)
  form.props.callbackBasePath = 'https://example.test/api'
  await settle()
  await form.button('ThirdPartyLogin.copy').props.onClick()
  assert.deepEqual(writes, ['https://example.test/api/application/sso/existing/notify'])
})

test('the configuration page blocks empty and invalid passwords, then submits the manually entered password', async t => {
  const form = await mount(t, existing({ defaultPasswd: '' }))
  for (const value of ['', '   ', 'short', 'alllowercase123', `Aa1${'x'.repeat(62)}`]) {
    const password = form.password()
    assert.ok(password, 'default password input must be rendered')
    password.props.setValue(value)
    await settle()
    await form.save()
    assert.equal(form.saves.length, 0, 'invalid password must not emit save')
  }
  form.password().props.setValue('ManualPass123!')
  await settle()
  await form.save()
  assert.equal(form.saves.length, 1)
  assert.equal(form.saves[0].defaultPasswd, 'ManualPass123!')
  assert.equal(form.saves[0].autoCreateUser, true)
})

test('default permissions stay editable and roles remain optional when auto-create is enabled', async t => {
  const form = await mount(t, existing({ usernamePrefix: '中文', roleIdList: [], orgIdList: [] }))
  const ssoStepsBar = () => form.find(item => item.props['data-steps'] === 'sso')
  const ssoSteps = () => walk(ssoStepsBar()).filter(item => item.props['data-step'])
  const keys = () => ssoSteps().map(item => item.props['data-step'])
  const counts = () => ssoSteps().slice(-2).map(item => String(walk(item).find(child => child.tag === 'a-badge')?.props.count || 0))
  const permissions = () => form.find(item => item.props['data-section'] === 'defaultPermissions')
  const activeStepKey = () => ssoSteps().find(item => String(item.props.class || '').includes('is-open'))?.props['data-step']
  await form.save()
  assert.equal(activeStepKey(), 'accountBinding')
  assert.deepEqual(counts(), ['1', '0'])
  await form.setAutoCreate(false)
  assert.deepEqual(counts(), ['0', '0'])
  assert.ok(!form.field('usernamePrefix'))
  assert.match(textOf(permissions()), /ThirdPartyLogin.defaultPermissionsHint/)
  for (const name of ['roleIdList', 'orgIdList']) assert.ok(walk(permissions()).includes(form.field(name)))
  await form.save()
  assert.equal(form.saves.length, 1)
  await form.set('roleIdList', ['new-role'])
  await form.set('orgIdList', ['new-org'])
  await form.save()
  assert.deepEqual(form.saves[1].roleIdList, ['new-role'])
  assert.deepEqual(form.saves[1].orgIdList, ['new-org'])
  await form.setAutoCreate(true)
  assert.doesNotMatch(textOf(permissions()), /ThirdPartyLogin.defaultPermissionsHint/)
  assert.equal(form.field('usernamePrefix').props.value, '中文')
  await form.set('usernamePrefix', '')
  await form.set('orgIdList', [])
  await form.set('roleIdList', [])
  await form.save()
  assert.deepEqual(counts(), ['0', '0'])
  assert.equal(form.saves.length, 3)
  assert.deepEqual(form.saves[2].roleIdList, [])
})

test('turning off auto-create removes password and role validation without discarding existing settings', async t => {
  const form = await mount(t, existing({ defaultPasswd: '', roleIdList: [] }))
  await form.save()
  assert.equal(form.saves.length, 0)
  await form.setAutoCreate(false)
  assert.equal(form.password(), undefined)
  await form.save()
  assert.equal(form.saves.length, 1)
  assert.equal(form.saves[0].autoCreateUser, false)
  assert.equal(form.saves[0].defaultPasswd, '')
  assert.deepEqual(form.saves[0].orgIdList, ['org-1'])
  assert.equal(form.saves[0].usernamePrefix, 'external-')
  await form.setAutoCreate(true)
  await form.save()
  assert.equal(form.saves.length, 1, 'turning back on restores required validation')
})

test('existing password survives toggling, and cancelling discards edits before reopening', async t => {
  const form = await mount(t, existing())
  assert.equal(form.password().props.value, 'ExistingPass123')
  await form.setAutoCreate(false)
  await form.save()
  assert.equal(form.saves[0].defaultPasswd, 'ExistingPass123')
  assert.deepEqual(form.saves[0].roleIdList, ['role-1'])
  await form.setAutoCreate(true)
  form.password().props.setValue('UnsavedPass123')
  await settle()
  await form.cancel()
  form.props.open = true
  await settle()
  assert.equal(form.password().props.value, 'ExistingPass123')
})

test('SSO presets fill endpoints, assemble dynamic variables, block unresolved placeholders, and support custom guide reference', async t => {
  const form = await mount(t)
  assert.ok(form.find(item => item.tag === 'aside' && item.props['aria-label'] === 'ThirdPartyLogin.guide.title'))

  await form.set('method', 'oidc')
  await form.set('name', 'Entra SSO')
  await form.set('clientId', 'entra-client')
  await form.set('secret', 'entra-secret')
  await form.setAutoCreate(false)

  const presetSelect = form.find(item => item.props['data-preset-select'] === 'true')
  assert.ok(presetSelect)
  presetSelect.props.setValue('entra-id')
  await settle()
  assert.equal(form.field('name').props.value, 'Entra SSO')
  assert.equal(form.field('clientId').props.value, 'entra-client')
  assert.equal(form.field('secret').props.value, 'entra-secret')
  assert.equal(form.field('issuer').props.value, 'https://login.microsoftonline.com/{tenantId}/v2.0')

  await form.save()
  assert.equal(form.saves.length, 0, 'unresolved {tenantId} placeholder must block submission')

  const tenantInput = form.find(item => item.props['data-preset-var'] === 'tenantId')
  assert.ok(tenantInput)
  tenantInput.props.setValue('tenant-123')
  await settle()
  assert.equal(form.field('issuer').props.value, 'https://login.microsoftonline.com/tenant-123/v2.0')

  await form.save()
  assert.equal(form.saves.length, 1)
  assert.equal(form.saves[0].issuer, 'https://login.microsoftonline.com/tenant-123/v2.0')

  await form.set('method', 'oauth2')
  await form.set('clientId', 'oauth-cid')
  const applyRefBtn = form.find(item => item.props['data-guide-apply-reference'] === 'true')
  assert.ok(applyRefBtn)
  await applyRefBtn.props.onClick()
  await settle()
  assert.equal(form.field('authorizationUrl').props.value, 'https://github.com/login/oauth/authorize')
  assert.equal(form.field('userIdField').props.value, 'id')
  assert.equal(form.field('clientId').props.value, 'oauth-cid')
})

test('renders global document-help entries with current session context and i18nMessages resolution', async t => {
  const previousFetch = globalThis.fetchDocumentHelp
  const previousLocale = globalThis.testLocale
  const calls = []
  globalThis.testLocale = reactive({ value: 'en-US' })
  globalThis.fetchDocumentHelp = (url, params, options) => {
    calls.push({ url, params, options })
    return Promise.resolve({
      success: true,
      result: {
        '["system/ThirdPartyLogin","sso:oidc:basic"]': {
          code: 'system/ThirdPartyLogin',
          key: 'sso:oidc:basic',
          enabled: true,
          content: '## 全局 OIDC 指南',
          i18nMessages: { content: { en: '## Global OIDC Guide\n\n[Official Docs](https://openid.net/developers/how-connect-works/)' } },
        },
        '["system/ThirdPartyLogin","userSync:connection"]': {
          code: 'system/ThirdPartyLogin',
          key: 'userSync:connection',
          enabled: true,
          content: '',
          i18nMessages: { content: { en: '## External Directory Guide\n\nConfigure credentials' } },
        },
      },
    })
  }
  t.after(() => {
    globalThis.fetchDocumentHelp = previousFetch
    globalThis.testLocale = previousLocale
  })
  const form = await mount(t, oidc())
  assert.equal(calls.length, 1)
  assert.equal(calls[0].url, '/system/config/document-help')
  assert.equal(calls[0].options.hiddenError, true)
  assert.equal(calls[0].options.orgScope, false)
  assert.equal('projectContext' in calls[0].options, false)
  assert.equal('tenantDomain' in calls[0].options, false)
  const docText = textOf(form.root)
  assert.match(docText, /Global OIDC Guide/)
  assert.match(docText, /Official Docs/)
  assert.match(docText, /External Directory Guide/)
  globalThis.testLocale.value = 'zh-CN'
  await settle()
  assert.match(textOf(form.root), /全局 OIDC 指南/)
})

test('userSync inspect and test propagate cross-step validation errors to step badges and jump to failing step', async t => {
  const form = await mount(t, oidc({
    userSync: {
      enabled: true,
      authType: 'bearer_token',
      hasSecret: false,
      fetchGroups: true,
      groupsUrl: 'http://example.com/groups',
      usersUrl: 'https://example.com/users',
    },
  }), async () => ({ connected: true, samples: [] }), { initialTab: 'userSync' })

  const syncStepsBar = () => form.find(item => item.props['data-steps'] === 'userSync')
  const syncSteps = () => walk(syncStepsBar()).filter(item => item.props['data-step'])
  const stepCounts = () => syncSteps().map(item => Number(walk(item).find(child => child.tag === 'a-badge')?.props.count || 0))
  const activeSyncStep = () => syncSteps().find(item => String(item.props.class || '').includes('is-open'))?.props['data-step']
  const openSyncStep = async (key) => {
    const node = syncSteps().find(item => item.props['data-step'] === key)
    if (!String(node.props.class || '').includes('is-open')) {
      walk(node).find(item => String(item.props.class || '').includes('sync-node__head')).props.onClick()
      await settle()
    }
  }

  // Open members node and trigger inspect -> missing clientSecret in connection node should badge connection and open it
  await openSyncStep('members')
  assert.equal(activeSyncStep(), 'members')

  const membersSection = form.find(item => item.props['data-section'] === 'members')
  await walk(membersSection).find(item => item.tag === 'button' && textOf(item) === 'ScimConfig.inspect').props.onClick()
  await settle()
  assert.equal(activeSyncStep(), 'connection')
  assert.deepEqual(stepCounts(), [1, 0, 0, 0])

  // Fill clientSecret, go back to members and trigger test -> invalid groupsUrl in groups should badge groups and open it
  await form.set(sync('clientSecret'), 'fresh-token')
  await openSyncStep('members')
  assert.equal(activeSyncStep(), 'members')

  await form.button('ScimConfig.test').props.onClick()
  await settle()
  assert.equal(activeSyncStep(), 'groups')
  assert.deepEqual(stepCounts(), [0, 1, 0, 0])
})

test('SSO sandbox test login runs 5-step trace, filters untrusted postMessage origins, and shows destination', async t => {
  const listeners = new Set()
  const popup = { closed: false, close() { this.closed = true } }
  let resultCalls = 0
  let deleted = null
  const previousStart = globalThis.startSsoTestLogin
  const previousResult = globalThis.getSsoTestLoginResult
  const previousDelete = globalThis.deleteSsoTestLogin
  t.after(() => {
    globalThis.startSsoTestLogin = previousStart
    globalThis.getSsoTestLoginResult = previousResult
    globalThis.deleteSsoTestLogin = previousDelete
  })

  globalThis.startSsoTestLogin = async (appId) => ({
    success: true,
    result: {
      testId: 'test-1',
      startUrl: 'http://localhost:9200/api/sso/browser/start/ticket-1',
      appId,
      appName: 'Gitee OAuth2',
      provider: 'third-party',
      callbackUrl: 'http://localhost:9200/api/application/sso/app-1/notify',
      expiresAt: Date.now() + 120_000,
    },
  })
  globalThis.getSsoTestLoginResult = async () => {
    resultCalls++
    return {
      success: true,
      result: {
        testId: 'test-1',
        appId: 'app-1',
        appName: 'Gitee OAuth2',
        provider: 'third-party',
        callbackUrl: 'http://localhost:9200/api/application/sso/app-1/notify',
        status: 'SUCCEEDED',
        startedAt: Date.now() - 420,
        completedAt: Date.now(),
        durationMs: 420,
        expiresAt: Date.now() + 120_000,
        identity: {
          thirdPartyUserId: 'ext-1001',
          name: 'Alice',
          username: 'alice',
          email: 'alice@example.com',
          attributes: { department: 'R&D' },
        },
        bindingPreview: {
          status: 'AUTO_CREATE',
          predictedUsername: 'gitee_alice',
          roleCount: 2,
          orgCount: 1,
        },
        persisted: false,
      },
    }
  }
  globalThis.deleteSsoTestLogin = async (appId, testId) => {
    deleted = { appId, testId }
    return { success: true }
  }

  const form = await mount(t, {
    id: 'app-1',
    name: 'Gitee OAuth2',
    method: 'oauth2',
    enabled: true,
    showOnLogin: true,
    logoUrl: '',
    appId: '',
    appKey: '',
    clientId: 'cid',
    secret: 'sec',
    hasSecretRef: false,
    authenticationMethod: 'client_secret_basic',
    discovery: true,
    issuer: '',
    authorizationUrl: 'https://gitee.com/oauth/authorize',
    tokenUrl: 'https://gitee.com/oauth/token',
    jwksUrl: '',
    fetchUserInfo: true,
    userInfoUrl: 'https://gitee.com/api/v5/user',
    scope: 'user_info',
    customCallbackParams: false,
    userIdField: 'id',
    usernameField: 'login',
    nameField: 'name',
    autoCreateUser: true,
    usernamePrefix: 'gitee_',
    defaultPasswd: '',
    roleIdList: ['role-1', 'role-2'],
    orgIdList: ['org-1'],
  })
  globalThis.window.location = { origin: 'http://localhost:9200', href: 'http://localhost:9200/#/system/ThirdPartyLogin/Save?id=app-1' }
  globalThis.window.addEventListener = (type, fn) => { if (type === 'message') listeners.add(fn) }
  globalThis.window.removeEventListener = (type, fn) => { if (type === 'message') listeners.delete(fn) }
  globalThis.window.open = () => popup

  const previewBtn = form.find(item => item.tag === 'button' && String(item.props.class || '').includes('method-button'))
  await previewBtn.props.onClick()
  await settle()

  assert.equal(listeners.size, 1)
  assert.ok(textOf(form.root).includes('ThirdPartyLogin.testTraceTitle'))

  // Untrusted origin from another window OR even from the popup itself must be ignored
  for (const fn of listeners) {
    fn({ origin: 'https://evil.example', source: {}, data: { type: 'jetlinks:sso-test-complete', testId: 'test-1' } })
    fn({ origin: 'https://evil.example', source: popup, data: { type: 'jetlinks:sso-test-complete', testId: 'test-1' } })
  }
  await settle()
  assert.equal(resultCalls, 0)

  // Trusted completion from popup triggers result fetch and renders all 5 steps
  for (const fn of listeners) {
    fn({ origin: 'http://localhost:9200', source: popup, data: { type: 'jetlinks:sso-test-complete', testId: 'test-1' } })
  }
  await settle()

  assert.equal(resultCalls, 1)
  assert.equal(popup.closed, true)
  const content = textOf(form.root)
  assert.ok(content.includes('ThirdPartyLogin.testSuccess'))
  assert.ok(content.includes('ext-1001'))
  assert.ok(content.includes('ThirdPartyLogin.testStepDestination'))
  assert.ok(content.includes('ThirdPartyLogin.testDestWorkspace'))
  assert.equal(deleted, null)
})

test('SSO sandbox test login surfaces BINDING stage errors and userSync badges roles errors on roles node', async t => {
  const listeners = new Set()
  const popup = { closed: false, close() { this.closed = true } }
  const previousStart = globalThis.startSsoTestLogin
  const previousResult = globalThis.getSsoTestLoginResult
  t.after(() => {
    globalThis.startSsoTestLogin = previousStart
    globalThis.getSsoTestLoginResult = previousResult
  })

  globalThis.startSsoTestLogin = async (appId) => ({
    success: true,
    result: {
      testId: 'test-binding-err',
      startUrl: 'http://localhost:9200/api/sso/browser/start/ticket-err',
      appId,
      appName: 'Gitee OAuth2',
      provider: 'third-party',
      callbackUrl: 'http://localhost:9200/api/application/sso/app-1/notify',
      expiresAt: Date.now() + 120_000,
    },
  })
  globalThis.getSsoTestLoginResult = async () => ({
    success: true,
    result: {
      testId: 'test-binding-err',
      appId: 'app-1',
      appName: 'Gitee OAuth2',
      provider: 'third-party',
      callbackUrl: 'http://localhost:9200/api/application/sso/app-1/notify',
      status: 'FAILED',
      startedAt: Date.now() - 200,
      completedAt: Date.now(),
      durationMs: 200,
      expiresAt: Date.now() + 120_000,
      failedStage: 'BINDING',
      errorCode: 'binding_lookup_failed',
      errorMessage: 'Binding lookup timed out',
      identity: { thirdPartyUserId: 'ext-9', name: 'Carol', username: 'carol' },
      bindingPreview: null,
      persisted: false,
    },
  })

  const form = await mount(t, oidc({
    id: 'app-1',
    userSync: {
      enabled: true,
      authType: 'bearer_token',
      hasSecret: true,
      fetchRoles: true,
      rolesUrl: 'http://example.com/roles',
      usersUrl: 'https://example.com/users',
    },
  }), async () => ({ connected: true, samples: [] }))

  globalThis.window.location = { origin: 'http://localhost:9200', href: 'http://localhost:9200/#/system/ThirdPartyLogin/Save?id=app-1' }
  globalThis.window.addEventListener = (type, fn) => { if (type === 'message') listeners.add(fn) }
  globalThis.window.removeEventListener = (type, fn) => { if (type === 'message') listeners.delete(fn) }
  globalThis.window.open = () => popup

  const previewBtn = form.find(item => item.tag === 'button' && String(item.props.class || '').includes('method-button'))
  await previewBtn.props.onClick()
  await settle()
  for (const fn of listeners) {
    fn({ origin: 'http://localhost:9200', source: popup, data: { type: 'jetlinks:sso-test-complete', testId: 'test-binding-err' } })
  }
  await settle()

  const content = textOf(form.root)
  assert.ok(content.includes('binding_lookup_failed'))
  assert.ok(content.includes('Binding lookup timed out'))

  // Also verify rolesUrl validation error badges roles node (index 2) instead of groups node (index 1)
  const syncForm = await mount(t, oidc({
    userSync: {
      enabled: true,
      authType: 'bearer_token',
      hasSecret: false,
      fetchRoles: true,
      rolesUrl: 'http://example.com/roles',
      usersUrl: 'https://example.com/users',
    },
  }), async () => ({ connected: true, samples: [] }), { initialTab: 'userSync' })
  await syncForm.set(sync('clientSecret'), 'fresh-token')
  await syncForm.button('ScimConfig.test').props.onClick()
  await settle()
  const syncStepsBar = syncForm.find(item => item.props['data-steps'] === 'userSync')
  const syncSteps = walk(syncStepsBar).filter(item => item.props['data-step'])
  const stepCounts = syncSteps.map(item => Number(walk(item).find(child => child.tag === 'a-badge')?.props.count || 0))
  assert.deepEqual(stepCounts, [0, 0, 1, 0])
})

test('SSO sandbox test button is always available regardless of showOnLogin while preview button follows showOnLogin', async t => {
  let startedAppIds = []
  const previousStart = globalThis.startSsoTestLogin
  t.after(() => {
    globalThis.startSsoTestLogin = previousStart
  })
  globalThis.startSsoTestLogin = async (appId) => {
    startedAppIds.push(appId)
    return {
      success: true,
      result: {
        testId: 'test-hidden',
        startUrl: 'http://localhost:9200/api/sso/browser/start/ticket-hidden',
        appId,
        appName: 'Hidden OIDC',
        provider: 'third-party',
        callbackUrl: 'http://localhost:9200/api/application/sso/app-hidden/notify',
        expiresAt: Date.now() + 120_000,
      },
    }
  }

  const hiddenForm = await mount(t, oidc({ id: 'app-hidden', showOnLogin: false }))
  const hiddenPreviewBtn = walk(hiddenForm.root).filter(item => item.tag === 'button' && String(item.props.class || '').includes('method-button'))
  assert.equal(hiddenPreviewBtn.length, 0)
  const hiddenStartBtn = hiddenForm.button('ThirdPartyLogin.testStart')
  assert.ok(hiddenStartBtn)

  globalThis.window.location = { origin: 'http://localhost:9200', href: 'http://localhost:9200/#/system/ThirdPartyLogin/Save?id=app-hidden' }
  globalThis.window.addEventListener = () => {}
  globalThis.window.removeEventListener = () => {}
  globalThis.window.open = () => ({ closed: false, close() {} })
  await hiddenStartBtn.props.onClick()
  await settle()
  assert.deepEqual(startedAppIds, ['app-hidden'])
  await hiddenForm.button('ThirdPartyLogin.testCancel').props.onClick()
  await settle()

  const visibleForm = await mount(t, oidc({ id: 'app-visible', showOnLogin: true }))
  const visiblePreviewBtn = walk(visibleForm.root).filter(item => item.tag === 'button' && String(item.props.class || '').includes('method-button'))
  assert.equal(visiblePreviewBtn.length, 1)
  assert.ok(visibleForm.button('ThirdPartyLogin.testStart'))
})
