import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import test from 'node:test'
import { chromium, expect } from '@playwright/test'
import { build } from 'esbuild'
import { compileScript, compileStyleAsync, parse } from 'vue/compiler-sfc'

const root = fileURLToPath(new URL('..', import.meta.url))
const core = resolve(root, '../../jetlinks-web-core/src')
const fixtures = {
  '@authentication-manager-ui/api/system/thirdPartyDirectory': `export * from './api/system/thirdPartyDirectory.mock'
    export { preProvisionExternalUsers } from './api/system/thirdPartyDirectory'`,
  '@jetlinks-web-core/components': `export {default as SelectOption} from '@jetlinks-web-core/components/SelectOption/index.vue'`,
  '@jetlinks-web-core/utils/components-registry': `export const componentsRegistry = {getRegistry: () => []}`,
  '@jetlinks-web/utils': `export const downloadFileByUrl = () => {}, onlyMessage = () => {}`,
  './components/EditUserDialog.vue': `export default () => null`,
  './useApplicationRoleSelection': `export const useApplicationRoleSelection = () => ({loadRoleOptions: async () => {}})`,
  '@authentication-manager-ui/views/system/conditionFilterUtils': `export const transformConditionTerms = value => value`,
  '@jetlinks-web/core': `export const request = {
    get: url => window.mockRequest('GET', url),
    async post(url, body) {
      if (!url.endsWith('/_pre-provision')) return window.mockRequest('POST', url, body)
      await window.mockRequest('POST', url, body)
      return { success: true, result: await window.provision(decodeURIComponent(url.split('/')[3]), body.items, body) }
    },
    put: (url, body) => window.mockRequest('PUT', url, body),
  }; export const ndJson = {}`,
  '@jetlinks-web-core/store/auth': `export const useAuthStore = () => ({hasPermission: key =>
    !window.denied && ['system/User:add', 'system/ThirdPartyLogin:save'].includes(key)})`,
  '@jetlinks-web/hooks': `import {ref} from 'vue'; export const usePermission = () => ({hasPerm:ref(true)})`,
  '@jetlinks-web-core/store/menu': `export const useMenuStore = () => ({
    jumpPage: (name, options) => window.router.push({name, ...options}),
  })`,
  '@jetlinks-web-core/api/comm': `export const getFileReadUrl = value => value, fileUpload = async () => { throw Error('offline') }`,
  '@jetlinks-web-core/utils/project-runtime': `export const createCurrentRuntimeHref = path => path`,
  '@jetlinks-web-core/components/ConditionFilter': `export default () => null`,
  '@jetlinks-web-core/locales': `import { createI18n } from 'vue-i18n'; import zh from './locales/lang/zh.json';
    import ja from './locales/lang/ja.json';
    import common from '../../jetlinks-web-core/src/locales/lang/zh.json';
    import commonJa from '../../jetlinks-web-core/src/locales/lang/ja.json';
    export default createI18n({legacy:false,locale:'zh',messages:{zh:{...common,...zh}, ja:{...commonJa,...ja}}})`,
  '@jetlinks-web-core/utils': `export const getRequestTenantDomain = () => 'tenant', getProjectIdFromPathname = () => 'project'`,
  '../../utils/comm': `export const filterSelectNode = () => true`,
  '../../hooks/useTabSaveSuccess': `export const useTabSaveSuccess = () => ({onOpen(){}})`,
  '../../api/system/user': `export const getDepartmentList_api = async () => ({success:true,result:[{id:'org',name:'平台组织'}]}),
    getRoleList = async () => ({success:true,result:[{groupId:'g',groupName:'管理',roles:[{id:'role',name:'平台角色'}]}]})`,
  '../../api/system/positions': `export const queryPageNoPage = async () => ({success:true,result:[]})`,
  '../ConditionFilter': `export const cloneTerms = structuredClone, isSameTerms = () => false, normalizeInputTerms = value => value`,
}

const syncPage = `
  import {preProvisionExternalUsers} from './api/system/thirdPartyDirectory.mock'
  window.provision = preProvisionExternalUsers
  window.setLocale = locale => { i18n.global.locale.value = locale }
  import {createMemoryHistory, createRouter, RouterView} from 'vue-router'
  import User from './views/system/User/index.vue'
  import Sync from './views/system/User/Sync/index.vue'
  import FullPage from '@jetlinks-web-core/layout/FullPage.vue'
  import JPermissionButton from '@jetlinks-web-core/components/PermissionButton'
  const router = createRouter({history: createMemoryHistory(), routes: [
    {path: '/', name: 'system/User', component: User},
    {path: '/Sync', name: 'system/User/Sync', component: Sync},
    {path: '/Save', name: 'system/ThirdPartyLogin/Save', component: () => h('div', 'Save')},
  ]})
  window.router = router
  const app = createApp(RouterView).use(router)
  app.component('JPageContainer', (_, {slots}) => h('main', slots.default()))
  app.component('FullPage', FullPage)
  app.component('JPermissionButton', JPermissionButton)
  app.component('RegistryComponent', (_, {slots}) => h('div', slots.default()))
  app.component('JProTable', (_, {slots}) => h('div', slots.headerRightRender()))
  app.component('ConditionFilter', () => null)
  app.component('BatchImport', () => null)
`

const login = `
  import {KeepAlive} from 'vue'
  import {createMemoryHistory, createRouter, RouterView} from 'vue-router'
  import List from './views/system/ThirdPartyLogin/index.vue'
  import Save from './views/system/ThirdPartyLogin/Save/index.vue'
  import FullPage from '@jetlinks-web-core/layout/FullPage.vue'
  import BasisSection from '@jetlinks-web-core/components/BasisSection/index.vue'
  import JPermissionButton from '@jetlinks-web-core/components/PermissionButton'
  const router = createRouter({history: createMemoryHistory(), routes: [
    {path: '/', name: 'system/ThirdPartyLogin', component: List},
    {path: '/Save', name: 'system/ThirdPartyLogin/Save', component: Save},
  ]})
  window.router = router
  const app = createApp({render: () => h(RouterView, null, {
    default: ({Component}) => h(KeepAlive, null, () => Component),
  })}).use(router)
  app.component('JPageContainer', (_, {slots}) => h('main', slots.default()))
  app.component('FullPage', FullPage)
  app.component('BasisSection', BasisSection)
  app.component('JPermissionButton', JPermissionButton)
`

