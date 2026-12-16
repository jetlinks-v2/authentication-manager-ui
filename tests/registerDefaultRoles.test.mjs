import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { transform } from 'esbuild'
import * as vue from 'vue'
import { compileScript, parse } from 'vue/compiler-sfc'

async function load(path, imports) {
  const filename = new URL(path, import.meta.url).pathname
  const source = await readFile(filename, 'utf8')
  const script = path.endsWith('.vue')
    ? compileScript(parse(source, { filename }).descriptor, { id: 'register-roles', inlineTemplate: true }).content
    : source
  const { code } = await transform(script, { loader: 'ts', format: 'cjs' })
  const module = { exports: {} }
  new Function('require', 'module', 'exports', code)(name => {
    assert.ok(name in imports, `Unexpected import: ${name}`)
    return imports[name]
  }, module, module.exports)
  return module.exports
}

async function fixture(properties = {}) {
  const writes = []
  const allowed = vue.ref(true)
  const roles = [
    { id: 'one', name: 'One', state: 'enabled' },
    { id: 'two', name: 'Two', state: { value: 'enabled' } },
    { id: 'off', state: 'disabled' },
    { id: 'org', state: 'enabled', businessType: 'organization' },
    { id: 'app', state: 'enabled', applicationId: 'project' },
  ]
  const request = {
    async get(url) {
      assert.equal(url, '/role/_query/no-paging?paging=false')
      return { success: true, result: roles }
    },
    async post(url, data) {
      if (url === '/system/config/scopes') {
        assert.deepEqual(data, ['user-register'])
        return { success: true, result: [{ scope: 'user-register', properties }] }
      }
      assert.equal(url, '/system/config/scope/_save')
      writes.push(data)
      return { success: true }
    },
  }
  const api = { '@jetlinks-web/core': { request }, '@jetlinks-web-core/api/system/menu': {} }
  const { useRegisterDefaultRoles } = await load('../views/system/Basis/useRegisterDefaultRoles.ts', {
    vue,
    '@authentication-manager-ui/api/system/basis': await load('../api/system/basis.ts', api),
    '@authentication-manager-ui/api/system/role': await load('../api/system/role.ts', api),
    '@jetlinks-web-core/store/auth': { useAuthStore: () => ({ hasPermission: code => allowed.value && code === 'system/Basis:update' }) },
  })
  return { state: useRegisterDefaultRoles(), request, writes, allowed }
}

test('only enabled global roles can be added; unavailable saved IDs survive editing and scope writes', async () => {
  const ids = ['off', 'org', 'app', 'gone', 'one']
  const { state, writes } = await fixture({ defaultRoleIds: ids, other: true })
  await state.load()
  assert.deepEqual(state.options.value, [{ value: 'one', label: 'One' }, { value: 'two', label: 'Two' }])
  assert.deepEqual(state.unavailable.value, ids.slice(0, 4))
  state.edit()
  state.draft.value.push('two')
  await state.save()
  assert.deepEqual(writes, [[{ scope: 'user-register', properties: { defaultRoleIds: [...ids, 'two'], other: true } }]])
  assert.equal(state.editing.value, false)
})

test('unset inherits, explicit empty overrides defaults, cancel restores the saved selection', async () => {
  const { state, writes } = await fixture()
  await state.load()
  assert.equal(state.configured.value, false)
  state.edit()
  await state.save()
  assert.deepEqual(writes, [[{ scope: 'user-register', properties: { defaultRoleIds: [] } }]])
  assert.equal(state.configured.value, true)
  state.edit()
  state.draft.value = ['two']
  state.cancel()
  assert.deepEqual(state.draft.value, [])
  const cleared = await fixture({ defaultRoleIds: [] })
  await cleared.state.load()
  assert.equal(cleared.state.configured.value, true)
})

test('missing permission, invalid configuration and failed lookups prevent writes', async () => {
  const { state, request, allowed, writes } = await fixture({ defaultRoleIds: ['one'] })
  allowed.value = false
  await state.load()
  state.edit()
  assert.equal(state.editing.value, false)
  allowed.value = true
  state.edit()
  allowed.value = false
  await state.save()
  assert.deepEqual(writes, [])
  state.cancel()
  allowed.value = true
  request.get = async () => ({ success: false })
  await state.load()
  assert.equal(state.loadFailed.value, true)
  state.edit()
  assert.equal(state.editing.value, false)
  const invalid = await fixture({ defaultRoleIds: 'one' })
  await invalid.state.load()
  assert.equal(invalid.state.loadFailed.value, true)
})

test('failed saves keep the draft for retry; duplicate submits cannot race a clear', async () => {
  const { state, request, writes } = await fixture({ defaultRoleIds: ['one'] })
  await state.load()
  state.edit()
  state.draft.value = []
  const post = request.post
  for (const fail of [async () => ({ success: false }), async () => { throw new Error('offline') }]) {
    request.post = fail
    await state.save()
    assert.equal(state.saveFailed.value, true)
    assert.equal(state.editing.value, true)
    assert.deepEqual(state.draft.value, [])
  }
  request.post = post
  await Promise.all([state.save(), state.save()])
  assert.deepEqual(writes, [[{ scope: 'user-register', properties: { defaultRoleIds: [] } }]])
  assert.equal(state.saveFailed.value, false)
})

test('the card renders inherited settings, enables multi-select for editors and saves through its actions', async () => {
  const { state, writes, allowed } = await fixture()
  const translations = await Promise.all(['zh', 'en', 'ja'].map(async lang =>
    JSON.parse(await readFile(new URL(`../locales/lang/${lang}.json`, import.meta.url), 'utf8'))))
  const messages = []
  const card = await load('../views/system/Basis/RegisterDefaultRoleCard.vue', {
    vue: { ...vue, resolveComponent: name => ({ name }) },
    'vue-i18n': { useI18n: () => ({ t(key) {
      for (const dictionary of translations) assert.ok(dictionary[key], key)
      return translations[0][key]
    } }) },
    '@jetlinks-web/utils': { onlyMessage: text => messages.push(text) },
    './components/BasisSectionActions.vue': {},
    './useRegisterDefaultRoles': { useRegisterDefaultRoles: () => state },
  })
  allowed.value = false
  const render = card.default.setup({}, { expose() {} })
  const actions = () => render({}, []).children.titleRightRender()[0].props
  const field = () => render({}, []).children.default()[0].children.default()[1]
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(actions()['can-edit'], false)
  assert.match(field().children, /沿用服务端默认配置/)
  allowed.value = true
  actions().onEdit()
  assert.equal(field().props.mode, 'multiple')
  field().props['onUpdate:value'](['one', 'two'])
  await actions().onSave()
  assert.deepEqual(writes[0][0].properties.defaultRoleIds, ['one', 'two'])
  assert.deepEqual(messages, ['保存成功'])
})
