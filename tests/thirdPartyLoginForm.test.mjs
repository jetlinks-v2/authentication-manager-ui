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
      plugin.onResolve({ filter: /^vue$/ }, () => ({ path: import.meta.resolve('vue'), external: true }))
      plugin.onLoad({ filter: /\.vue$/ }, async ({ path }) => {
        const { descriptor } = parse(await readFile(path, 'utf8'), { filename: path })
        return { contents: compileScript(descriptor, { id: path, inlineTemplate: true }).content, loader: 'ts', resolveDir: dirname(path) }
      })
      plugin.onResolve({ filter: /^@jetlinks-web-core\/utils\/validate$/ }, () => ({
        path: fileURLToPath(new URL('../../../jetlinks-web-core/src/utils/validate.ts', import.meta.url)),
      }))
      plugin.onResolve({ filter: /^(vue-i18n|ant-design-vue|@jetlinks-web-core\/locales|@jetlinks-web-core\/api\/comm|\.\.\/methodIcons)$/ }, args => ({ path: args.path, namespace: 'fixture' }))
      plugin.onLoad({ filter: /.*/, namespace: 'fixture' }, ({ path }) => ({
        contents: path === 'vue-i18n' ? 'export const useI18n = () => ({ t: key => key })'
          : path === '@jetlinks-web-core/locales' ? 'export default { global: { t: key => key } }'
          : path === 'ant-design-vue' ? 'export const message = { success() {}, error() {} }'
            : path === '../methodIcons' ? 'export const methodIcons = {}'
              : 'export const getFileReadUrl = value => value; export const fileUpload = () => { throw new Error("Unexpected upload") }',
        resolveDir: moduleRoot,
      }))
    },
  }],
})
const { default: ConfigForm } = await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].text).toString('base64')}`)

const node = tag => ({ tag, children: [], props: {}, querySelector() { return null } })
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

async function mount(t, editing, testConnection) {
  const previousWindow = globalThis.window
  // Ant Form uses responsive breakpoints; validation and field registration remain real.
  globalThis.window = { matchMedia: () => ({ matches: false, addListener() {}, removeListener() {} }) }
  const props = reactive({ open: false, method: 'oauth2', editing })
  const saves = []
  const app = renderer.createApp({ setup: () => () => props.open ? h(ConfigForm, {
    method: props.method, editing: props.editing, callbackBasePath: props.callbackBasePath, testConnection,
    onSave: draft => saves.push(JSON.parse(JSON.stringify(draft))),
    onCancel: () => { props.open = false },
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
  for (const name of ['BasisSection', 'StickyActionBar', 'a-upload', 'a-radio-button', 'a-row', 'a-col', 'a-tag', 'a-badge', 'a-table', 'j-badge-status', 'AIcon']) {
    app.component(name, { setup: (_, { slots }) => () => h('div', slots.default?.()) })
  }
  for (const name of ['a-input', 'a-input-password', 'a-switch', 'a-select', 'a-radio-group', 'form-item-role', 'form-item-org']) {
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
    root, props, saves, find, byTag, button, field,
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

test('navigation follows provider support and counts errors in visible sections in page order', async t => {
  const form = await mount(t)
  const section = () => form.byTag('nav').props.sections[0]
  const keys = () => section().items.map(item => item.value)
  for (const method of ['wechat', 'dingtalk', 'oauth2', 'oidc']) {
    await form.set('method', method)
    const directory = ['oauth2', 'oidc'].includes(method) ? ['directory'] : []
    assert.deepEqual(keys(), ['basic', 'credentials', ...directory, 'accountBinding', 'defaultPermissions'])
    assert.deepEqual(walk(form.root).map(item => item.props['data-section']).filter(Boolean), keys())
  }
  const toggle = form.find(item => item.props['aria-label'] === 'ScimConfig.enabled')
  toggle.props.setChecked(true)
  await settle()
  await form.save()
  assert.equal(section().activeValue, 'basic')
  assert.deepEqual(section().items.map(item => Number(item.meta)), [1, 3, 1, 1, 1])
  await form.set(['directory', 'scim2', 'authType'], 'oauth2_client_credentials')
  await form.save()
  assert.deepEqual(section().items.map(item => Number(item.meta)), [1, 3, 4, 1, 1])
  await form.set(['directory', 'scim2', 'authType'], 'reuse_sso_credentials')
  assert.deepEqual(section().items.map(item => Number(item.meta)), [1, 3, 1, 1, 1])
  await form.set('name', 'Example')
  await form.save()
  assert.equal(section().activeValue, 'credentials')
  toggle.props.setChecked(false)
  await form.setAutoCreate(false)
  assert.deepEqual(section().items.map(item => Number(item.meta)), [0, 3, 0, 0, 0])
  await form.set('method', 'wechat')
  assert.deepEqual(section().items.map(item => Number(item.meta)), [0, 0, 0, 0])
  assert.equal(form.saves.length, 0)
})

const scim = key => ['directory', 'scim2', key]

test('SCIM reuse sends only current SSO metadata and new input, invalidating the preview after changes', async t => {
  const requests = []
  const form = await mount(t, oidc({ secret: '', hasSecretRef: true }), async (...args) => {
    requests.push(args)
    return { connected: true, supportsGroups: false, samples: [] }
  })
  form.find(item => item.props['aria-label'] === 'ScimConfig.enabled').props.setChecked(true)
  await settle()
  assert.equal(form.field(scim('authType')).props.value, 'reuse_sso_credentials')
  assert.equal(form.field(scim('scope')).props.value, '')
  for (const name of ['tokenUrl', 'clientId', 'clientSecret']) assert.ok(!form.field(scim(name)))
  await form.set(scim('baseUrl'), 'https://scim.test/v2')
  await form.set(scim('scope'), 'scim.read')
  for (const secret of ['', 'first', 'replacement', '   ']) {
    await form.set('secret', secret)
    assert.ok(!form.byTag('a-alert'))
    await form.button('ScimConfig.test').props.onClick()
    await settle()
    const [id, config, credentials] = requests.at(-1)
    assert.equal(id, 'existing')
    assert.equal(config.scim2.scope, 'scim.read')
    assert.equal(config.scim2.clientSecret, undefined)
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
    directory: { enabled: true, fetchGroups: true, scim2: { baseUrl: 'https://scim.test/v2' } },
  })
  const form = await mount(t, editing, async (...args) => {
    requests.push(args)
    const supportsGroups = requests.length === 1
    return {
      connected: supportsGroups, usersConnected: true, supportsGroups, resolvedGroupsUrl: 'https://scim.test/v2/Teams',
      groups: supportsGroups ? [{ id: 'ops', displayName: 'Operations', memberCount: 0 }] : [],
      samples: [{ displayName: 'Alice', username: 'alice', externalUserId: 'ext-1', active: true }],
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
  assert.ok(feedback().includes('https://scim.test/v2/Teams'))
  assert.match(feedback(), /ScimConfig.groupsSupported.*Operations.*0/s)
  await form.set('secret', 'fresh')
  await form.button('ScimConfig.test').props.onClick()
  await settle()
  assert.equal(requests[1][2].clientSecret, 'fresh')
  assert.equal(form.byTag('a-alert').props.type, 'warning')
  assert.match(feedback(), /ScimConfig.groupsUnsupported/)
  assert.ok(feedback().includes('https://scim.test/v2/Teams'))
  assert.ok(!feedback().includes('Operations'))
  assert.deepEqual(form.find(item => item.props.class === 'directory-samples').props['data-source'], [
    { key: 0, displayName: 'A***', username: 'a***', externalUserId: 'ext-1', email: '', active: true },
  ])
})

test('SCIM keeps each optional endpoint in its own sync row after its switch', async t => {
  const form = await mount(t, oidc({ directory: { enabled: true, scim2: { baseUrl: 'https://scim.test' } } }))
  const rows = () => walk(form.root)
    .filter(item => item.props.class === 'sync-row full-width')
    .map(row => row.children.flatMap(child => child.props['data-field']?.slice(-1) ?? []))
  assert.deepEqual(rows(), [['fetchGroups'], ['fetchRoles']])
  await form.set(['directory', 'fetchRoles'], true)
  assert.deepEqual(rows(), [['fetchGroups'], ['fetchRoles', 'rolesUrl']])
  await form.set(['directory', 'fetchGroups'], true)
  assert.deepEqual(rows(), [['fetchGroups', 'groupsUrl'], ['fetchRoles', 'rolesUrl']])
  await form.set(['directory', 'fetchRoles'], false)
  assert.deepEqual(rows(), [['fetchGroups', 'groupsUrl'], ['fetchRoles']])
})

test('SCIM validates only enabled role and group paths and clears their section errors independently', async t => {
  const requests = []
  const form = await mount(t, oidc({ directory: { enabled: true, scim2: { baseUrl: 'https://scim.test' } } }), async (_, config) => {
    requests.push(config)
    return { connected: true, supportsGroups: false, samples: [] }
  })
  const count = () => form.byTag('nav').props.sections[0].items.find(item => item.value === 'directory').meta
  for (const [toggle, field] of [['fetchGroups', 'groupsUrl'], ['fetchRoles', 'rolesUrl']]) {
    assert.equal(form.field(['directory', toggle]).props.checked, false)
    assert.ok(!form.field(scim(field)))
    await form.set(['directory', toggle], true)
    await form.set(scim(field), '//invalid')
  }
  await form.save()
  assert.equal(form.saves.length, 0)
  assert.equal(count(), '2')
  await form.set(['directory', 'fetchGroups'], false)
  assert.equal(count(), '1')
  await form.button('ScimConfig.test').props.onClick()
  assert.equal(requests.length, 0)
  await form.set(['directory', 'fetchRoles'], false)
  assert.equal(count(), '0')
  await form.button('ScimConfig.test').props.onClick()
  assert.equal(requests[0].scim2.rolesUrl, '')
  assert.match(textOf(form.byTag('a-alert')), /ScimConfig.fetchRoles.*ThirdPartyLogin.disabled/s)
  await form.set(['directory', 'fetchRoles'], true)
  assert.equal(form.field(scim('rolesUrl')).props.value, '//invalid')
})

test('SCIM previews inline and separate roles independently, degrading only optional endpoints', async t => {
  const result = {
    connected: true, usersConnected: true, supportsGroups: false, supportsRoles: true,
    roles: [{ id: 'ops', displayName: 'Ops', memberCount: 0 }, { id: 'dev', displayName: 'Dev' }],
    samples: [{ externalUserId: 'ext-1', displayName: 'Alice' }],
  }
  const form = await mount(t, oidc({ directory: { enabled: true, fetchRoles: true, scim2: { baseUrl: 'https://scim.test' } } }), async () => result)
  const preview = async type => {
    await form.button('ScimConfig.test').props.onClick()
    await settle()
    const alert = form.byTag('a-alert')
    assert.equal(alert.props.type, type)
    return textOf(alert)
  }
  const inline = await preview('success')
  assert.match(inline, /ScimConfig.rolesSupported.*ScimConfig.rolesDefault.*Ops \(0\).*Dev/s)
  assert.doesNotMatch(inline, /Dev \(/)
  await form.set(scim('rolesUrl'), '/Roles')
  assert.ok(!form.byTag('a-alert'))
  await form.set(['directory', 'fetchGroups'], true)
  result.resolvedRolesUrl = 'https://scim.test/Roles'
  result.connected = false
  assert.match(await preview('warning'), /groupsUnsupported.*rolesSupported.*https:\/\/scim.test\/Roles.*Ops/s)
  result.supportsGroups = true
  result.supportsRoles = false
  const degraded = await preview('warning')
  assert.match(degraded, /groupsSupported.*rolesUnsupported.*https:\/\/scim.test\/Roles/s)
  assert.doesNotMatch(degraded, /Ops|rolesDefault/)
  assert.ok(form.find(item => item.props.class === 'directory-samples'))
  result.usersConnected = false
  await preview('error')
  assert.ok(!form.find(item => item.props.class === 'directory-samples'))
})

test('OIDC without a secret disables reuse on entry and on changes without replacing a Bearer selection', async t => {
  const form = await mount(t, oidc({ authenticationMethod: 'none', directory: { enabled: true } }))
  const auth = () => form.field(scim('authType')).props
  assert.deepEqual(auth().options.map(option => option.value), ['reuse_sso_credentials', 'oauth2_client_credentials', 'bearer_token'])
  assert.equal(auth().options[0].disabled, true)
  assert.equal(auth().value, 'oauth2_client_credentials')
  assert.match(textOf(form.root), /ScimConfig.reuseDisabled/)
  for (const name of ['tokenUrl', 'clientId', 'clientSecret', 'scope']) assert.ok(form.field(scim(name)))
  await form.set('authenticationMethod', 'client_secret_basic')
  assert.equal(auth().options[0].disabled, false)
  await form.set(scim('authType'), 'reuse_sso_credentials')
  await form.set('authenticationMethod', 'none')
  assert.equal(auth().value, 'oauth2_client_credentials')
  await form.set(scim('clientSecret'), 'separate-secret')
  await form.set(scim('authType'), 'bearer_token')
  for (const name of ['tokenUrl', 'clientId', 'scope']) assert.ok(!form.field(scim(name)))
  assert.equal(form.field(scim('clientSecret')).props.value, undefined)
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
  assert.match(code, /\.icon-preview--oidc\s*\{[^}]*var\(--primary-color-1\)/)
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

test('default permissions stay editable and only roles become required when auto-create resumes', async t => {
  const form = await mount(t, existing({ usernamePrefix: '中文', roleIdList: [], orgIdList: [] }))
  const nav = () => form.byTag('nav').props.sections[0]
  const counts = () => nav().items.slice(-2).map(item => item.meta)
  const permissions = () => form.find(item => item.props['data-section'] === 'defaultPermissions')
  await form.save()
  assert.equal(nav().activeValue, 'accountBinding')
  assert.deepEqual(counts(), ['1', '1'])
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
  assert.equal(nav().activeValue, 'defaultPermissions')
  assert.deepEqual(counts(), ['0', '1'])
  assert.equal(form.saves.length, 2)
  await form.set('roleIdList', ['role'])
  await form.save()
  assert.equal(form.saves.length, 3)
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
