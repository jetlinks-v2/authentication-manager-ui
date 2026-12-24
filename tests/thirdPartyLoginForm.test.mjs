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
  entryPoints: [fileURLToPath(new URL('../views/system/ThirdPartyLogin/components/ConfigDrawer.vue', import.meta.url))],
  bundle: true, write: false, platform: 'node', format: 'esm',
  plugins: [{
    name: 'login-drawer-boundaries',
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
const { default: Drawer } = await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].text).toString('base64')}`)

const node = tag => ({ tag, children: [], props: {} })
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

async function mount(t, editing) {
  const previousWindow = globalThis.window
  // Ant Form uses responsive breakpoints; validation and field registration remain real.
  globalThis.window = { matchMedia: () => ({ matches: false, addListener() {}, removeListener() {} }) }
  const props = reactive({ open: false, method: 'wechat', editing })
  const saves = []
  const app = renderer.createApp({ setup: () => () => h(Drawer, {
    ...props, onSave: draft => saves.push(JSON.parse(JSON.stringify(draft))),
    'onUpdate:open': open => { props.open = open },
  }) })
  app.config.globalProperties.$t = key => key
  app.component('a-form', Form)
  app.component('a-alert', { setup: (_, { attrs }) => () => h('a-alert', attrs) })
  // Keep Ant's real registration/validation; omit DOM-only error animations in this renderer.
  app.component('a-form-item', {
    inheritAttrs: false,
    setup: (_, { attrs, slots }) => () => h('div', { 'data-field': attrs.name }, [
      h(Form.Item, { ...attrs, noStyle: true }, slots),
      attrs.extra,
    ]),
  })
  app.component('JlDrawerShell', {
    props: ['open'], setup: (p, { slots }) => () => p.open ? h('section', [slots.default?.(), slots.foot?.()]) : null,
  })
  for (const name of ['StickyActionBar', 'a-upload', 'a-radio-button', 'a-row', 'a-col']) {
    app.component(name, { setup: (_, { slots }) => () => h('div', slots.default?.()) })
  }
  for (const name of ['a-input', 'a-input-password', 'a-switch', 'a-select', 'a-radio-group', 'form-item-role', 'form-item-org']) {
    app.component(name, {
      props: ['value', 'checked'], emits: ['update:value', 'update:checked'],
      setup: (p, { emit, attrs, slots }) => () => h(name, {
        ...attrs, value: p.value, checked: p.checked,
        setValue: value => emit('update:value', value),
        setChecked: value => emit('update:checked', value),
      }, slots.default?.()),
    })
  }
  app.component('a-button', { setup: (_, { attrs, slots }) => () => h('button', attrs, slots.default?.()) })
  const root = node('root')
  app.mount(root)
  t.after(() => { app.unmount(); globalThis.window = previousWindow })
  props.open = true
  await settle()
  const find = predicate => walk(root).find(predicate)
  const byTag = tag => find(item => item.tag === tag)
  const button = key => find(item => item.tag === 'button' && textOf(item) === key)
  const field = name => {
    const container = find(item => item.props['data-field'] === name)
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

test('the method picker uses two columns on small and 4K screens and clips long labels', async t => {
  const form = await mount(t)
  const labels = walk(form.field('method')).filter(item => item.props.class === 'method-picker__label')
  assert.equal(labels.length, 4)
  for (const label of labels) assert.ok(label.children.some(child => child.tag === 'span' && textOf(child)))
  const filename = 'views/system/ThirdPartyLogin/components/ConfigDrawer.vue'
  const { descriptor } = parse(await readFile(`${moduleRoot}${filename}`, 'utf8'), { filename })
  const [style] = descriptor.styles
  assert.equal(style.lang, 'less')
  assert.equal(style.scoped, true)
  const { code, errors } = await compileStyleAsync({ filename, source: style.content, preprocessLang: style.lang, id: 'drawer' })
  assert.deepEqual(errors, [])
  assert.match(code, /@media \(max-width: 600px\),\s*\(min-width: 3840px\)\s*\{\s*\.method-picker\s*\{\s*grid-template-columns: repeat\(2, minmax\(0, 1fr\)\)/)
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
  assert.equal(callbackSwitch(form), undefined)
  const methods = form.byTag('a-radio-group')
  methods.props.setValue('oauth2')
  await settle()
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

test('the drawer still copies the provider callback rather than the external authorization link', async t => {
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

test('the real drawer blocks empty and invalid passwords, then submits the manually entered password', async t => {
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
