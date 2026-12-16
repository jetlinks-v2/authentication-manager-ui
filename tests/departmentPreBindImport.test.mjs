import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { transformSync } from 'esbuild'
import * as vue from 'vue'
import { compileScript, compileTemplate, parse } from 'vue/compiler-sfc'

const userDir = '../views/system/Department/user'
const departmentApi = '@authentication-manager-ui/api/system/department'
const runtime = { ...vue, resolveComponent: name => ({ name }) }

function load(path, imports) {
  const filename = new URL(path, import.meta.url)
  let source = readFileSync(filename, 'utf8')
  if (path.endsWith('.vue')) {
    const { descriptor } = parse(source, { filename: filename.pathname })
    const script = compileScript(descriptor, { id: path })
    const template = compileTemplate({
      id: path, filename: filename.pathname, source: descriptor.template.content,
      compilerOptions: { bindingMetadata: script.bindings, expressionPlugins: ['typescript'] },
    })
    assert.deepEqual(template.errors, [])
    source = `${script.content}\n${template.code}`
  }
  const { code } = transformSync(source, { loader: 'ts', format: 'cjs' })
  const module = { exports: {} }
  const require = name => {
    assert.ok(name in imports, `Unexpected import: ${name}`)
    return imports[name]
  }
  new Function('require', 'module', 'exports', 'ref', 'computed', 'watch', code)(
    require, module, module.exports, vue.ref, vue.computed, vue.watch,
  )
  return module.exports
}

function setup(path, props, imports) {
  const component = load(`${userDir}/${path}.vue`, {
    vue: runtime,
    'vue-i18n': { useI18n: options => ({ t: key => options?.messages.zh[key] ?? key }) },
    '@jetlinks-web/utils': { onlyMessage() {} },
    ...imports,
  })
  const events = []
  const state = vue.proxyRefs(component.default.setup(props, { expose() {}, emit: name => events.push(name) }))
  const render = () => component.render(props, [], props, state)
  return { state, render, events }
}

function descendants(node) {
  if (!vue.isVNode(node)) return []
  const children = Array.isArray(node.children) ? node.children :
    node.children?.headerLeftRender?.() ?? node.children?.default?.() ?? []
  return [node, ...children.flatMap(descendants)]
}

test('department toolbar requires bind-user and a department; saving reloads without closing the result', async () => {
  const props = vue.reactive({ parentId: '' })
  const { state, render } = setup('index', props, {
    '@vueuse/core': { createReusableTemplate: () => [{}, {}] },
    './components/AddBindUserDialog.vue': {},
    './components/PreBindUserImportDialog.vue': { name: 'PreBindUserImportDialog' },
    '../positions/Detail/AddUserDialog.vue': {},
    '../util': { useColumns: () => [] },
    '@jetlinks-web-core/utils/utils': {},
    '@authentication-manager-ui/views/system/conditionFilterUtils': {},
    [departmentApi]: {},
  })
  const button = () => descendants(render()).find(node => node.type.name === 'j-permission-button' &&
    node.children.default().some(child => child.children?.trim?.() === '预导入账号'))
  const dialog = () => descendants(render()).find(node => node.type.name === 'PreBindUserImportDialog')
  assert.equal(button().props.hasPermission, 'system/Department:bind-user')
  assert.equal(button().props.disabled, true)
  assert.equal(dialog(), undefined)
  props.parentId = 'org-1'
  await vue.nextTick()
  assert.equal(button().props.disabled, false)
  button().props.onClick()
  assert.equal(dialog().props['org-id'], 'org-1')
  let reloads = 0
  state.tableRef = { reload: () => reloads++ }
  dialog().props.onSave()
  assert.equal(reloads, 1)
  dialog().props.onClose()
  assert.equal(dialog(), undefined)
  assert.equal(reloads, 1)
})

const source = { id: 'sso-1', name: 'Enterprise', protocol: 'oidc', enabled: false }
const csv = { name: 'accounts.csv', type: 'text/csv' }
const configured = (...entries) => ({ success: true, result: entries })
const settle = () => new Promise(resolve => setImmediate(resolve))

function openDialog(queryOrganizationSsoConfig_api) {
  const props = vue.reactive({ orgId: 'org-1' })
  const warnings = []
  const { render, events, state } = setup('components/PreBindUserImportDialog', props, {
    '@jetlinks-web/utils': { onlyMessage: message => warnings.push(message) },
    [departmentApi]: {
      queryOrganizationSsoConfig_api,
      downloadOrgSsoPreBindTemplate_api: (...args) => args,
      importOrgSsoPreBindings_api: (...args) => args,
    },
  })
  const content = () => render().children.content().flatMap(descendants)
  return { props, render, content, state, events, warnings }
}