async function bundle(entry) {
  const styles = await Promise.all(['tokens-core', 'tokens-layout'].map(file => readFile(`${core}/styles/${file}.css`, 'utf8')))
  let sequence = 0
  const result = await build({
    write: false, bundle: true, alias: { '@authentication-manager-ui': root, '@jetlinks-web-core': core },
    loader: { '.png': 'dataurl', '.svg': 'dataurl' },
    define: { 'process.env.NODE_ENV': '"production"', __VUE_OPTIONS_API__: 'true', __VUE_PROD_DEVTOOLS__: 'false', __VUE_PROD_HYDRATION_MISMATCH_DETAILS__: 'false' },
    stdin: { resolveDir: root, contents: `
      import { createApp, h, ref } from 'vue'
      import Antd from 'ant-design-vue'
      import { AppstoreOutlined, ArrowLeftOutlined, CloseOutlined, DeleteOutlined,
        DownOutlined, EditOutlined, LinkOutlined, PlusOutlined } from '@ant-design/icons-vue'
      import i18n from '@jetlinks-web-core/locales'
      import {FormItemOrg, FormItemRole} from '@jetlinks-web-core/components/FormItem'
      import JlDrawerShell from '@jetlinks-web-core/components/JlDrawerShell/index.vue'
      import StickyActionBar from '@jetlinks-web-core/components/StickyActionBar/index.vue'
      import CloudEmpty from '@jetlinks-web-core/components/CloudEmpty/index.vue'
      import CorePagination from '@jetlinks-web-core/components/CorePagination/index.vue'
      import EqualHeightColumns from '@jetlinks-web-core/components/EqualHeightColumns/index.vue'
      import QuickFilterSidebar from '@jetlinks-web-core/components/QuickFilterSidebar/index.vue'
      import JBadgeStatus from '@jetlinks-web-core/components/base/BadgeStatus/Badge.vue'
      import JEllipsis from '@jetlinks-web-core/components/base/Ellipsis/Ellipsis.vue'
      ${entry}
      app.use(Antd).use(i18n)
      for (const [name, component] of Object.entries({JlDrawerShell, StickyActionBar, CloudEmpty, CorePagination,
        EqualHeightColumns, QuickFilterSidebar, JBadgeStatus, JEllipsis, FormItemOrg, FormItemRole})) app.component(name, component)
      const icons = { AppstoreOutlined, ArrowLeftOutlined, CloseOutlined, DeleteOutlined,
        DownOutlined, EditOutlined, LinkOutlined, PlusOutlined }
      app.component('AIcon', ({ type }) => h(icons[type]))
      app.mount('#app')
    ` },
    plugins: [{ name: 'pre-provision', setup(plugin) {
      plugin.onResolve({ filter: /.*/ }, ({ path }) => Object.hasOwn(fixtures, path) ? { path, namespace: 'fixture' } : undefined)
      plugin.onLoad({ filter: /.*/, namespace: 'fixture' }, ({ path }) => ({ contents: fixtures[path], resolveDir: root }))
      plugin.onLoad({ filter: /\.vue$/ }, async ({ path }) => {
        const { descriptor } = parse(await readFile(path, 'utf8'), { filename: path })
        const id = `data-v-provision-${sequence++}`
        for (const style of descriptor.styles) {
          const source = style.src ? await readFile(resolve(dirname(path), style.src), 'utf8') : style.content
          const compiled = await compileStyleAsync({ source, scoped: style.scoped, preprocessLang: style.lang, id, filename: path })
          assert.deepEqual(compiled.errors, [])
          styles.push(compiled.code)
        }
        const script = compileScript(descriptor, { id, inlineTemplate: true, genDefaultAs: 'component' })
        const imports = [ `${core}/layout/FullPage.vue`, `${root}views/system/User/index.vue` ].includes(path)
          ? `import {ref, reactive, computed, onMounted, onBeforeUnmount} from 'vue'` : ''
        return { loader: 'ts', contents: `${imports}\n${script.content}\ncomponent.__scopeId='${id}'; export default component` }
      })
    } }],
  })
  return { script: result.outputFiles[0].text, css: styles.join('\n') }
}

async function openPage(context, width, entry, request = async () => { throw Error('offline') }) {
  const { script, css } = await bundle(entry)
  const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || undefined })
  const page = await browser.newPage({ viewport: { width, height: 800 } })
  const errors = []
  context.after(async () => {
    await browser.close()
    assert.deepEqual(errors, [])
  })
  page.on('pageerror', error => errors.push(error.stack))
  await page.route('**/*', route => {
    errors.push(`Unexpected network request: ${route.request().url()}`)
    return route.abort()
  })
  await page.exposeFunction('mockRequest', request)
  page.setDefaultTimeout(4500)
  await page.setContent('<!doctype html><style>body { margin: 0 }</style><div id="app"></div>')
  await page.addStyleTag({ content: css })
  await page.addScriptTag({ content: script })
  return page
}

async function expectLayout(page, selector) {
  await expect(page.locator(selector).first()).toBeVisible()
  await expect.poll(() => page.locator(`html, ${selector}`).evaluateAll(elements => elements.filter(element => {
    const { left, right } = element.getBoundingClientRect()
    return left < -1 || right > innerWidth + 1 || element.scrollWidth > element.clientWidth + 1
  }).map(element => element.className || element.tagName))).toEqual([])
}

