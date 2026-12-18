import assert from 'node:assert/strict'
import test from 'node:test'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'
import { build } from 'esbuild'
import { parse, compileScript, compileStyle } from 'vue/compiler-sfc'

const root = fileURLToPath(new URL('..', import.meta.url))
const fixtures = {
  '@jetlinks-web/core': `
    const write = async (url, data) => {
      window.writes.push({ url, data })
      return window.conflict ? { success: false, status: 409 } : { success: true, result: { id: 'p' } }
    }
    export const request = { post: write, patch: write }`,
  '@jetlinks-web-core/hooks': 'export const useTabSaveSuccess = () => ({ onOpen() {} })',
  '@authentication-manager-ui/api/system/user': `export const queryRole_api = async () => ({
    result: [{ id: 'r1', name: 'Operator' }, { id: 'r2', name: 'Manager', applicationId: 'app' }]
  })`,
  '@jetlinks-web-core/api/system/user': 'export const getRoleList = async () => ({ result: [] })',
  '@authentication-manager-ui/api/application-center/businessApplication':
    "export const queryBusinessApplications = async () => ({ result: [{ id: 'app', name: 'Inspection' }] })",
}

test('position organization and role chips, endpoint selection and unsuccessful moves', async t => {
  const styles = []
  const { outputFiles } = await build({
    bundle: true, write: false, alias: { '@authentication-manager-ui': root },
    define: { 'process.env.NODE_ENV': '"production"', __VUE_OPTIONS_API__: 'true', __VUE_PROD_DEVTOOLS__: 'false' },
    stdin: { resolveDir: root, contents: `
      import { createApp, h } from 'vue'
      import { createI18n } from 'vue-i18n'
      import Antd from 'ant-design-vue'
      import Editor from './views/system/Department/positions/PositionEditor.vue'
      import zh from './locales/lang/zh.json'
      let app
      window.mount = (mode) => {
        app?.unmount()
        window.writes = []
        window.saved = []
        window.conflict = false
        app = createApp({ render: () => h(Editor, {
          organizations: [{id: 'a', name: 'Parent', children: [{id: 'b', name: 'Child'}]}],
          parentId: mode === 'all' ? '' : 'a',
          record: mode === 'edit' ? {id:'p', name:'Staff', orgId:'b',
            roles:[{id:'r1', name:'Operator'}, {id:'old', name:'Protected'}]} : undefined,
          onSaved: id => window.saved.push(id)
        })})
        app.use(Antd).use(createI18n({legacy:false, locale:'zh', messages:{zh}}))
        app.component('AIcon', {render: () => h('span','+')})
        app.component('j-permission-button', {render: () => null})
        app.mount('#app')
      }
    ` },
    plugins: [{ name: 'position-form', setup(plugin) {
      plugin.onResolve({ filter: /^@/ }, args => args.path in fixtures ? { path: args.path, namespace: 'fixture' } : undefined)
      plugin.onLoad({ filter: /.*/, namespace: 'fixture' }, args => ({ contents: fixtures[args.path] }))
      plugin.onLoad({ filter: /\.vue$/ }, async ({ path }) => {
        const { descriptor } = parse(await readFile(path, 'utf8'), { filename: path })
        const id = 'data-v-position' + styles.length
        for (const style of descriptor.styles) {
          styles.push(compileStyle({ source: style.content, scoped: true, id, filename: path }).code)
        }
        const script = compileScript(descriptor, { id, inlineTemplate: true, genDefaultAs: 'component' })
        return { loader: 'ts', contents: script.content + '\ncomponent.__scopeId="' + id + '"; export default component' }
      })
    } }],
  })
  const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || undefined })
  t.after(() => browser.close())
  const page = await browser.newPage()
  page.setDefaultTimeout(5000)
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })
  await page.setContent('<div id="app"></div>')
  await page.addStyleTag({ content: styles.join('\n') })
  await page.addScriptTag({ content: outputFiles[0].text })
  const mount = mode => page.evaluate(mode => window.mount(mode), mode)
  const chips = page.locator('.person-selection__tag')
  const ok = page.locator('.ant-modal-footer .ant-btn-primary')
  const pick = async (label, title) => {
    await page.getByRole('button', { name: label }).click()
    await page.locator('.ant-popover:visible .ant-tree-title').filter({ hasText: title }).click()
  }
  await mount('all')
  await page.locator('.ant-modal').waitFor()
  assert.deepEqual(errors, [])
  assert.equal(await chips.count(), 0)
  assert.equal(await page.getByText('全公司通用').count(), 0)
  await page.locator('.ant-modal input').first().fill('Staff')
  await ok.click()
  await page.locator('.ant-form-item-explain-error').first().waitFor()
  assert.deepEqual(await page.evaluate(() => window.writes), [])
  await pick('添加组织', 'Child')
  await pick('添加角色', 'Operator')
  await page.getByPlaceholder('请输入角色名称').fill('Manager')
  await page.locator('.ant-tree-title').filter({hasText:'Inspection-Manager'}).click()
  await page.locator('.ant-modal-title').click()
  assert.equal(await chips.count(), 3)
  await chips.filter({ hasText: 'Operator' }).locator('button').click()
  await ok.click()
  await page.waitForFunction(() => window.saved.length === 1)
  const [create] = await page.evaluate(() => window.writes)
  assert.equal(create.url, '/position/b/_create')
  assert.deepEqual(create.data.roles, [{ id: 'r2' }])
  assert.equal('companyWide' in create.data, false)
  await mount('specific')
  assert.match(await chips.innerText(), /Parent/)
  await chips.locator('button').click()
  assert.equal(await chips.count(), 0)
  await mount('edit')
  assert.match(await chips.first().innerText(), /Child/)
  assert.equal(await chips.filter({hasText:'Protected'}).locator('button').count(), 0)
  await ok.click()
  await page.waitForFunction(() => window.saved.length === 1)
  assert.equal(await page.evaluate(() => window.writes[0].url), '/position/b/_save')
  await mount('edit')
  await page.setViewportSize({width: 375, height: 760})
  await pick('添加组织', 'Parent')
  assert.equal(await chips.filter({hasText:'Child'}).count(), 0)
  await page.evaluate(() => { window.conflict = true })
  await ok.click()
  await page.getByText(/部分任职人员/).waitFor()
  assert.deepEqual(await page.evaluate(() => window.saved), [])
  assert.match(await chips.first().innerText(), /Parent/)
  await page.evaluate(() => { window.conflict = false })
  await ok.click()
  await page.waitForFunction(() => window.saved.length === 1)
  const move = await page.evaluate(() => window.writes.at(-1))
  assert.equal(move.url, '/position/b/_move')
  assert.equal(move.data.orgId, 'a')
  assert.equal(move.data.id, 'p')
  assert.deepEqual(move.data.roles, [{ id: 'r1' }, { id: 'old' }])
  assert.deepEqual(errors, [])
})
