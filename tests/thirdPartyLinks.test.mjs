import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import ts from 'typescript'
import * as vue from 'vue'
import { compileScript, parse } from 'vue/compiler-sfc'

const direct = '../views/application-center/ThirdPartyApplication/Direct/'
const point = { code: 'application/ability/model', key: 'toolbar' }
const url = 'https://example.org/model'
const read = path => readFileSync(new URL(path, import.meta.url), 'utf8')

function load(source, imports) {
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  })
  const exports = {}
  new Function('require', 'exports', outputText)(id => {
    assert.ok(Object.hasOwn(imports, id), 'Unexpected dependency ' + id)
    return imports[id]
  }, exports)
  return exports
}

const registry = { moduleRegistry: {
  getAllModules: () => new Map([['market', { thirdPartyLinkPoints: { model: { ...point, name: () => 'Model' } } }]]),
  onChange: () => () => {},
} }
const points = load(read('../../../jetlinks-web-core/src/utils/thirdPartyLinkPoints.ts'), { './module-registry': registry })

function linksWith(get) {
  const api = load(read('../api/application-center/apiApplication.ts'), { '@jetlinks-web/core': { request: { get } } })
  return load(read(direct + 'thirdPartyLinks.ts'), {
    vue,
    '@jetlinks-web-core/utils/thirdPartyLinkPoints': points,
    '@authentication-manager-ui/api/application-center/apiApplication': api,
  })
}

function targets(t, get) {
  const scope = vue.effectScope()
  t.after(() => scope.stop())
  return scope.run(() => linksWith(get).useThirdPartyLinkTargets(() => point))
}

test('link lookup isolates the main account from project, application, tenant and organization context', t => {
  const calls = []
  targets(t, async (...args) => { calls.push(args); return { result: [] } })
  assert.deepEqual(calls, [['/application/sso/third-party-links', point, {
    projectContext: false, applicationScope: false, tenantDomain: false, orgScope: false, hiddenError: true,
  }]])
})

test('resolved business failures and malformed responses allow retry until a successful empty result', async t => {
  const responses = [{ status: 200, success: false, result: [] }, null, { result: {} }, { success: true, result: [] }]
  const { failed, targets: items, retry } = targets(t, async () => responses.shift())
  for (const expected of [true, true, true, false]) {
    await vue.nextTick()
    assert.equal(failed.value, expected)
    assert.deepEqual(items.value, [])
    if (expected) retry()
  }
})

test('missing or malformed link arrays do not hide valid targets', async t => {
  const app = { id: 'alpha', name: 'Alpha' }
  const { failed, targets: items } = targets(t, async () => ({ result: [
    { ...app, configurations: { thirdPartyLinks: [{ ...point, url }] } },
    { id: 'missing' }, { id: 'empty', configurations: {} },
    { id: 'invalid', configurations: { thirdPartyLinks: {} } },
  ] }))
  await vue.nextTick()
  assert.equal(failed.value, false)
  assert.deepEqual(items.value, [{ ...app, url }])
})

test('dialog normalizes legacy URLs and publishes only a corrected draft', async t => {
  const filename = direct + 'ThirdPartyLinkDialog.vue'
  const { descriptor } = parse(read(filename), { filename })
  const { content } = compileScript(descriptor, { id: 'links' })
  const dialog = load(content, {
    vue,
    'vue-i18n': { useI18n: () => ({ t: key => key }) },
    '@jetlinks-web-core/utils/module-registry': registry,
    '@jetlinks-web-core/utils/thirdPartyLinkPoints': points,
    './ThirdPartyLinkField.vue': {},
    './thirdPartyLinks': linksWith(),
  }).default
  const scope = vue.effectScope()
  t.after(() => scope.stop())
  const saves = []
  const state = scope.run(() => dialog.setup({
    application: { configurations: { thirdPartyLinks: [{ ...point, url: 123 }] } },
    canSave: true, busy: false, error: '', save: async changes => { saves.push(changes); return true },
  }, { emit() {}, expose() {} }))
  const row = state.rows.value[0]
  assert.equal(row.url, '')
  assert.deepEqual(state.changes.value, [])
  await state.publish()
  row.url = 'javascript:void(0)'
  await state.publish()
  assert.deepEqual(saves, [])
  row.url = ' ' + url + ' '
  await state.publish()
  assert.deepEqual(saves, [[{ ...point, url }]])
})