async function capture(page, stage) {
  if (!process.env.VALIDATION_OUTPUT) return
  const file = `third-party-${page.viewportSize().width}-${stage}.png`
  await page.screenshot({ path: resolve(process.env.VALIDATION_OUTPUT, file), animations: 'disabled' })
}

function applicationApi() {
  let application
  const writes = []
  const firstSave = Promise.withResolvers()
  const api = {
    writes, firstSave, failDetail: false,
    async request(method, url, body) {
      switch (`${method} ${url}`) {
        case 'GET /system/config/paths':
          return { success: true, result: { 'base-path': 'https://platform.example/' } }
        case 'POST /application/_query':
          return { success: true, result: { data: application ? [application] : [] } }
        case 'GET /application/corp':
          if (api.failDetail) throw Error('Detail unavailable')
          return { success: true, result: application }
        case 'POST /application':
        case 'PUT /application/corp': {
          writes.push({ method, body })
          if (writes.length === 1) return firstSave.promise
          application = { ...structuredClone(body), id: 'corp' }
          const client = application.sso.configuration.oidc.client
          delete client.clientSecret
          client.secretRef = 'saved-ref'
          const { scim2 } = application.configurations.directory
          if (scim2.clientSecret) {
            delete scim2.clientSecret
            scim2.hasSecret = true
          }
          return { success: true, result: method === 'POST' ? application : true }
        }
        default:
          throw Error(`Unexpected request: ${method} ${url}`)
      }
    },
  }
  return api
}

const methods = ['OAuth2', 'OIDC', '微信', '钉钉']
const reuse = '复用单点登录凭据'
const independent = '独立 OAuth2 客户端凭据'
const sections = {
  basic: '基础信息', credentials: '单点登录凭据', directory: '外部通讯录',
  accountBinding: '账号绑定规则', defaultPermissions: '默认权限分配',
}

async function expectSection(page, key) {
  const active = page.locator('.login-save .quick-filter-sidebar__item--active')
  await expect(active).toContainText(sections[key])
  await expect.poll(() => page.locator(`[data-section="${key}"]`).evaluate(card => {
    const scroll = card.closest('.login-save__scroll')
    const offset = card.getBoundingClientRect().top - scroll.getBoundingClientRect().top
    const remaining = scroll.scrollHeight - scroll.clientHeight - scroll.scrollTop
    return offset >= -2 && (offset <= 32 || remaining <= 2 && offset < scroll.clientHeight)
  })).toBe(true)
}

async function expectSameRow(left, right) {
  await expect(left).toBeVisible()
  await expect(right).toBeVisible()
  const [first, second] = await Promise.all([left.boundingBox(), right.boundingBox()])
  assert.ok(first.x + first.width <= second.x + 1, `${left} must be left of ${right}`)
  const overlap = Math.min(first.y + first.height, second.y + second.height) - Math.max(first.y, second.y)
  assert.ok(overlap >= Math.min(first.height, second.height) / 2, `${left} and ${right} must share a row`)
}

async function selectOption(select, label) {
  await select.locator('.ant-select-selector').click()
  await select.page().locator('.ant-select-dropdown:visible').getByText(label, { exact: true }).click()
  await expect(select.locator('.ant-select-selection-item')).toHaveText(label)
}

function expectReusePayload(body) {
  const { scim2 } = body.configurations.directory
  assert.equal(scim2.authType, 'reuse_sso_credentials')
  assert.equal(scim2.baseUrl, 'https://directory.example/scim/v2')
  assert.equal(scim2.scope, 'scim.read')
  assert.equal(scim2.tokenUrl, '')
  assert.equal(scim2.clientId, '')
  assert.equal(scim2.clientSecret, undefined)
  assert.equal(scim2.hasSecret, false)
}

async function previewDirectory(page, width, stage) {
  const directory = page.locator('[data-section="directory"]')
  await expect(directory.locator('.directory-samples')).toHaveCount(0)
  await directory.getByRole('button', { name: '测试连接并预览' }).click()
  await expect(directory.getByRole('status')).toContainText('连接成功')
  const table = directory.locator('.directory-samples')
  await expect(table.locator('thead th')).toHaveText(['绑定主键', '姓名', '用户名', '邮箱', '状态'])
  const rows = table.locator('tr.ant-table-row')
  await expect(rows).toHaveCount(3)
  await table.scrollIntoViewIfNeeded()
  await capture(page, stage)
  await expect(rows.first().locator('td')).toHaveText(['ext-u-100086', '张***', 'z***', 'z***', '在职'])
  await expect(table).not.toContainText(/张三|李雯|王洋|zhangsan|liwen|wangyang|@example\.com/)
  await expectLayout(page, '.login-save, .login-save__scroll, [data-section], .directory-samples, .sticky-action-bar')
  if (width === 1440) {
    const cardWidth = (await directory.boundingBox()).width
    assert.ok((await table.boundingBox()).width > cardWidth * 0.9)
    await expectLayout(page, '.directory-samples .ant-table-content')
  }
}

