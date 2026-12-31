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
    const point = { code: 'application/ability/model', key: 'toolbar' }
    const app = {id:'alpha', name:'Alpha', provider:'api-application', state:{value:'enabled'},
      configurations:{
        userAuthorization:{enabled:true,redirectUri:'https://alpha.example/oauth'},
        thirdPartyLinks:[{code:'application-center/ThirdPartyApplication', key:'home', url:'https://legacy.example/'}],
      }}
    const other = (name, url) => ({id:name, name, configurations:{thirdPartyLinks:[{...point,url}]}})
    window.updates = []
    window.queries = []
    export const request = {
      get: async (path, params) => {
        if (path === '/application/sso/third-party-links') {
          window.queries.push(params)
          if (window.outage) throw Error('Unavailable')
          if (window.businessFailure) return {status:200, success:false, result:[]}
          const link = app.configurations.thirdPartyLinks.find(item => item.code === params.code && item.key === params.key)
          const result = link ? [{id:app.id,name:app.name,configurations:{thirdPartyLinks:[link]}}] : []
          if (window.multiple) result.push({id:'missing',configurations:{}},other('Beta','https://beta.example/portal'),other('Invalid','javascript:void(0)'))
          return {result}
        }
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
      import ThirdPartyLinkButton from './views/application-center/ThirdPartyApplication/Direct/ThirdPartyLinkButton.vue'
      import { moduleRegistry } from '@jetlinks-web-core/utils/module-registry'
      const model = { code:'application/ability/model', key:'toolbar', name:() => '应用市场 / 算法模型' }
      moduleRegistry.register('market', { thirdPartyLinkPoints: { model } })
      moduleRegistry.register('other', { thirdPartyLinkPoints: {
        other: { code:'another', key:'toolbar', name:() => '其他页面' },
        duplicate: model,
      }})
      const revision = ref(0)
      window.reloadApp = () => revision.value++
      const app = createApp({render: () => [
        h(Detail,{key:'detail-' + revision.value}),
        h('div',{id:'market'},[h(ThirdPartyLinkButton,{key:revision.value, point:model})]),
      ]})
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
  const settings = page.getByRole('button',{name:'跳转配置'})
  const dialog = page.getByRole('dialog')
  const urls = dialog.getByRole('textbox',{name:'跳转地址'})
  const add = dialog.getByRole('button',{name:'新增跳转点'})
  const publish = dialog.getByRole('button',{name:/发\s*布/})
  const remove = dialog.getByRole('button',{name:'移除跳转点'})
  const market = page.locator('#market')
  const point = { code:'application/ability/model', key:'toolbar' }
  const homeUrl = 'https://alpha.example/home?lang=zh#start'
  const choose = async (index, name) => {
    await dialog.locator('.ant-select-selector').nth(index).click()
    const option = page.locator('.ant-select-dropdown:visible .ant-select-item-option-content').filter({hasText:name})
    await expect(option).toHaveCount(1)
    await option.click()
    await expect(page.locator('.ant-select-dropdown:visible')).toHaveCount(0)
  }
  const open = async (link, url) => {
    const opening = context.waitForEvent('page',{timeout:5000})
    await link.click()
    const target = await opening
    await target.waitForLoadState()
    assert.equal(target.url(), url)
    assert.equal(await target.evaluate(() => window.opener === null && !document.referrer), true)
    await target.close()
  }

  await expect(settings).toBeVisible()
  await expect(page.locator('table').filter({hasText:'Token 地址'})).not.toContainText('跳转地址')
  await expect(page.getByRole('button',{name:'回调地址'})).toBeVisible()
  assert.deepEqual(await page.evaluate(() => window.queries), [point])
  await expect(market).toBeEmpty()

  await settings.click()
  await expect(dialog).toContainText('未注册')
  await expect(urls).toHaveValue('https://legacy.example/')
  await expect(urls).toBeDisabled()
  await choose(0, '应用市场 / 算法模型')
  await expect(urls).toHaveValue('https://legacy.example/')
  await urls.fill('https://discard.example/')
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  assert.equal(await page.evaluate(() => window.updates.length), 0)

  await page.getByRole('tab',{name:'接口授权'}).click()
  await settings.click()
  await expect(urls).toHaveValue('https://legacy.example/')
  await choose(0, '应用市场 / 算法模型')
  for (const invalid of ['javascript:void(0)', '//example.org', 'https://user:pass@example.org/', 'https://']) {
    await urls.fill(invalid)
    await expect(dialog).toContainText('请输入有效的')
    await expect(publish).toBeDisabled()
  }
  await urls.fill(homeUrl)
  await add.click()
  await expect(publish).toBeDisabled()
  await choose(1, '其他页面')
  await urls.nth(1).fill('http://other.example/')
  await add.click()
  await expect(urls).toHaveCount(3)
  await expect(publish).toBeDisabled()
  await dialog.locator('.ant-select-selector').last().click()
  const used = page.locator('.ant-select-dropdown:visible .ant-select-item-option-disabled .ant-select-item-option-content')
  await expect(used).toHaveText(['应用市场 / 算法模型', '其他页面'])
  await remove.last().click()
  await expect(publish).toBeEnabled()
  await page.evaluate(() => { window.externalUpdate(); window.rejectWrite = true })
  await publish.click()
  await expect(dialog).toContainText('Update failed')
  await expect(urls.first()).toHaveValue(homeUrl)
  await page.evaluate(() => { window.rejectWrite = false })
  await publish.click()
  await expect(dialog).toHaveCount(0)
  assert.deepEqual(await page.evaluate(() => window.updates), [{configurations:{
    userAuthorization:{enabled:true,redirectUri:'https://alpha.example/oauth'},extra:'updated',thirdPartyLinks:[
      {...point,url:homeUrl}, {code:'another',key:'toolbar',url:'http://other.example/'},
    ],
  }}])

  await page.evaluate(() => { window.providerCount = 2; window.reloadApp() })
  await expect(page.locator('table').filter({hasText:'Token 地址'})).toHaveCount(2)
  await open(market.getByRole('link',{name:'前往Alpha',exact:true}), homeUrl)
  await page.evaluate(() => { window.multiple = true; window.outage = true; window.reloadApp() })
  await expect(market.getByRole('button',{name:/重试/})).toBeVisible()
  await page.evaluate(() => { window.outage = false; window.businessFailure = true })
  await market.getByRole('button',{name:/重试/}).click()
  await expect.poll(() => page.evaluate(() => window.queries.length)).toBe(4)
  await expect(market.getByRole('button',{name:/重试/})).toBeVisible()
  await page.evaluate(() => { window.businessFailure = false })
  await market.getByRole('button',{name:/重试/}).click()
  await market.getByRole('button',{name:'前往第三方平台'}).click()
  const menu = page.getByRole('menu')
  await expect(menu.getByRole('link')).toHaveCount(2)
  await open(menu.getByRole('link',{name:'Beta'}), 'https://beta.example/portal')

  await page.evaluate(() => { window.writable.value = false })
  await settings.click()
  await expect(urls.first()).toBeDisabled()
  await expect(publish).toHaveCount(0)
  await expect(remove).toHaveCount(0)
  await dialog.press('Escape')
  await expect(dialog).toHaveCount(0)
  await page.evaluate(() => { window.writable.value = true })
  await settings.click()
  await remove.first().click()
  await remove.first().click()
  await expect(dialog).toContainText('暂未配置跳转点')
  await publish.click()
  await expect(dialog).toHaveCount(0)
  assert.deepEqual(await page.evaluate(() => window.updates[1].configurations.thirdPartyLinks), [])
  await page.evaluate(() => { window.multiple = false; window.providerCount = 0; window.reloadApp() })
  await expect.poll(() => page.evaluate(() => window.queries.length)).toBe(6)
  await expect(market).toBeEmpty()
  await expect(settings).toBeVisible()
  assert.deepEqual(errors, [])
})
