import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { chromium, expect } from '@playwright/test'
import { build } from 'esbuild'
import { compileScript, compileStyle, parse } from 'vue/compiler-sfc'

const root = fileURLToPath(new URL('..', import.meta.url))
const fixtures = {
  ...Object.fromEntries([
    '@jetlinks-web-core/components/PageBack/index.vue',
    '@jetlinks-web-core/components/DetailMetaItem', '@jetlinks-web-core/components/StatusTag/index.vue',
    '@jetlinks-web-core/components/DocumentHelp', '../components/SubscriptionPanel.vue',
    './GrantPanel.vue', './AccessGuide.vue', './AccessDebug.vue', './CallLogs.vue',
  ].map(path => [path, 'export default () => null'])),
  '@jetlinks-web-core/components/DetailHeader/index.vue': 'export default {render(){return this.$slots.actions?.()}}',
  'vue-router': "export const useRoute = () => ({params:{id:'alpha'}, query:{}})",
  '@jetlinks-web-core/store/menu': 'export const useMenuStore = () => ({})',
  '@jetlinks-web-core/store/auth': `
    import { ref } from 'vue'
    window.writable = ref(true)
    export const useAuthStore = () => ({
      hasPermission: key => window.writable.value && key === 'application-center/ThirdPartyApplication:save'
    })`,
  '@jetlinks-web/utils': 'export const onlyMessage = () => {}',
  '@jetlinks-web/core': `
    const point = { code: 'application-center/ThirdPartyApplication', key: 'home' }
    const app = {id:'alpha', name:'Alpha', provider:'api-application', state:{value:'enabled'},
      configurations:{userAuthorization:{enabled:true},thirdPartyLinks:[{...point,code:'other',url:'https://other.example/'}]}}
    const other = (name, url) => ({...app, id:name, name, configurations:{thirdPartyLinks:[{...point,url}]}})
    window.updates = []
    export const request = {
      get: async path => {
        if (path === '/application/credentials/providers') {
          return {result: Array.from({length:window.providerCount ?? 1}, (_,i) => ({type:'oauth'+i, tokenEndpoint:'/oauth2/token'}))}
        }
        if (path === '/application/alpha/credentials') return {result: [{type:'oauth0',state:'active'}]}
        if (path !== '/application/alpha') throw Error(path)
        return { result: structuredClone(app) }
      },
      put: async (path, payload) => {
        if (path !== '/application/alpha') throw Error(path)
        if (window.rejectWrite) throw Error('Update failed')
        window.updates.push(payload)
        Object.assign(app, payload)
      },
      post: async (path, query) => {
        if (path !== '/application/_query' || query.paging !== false) throw Error(path)
        return {result:{data:[app, ...(window.onlyCurrent ? [] : [
          other('Beta','https://beta.example/portal'), other('Gamma','http://gamma.example/start'),
        ]),
          {...other('Disabled','https://disabled.example/'), state:'disabled'},
          {...other('SSO','https://sso.example/'), provider:'sso'},
          other('Invalid','javascript:void(0)')]}}
      }
    }
    window.externalUpdate = () => { app.configurations.extra = 'updated' }`,
}

async function bundle() {
  const styles = []
  const result = await build({
    bundle: true, write: false, alias: { '@authentication-manager-ui': root, '@jetlinks-web-core': fileURLToPath(new URL('../../../jetlinks-web-core/src', import.meta.url)) },
    define: { 'process.env.NODE_ENV': '"production"', __VUE_OPTIONS_API__: 'true', __VUE_PROD_DEVTOOLS__: 'false', __VUE_PROD_HYDRATION_MISMATCH_DETAILS__: 'false' },
    stdin: { resolveDir: root, contents: `
      import { createApp, h, ref } from 'vue'
      import { createI18n } from 'vue-i18n'
      import Antd from 'ant-design-vue'
      import SectionCard from '../../jetlinks-web-core/src/components/SectionCard/index.vue'
      import ContentPanel from '../../jetlinks-web-core/src/components/ContentPanel/index.vue'
      import Detail from './views/application-center/ThirdPartyApplication/Direct/Detail.vue'
      import zh from './locales/lang/zh.json'
      import common from '../../jetlinks-web-core/src/locales/lang/zh.json'
      const revision = ref(0)
      window.reloadApp = () => revision.value++
      const app = createApp({render: () => h(Detail,{key:revision.value})})
      for (const name of ['PageChrome','JPageContainer','PageActions']) {
        app.component(name, {render(){return this.$slots.default()}})
      }
      app.use(Antd).use(createI18n({legacy:false,locale:'zh',messages:{zh:{...common,...zh}}}))
      app.component('SectionCard', SectionCard)
      app.component('ContentPanel', ContentPanel)
      app.component('CloudEmpty', {props:['description'], render(){return h('span',this.description)}})
      app.component('AIcon', () => null)
      app.mount('#app')
    ` },
    plugins: [{ name:'links', setup(plugin) {
      plugin.onResolve({filter:/.*/}, ({path}) => Object.hasOwn(fixtures,path) ? {path, namespace:'mock'} : undefined)
      plugin.onLoad({filter:/.*/, namespace:'mock'}, ({path}) => ({contents:fixtures[path],resolveDir:root}))
      plugin.onLoad({filter:/\.vue$/}, async ({path}) => {
        const {descriptor} = parse(await readFile(path,'utf8'),{filename:path})
        const id = 'data-v-links' + styles.length
        for (const style of descriptor.styles) {
          if (style.src || style.lang) continue
          styles.push(compileStyle({source:style.content,scoped:style.scoped,id,filename:path}).code)
        }
        const script = compileScript(descriptor,{id,inlineTemplate:true,genDefaultAs:'component'})
        return {loader:'ts',contents:script.content + '\ncomponent.__scopeId="' + id + '"; export default component'}
      })
    }}],
  })
  return {script:result.outputFiles[0].text, css:styles.join('\n')}
}