async function checkLogin(context, width) {
  const api = applicationApi()
  const page = await openPage(context, width, login, api.request)
  const list = page.locator('.third-party-login-page')
  const form = page.locator('.login-save')
  const nav = form.locator('.quick-filter-sidebar__item')
  const card = key => form.locator(`[data-section="${key}"]`)
  const credentials = card('credentials')
  const directory = card('directory')
  const loginField = field => credentials.locator(`input[id$="_${field}"]`)
  const field = key => directory.locator(`input[id$="_scim2_${key}"]`)
  const authType = directory.locator('.ant-form-item').filter({ hasText: '服务端鉴权方式' }).locator('.ant-select')
  const oidcAuth = credentials.locator('.ant-select')
  const sync = directory.getByRole('switch', { name: '启用外部通讯录', exact: true })
  const expectReuseFields = async () => {
    await expect(authType.locator('.ant-select-selection-item')).toHaveText(reuse)
    const labels = directory.locator('.ant-form-item-label')
    await expect(labels.getByText('通讯录接口地址', { exact: true })).toBeVisible()
    await expect(labels.getByText('通讯录授权范围', { exact: true })).toBeVisible()
    await expect(directory.getByText('同步外部组织/组', { exact: true })).toBeVisible()
    await expectSameRow(authType, field('scope'))
    for (const key of ['tokenUrl', 'clientId', 'clientSecret']) await expect(field(key)).toHaveCount(0)
  }
  const enableDirectory = async () => {
    await expect(sync).not.toBeChecked()
    await sync.click()
    await expectReuseFields()
    const options = directory.locator('.directory-options .ant-form-item-label')
    await expect(directory.locator('.directory-fields h3')).toHaveText(['连接与鉴权', '用户查询与标识对齐', '组织与角色同步（可选）', '连通性校验与预览'])
    await expect(options).toHaveText(['外部唯一标识字段', '检索模式'])
    await expectSameRow(options.nth(0), options.nth(1))
    await expect(field('groupsUrl')).toHaveCount(0)
    await expect(field('rolesUrl')).toHaveCount(0)
    await field('baseUrl').scrollIntoViewIfNeeded()
    await capture(page, 'scim-reuse')
  }
  const fillDirectory = async () => {
    await field('baseUrl').fill('https://directory.example/scim/v2')
    await field('scope').fill('scim.read')
  }
  const fillIndependent = async () => {
    await selectOption(authType, independent)
    await expectSameRow(field('clientId'), field('clientSecret'))
    await field('tokenUrl').fill('https://directory.example/token')
    await field('clientId').fill('directory-client')
    await field('clientSecret').fill('directory-test-only')
  }
  const name = form.getByPlaceholder('请输入渠道名称')
  const callback = card('basic').locator('input[readonly]')
  const entry = card('basic').getByRole('switch', { name: '在登录页展示入口', exact: true })
  const expectBasicLayout = async () => {
    await expectSameRow(card('basic').locator('.icon-control-row'), name)
    await expectSameRow(callback, entry)
    await expect(card('basic')).toContainText('仅控制入口是否可见，不改变渠道启用状态。')
    await expectLayout(page, '.login-save, .login-save__scroll, [data-section], .icon-control-row')
  }
  const back = form.getByRole('button', { name: '返回第三方登录列表' })
  const save = form.locator('.sticky-action-bar button').filter({ hasText: /保\s*存/ })
  const route = () => page.evaluate(() => window.router.currentRoute.value.query)
  const create = async method => {
    await list.locator('.method-sidebar').getByText(method, { exact: true }).click()
    await list.locator('.config-actions').getByRole('button', { name: /新增/ }).click()
    await expect(form.getByText('新增单点登录', { exact: true })).toBeVisible()
    await expect(back.locator('.anticon-arrow-left svg')).toBeVisible()
    assert.deepEqual(await route(), { method: method.toLowerCase() })
    await expect(card('basic').getByRole('radio', { name: method })).toBeChecked()
    await expect(nav).toHaveText(Object.values(sections), { useInnerText: true })
    await expect(form.locator('[data-section]')).toHaveCount(5)
  }

  await expect(list.locator('.method-sidebar .method-option')).toHaveText(['全部方式', ...methods])
  await list.getByRole('button', { name: /新增第/ }).click()
  await expect(name).toBeVisible()
  assert.deepEqual(await route(), {})
  await expect(card('basic').locator('.method-picker__label')).toHaveText(methods)
  await expect(card('basic').getByRole('radio', { name: 'OAuth2' })).toBeChecked()
  await expect(nav).toHaveText(Object.values(sections), { useInnerText: true })
  await expectBasicLayout()
  await capture(page, 'default-oauth2')
  for (const method of ['微信', '钉钉']) {
    await card('basic').getByText(method, { exact: true }).click()
    await expect(nav).toHaveText([sections.basic, sections.credentials, sections.accountBinding, sections.defaultPermissions], { useInnerText: true })
    await expect(card('directory')).toHaveCount(0)
    await expectLayout(page, '.login-save, .login-save__scroll, [data-section]')
  }
  await expect(back.locator('.anticon-arrow-left svg')).toBeVisible()
  await back.click()
  await create('OAuth2')
  await expect(card('credentials')).toContainText('开启自定义参数回调')
  await enableDirectory()
  await fillDirectory()
  await directory.getByRole('button', { name: '测试连接并预览' }).click()
  await expect(directory.getByRole('status')).toHaveClass(/ant-alert-error/)
  await expect(directory.getByRole('status').locator('.ant-alert-message')).toHaveText('连接失败，请检查通讯录接口地址和单点登录凭据。')
  await expect(directory.locator('.directory-samples')).toHaveCount(0)
  await capture(page, 'missing-sso')
  await loginField('authorizationUrl').fill('https://login.example/authorize')
  await loginField('tokenUrl').fill('https://login.example/token')
  await loginField('userInfoUrl').fill('https://login.example/userinfo')
  await loginField('clientId').fill('oauth-client')
  await loginField('secret').fill('oauth-test-only')
  await loginField('userIdField').fill('sub')
  await expect(directory.getByRole('status')).toHaveCount(0)
  await previewDirectory(page, width, 'oauth2-preview')
  const roles = directory.getByRole('switch', { name: '同步外部角色' })
  const preview = directory.getByRole('status')
  await expect(preview).toContainText(/同步外部角色.*已停用/)
  await roles.click()
  await previewDirectory(page, width, 'roles-embedded')
  await expect(preview).toContainText('用户接口的 roles 字段')
  await expect(preview).toContainText('审核员 (9)')
  await field('rolesUrl').fill('http://example.com/Roles')
  await directory.getByRole('button', { name: '测试连接并预览' }).click()
  await expect(directory.locator('.ant-form-item').filter({ hasText: '角色接口地址（选填）' }).locator('.ant-form-item-explain-error')).toContainText('相对路径')
  await field('rolesUrl').fill('https://roles-fail.example.com/Roles')
  await previewDirectory(page, width, 'roles-error')
  await expect(preview).toHaveClass(/ant-alert-warning/)
  await expect(preview).toContainText('角色接口连接失败')
  await expect(preview).toContainText('https://roles-fail.example.com/Roles')
  await field('rolesUrl').fill('/Roles')
  const groups = directory.getByRole('switch', { name: '同步外部组织/组' })
  await groups.click()
  await expect(field('groupsUrl')).toHaveAttribute('placeholder', /\/Groups/)
  await field('groupsUrl').fill('/../invalid')
  await directory.getByRole('button', { name: '测试连接并预览' }).click()
  await expect(directory.locator('.ant-form-item').filter({ hasText: '组织接口地址（选填）' }).locator('.ant-form-item-explain-error')).toContainText('相对路径')
  await field('groupsUrl').fill('https://groups-fail.example.com/Groups')
  await previewDirectory(page, width, 'groups-error')
  await expect(directory.getByRole('status')).toContainText('组织接口连接失败')
  await expect(preview).toHaveClass(/ant-alert-warning/)
  await expect(preview).toContainText('角色接口连接成功')
  await expect(preview).toContainText('https://directory.example/scim/v2/Roles')
  await expect(directory.getByRole('status')).toContainText('https://groups-fail.example.com/Groups')
  await field('groupsUrl').fill('/Organizations')
  await previewDirectory(page, width, 'groups-ok')
  await expect(directory.getByRole('status')).toContainText('组织接口连接成功')
  await expect(directory.getByRole('status')).toContainText('https://directory.example/scim/v2/Organizations')
  await expect(directory.getByRole('status')).toContainText('平台研发部 (6)')
  await expect(preview).toHaveClass(/ant-alert-success/)
  await roles.click()
  await expect(field('rolesUrl')).toHaveCount(0)
  await groups.click()
  await expect(field('groupsUrl')).toHaveCount(0)
  await fillIndependent()
  await previewDirectory(page, width, 'independent-preview')
  await selectOption(authType, '访问令牌（Bearer Token）')
  for (const key of ['tokenUrl', 'clientId', 'scope']) await expect(field(key)).toHaveCount(0)
  await expect(field('clientSecret')).toHaveValue('')
  await field('clientSecret').fill('bearer-test-only')
  await previewDirectory(page, width, 'bearer-preview')
  await selectOption(authType, independent)
  await expect(field('clientSecret')).toHaveValue('')
  await form.getByRole('button', { name: /^取\s*消$/ }).click()
  await create('OIDC')
  await expectBasicLayout()
  await expect(callback).toHaveAttribute('placeholder', '保存后生成')
  await expect(card('accountBinding')).toContainText('首次登录自动建号')
  await capture(page, 'create')
  await enableDirectory()
  const headerTop = (await back.boundingBox()).y
  const footerTop = (await save.boundingBox()).y
  for (const key of ['basic', 'directory', 'credentials', 'accountBinding', 'defaultPermissions']) {
    await nav.filter({ hasText: sections[key] }).click()
    await expectSection(page, key)
    await expect(back).toBeInViewport({ ratio: 1 })
    await expect(save).toBeInViewport({ ratio: 1 })
    assert.ok(Math.abs((await back.boundingBox()).y - headerTop) < 2)
    assert.ok(Math.abs((await save.boundingBox()).y - footerTop) < 2)
  }
  await save.click()
  await expectSection(page, 'basic')
  for (const [key, label] of Object.entries(sections)) {
    await expect(nav.filter({ hasText: label }).locator('.ant-badge-count, .ant-badge-dot')).toBeVisible()
    await expect(card(key).locator('.ant-form-item-has-error').first()).toBeVisible()
  }
  await capture(page, 'errors')
  await name.fill('集团登录')
  await save.click()
  await expectSection(page, 'credentials')
  assert.equal(api.writes.length, 0)
  await selectOption(oidcAuth, '无密钥（none）')
  await expect(loginField('secret')).toHaveCount(0)
  await expect(authType.locator('.ant-select-selection-item')).toHaveText(independent)
  await expect(directory.getByText('OIDC 免密登录无法复用凭据。', { exact: true })).toBeVisible()
  await expect(field('clientSecret')).toBeVisible()
  await authType.locator('.ant-select-selector').click()
  await expect(page.locator('.ant-select-dropdown:visible .ant-select-item-option').filter({ hasText: reuse }))
    .toHaveClass(/ant-select-item-option-disabled/)
  await capture(page, 'oidc-none')
  await page.keyboard.press('Escape')
  await selectOption(oidcAuth, 'HTTP Basic 认证')
  await selectOption(authType, reuse)
  await expectReuseFields()
  await loginField('issuer').fill('https://issuer.example')
  await loginField('clientId').fill('corp-client')
  await loginField('secret').fill('login-test-only')
  await save.click()
  await expectSection(page, 'directory')
  await fillDirectory()
  await groups.click()
  await field('groupsUrl').fill('/Organizations')
  await roles.click()
  await field('rolesUrl').fill(' /Roles ')
  await previewDirectory(page, width, 'preview')
  await save.click()
  await expectSection(page, 'accountBinding')
  const permissions = card('defaultPermissions')
  const autoCreate = card('accountBinding').getByRole('switch')
  const prefix = form.getByPlaceholder('请输入用户名前缀')
  const password = form.getByPlaceholder('请输入默认密码')
  await prefix.fill('staff_')
  await password.fill('DraftTest123')
  await save.click()
  await expectSection(page, 'defaultPermissions')
  await expect(permissions).toContainText('请选择至少一个默认角色')
  await autoCreate.click()
  await expect(prefix).toHaveCount(0)
  await expect(password).toHaveCount(0)
  await expect(permissions).toContainText('角色与组织均非必填')
  await expect(permissions.locator('.ant-form-item-required, .ant-form-item-has-error')).toHaveCount(0)
  await expect(permissions.locator('.ant-form-item-label')).toHaveText(['默认角色', '所属组织'])
  await expect(nav).toHaveText(Object.values(sections), { useInnerText: true })
  await autoCreate.click()
  await expect(prefix).toHaveValue('staff_')
  await expect(password).toHaveValue('DraftTest123')
  await autoCreate.click()
  assert.equal(api.writes.length, 0)
  await save.click()
  await expect(save).toHaveClass(/ant-btn-loading/)
  await expect.poll(() => api.writes.length).toBe(1)
  api.firstSave.reject(Error('Save failed'))
  await expect(page.getByText('保存失败', { exact: true })).toBeVisible()
  await expect(name).toHaveValue('集团登录')
  await expect(save).toBeEnabled()
  await expect(save).not.toHaveClass(/ant-btn-loading/)
  await capture(page, 'save-failed')
  await save.click()
  await expect(page.getByText('保存成功', { exact: true })).toBeVisible()
  await expect(list.getByText('集团登录', { exact: true })).toBeVisible()
  await expect(list.getByText('外部通讯录', { exact: true })).toBeVisible()
  assert.deepEqual(api.writes.map(write => write.method), ['POST', 'POST'])
  assert.deepEqual(api.writes[0].body, api.writes[1].body)
  const payload = api.writes[1].body
  assert.equal(payload.sso.configuration.type, 'oidc')
  assert.equal(payload.sso.configuration.oidc.client.clientId, 'corp-client')
  assert.equal(payload.sso.autoCreateUser, false)
  assert.equal(payload.configurations.directory.enabled, true)
  assert.equal(payload.configurations.directory.scim2.groupsUrl, '/Organizations')
  assert.equal(payload.configurations.directory.fetchRoles, true)
  assert.equal(payload.configurations.directory.scim2.rolesUrl, '/Roles')
  expectReusePayload(payload)

  const edit = list.getByRole('button', { name: '编辑' })
  await edit.click()
  await expect(form).toContainText('编辑单点登录 · 集团登录')
  await expect(back.locator('.anticon-arrow-left svg')).toBeVisible()
  assert.deepEqual(await route(), { id: 'corp' })
  await expect(card('basic').getByRole('radio')).toHaveCount(0)
  await expectBasicLayout()
  await expect(callback).toHaveValue('https://platform.example/application/sso/corp/notify')
  const retained = form.getByPlaceholder('留空保留已保存的密钥，输入新密钥可替换')
  await expect(retained).toHaveCount(1)
  await expect(sync).toBeChecked()
  await expectReuseFields()
  await expect(field('scope')).toHaveValue('scim.read')
  await expect(field('groupsUrl')).toHaveValue('/Organizations')
  await expect(page.locator('.ant-message-notice')).toHaveCount(0)
  await capture(page, 'edit')
  await previewDirectory(page, width, 'edit-reuse')
  await name.fill('集团登录新版')
  await save.click()
  await expect(list.getByText('集团登录新版', { exact: true })).toBeVisible()
  assert.equal(api.writes[2].method, 'PUT')
  const update = api.writes[2].body
  assert.equal(update.sso.configuration.oidc.client.secretRef, 'saved-ref')
  assert.equal(update.sso.configuration.oidc.client.clientSecret, undefined)
  expectReusePayload(update)
  await edit.click()
  await fillIndependent()
  await save.click()
  await expect(list).toBeVisible()
  const saved = api.writes[3].body.configurations.directory.scim2
  assert.equal(saved.authType, 'oauth2_client_credentials')
  assert.equal(saved.clientId, 'directory-client')
  assert.equal(saved.clientSecret, 'directory-test-only')
  await edit.click()
  await expect(retained).toHaveCount(2)
  await expect(authType.locator('.ant-select-selection-item')).toHaveText(independent)
  await expect(field('clientId')).toHaveValue('directory-client')
  await expect(field('clientSecret')).toHaveValue('')
  await previewDirectory(page, width, 'edit-independent')
  await save.click()
  await expect(list).toBeVisible()
  assert.equal(api.writes[4].body.configurations.directory.scim2.clientSecret, undefined)
  assert.equal(api.writes[4].body.configurations.directory.scim2.hasSecret, true)
  api.failDetail = true
  await edit.click()
  await expect(page.locator('.ant-result')).toContainText('配置详情加载失败')
  await expect(save).toHaveCount(0)
  await page.locator('.ant-result').getByRole('button').click()
  await expect(list).toBeVisible()
  assert.deepEqual(api.writes.map(write => write.method), ['POST', 'POST', 'PUT', 'PUT', 'PUT'])
}

