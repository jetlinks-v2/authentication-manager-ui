import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import ts from 'typescript'
import * as vue from 'vue'
import { compileScript, parse } from 'vue/compiler-sfc'

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8')
const directory = '../views/system/ThirdPartyLogin/'
const { descriptor } = parse(read(`${directory}index.vue`))
function compile(source) {
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  })
  return new Function('exports', 'require', 'window', 'document', outputText)
}
const loadPage = compile(compileScript(descriptor, { id: 'login' }).content)
const loadAuthLink = compile(read(`${directory}authLink.ts`))
const loadClipboard = compile(read(`${directory}clipboard.ts`))
const runtimeModules = ['deployment', 'project-path', 'application-scope', 'project-runtime'].map(name => {
  const source = read(`../../../jetlinks-web-core/src/utils/${name}.ts`)
  return [name, compile(source.replaceAll('import.meta.env', 'window.env'))]
})

function fixture({ secure = true, denied = false, legacy = () => true, standalone = false } = {}) {
  const writes = []
  const messages = []
  const window = {
    location: {
      origin: `${secure ? 'https' : 'http'}://example.test:9200`,
      pathname: standalone ? '/install/' : '/project-one/',
    },
    env: standalone
      ? { BASE_URL: '/install/', VITE_APP_RUNTIME_SCOPE: 'project', VITE_APP_PROJECT_CODE: 'fixed-project' }
      : { BASE_URL: '/', VITE_APP_ENVIRONMENT: 'saas' },
    sessionStorage: { getItem: () => null },
    isSecureContext: secure,
    navigator: { clipboard: { async writeText(value) {
      if (denied) throw new Error('denied')
      writes.push(['clipboard', value])
    } } },
  }
  let field
  const document = {
    body: { appendChild(element) { field = element } },
    createElement: () => ({ style: {}, select() {}, setSelectionRange() {}, remove() { field = undefined } }),
    execCommand(command) { writes.push([command, field.value]); return legacy() },
  }
  const clipboard = {}
  loadClipboard(clipboard, null, window, document)
  const imports = {
    vue,
    'vue-i18n': { useI18n: () => ({ t: key => key }) },
    '@vueuse/core': {
      createReusableTemplate: () => [{}, {}],
      useElementSize: () => ({ width: vue.ref(1200), height: vue.ref(800) }),
    },
    'ant-design-vue': { message: {
      success: key => messages.push(['success', key]), error: key => messages.push(['error', key]),
    } },
    '@jetlinks-web-core/utils': {
      onlyMessage: (key, type = 'success') => messages.push([type, key]),
    },
    './consts': { edgeDefaultUrl: '/edge/' },
    './project-storage': { isProjectStorageEnabled: () => false },
    './useThirdPartyLogin': { useThirdPartyLogin: () => ({}) },
    './authLink': {},
    './clipboard': clipboard,
  }
  const page = {}
  const resolve = id => imports[id] ?? {}
  for (const [name, load] of runtimeModules) {
    const exports = {}
    load(exports, resolve, window, document)
    imports[`./${name}`] = exports
  }
  imports['@jetlinks-web-core/utils/project-runtime'] = imports['./project-runtime']
  loadAuthLink(imports['./authLink'], resolve, window, document)
  loadPage(page, resolve, window, document)
  const { copyAuthLink } = page.default.setup({}, { expose() {} })
  return { copyAuthLink, writes, messages, field: () => field }
}

const record = { enabled: true, showOnLogin: false, id: 'login-1', appId: 'provider-id' }
const link = 'example.test:9200/project-one/#/sso/authorize/login-1'

test('hidden enabled login copies the absolute project link using the record ID as a path parameter', async () => {
  const page = fixture()
  await page.copyAuthLink(record)
  assert.deepEqual(page.writes, [['clipboard', `https://${link}`]])
  assert.deepEqual(page.messages, [['success', 'ThirdPartyLogin.copyAuthLinkSuccess']])
})

test('standalone authorization link preserves the installation base path instead of appending the project code', async () => {
  const page = fixture({ standalone: true })
  await page.copyAuthLink(record)
  assert.deepEqual(page.writes, [['clipboard', 'https://example.test:9200/install/#/sso/authorize/login-1']])
})

test('both deployments encode /, & and # exactly once in a single authorization path segment', async () => {
  for (const standalone of [false, true]) {
    const page = fixture({ standalone })
    await page.copyAuthLink({ ...record, id: '应用/a&b#1' })
    const base = standalone ? 'install' : 'project-one'
    assert.deepEqual(page.writes, [['clipboard', `https://example.test:9200/${base}/#/sso/authorize/%E5%BA%94%E7%94%A8%2Fa%26b%231`]])
  }
})

test('the copy button and tooltip require a boolean true enabled flag', () => {
  assert.match(descriptor.template.content, /<a-button\b[^>]*:disabled="record\.enabled !== true"[^>]*@click="copyAuthLink\(record as LoginConfig\)"/)
  assert.match(descriptor.template.content, /\$t\(record\.enabled === true \? 'ThirdPartyLogin\.copyAuthLink' : 'ThirdPartyLogin\.copyAuthLinkDisabled'\)/)
})

test('disabled and non-boolean truthy flags never allow a direct copy', async () => {
  const page = fixture()
  for (const enabled of [false, 'false', 'true', 1]) {
    await page.copyAuthLink({ ...record, enabled, showOnLogin: true })
  }
  assert.deepEqual(page.writes, [])
  assert.deepEqual(page.messages, [])
})

test('HTTP and denied clipboard access fall back to selection copy and release the temporary field', async () => {
  for (const secure of [false, true]) {
    const page = fixture({ secure, denied: secure })
    await page.copyAuthLink(record)
    assert.deepEqual(page.writes, [['copy', `${secure ? 'https' : 'http'}://${link}`]])
    assert.equal(page.field(), undefined)
    assert.deepEqual(page.messages, [['success', 'ThirdPartyLogin.copyAuthLinkSuccess']])
  }
})

test('failed selection copy reports failure and releases the temporary field even on exceptions', async () => {
  for (const legacy of [() => false, () => { throw new Error('unavailable') }]) {
    const page = fixture({ secure: false, legacy })
    await page.copyAuthLink(record)
    assert.equal(page.field(), undefined)
    assert.deepEqual(page.messages, [['error', 'ThirdPartyLogin.copyAuthLinkFailed']])
  }
})

test('authorization link actions and feedback have dedicated translations in all three languages', () => {
  for (const lang of ['zh', 'en', 'ja']) {
    const messages = JSON.parse(read(`../locales/lang/${lang}.json`))
    for (const suffix of ['', 'Disabled', 'Success', 'Failed']) {
      assert.ok(messages[`ThirdPartyLogin.copyAuthLink${suffix}`]?.trim(), `${lang}: ${suffix}`)
    }
  }
})