test('application links preserve configuration, filter targets and open only the selected point', async t => {
  const {script,css} = await bundle()
  const browser = await chromium.launch({channel:process.env.CHROME_CHANNEL || undefined})
  t.after(() => browser.close())
  const context = await browser.newContext()
  await context.route('**/*', route => route.fulfill({contentType:'text/html',body:'<div id="app"></div>'}))
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  page.setDefaultTimeout(5000)
  await page.goto('https://cloud.example/')
  await page.addStyleTag({content:css})
  await page.addScriptTag({content:script})
  assert.deepEqual(errors, [])
  await expect(page.getByRole('tab',{name:'第三方平台'})).toHaveCount(0)
  await expect(page.getByRole('textbox',{name:'帮助中心'})).toHaveCount(0)
  const home = page.getByRole('textbox',{name:'跳转地址'})
  const address = page.getByRole('button',{name:'跳转地址',exact:true})
  const launch = page.getByRole('button',{name:'前往第三方平台'})
  const dialog = page.getByRole('dialog')
  const homeUrl = 'https://alpha.example/home?lang=zh#start'
  await expect(address).toBeVisible()
  await expect(home).toHaveCount(0)
  const credentialTable = page.locator('table').filter({hasText:'Token 地址'})
  await expect(credentialTable).toHaveCount(1)
  await expect(credentialTable.locator('tr').nth(2)).toContainText('Token 地址')
  const row = credentialTable.locator('tr').nth(3)
  await expect(row.getByRole('button',{name:'跳转地址'})).toBeVisible()
  await expect(row.locator('button[type=submit]')).toHaveCount(0)
  await expect(page.getByRole('tab',{name:'接入凭据'})).toHaveAttribute('aria-selected','true')
  await address.click()
  await home.fill('https://discard.example')
  await home.press('Escape')
  await expect(home).toHaveCount(0)
  await address.click()
  await expect(home).toHaveValue('')
  for (const invalid of ['javascript:void(0)', '//example.org', 'https://user:pass@example.org/', 'https://']) {
    await home.fill(invalid)
    await home.press('Enter')
    await expect(row.getByRole('alert')).toContainText('请输入有效的')
    await expect(home).toBeEditable()
  }
  await home.fill(homeUrl)
  await page.evaluate(() => { window.externalUpdate(); window.rejectWrite = true })
  await home.press('Enter')
  await expect(row.getByRole('alert')).toContainText('保存失败')
  await expect(home).toHaveValue(homeUrl)
  await page.evaluate(() => { window.rejectWrite = false })
  await home.press('Enter')
  await expect(row.getByRole('img',{name:'已保存'})).toBeVisible()
  await expect(address).toHaveText(homeUrl)
  const offsets = await credentialTable.evaluate(table => [2,3].map(index => {
    const cell = table.rows[index].cells[1]
    const range = document.createRange()
    range.selectNodeContents(cell.querySelector('button') || cell)
    return range.getBoundingClientRect().left
  }))
  assert.ok(Math.abs(offsets[0] - offsets[1]) < 1, 'URL and token endpoint must align: ' + offsets)
  const code = 'application-center/ThirdPartyApplication'
  assert.deepEqual(await page.evaluate(() => window.updates), [{configurations:{
    userAuthorization:{enabled:true},extra:'updated', thirdPartyLinks:[
      {code:'other',key:'home',url:'https://other.example/'},
      {code,key:'home',url:homeUrl},
    ],
  }}])
  await page.evaluate(() => { window.providerCount = 2; window.reloadApp() })
  await expect(credentialTable).toHaveCount(2)
  await expect(address).toHaveCount(1)
  await expect(address).toHaveText(homeUrl)
  await page.getByRole('tab',{name:'接口授权'}).click()
  await expect(home).toHaveCount(0)
  for (const url of [homeUrl,'https://beta.example/portal','http://gamma.example/start']) {
    await launch.click()
    await expect(dialog.getByRole('link')).toHaveCount(3)
    const opening = context.waitForEvent('page',{timeout:5000})
    await dialog.locator('a[href="' + url + '"]').click()
    const target = await opening
    await target.waitForLoadState()
    assert.equal(target.url(), url)
    assert.equal(await target.evaluate(() => window.opener === null && !document.referrer), true)
    await target.close()
    await expect(dialog).toHaveCount(0)
  }
  await page.getByRole('tab',{name:'接入凭据'}).click()
  await address.click()
  await home.fill('')
  await home.blur()
  await expect(address).toHaveText('请输入 HTTP 或 HTTPS 地址')
  assert.equal(await page.evaluate(() => window.updates.length), 2)
  await page.evaluate(() => { window.providerCount = 0; window.reloadApp() })
  await expect(credentialTable).toHaveCount(0)
  await expect(address).toHaveText('请输入 HTTP 或 HTTPS 地址')
  await page.evaluate(() => { window.writable.value = false; window.onlyCurrent = true })
  await expect(address).toHaveCount(0)
  await expect(home).toHaveCount(0)
  await launch.click()
  await expect(dialog).toContainText('暂无可跳转的应用')
  assert.deepEqual(errors, [])
})