async function checkProvisioning(context, width) {
  const channel = (id, name, type, directory) => ({
    id, name, provider: 'third-party', state: 'enabled',
    sso: { configuration: { type }, usernamePrefix: `${id}_` }, configurations: { directory },
  })
  const applications = [
    channel('corp', '集团统一认证', 'oidc', { enabled: true, scim2: { baseUrl: 'https://corp.example/scim' } }),
    channel('dev', '研发平台认证', 'oauth2', { enabled: true, fetchGroups: true, fetchRoles: true, scim2: { baseUrl: 'https://fail-once.example.com/scim/v2' } }),
    channel('partner', '伙伴门户认证', 'oidc', { enabled: false }),
    channel('exact', '精准查询渠道', 'oauth2', { enabled: true, fetchRoles: true, scim2: { queryMode: 'exact_lookup' } }),
  ]
  const submissions = []
  const page = await openPage(context, width, syncPage, async (method, url, body) => {
    if (method === 'POST' && url.endsWith('/_pre-provision')) {
      submissions.push({ url, ...body })
      return
    }
    if (url === '/user/detail/types') return { success: true, result: [] }
    if (method === 'POST' && url === '/application/_query') return { success: true, result: { data: applications } }
    throw Error('offline')
  })
  const text = label => page.getByText(label, { exact: true })
  const button = name => page.getByRole('button', { name, exact: true })
  const row = key => page.locator(`.sync-page tr[data-row-key="${key}"]`)
  const drawer = page.locator('.drawer-shell')
  const organizations = drawer.locator('input[name="syncExternalOrganizations"]')
  const roles = drawer.locator('input[name="syncExternalRoles"]')
  const select = async (control, label) => {
    await control.locator('.ant-select-selector').click()
    await page.locator('.ant-select-dropdown:visible').getByText(label, { exact: true }).click()
  }
  const batch = button('批量操作')
  await expect(button('同步用户')).toHaveCount(0)
  await batch.hover()
  await expect(page.locator('.ant-dropdown:visible .ant-dropdown-menu-item')).toHaveText(['批量导入', '同步用户', '批量导出'])
  await button('同步用户').click()
  await expect(page.locator('h1')).toHaveText('同步用户')
  assert.equal(await page.evaluate(() => window.router.currentRoute.value.name), 'system/User/Sync')
  const counts = page.locator('.ant-segmented-item .count')
  await expect(counts).toHaveText(['36', '34', '2'])
  await expect(page.locator('.sync-page tr.ant-table-row')).toHaveCount(12)
  await expect(page.locator('.ant-pagination-options-quick-jumper')).toHaveCount(0)
  await expect(row('corp::ext-u-100089').getByRole('checkbox')).toBeDisabled()
  await expect(row('corp::ext-u-100090').getByRole('checkbox')).toBeDisabled()
  await expect(page.locator('.sync-page header')).toContainText(/最近拉取时间.*\d{4}-\d{2}-\d{2}/)
  await expectLayout(page, '.sync-page, .responsive-toolbar, .table-area')
  await capture(page, 'sync')
  await expect(page.locator('.sync-page th.external-role')).toHaveText('外部角色')
  await expect(row('corp::ext-u-100086').locator('td.external-role')).toHaveText('-')
  await page.evaluate(() => window.setLocale('ja'))
  const heading = page.locator('.sync-page th.external-role')
  await expect(heading).toHaveText('外部ロール')
  await expectLayout(page, '.sync-page, .responsive-toolbar, .table-area, th.external-role')
  assert.equal(await heading.evaluate(element => getComputedStyle(element).whiteSpace), 'nowrap')
  await page.evaluate(() => window.setLocale('zh'))
  const table = page.locator('.sync-page .ant-table-body')
  if (width === 960) assert.ok(await table.evaluate(element => element.scrollWidth > element.clientWidth))
  await page.locator('.ant-pagination-next').click()
  await expect(row('dev::ext-u-100086').locator('td.external-role')).toHaveText('审核员')
  await select(page.locator('.role-filter'), '审核员')
  await expect(counts).toHaveText(['9', '9', '0'])
  await expect(page.locator('.sync-page tr.ant-table-row')).toHaveCount(9)
  await select(page.locator('.channel-filter'), '集团统一认证')
  await expect(page.locator('.role-filter')).toHaveCount(0)
  await expect(counts).toHaveText(['18', '17', '1'])
  await row('corp::ext-u-100086').getByRole('button', { name: /同\s*步/ }).click()
  await expect(organizations).toBeDisabled()
  await expect(roles).toBeDisabled()
  await expect(drawer).toContainText('所选用户暂无外部组织数据')
  await expect(drawer).toContainText('所选用户暂无外部角色数据')
  await drawer.getByRole('button', { name: /取\s*消/ }).click()
  await page.locator('.channel-filter').hover()
  await page.locator('.channel-filter .ant-select-clear').click()
  await expect(counts).toHaveText(['36', '34', '2'])
  await button('重新拉取').click()
  const failure = page.locator('.failures')
  await expect(failure).toContainText('研发平台认证')
  await expect(failure).toContainText('外部通讯录连接失败')
  await expect(failure.getByText('去检查配置')).toBeVisible()
  await expect(row('corp::ext-u-100086')).toBeVisible()
  await capture(page, 'sync-failure')
  await failure.getByRole('button', { name: /重\s*试/ }).click()
  await expect(failure).toHaveCount(0)
  const segments = page.locator('.ant-segmented-item')
  await segments.nth(2).click()
  await expect(page.locator('.sync-page tr.ant-table-row')).toHaveCount(2)
  await expect(counts).toHaveText(['36', '34', '2'])
  await segments.first().click()
  await row('corp::ext-u-100086').getByRole('checkbox').check()
  await row('corp::ext-u-100091').getByRole('checkbox').check()
  await page.locator('.ant-pagination-next').click()
  await row('dev::ext-u-100086').getByRole('checkbox').check()
  await expect(page.locator('.sync-page .sab-hint')).toContainText('已选 3 人（来自 2 个渠道）')
  await select(page.locator('.channel-filter'), '研发平台认证')
  await expect(counts).toHaveText(['18', '17', '1'])
  await expect(row('dev::ext-u-100086').getByRole('checkbox')).toBeChecked()
  await select(page.locator('.group-filter'), '平台研发部')
  await expect(counts).toHaveText(['6', '5', '1'])
  const search = page.locator('.sync-page .ant-input-search input')
  await search.fill('ext-u-100086')
  await search.press('Enter')
  await expect(counts).toHaveText(['1', '1', '0'])
  await button('同步到平台').click()
  await expect(drawer.locator('.ant-collapse-item')).toHaveCount(3)
  await expect(drawer).toContainText('corp_zhangsan')
  await expect(drawer).toContainText('dev_zhangsan')
  await expect(organizations).not.toBeChecked()
  await expect(roles).not.toBeChecked()
  await expect(drawer.locator('.merge-grants-hint')).toHaveCount(0)
  await roles.check()
  await expect(organizations).not.toBeChecked()
  await expect(drawer).toContainText('新建角色默认无权限')
  await expect(drawer.locator('.merge-grants-hint')).toContainText('增量合并')
  await organizations.check()
  await expectLayout(page, '.drawer-shell, .drawer-body, .drawer-foot')
  await page.locator('.batch .ant-select-selector').first().click()
  await text('平台组织').click()
  await text('批量设置组织与角色').click()
  await page.locator('.batch .role-list-warp .ant-select-selector').click()
  await page.locator('.ant-select-dropdown:visible .ant-select-tree-switcher_close').click()
  await text('平台角色').click()
  await text('批量设置组织与角色').click()
  await button('应用到全部').click()
  await drawer.locator('.ant-collapse-header').last().click()
  await expect(drawer.locator('.ant-collapse-item-active .org-list-warp')).toContainText('平台组织')
  await expect(drawer.locator('.ant-collapse-item-active .role-list-warp')).toContainText('平台角色')
  await capture(page, 'sync-confirm')
  await button('确认同步').click()
  await expect(text('成功 2 人，失败 1 人')).toBeVisible()
  assert.deepEqual(submissions.map(entry => entry.url).sort(), ['/user/third-party/corp/_pre-provision', '/user/third-party/dev/_pre-provision'])
  for (const { items, syncExternalOrganizations, syncExternalRoles } of submissions) {
    assert.equal(syncExternalOrganizations, true)
    assert.equal(syncExternalRoles, true)
    for (const item of items) {
      assert.deepEqual(item.orgIdList, ['org'])
      assert.deepEqual(item.roleIdList, ['role'])
    }
  }
  await expect(drawer).toContainText('用户名已存在')
  await button('仅重试失败项').click()
  await expect(organizations).toBeChecked()
  await expect(roles).toBeChecked()
  await expect(drawer.locator('.ant-collapse-item')).toHaveCount(1)
  await expect(drawer.locator('.ant-collapse .role-list-warp')).toContainText('平台角色')
  await drawer.locator('.ant-collapse input.ant-input').first().fill('corp_liuyang2')
  await button('确认同步').click()
  await expect(text('成功 1 人，失败 0 人')).toBeVisible()
  assert.deepEqual(submissions[2].items.map(item => item.externalUserId), ['ext-u-100091'])
  assert.equal(submissions[2].syncExternalOrganizations, true)
  assert.equal(submissions[2].syncExternalRoles, true)
  await button('完成并关闭').click()
  await expect(counts).toHaveText(['1', '0', '1'])
  await expect(row('dev::ext-u-100086')).toContainText('已同步 · dev_zhangsan')
  await expect(row('dev::ext-u-100086').getByRole('checkbox')).toBeDisabled()
  await expect(page.locator('.sync-page .sticky-action-bar')).toHaveCount(0)
  await search.fill('not-a-user')
  await search.press('Enter')
  await expect(counts).toHaveText(['0', '0', '0'])
  await expect(page.locator('.jtable-pagination')).toHaveCount(0)
  await search.fill('zhouyu')
  await search.press('Enter')
  await row('dev::dev-ext-u-100094').getByRole('button', { name: /同\s*步/ }).click()
  await expect(drawer.locator('.ant-collapse-item')).toHaveCount(1)
  await drawer.getByRole('button', { name: /取\s*消/ }).click()
  await button('手工录入 / 精准查找').click()
  await select(drawer.locator('.ant-select').first(), '伙伴门户认证')
  await drawer.getByRole('button').filter({ hasText: '添加外部用户' }).click()
  const rows = drawer.locator('tr.ant-table-row')
  for (const entry of await rows.all()) {
    await entry.locator('input').nth(0).fill('partner-1')
    await entry.locator('input').nth(1).fill('Alice')
  }
  await expect(text('外部唯一标识重复')).toHaveCount(2)
  await expect(button('下一步')).toBeDisabled()
  await rows.last().locator('button').click()
  await button('下一步').click()
  await text('绑定已有账号').click()
  await select(drawer.locator('.ant-collapse .ant-select-single'), '张宇 · zhangyu')
  await button('确认同步').click()
  await expect(drawer).toContainText('已同步 · zhangyu')
  assert.equal(submissions[3].syncExternalOrganizations, false)
  assert.equal(submissions[3].syncExternalRoles, false)
  await button('完成并关闭').click()
  await button('手工录入 / 精准查找').click()
  await select(drawer.locator('.ant-select').first(), '精准查询渠道')
  const term = page.getByPlaceholder('输入完整的用户名、邮箱或外部唯一标识')
  await term.fill('zhang')
  await button('查询并加入').click()
  await expect(drawer).toContainText('未找到匹配的外部用户')
  await term.fill('zhangsan@example.com')
  await button('查询并加入').click()
  await expect(rows).toHaveCount(1)
  await button('下一步').click()
  await expect(organizations).toBeDisabled()
  await expect(roles).not.toBeChecked()
  await roles.check()
  await button('确认同步').click()
  await expect(drawer).toContainText('已同步 · exact_zhangsan')
  assert.equal(submissions[4].syncExternalOrganizations, false)
  assert.equal(submissions[4].syncExternalRoles, true)
  assert.deepEqual(submissions[4].items[0].orgIdList, [])
  assert.deepEqual(submissions[4].items[0].roleIdList, [])
  await button('完成并关闭').click()
  await button('返回用户管理').click()
  await expect(batch).toBeVisible()
  await page.evaluate(() => { window.denied = true; return window.router.push('/Sync') })
  await expect(page.locator('.ant-result-403')).toContainText('没有新增用户的权限')
  await expect(page.locator('.sync-page')).toHaveCount(0)
}

for (const width of [960, 1440]) {
  test(`third-party login ${width}px: layout, navigation, SCIM reuse, independent credentials, Bearer, save, retry and edit`,
    context => checkLogin(context, width))
  test(`external provisioning ${width}px: cross-page selection, failed-only retry, binding, group filters and manual duplicates`,
    context => checkProvisioning(context, width))
}
