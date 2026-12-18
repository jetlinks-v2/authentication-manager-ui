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
    export const request = {
      async get(url) {
        window.calls.push(url)
        return new Blob(['sheet'], { type: 'application/octet-stream' })
      },
      async post(url, form) {
        if (url.startsWith('/person/export.')) {
          window.exports.push([url, form])
          return new Blob(['people'], {type: 'application/octet-stream'})
        }
        throw new Error('Unexpected JSON import')
      }
    }`,
  '@jetlinks-web-core/utils/ndjson': `
    import { Observable } from 'rxjs'
    export function createRuntimeNdJson() {
      let intercept
      return {
        interceptors: {request: {use: handler => { intercept = handler }}},
        post(url, form) {
        const file = form.get('file')
        window.calls.push([url, file.name])
        const config = intercept({headers: {'Content-Type':'application/json','Accept':'application/x-ndjson'}})
        if (config.headers.has('Content-Type') || config.headers.get('Accept') !== 'application/x-ndjson') {
          throw new Error('Incorrect multipart headers')
        }
        const preview = url.endsWith('preview=true')
        const invalid = file.name === 'bad.csv'
        const result = file.name === 'samples.csv' ? [2,3].map(line => ({line, success:true, action:'sample'})) : invalid
          ? [{line: 2, name: '=unsafe', success: false, field: 'positions', error: 'ambiguous'}]
          : [{line: 2, name: 'New', success: true, action: 'create'}]
        const total = result.length
        return new Observable(observer => {
          const frame = (stage, processed, row) => ({stage, processed, total, result: row})
          observer.next({status:200, result:frame('validating', 0)})
          const finish = () => {
            result.forEach((row, i) => observer.next(frame('validating', i + 1, preview ? row : undefined)))
            if (!preview) {
              observer.next(frame('writing', 0))
              result.forEach((row, i) => observer.next(frame('writing', i + 1)))
              result.forEach((row, i) => observer.next(frame('result', i + 1, row)))
            }
            if (preview || file.name !== 'stream-cut.csv') observer.next(frame('complete', total))
            observer.complete()
          }
          if (file.name === 'slow.csv' && preview) window.resumeImport = finish
          else finish()
        })
        }
      }
    }`,
  '@authentication-manager-ui/api/system/department': `
    export const delDepartment_api = async () => {}
    export const getTreeData_api = async () => {
      window.treeLoads++
      return { success: true, result: [{ id: 'a', name: 'Parent', level: 1 }] }
    }`,
  '@authentication-manager-ui/api/system/person': `
    export const queryPersons = async () => ({result:{total:1}})
    export const queryOrgPersonCounts = async () => { window.countLoads++; return {success:true, result:{a:1}} }`,
  '@jetlinks-web/utils': 'export const onlyMessage = () => {}',
  '@jetlinks-web/hooks': 'import {ref} from "vue"; export const usePermission = () => ({hasPerm:ref(true)})',
  '@jetlinks-web-core/hooks': 'export const useTabSaveSuccessBack = () => ({})',
  'vue-router': 'export const useRoute = () => ({query:{}})',
  '../util': 'export const ArrayToTree = v => v',
  './Save.vue': 'export default () => null',
  './OrganizationRowActions.vue': 'export default () => null',
  '@jetlinks-web-core/components/IconValue/ObjectTypeIcon.vue': 'export default () => null',
}

test('directory imports use multipart preview, error downloads, confirmation and refresh', async t => {
  const styles = []
  const { outputFiles } = await build({
    bundle: true, write: false, alias: { '@authentication-manager-ui': root },
    define: { 'process.env.NODE_ENV': '"production"', __VUE_OPTIONS_API__: 'true', __VUE_PROD_DEVTOOLS__: 'false' },
    stdin: { resolveDir: root, contents: `
      import { createApp, h } from 'vue'
      import { createI18n } from 'vue-i18n'
      import Antd from 'ant-design-vue'
      import Tree from './views/system/Department/components/LeftTree.vue'
      import Dialog from './views/system/Department/components/DirectoryImportDialog.vue'
      import ExportButton from './views/system/Department/person/PersonExportButton.vue'
      import zh from './locales/lang/zh.json'
      let app
      window.calls = []
      window.exports = []
      window.countLoads = window.treeLoads = window.saved = 0
      window.mount = (mode) => {
        app?.unmount()
        app = createApp({render: () => mode.startsWith('export') ? h(ExportButton, {
          scope: {orgId:'a', organizationIds:['a','b'], departed:false},
          query: {terms:[{column:'types', termType:'all', type:'and', value:['owner','staff']}]},
          selectedIds: mode === 'export-selected' ? ['p1','p22'] : [],
        }) : mode === 'tree' ? h(Tree) : h(Dialog, {
          kind:'person', onSaved: () => window.saved++
        })})
        app.use(Antd).use(createI18n({legacy:false, locale:'zh', messages:{zh}}))
        app.component('AIcon', {render: () => h('span','+')})
        app.component('j-ellipsis', {render() {return h('span',this.$slots.default())}})
        app.component('j-permission-button', {render() {return h('button',this.$slots.default?.())}})
        app.mount('#app')
      }
    ` },
    plugins: [{ name: 'directory-import', setup(plugin) {
      plugin.onResolve({ filter: /.*/ }, args => {
        if (args.importer.endsWith('PersonExportButton.vue') && args.path.endsWith('/api/system/person')) return
        if (Object.hasOwn(fixtures, args.path) && (args.importer.endsWith('.vue') || args.path.startsWith('@'))) {
          return { path: args.path, namespace: 'fixture' }
        }
      })
      plugin.onLoad({ filter: /.*/, namespace: 'fixture' }, args => ({ contents: fixtures[args.path], resolveDir: root }))
      plugin.onLoad({ filter: /\.vue$/ }, async ({ path }) => {
        const { descriptor } = parse(await readFile(path, 'utf8'), { filename: path })
        const id = 'data-v-sheet' + styles.length
        for (const style of descriptor.styles) {
          if (style.lang === 'less') continue
          styles.push(compileStyle({ source: style.content, scoped: true, id, filename: path }).code)
        }
        const script = compileScript(descriptor, { id, inlineTemplate: true, genDefaultAs: 'component' })
        return { loader: 'ts', contents: (path.endsWith('LeftTree.vue')
          ? 'import {ref, computed, watch, onMounted, onUnmounted, nextTick} from "vue";' : '') + script.content + '\ncomponent.__scopeId="' + id + '"; export default component' }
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
  const download = async (button, expected) => {
    const wait = page.waitForEvent('download')
    await button.click()
    const file = await wait
    assert.equal(file.suggestedFilename(), expected)
    return readFile(await file.path(), 'utf8')
  }
  await mount('tree')
  await page.waitForFunction(() => window.countLoads === 1)
  await page.getByRole('button', {name: '导出组织'}).click()
  await download(page.getByText('CSV', {exact: true}), 'organizations.csv')
  await page.getByRole('button', {name: '导入组织'}).click()
  const dialog = page.locator('.ant-modal')
  await download(dialog.getByText('XLSX', {exact: true}), 'organizations-template.xlsx')
  const ok = dialog.locator('.ant-modal-footer .ant-btn-primary')
  const select = async name => {
    await dialog.locator('input[type=file]').setInputFiles({name, mimeType:'text/csv', buffer:Buffer.from('test')})
    await ok.click()
    await dialog.locator('.ant-table-row').first().waitFor()
    await dialog.locator('.import-progress').waitFor({state:'hidden'})
  }
  await select('org.csv')
  assert.equal(await page.evaluate(() => window.treeLoads), 1)
  await ok.click()
  await page.waitForFunction(() => window.treeLoads === 2 && window.countLoads === 2)
  await mount('person')
  await download(dialog.getByText('CSV', {exact:true}), 'people-template.csv')
  await select('samples.csv')
  assert.equal(await dialog.getByText('示例行不导入', {exact:true}).count(), 2)
  assert.equal(await ok.isDisabled(), true)
  await select('bad.csv')
  assert.equal(await ok.isDisabled(), true)
  const csv = await download(dialog.getByText('下载错误明细'), 'person-errors.csv')
  assert.match(csv, /'=unsafe/)
  assert.match(csv, /岗位/)
  assert.match(csv, /多个同名项/)
  await dialog.locator('input[type=file]').setInputFiles({name:'slow.csv', mimeType:'text/csv', buffer:Buffer.from('test')})
  await ok.click()
  await dialog.getByText('正在校验 0/1 行').waitFor()
  assert.equal(await ok.isDisabled(), true)
  await page.evaluate(() => window.resumeImport())
  await dialog.locator('.ant-table-row').first().waitFor()
  await dialog.locator('.import-progress').waitFor({state:'hidden'})
  await select('stream-cut.csv')
  await ok.click()
  await dialog.getByText('未收到导入结果，请先刷新列表核对数据，避免重复导入').waitFor()
  assert.equal(await page.evaluate(() => window.saved), 0)
  assert.equal(await ok.isDisabled(), true)
  await select('good.csv')
  assert.equal(await page.evaluate(() => window.saved), 0)
  await ok.click()
  await page.waitForFunction(() => window.saved === 1)
  assert.equal(await ok.count(), 0)
  assert.deepEqual(await page.evaluate(() => window.calls), [
    '/organization/export.csv', '/organization/import/template.xlsx',
    ['/organization/import?preview=true', 'org.csv'], ['/organization/import?preview=false', 'org.csv'],
    '/person/import/template.csv', ['/person/import?preview=true', 'samples.csv'], ['/person/import?preview=true', 'bad.csv'],
    ['/person/import?preview=true', 'slow.csv'], ['/person/import?preview=true', 'stream-cut.csv'],
    ['/person/import?preview=false', 'stream-cut.csv'],
    ['/person/import?preview=true', 'good.csv'], ['/person/import?preview=false', 'good.csv'],
  ])
  await mount('export')
  await page.getByRole('button', {name:/导出人员/}).click()
  await download(page.getByText('XLSX', {exact:true}), 'people.xlsx')
  await mount('export-selected')
  await page.getByRole('button', {name:/导出人员.*\(2\)/}).click()
  await download(page.getByText('CSV', {exact:true}), 'people.csv')
  const terms = [
    {terms:[{column:'id$person-type$all', type:'and', value:['owner','staff']}]},
    {column:'id$person-organization', value:['a','b'], type:'and'},
    {column:'departed', value:false, type:'and'},
  ]
  assert.deepEqual(await page.evaluate(() => window.exports), [
    ['/person/export.xlsx', {terms}],
    ['/person/export.csv', {terms:[...terms, {column:'id', termType:'in', type:'and', value:['p1','p22']}]}],
  ])
  assert.deepEqual(errors, [])
})