test('BatchImport blocks pending uploads, accepts a disabled source and forwards requests and events', async () => {
  const { render, content, state, events, warnings } = openDialog(async () => configured(source, { id: ' ' }))
  assert.equal(render().type.name, 'BatchImport')
  assert.equal(render().props.beforeUpload(csv), false)
  assert.match(warnings.pop(), /加载/)
  await settle()
  assert.deepEqual(state.sources, [source])
  assert.equal(state.sourceId, source.id)
  assert.match(content().find(node => node.type === 'p').children, /Enterprise \(oidc\)/)
  const batch = render().props
  assert.equal(batch.beforeUpload(csv), true)
  assert.equal(batch.beforeUpload({ name: 'users.csv', type: '' }), true)
  assert.equal(batch.beforeUpload({ name: 'users.CSV', type: 'application/vnd.ms-excel' }), true)
  assert.equal(batch.beforeUpload({ name: 'users', type: 'text/csv' }), true)
  assert.equal(batch.beforeUpload({ name: 'users.XLSX', type: '' }), true)
  assert.equal(batch.beforeUpload({ name: 'users.txt', type: 'text/plain' }), false)
  assert.deepEqual(batch.downloadUrlBuilder('xlsx'), ['org-1', 'xlsx'])
  assert.deepEqual(batch.request('file://accounts.csv'), ['org-1', source.id, 'file://accounts.csv'])
  batch.onSave()
  assert.deepEqual(events, ['save'])
  batch.onClose()
  assert.deepEqual(events, ['save', 'close'])
})

test('multiple configured sources require explicit selection and import uses the selected ID', async () => {
  const { render, content, state } = openDialog(async () => configured(source, { ...source, id: 'sso-2' }))
  await settle()
  assert.equal(state.sourceId, '')
  assert.equal(render().props.beforeUpload(csv), false)
  const select = content().find(node => node.type.name === 'a-select')
  select.props['onUpdate:value']('sso-2')
  assert.equal(render().props.beforeUpload(csv), true)
  select.props['onUpdate:value'](source.id)
  await vue.nextTick()
  assert.deepEqual(render().props.request('accounts.csv'), ['org-1', 'sso-2', 'accounts.csv'])
  assert.equal(render().props.beforeUpload(csv), true)
  assert.deepEqual(render().props.request('next.csv'), ['org-1', source.id, 'next.csv'])
})

test('source labels fall back to the ID and omit missing protocols', async () => {
  const { id, name, protocol } = source
  for (const [entry, label] of [
    [{ id }, 'sso-1'],
    [{ id, name }, 'Enterprise'],
    [{ id, protocol }, 'sso-1 (oidc)'],
  ]) {
    const { render, content } = openDialog(async () => configured(entry))
    await settle()
    assert.equal(content().find(node => node.type === 'p')?.children, `企业登录身份源: ${label}`)
    assert.equal(render().props.beforeUpload(csv), true)
    assert.deepEqual(render().props.request('users.csv'), ['org-1', id, 'users.csv'])
  }
})

test('missing configuration and failed requests warn separately but still allow template download', async () => {
  for (const [query, expected] of [
    [async () => configured(), /尚未配置/],
    [async () => ({ success: false }), /加载失败/],
    [async () => { throw new Error('offline') }, /加载失败/],
  ]) {
    const { render, content, warnings } = openDialog(query)
    await settle()
    const alert = content().find(node => node.type.name === 'a-alert')
    assert.match(alert.props.message, expected)
    assert.equal(render().props.beforeUpload(csv), false)
    assert.equal(warnings.pop(), alert.props.message)
    assert.deepEqual(render().props.downloadUrlBuilder('csv'), ['org-1', 'csv'])
  }
})

test('switching departments clears the selection and ignores late configuration responses', async () => {
  let finishPrevious
  const { props, state, render } = openDialog(async orgId => orgId === 'org-2'
    ? new Promise(resolve => { finishPrevious = resolve })
    : configured({ ...source, id: orgId }))
  await settle()
  assert.equal(state.sourceId, 'org-1')
  props.orgId = 'org-2'
  await vue.nextTick()
  assert.equal(state.loading, true)
  assert.equal(render().props.beforeUpload(csv), false)
  props.orgId = 'org-3'
  await settle()
  finishPrevious(configured(source))
  await settle()
  assert.equal(render().key, 'org-3')
  assert.equal(render().props.beforeUpload(csv), true)
  assert.deepEqual(render().props.request('users.csv'), ['org-3', 'org-3', 'users.csv'])
})

test('department API encodes path segments and file URL, downloads blobs and returns the NDJSON stream', async () => {
  const calls = []
  const stream = { subscribe() {} }
  const api = load('../api/system/department.ts', {
    '@jetlinks-web/core': {
      request: { get: async (...args) => calls.push(args) },
      ndJson: { get: url => { calls.push([url]); return stream } },
    },
    '@jetlinks-web/core/src/fetch': {},
  })
  const fileUrl = 'https://files.example/import.xlsx?key=a+b&version=2#sheet'
  await api.queryOrganizationSsoConfig_api('org/1')
  for (const format of ['xlsx', 'csv']) await api.downloadOrgSsoPreBindTemplate_api('org/1', format)
  assert.equal(api.importOrgSsoPreBindings_api('org/1', 'sso #2', fileUrl), stream)
  const base = '/organization/sso/by-id/org%2F1'
  assert.deepEqual(calls, [
    [`${base}/bindings/sources`, {}, { hiddenError: true }],
    [`${base}/bindings/template.xlsx`, {}, { responseType: 'blob' }],
    [`${base}/bindings/template.csv`, {}, { responseType: 'blob' }],
    [`${base}/sources/sso%20%232/bindings/_import?fileUrl=${encodeURIComponent(fileUrl)}`],
  ])
})
