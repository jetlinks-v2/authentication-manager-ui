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
  '@authentication-manager-ui/api/system/thirdPartyUserSync': `export * from './tests/mocks/thirdPartyUserSync.mock'
    export {
      preProvisionExternalUsers, inspectUserSyncEndpoint, unbindExternalUsers,
      listChannelBindings, downloadPreProvisionTemplate, parsePreProvisionFile,
      streamImportManualExternalUsers, StreamImportServerError,
    } from './api/system/thirdPartyUserSync'
    import * as mock from './tests/mocks/thirdPartyUserSync.mock'
    import * as api from './api/system/thirdPartyUserSync'
    export function listPreProvisionChannels(options) {
      return options?.hiddenError ? api.listPreProvisionChannels(options) : mock.listPreProvisionChannels()
    }
    window.snapshotRequests = []
    export function queryUserSyncSnapshots(query) {
      window.snapshotRequests.push(['query', query])
      return mock.queryUserSyncSnapshots(query)
    }
    export function refreshUserSyncSnapshots(query) {
      window.snapshotRequests.push(['refresh', query])
      return mock.refreshUserSyncSnapshots(query)
    }`,
  '@jetlinks-web-core/components': `import { h } from 'vue'
    export {default as SelectOption} from '@jetlinks-web-core/components/SelectOption/index.vue'
    export {default as CorePagination} from '@jetlinks-web-core/components/CorePagination/index.vue'
    export {default as ResponsiveSplitter} from '@jetlinks-web-core/components/Splitter/ResponsiveSplitter.vue'
    export {default as StatusTag} from '@jetlinks-web-core/components/StatusTag/index.vue'
    export {TableActions, TableActionsItem} from '@jetlinks-web-core/components/TableActions'
    export const MarkdownPreview = { props: ['content'], setup: props => () => h('div', { class: 'markdown-preview' }, props.content || '') }`,
  '@jetlinks-web-core/api/document': `export const getDocumentHelpSettings = async () => ({ success: true, result: {} })`,
  '@jetlinks-web-core/utils/components-registry': `export const componentsRegistry = {getRegistry: () => []}`,
  '@jetlinks-web/utils': `export const downloadFileByUrl = () => {}, onlyMessage = () => {}, getToken = () => ''`,
  './components/EditUserDialog.vue': `export default () => null`,
  './useApplicationRoleSelection': `export const useApplicationRoleSelection = () => ({loadRoleOptions: async () => {}})`,
  '@authentication-manager-ui/views/system/conditionFilterUtils': `export const transformConditionTerms = value => value;
    export const collectTerms = (terms = []) => terms.flatMap(term => Array.isArray(term.terms) ? collectTerms(term.terms) : [term])`,
  '@jetlinks-web/core': `export const request = {
    get: url => window.mockRequest('GET', url),
    async post(url, body) {
      if (!url.endsWith('/_pre-provision')) return window.mockRequest('POST', url, body)
      await window.mockRequest('POST', url, body)
      return { success: true, result: await window.provision(decodeURIComponent(url.split('/')[3]), body.items, body) }
    },
    put: (url, body) => window.mockRequest('PUT', url, body),
  }; export const ndJson = {}; export const createNdJson = () => ({})`,
  '@jetlinks-web-core/store/auth': `export const useAuthStore = () => ({hasPermission: key =>
    !window.denied && ['system/User:add', 'system/ThirdPartyLogin:save'].includes(key)})`,
  '@jetlinks-web/hooks': `import {ref} from 'vue'; export const usePermission = () => ({hasPerm:ref(true)})`,
  '@jetlinks-web-core/store/menu': `export const useMenuStore = () => ({
    jumpPage: (name, options) => window.router.push({name, ...options}),
  })`,
  '@jetlinks-web-core/api/comm': `export const getFileReadUrl = value => value, getFileDownloadUrl = value => value, fileUpload = async () => { throw Error('offline') }`,
  '@jetlinks-web-core/utils/project-runtime': `export const createCurrentRuntimeHref = path => path`,
  '@jetlinks-web-core/components/ConditionFilter': `export default () => null`,
  '@jetlinks-web-core/locales': `import { createI18n } from 'vue-i18n'; import zh from './locales/lang/zh.json';
    import ja from './locales/lang/ja.json';
    import common from '../../jetlinks-web-core/src/locales/lang/zh.json';
    import commonJa from '../../jetlinks-web-core/src/locales/lang/ja.json';
    export default createI18n({legacy:false,locale:'zh',messages:{zh:{...common,...zh}, ja:{...commonJa,...ja}}})`,
  '@jetlinks-web-core/utils': `import { message } from 'ant-design-vue';
    export const getRequestTenantDomain = () => 'tenant', getProjectIdFromPathname = () => 'project';
    export const onlyMessage = (msg, type = 'success', extra) => message[type]({ content: msg, key: type, ...extra })`,
  '../../utils/comm': `export const filterSelectNode = () => true`,
  '../../hooks/useTabSaveSuccess': `export const useTabSaveSuccess = () => ({onOpen(){}})`,
  '../../api/system/user': `export const getDepartmentList_api = async () => ({success:true,result:[{id:'org',name:'平台组织'}]}),
    getRoleList = async () => ({success:true,result:[{groupId:'g',groupName:'管理',roles:[{id:'role',name:'平台角色'}]}]})`,
  '../../api/system/positions': `export const queryPageNoPage = async () => ({success:true,result:[]})`,
  '../ConditionFilter': `export const cloneTerms = structuredClone, isSameTerms = () => false, normalizeInputTerms = value => value`,
}

const conditionFilterStub = `
  const ConditionFilterStub = {
    props: {
      fields: { type: Array, default: () => [] },
      modelValue: { type: Array, default: () => [] },
      placeholder: { type: String, default: '' },
    },
    emits: ['update:modelValue', 'change'],
    setup(props, { emit }) {
      const optionsMap = ref({})
      const loadOptions = async () => {
        const next = {}
        for (const field of props.fields || []) {
          const opt = field.search?.options
          if (typeof opt === 'function') next[field.dataIndex] = await opt()
          else if (Array.isArray(opt)) next[field.dataIndex] = opt
        }
        optionsMap.value = next
      }
      watch(() => props.fields, () => { void loadOptions() }, { immediate: true })
      const valueOf = col => (props.modelValue || []).find(t => t.column === col)?.value ?? ''
      const update = (col, raw) => {
        const value = typeof raw === 'string' ? raw : ''
        const rest = (props.modelValue || []).filter(t => t.column !== col)
        const terms = value ? [...rest, { column: col, termType: col === 'keyword' ? 'like' : 'eq', value }] : rest
        emit('update:modelValue', terms)
        emit('change', { filter: { terms }, terms, where: '' })
      }
      return () => h('div', { class: 'test-condition-filter' }, (props.fields || []).map(field => {
        if (field.search?.type === 'select') {
          const opts = optionsMap.value[field.dataIndex] || []
          return h('select', {
            class: 'test-filter-select',
            'data-field': field.dataIndex,
            value: valueOf(field.dataIndex),
            onChange: e => update(field.dataIndex, e.target.value),
          }, [h('option', { value: '' }, field.title), ...opts.map(o => h('option', { value: o.value }, o.label))])
        }
        return h('input', {
          class: 'ant-input test-filter-input',
          'data-field': field.dataIndex,
          placeholder: props.placeholder || field.title,
          value: valueOf(field.dataIndex),
          onInput: e => update(field.dataIndex, e.target.value),
          onKeydown: e => { if (e.key === 'Enter') update(field.dataIndex, e.target.value) },
        })
      }))
    },
  }
`

const syncPage = `
  import {preProvisionExternalUsers} from './tests/mocks/thirdPartyUserSync.mock'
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
  app.component('JProTable', (_, {slots}) => h('div', slots.headerRightRender?.()))
  ${conditionFilterStub}
  app.component('ConditionFilter', ConditionFilterStub)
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
    define: { 'import.meta.env': '{}', 'process.env.NODE_ENV': '"production"', __VUE_OPTIONS_API__: 'true', __VUE_PROD_DEVTOOLS__: 'false', __VUE_PROD_HYDRATION_MISMATCH_DETAILS__: 'false' },
    stdin: { resolveDir: root, contents: `
      import { createApp, h, ref, watch } from 'vue'
      import Antd from 'ant-design-vue'
      import { AppstoreOutlined, ArrowLeftOutlined, CloseOutlined, DeleteOutlined,
        DownOutlined, DownloadOutlined, EditOutlined, ExclamationCircleFilled, LinkOutlined,
        PlusOutlined, QuestionCircleOutlined, ReloadOutlined, SearchOutlined, UploadOutlined } from '@ant-design/icons-vue'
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
        DownOutlined, DownloadOutlined, EditOutlined, ExclamationCircleFilled, LinkOutlined,
        PlusOutlined, QuestionCircleOutlined, ReloadOutlined, SearchOutlined, UploadOutlined }
      app.component('AIcon', ({ type }) => h(icons[type]))
      app.mount('#app')
    ` },
    plugins: [{ name: 'pre-provision', setup(plugin) {
      plugin.onResolve({ filter: /.*/ }, ({ path }) => Object.hasOwn(fixtures, path) ? { path, namespace: 'fixture' } : undefined)
      plugin.onLoad({ filter: /.*/, namespace: 'fixture' }, ({ path }) => ({ contents: fixtures[path], resolveDir: root }))
      plugin.onLoad({ filter: /\.css$/ }, async ({ path }) => {
        styles.push(await readFile(path, 'utf8'))
        return { loader: 'js', contents: '' }
      })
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
          ? `import {ref, reactive, computed, onMounted, onBeforeUnmount, watch} from 'vue'` : ''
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

function applicationApi(application) {
  const writes = []
  const firstSave = Promise.withResolvers()
  const api = {
    writes, firstSave, failDetail: false, details: 0,
    async request(method, url, body) {
      switch (`${method} ${url}`) {
        case 'GET /system/config/document-help':
          return { success: true, result: {} }
        case 'GET /system/config/paths':
          return { success: true, result: { 'base-path': 'https://platform.example/' } }
        case 'POST /application/_query':
          return { success: true, result: { data: application ? [application] : [] } }
        case 'GET /application/corp':
          api.details++
          if (api.failDetail) throw Error('Application unavailable')
          return { success: true, result: application }
        case 'POST /application':
        case 'PUT /application/corp': {
          writes.push({ method, body })
          if (method === 'POST' && writes.length === 1) return firstSave.promise
          const previous = application?.sso.userSync
          application = { ...structuredClone(body), id: 'corp' }
          const client = application.sso.configuration.oidc.client
          delete client.clientSecret
          const sync = application.sso.userSync
          delete sync.hasSecret
          if (!sync.clientSecret && previous?.clientSecret && sync.authType !== 'reuse_sso_credentials') {
            assert.equal(sync.authType, previous.authType)
            assert.equal(sync.provider, previous.provider)
            const fields = ['usersUrl']
            if (sync.fetchGroups) fields.push('groupsUrl')
            if (sync.fetchRoles) fields.push('rolesUrl')
            if (sync.authType === 'oauth2_client_credentials') fields.push('tokenUrl')
            for (const key of fields) assert.equal(new URL(sync[key]).origin, new URL(previous[key] || previous.usersUrl).origin)
            sync.clientSecret = previous.clientSecret
          }
          client.secretRef = 'saved-ref'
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
  basic: '基础信息', credentials: '单点登录凭据',
  accountBinding: '账号绑定规则', defaultPermissions: '默认权限分配',
}

async function expectSection(page, key) {
  const step = page.locator(`.login-save [data-steps="sso"] [data-step="${key}"]`)
  await expect(step).toContainText(sections[key])
  await expect(step).toHaveClass(/ant-steps-item-active/)
  await expect(page.locator(`[data-section="${key}"]`)).toBeVisible()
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

function expectReusePayload(config) {
  assert.equal(config.authType, 'reuse_sso_credentials')
  assert.equal(config.usersUrl, 'https://user-sync.example/scim/v2/Users')
  assert.equal(config.scope, 'scim.read')
  assert.equal(config.tokenUrl, '')
  assert.equal(config.clientId, '')
  assert.equal(config.clientSecret, undefined)
  assert.equal(config.hasSecret, false)
}

async function previewUserSync(page, width, stage) {
  const userSync = page.locator('.login-save__columns--sync .login-save__stepper')
  await userSync.locator('[data-step="members"]').click()
  await expect(userSync.locator('.user-sync-samples')).toHaveCount(0)
  await userSync.getByRole('button', { name: '测试连接并预览' }).click()
  await expect(userSync.getByRole('status')).toContainText('连接成功')
  const table = userSync.locator('.user-sync-samples')
  await expect(table.locator('thead th')).toHaveText(['绑定主键', '姓名', '用户名', '组织', '邮箱', '状态'])
  const rows = table.locator('tr.ant-table-row')
  await expect(rows).toHaveCount(3)
  await table.scrollIntoViewIfNeeded()
  await capture(page, stage)
  await expect(rows.first().locator('td')).toHaveText(['ext-u-100086', '张*', 'z***', /^(未配置|平台研发部)$/, 'z***', '在职'])
  await expect(table).not.toContainText(/张三|李雯|王洋|zhangsan|liwen|wangyang|@example\.com/)
  await expectLayout(page, '.login-save, .login-save__scroll, [data-section], .user-sync-samples, .sticky-action-bar')
  if (width === 1440) {
    const cardWidth = (await userSync.locator('[data-section="preview"]').boundingBox()).width
    assert.ok((await table.boundingBox()).width > cardWidth * 0.9)
    await expectLayout(page, '.user-sync-samples .ant-table-content')
  }
}

async function checkLogin(context, width) {
  const api = applicationApi()
  const page = await openPage(context, width, login, api.request)
  const list = page.locator('.third-party-login-page')
  const form = page.locator('.login-save')
  const nav = form.locator('[data-steps="sso"] [data-step]')
  const ssoStep = key => form.locator(`[data-steps="sso"] [data-step="${key}"]`).click()
  const tab = label => form.locator('.ant-tabs-tab').filter({ hasText: label })
  const card = key => form.locator(`[data-section="${key}"]`)
  const credentials = card('credentials')
  const userSync = form.locator('.login-save__columns--sync .login-save__stepper')
  const step = key => userSync.locator(`[data-step="${key}"]`).click()
  const loginField = field => credentials.locator(`input[id$="_${field}"]`)
  const field = key => userSync.locator(`input[id$="userSync_${key}"]`)
  const authType = userSync.locator('.ant-form-item').filter({ hasText: '服务端鉴权方式' }).locator('.ant-select')
  const oidcAuth = credentials.locator('.ant-form-item').filter({ hasText: '客户端认证方式' }).locator('.ant-select')
  const sync = userSync.getByRole('switch', { name: '启用外部通讯录', exact: true })
  const expectReuseFields = async () => {
    await step('connection')
    await expect(authType.locator('.ant-select-selection-item')).toHaveText(reuse)
    const labels = userSync.locator('.ant-form-item-label')
    await expect(labels.getByText('通讯录授权范围', { exact: true })).toBeVisible()
    await expectSameRow(authType, field('scope'))
    for (const key of ['tokenUrl', 'clientId', 'clientSecret']) await expect(field(key)).toHaveCount(0)
    await step('groups')
    await expect(userSync.getByText('同步外部组织/组', { exact: true })).toBeVisible()
    await step('members')
    await expect(labels.getByText('用户接口地址', { exact: true })).toBeVisible()
  }
  const enableUserSync = async () => {
    await tab('外部通讯录').click()
    await expect(sync).not.toBeChecked()
    await sync.click()
    await expectReuseFields()
    const expandBtn = card('members').getByRole('button', { name: '调整字段映射' })
    if (await expandBtn.isVisible()) await expandBtn.click()
    const options = userSync.locator('.user-sync-options .ant-form-item-label')
    await expect(options).toHaveText(['外部唯一标识字段', '检索模式'])
    await expectSameRow(options.nth(0), options.nth(1))
    await expect(field('groupsUrl')).toHaveCount(0)
    await expect(field('rolesUrl')).toHaveCount(0)
    await field('usersUrl').scrollIntoViewIfNeeded()
    await capture(page, 'scim-reuse')
  }
  const fillUserSync = async () => {
    await step('members')
    await field('usersUrl').fill('https://user-sync.example/scim/v2/Users')
    await step('connection')
    await field('scope').fill('scim.read')
  }
  const fillIndependent = async () => {
    await step('connection')
    await selectOption(authType, independent)
    await expectSameRow(field('clientId'), field('clientSecret'))
    await field('tokenUrl').fill('https://user-sync.example/token')
    await field('clientId').fill('user-sync-client')
    await field('clientSecret').fill('user-sync-test-only')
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
    await list.locator('.method-segmented').getByText(method, { exact: true }).click()
    await list.locator('.config-toolbar').getByRole('button', { name: /新增/ }).click()
    await expect(form.getByText('新增单点登录', { exact: true })).toBeVisible()
    await expect(back.locator('.anticon-arrow-left svg')).toBeVisible()
    assert.deepEqual(await route(), { method: method.toLowerCase() })
    await expect(card('basic').getByRole('radio', { name: method })).toBeChecked()
    await expect(nav.locator('.login-save__step-title > span:first-child')).toHaveText(Object.values(sections))
    await expect(form.locator('.ant-tabs-tab')).toHaveCount(2)
  }

  await expect(list.locator('.method-segmented .method-segmented__item > span:first-child')).toHaveText(['全部方式', ...methods])
  await list.locator('.cloud-empty').getByRole('button', { name: '新增配置' }).click()
  await expect(name).toBeVisible()
  assert.deepEqual(await route(), {})
  await expect(card('basic').locator('.method-picker__label')).toHaveText(methods)
  await expect(card('basic').getByRole('radio', { name: 'OAuth2' })).toBeChecked()
  await expect(nav.locator('.login-save__step-title > span:first-child')).toHaveText(Object.values(sections))
  await expectBasicLayout()
  await capture(page, 'default-oauth2')
  for (const method of ['微信', '钉钉']) {
    await card('basic').getByText(method, { exact: true }).click()
    await expect(nav.locator('.login-save__step-title > span:first-child')).toHaveText([sections.basic, sections.credentials, sections.accountBinding, sections.defaultPermissions])
    await expect(form.locator('.ant-tabs')).toHaveCount(0)
    await expect(card('userSync')).toHaveCount(0)
    await expectLayout(page, '.login-save, .login-save__scroll, [data-section]')
  }
  await expect(back.locator('.anticon-arrow-left svg')).toBeVisible()
  await back.click()
  await create('OAuth2')
  await ssoStep('credentials')
  await expect(card('credentials')).toContainText('开启自定义参数回调')
  await enableUserSync()
  await fillUserSync()
  await step('members')
  await userSync.getByRole('button', { name: '测试连接并预览' }).click()
  await expect(userSync.getByRole('status')).toHaveClass(/ant-alert-error/)
  await expect(userSync.getByRole('status').locator('.ant-alert-message')).toHaveText('连接失败，请检查通讯录接口地址和单点登录凭据。')
  await expect(userSync.locator('.user-sync-samples')).toHaveCount(0)
  await capture(page, 'missing-sso')
  await tab('单点登录').click()
  await ssoStep('credentials')
  await loginField('authorizationUrl').fill('https://login.example/authorize')
  await loginField('tokenUrl').fill('https://login.example/token')
  await loginField('userInfoUrl').fill('https://login.example/userinfo')
  await loginField('clientId').fill('oauth-client')
  await loginField('secret').fill('oauth-test-only')
  await loginField('userIdField').fill('sub')
  await tab('外部通讯录').click()
  await step('members')
  await expect(userSync.getByRole('status')).toHaveCount(0)
  await previewUserSync(page, width, 'oauth2-preview')
  const roles = userSync.getByRole('switch', { name: '同步外部角色' })
  const preview = userSync.getByRole('status')
  await expect(preview).toHaveClass(/ant-alert-success/)
  await expect(preview).not.toContainText('角色接口连接失败')
  await step('groups')
  await roles.click()
  await field('rolesUrl').fill('https://user-sync.example/scim/v2/Roles')
  await previewUserSync(page, width, 'roles-enabled')
  await expect(preview).toContainText('审核员 (9)')
  await step('groups')
  await field('rolesUrl').fill('http://example.com/Roles')
  await step('members')
  await userSync.getByRole('button', { name: '测试连接并预览' }).click()
  await expect(userSync.locator('[data-step="groups"]')).toHaveClass(/ant-steps-item-active/)
  await expect(userSync.locator('.ant-form-item').filter({ hasText: '角色接口地址' }).locator('.ant-form-item-explain-error')).toContainText('完整 HTTPS')
  await field('rolesUrl').fill('https://roles-fail.example.com/Roles')
  await previewUserSync(page, width, 'roles-error')
  await expect(preview).toHaveClass(/ant-alert-warning/)
  await expect(preview).toContainText('角色接口连接失败')
  await expect(preview).toContainText('https://roles-fail.example.com/Roles')
  await step('groups')
  await field('rolesUrl').fill('https://user-sync.example/scim/v2/Roles')
  const groups = userSync.getByRole('switch', { name: '同步外部组织/组' })
  await step('groups')
  await groups.click()
  await expect(field('groupsUrl')).toHaveAttribute('placeholder', /\/Groups/)
  await field('groupsUrl').fill('/../invalid')
  await step('members')
  await userSync.getByRole('button', { name: '测试连接并预览' }).click()
  await expect(userSync.locator('[data-step="groups"]')).toHaveClass(/ant-steps-item-active/)
  await expect(userSync.locator('.ant-form-item').filter({ hasText: '组织接口地址' }).locator('.ant-form-item-explain-error')).toContainText('完整 HTTPS')
  await field('groupsUrl').fill('https://groups-fail.example.com/Groups')
  await previewUserSync(page, width, 'groups-error')
  await expect(userSync.getByRole('status')).toContainText('组织接口连接失败')
  await expect(preview).toHaveClass(/ant-alert-warning/)
  await expect(preview).toContainText('审核员 (9)')
  await expect(userSync.getByRole('status')).toContainText('https://groups-fail.example.com/Groups')
  await step('groups')
  await field('groupsUrl').fill('https://user-sync.example/scim/v2/Organizations')
  await previewUserSync(page, width, 'groups-ok')
  await expect(userSync.getByRole('status')).toContainText('组织样本')
  await expect(userSync.getByRole('status')).toContainText('平台研发部 (6)')
  await expect(preview).toHaveClass(/ant-alert-success/)
  await step('groups')
  await roles.click()
  await expect(field('rolesUrl')).toHaveCount(0)
  await groups.click()
  await expect(field('groupsUrl')).toHaveCount(0)
  await fillIndependent()
  await previewUserSync(page, width, 'independent-preview')
  await step('connection')
  await selectOption(authType, '访问令牌（Bearer Token）')
  for (const key of ['tokenUrl', 'clientId', 'scope']) await expect(field(key)).toHaveCount(0)
  await expect(field('clientSecret')).toHaveValue('')
  await field('clientSecret').fill('bearer-test-only')
  await previewUserSync(page, width, 'bearer-preview')
  await step('groups')
  await groups.click()
  await field('groupsUrl').fill('https://gitee.com/api/v5/user/orgs')
  await addGroupVariable(card('groups'), 'login')
  await step('members')
  await field('usersUrl').fill('https://gitee.com/api/v5/orgs/')
  await card('members').getByRole('button', { name: '插入变量' }).click()
  await page.locator('.variable-picker-popover--users:visible .variable-tag').filter({ hasText: '{groupId}' }).click()
  await expect(field('usersUrl')).toHaveValue('https://gitee.com/api/v5/orgs/{groupId}')
  await field('usersUrl').fill('https://gitee.com/api/v5/orgs/{groupId}/members?page={page}&per_page={pageSize}')
  for (const [label, token] of [['查询参数令牌', 'access_token'], ['请求头令牌', 'X-Api-Key']]) {
    await step('connection')
    await selectOption(authType, label)
    await expect(field('tokenParamName')).toHaveAttribute('placeholder', token)
    await expect(field('clientSecret')).toHaveAttribute('type', 'password')
    await expect(field('clientSecret')).toHaveValue('')
    await field('tokenParamName').fill(token)
    await field('clientSecret').fill('test-only')
    await previewUserSync(page, width, token)
  }
  await step('connection')
  await selectOption(authType, independent)
  await expect(field('clientSecret')).toHaveValue('')
  await form.getByRole('button', { name: /^取\s*消$/ }).click()
  await create('OIDC')
  await expectBasicLayout()
  await expect(callback).toHaveAttribute('placeholder', '保存后生成')
  await ssoStep('accountBinding')
  await expect(card('accountBinding')).toContainText('首次登录自动建号')
  await capture(page, 'create')
  await enableUserSync()
  await tab('单点登录').click()
  const headerTop = (await back.boundingBox()).y
  const footerTop = (await save.boundingBox()).y
  for (const key of ['basic', 'credentials', 'accountBinding', 'defaultPermissions']) {
    await ssoStep(key)
    await expectSection(page, key)
    await expect(back).toBeInViewport({ ratio: 1 })
    await expect(save).toBeInViewport({ ratio: 1 })
    assert.ok(Math.abs((await back.boundingBox()).y - headerTop) < 2)
    assert.ok(Math.abs((await save.boundingBox()).y - footerTop) < 2)
  }
  await save.click()
  await expectSection(page, 'basic')
  for (const [key, label] of Object.entries(sections)) {
    if (key === 'defaultPermissions') continue
    await expect(nav.filter({ hasText: label }).locator('.ant-badge-count, .ant-badge-dot')).toBeVisible()
  }
  await expect(card('basic').locator('.ant-form-item-has-error').first()).toBeVisible()
  await expect(tab('外部通讯录').locator('.ant-badge-count, .ant-badge-dot')).toBeVisible()
  await capture(page, 'errors')
  await name.fill('集团登录')
  await save.click()
  await expectSection(page, 'credentials')
  assert.equal(api.writes.length, 0)
  await selectOption(oidcAuth, '无密钥（none）')
  await expect(loginField('secret')).toHaveCount(0)
  await tab('外部通讯录').click()
  await step('connection')
  await expect(authType.locator('.ant-select-selection-item')).toHaveText(independent)
  await expect(userSync.getByText('OIDC 免密登录无法复用凭据。', { exact: true })).toBeVisible()
  await expect(field('clientSecret')).toBeVisible()
  await authType.locator('.ant-select-selector').click()
  await expect(page.locator('.ant-select-dropdown:visible .ant-select-item-option').filter({ hasText: reuse }))
    .toHaveClass(/ant-select-item-option-disabled/)
  await capture(page, 'oidc-none')
  await page.keyboard.press('Escape')
  await tab('单点登录').click()
  await selectOption(oidcAuth, 'HTTP Basic 认证')
  await tab('外部通讯录').click()
  await step('connection')
  await selectOption(authType, reuse)
  await expectReuseFields()
  await tab('单点登录').click()
  await ssoStep('credentials')
  await loginField('issuer').fill('https://issuer.example')
  await loginField('clientId').fill('corp-client')
  await loginField('secret').fill('login-test-only')
  await save.click()
  await expectSection(page, 'accountBinding')
  const permissions = card('defaultPermissions')
  const autoCreate = card('accountBinding').getByRole('switch')
  const prefix = form.getByPlaceholder('请输入用户名前缀')
  const password = form.getByPlaceholder('请输入默认密码')
  await prefix.fill('staff_')
  await password.fill('DraftTest123')
  await save.click()
  await expect(tab('外部通讯录')).toHaveClass(/ant-tabs-tab-active/)
  await fillUserSync()
  await step('groups')
  await groups.click()
  await field('groupsUrl').fill('https://user-sync.example/scim/v2/Organizations')
  await roles.click()
  await field('rolesUrl').fill(' https://user-sync.example/scim/v2/Roles ')
  await previewUserSync(page, width, 'preview')
  await tab('单点登录').click()
  await ssoStep('accountBinding')
  await autoCreate.click()
  await expect(prefix).toHaveCount(0)
  await expect(password).toHaveCount(0)
  await ssoStep('defaultPermissions')
  await expect(permissions).toContainText('角色与组织均非必填')
  await expect(permissions.locator('.ant-form-item-required, .ant-form-item-has-error')).toHaveCount(0)
  await expect(permissions.locator('.ant-form-item-label')).toHaveText(['默认角色', '所属组织'])
  await expect(nav.locator('.login-save__step-title > span:first-child')).toHaveText(Object.values(sections))
  await ssoStep('accountBinding')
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
  await ssoStep('basic')
  await expect(name).toHaveValue('集团登录')
  await tab('外部通讯录').click()
  await step('groups')
  await expect(field('rolesUrl')).toHaveValue(' https://user-sync.example/scim/v2/Roles ')
  await expect(save).toBeEnabled()
  await expect(save).not.toHaveClass(/ant-btn-loading/)
  await capture(page, 'save-failed')
  await save.click()
  await expect(page.getByText('保存成功', { exact: true })).toBeVisible()
  await expect(list.getByText('集团登录', { exact: true })).toBeVisible()
  await expect(list.locator('tbody').getByText('外部通讯录', { exact: true })).toBeVisible()
  assert.deepEqual(api.writes.map(write => write.method), ['POST', 'POST'])
  assert.deepEqual(api.writes[0].body, api.writes[1].body)
  const payload = api.writes[1].body
  assert.equal(payload.sso.configuration.type, 'oidc')
  assert.equal(payload.sso.configuration.oidc.client.clientId, 'corp-client')
  assert.equal(payload.sso.autoCreateUser, false)
  assert.equal(payload.sso.userSync.enabled, true)
  assert.equal(payload.sso.userSync.fetchGroups, true)
  assert.equal(payload.sso.userSync.groupsUrl, 'https://user-sync.example/scim/v2/Organizations')
  assert.equal(payload.sso.userSync.fetchRoles, true)
  assert.equal(payload.sso.userSync.rolesUrl, 'https://user-sync.example/scim/v2/Roles')
  expectReusePayload(payload.sso.userSync)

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
  await tab('外部通讯录').click()
  await expect(sync).toBeChecked()
  await expectReuseFields()
  await step('connection')
  await expect(field('scope')).toHaveValue('scim.read')
  await step('groups')
  await expect(field('groupsUrl')).toHaveValue('https://user-sync.example/scim/v2/Organizations')
  await expect(page.locator('.ant-message-notice')).toHaveCount(0)
  await capture(page, 'edit')
  await previewUserSync(page, width, 'edit-reuse')
  await tab('单点登录').click()
  await ssoStep('basic')
  await name.fill('集团登录新版')
  await save.click()
  await expect(list.getByText('集团登录新版', { exact: true })).toBeVisible()
  assert.equal(api.writes[2].method, 'PUT')
  const update = api.writes[2].body
  assert.equal(update.sso.configuration.oidc.client.secretRef, 'saved-ref')
  assert.equal(update.sso.configuration.oidc.client.clientSecret, undefined)
  expectReusePayload(update.sso.userSync)
  await edit.click()
  await tab('外部通讯录').click()
  await fillIndependent()
  await save.click()
  await expect(list).toBeVisible()
  const saved = api.writes[3].body.sso.userSync
  assert.equal(saved.authType, 'oauth2_client_credentials')
  assert.equal(saved.clientId, 'user-sync-client')
  assert.equal(saved.clientSecret, 'user-sync-test-only')
  await edit.click()
  await tab('外部通讯录').click()
  await expect(retained).toHaveCount(2)
  await expect(authType.locator('.ant-select-selection-item')).toHaveText(independent)
  await expect(field('clientId')).toHaveValue('user-sync-client')
  await expect(field('clientSecret')).toHaveValue('')
  await previewUserSync(page, width, 'edit-independent')
  await save.click()
  await expect(list).toBeVisible()
  const retainedSync = { ...saved }
  delete retainedSync.clientSecret
  assert.deepEqual(api.writes[4].body.sso.userSync, retainedSync)
  await edit.click()
  await tab('外部通讯录').click()
  await step('members')
  await field('usersUrl').fill('https://other.example/scim')
  await step('connection')
  await expect(field('clientSecret')).toHaveValue('')
  await sync.click()
  await save.click()
  await expect(list).toBeVisible()
  await expect(list.locator('tbody').getByText('外部通讯录', { exact: true })).toHaveCount(0)
  assert.equal(api.writes[5].body.sso.userSync.enabled, false)
  assert.deepEqual(api.writes[5].body.sso.userSync, { ...retainedSync, enabled: false })
  api.failDetail = true
  await edit.click()
  await expect(page.locator('.ant-result')).toContainText('配置详情加载失败')
  await expect(save).toHaveCount(0)
  await page.locator('.ant-result').getByRole('button').click()
  await expect(list).toBeVisible()
  assert.equal(api.details, 5)
  assert.deepEqual(api.writes.map(write => write.method), ['POST', 'POST', 'PUT', 'PUT', 'PUT', 'PUT'])
  for (const { body } of api.writes) assert.equal(body.configurations?.directory, undefined)
}

async function openProvisioning(context, width) {
  const channel = (id, name, type, userSync) => ({
    id, name, provider: 'third-party', state: 'enabled',
    sso: { configuration: { type }, usernamePrefix: `${id}_`, userSync },
  })
  const applications = [
    channel('corp', '集团统一认证', 'oidc', { enabled: true, usersUrl: 'https://corp.example/scim/Users' }),
    channel('dev', '研发平台认证', 'oauth2', { enabled: true, fetchGroups: true, fetchRoles: true, usersUrl: 'https://fail-once.example.com/scim/v2/Users', groupsUrl: 'https://dev.example/Groups', rolesUrl: 'https://dev.example/Roles' }),
    channel('partner', '伙伴门户认证', 'oidc', { enabled: false }),
    channel('exact', '精准查询渠道', 'oauth2', { enabled: true, fetchRoles: true, usersUrl: 'https://example.com/Users', rolesUrl: 'https://example.com/Roles', queryMode: 'exact_lookup' }),
  ]
  const submissions = []
  const page = await openPage(context, width, syncPage, async (method, url, body) => {
    if (method === 'POST' && url.endsWith('/_pre-provision')) {
      submissions.push({ url, ...body })
      return
    }
    if (method === 'GET' && url.startsWith('/user/third-party/user-sync/') && url.endsWith('/bindings')) {
      return { success: true, result: { current: {}, others: {} } }
    }
    if (url === '/user/detail/types') return { success: true, result: [] }
    if (method === 'POST' && url === '/application/_query') return { success: true, result: { data: applications } }
    throw Error('offline')
  })
  const button = name => page.getByRole('button', { name })
  const batch = button('批量操作')
  await expect(button('同步用户')).toHaveCount(0)
  await batch.hover()
  await expect(page.locator('.ant-dropdown:visible .ant-dropdown-menu-item')).toHaveText(['批量导入', '批量导出', '同步用户'])
  await button('同步用户').click()
  await expect(page.locator('h1')).toHaveText('同步用户')
  assert.equal(await page.evaluate(() => window.router.currentRoute.value.name), 'system/User/Sync')
  const counts = page.locator('.ant-segmented-item .count')
  await expect(counts).toHaveText(['36', '34', '2'])
  await expect(page.locator('.sync-page tr.ant-table-row')).toHaveCount(12)
  await expect(page.locator('.ant-pagination-options-quick-jumper')).toHaveCount(0)
  return { page, submissions, button, batch, counts }
}

async function checkProvisioning(context, width) {
  const { page, submissions, button, batch, counts } = await openProvisioning(context, width)
  const text = label => page.getByText(label, { exact: true })
  const row = key => page.locator(`.sync-page tr[data-row-key="${key}"]`)
  const drawer = page.locator('.drawer-shell')
  const provisionRows = drawer.locator('.provision-table .ant-table-row')
  const usernames = provisionRows.locator('.username')
  const syncFilter = field => page.locator(`.sync-toolbar .test-condition-filter [data-field="${field}"]`)
  const keyword = drawer.locator('.provision-filter [data-field="keyword"]')
  const organizations = drawer.locator('input[name="syncExternalOrganizations"]')
  const roles = drawer.locator('input[name="syncExternalRoles"]')
  const select = async (control, label) => {
    await control.locator('.ant-select-selector').click()
    await page.locator('.ant-select-dropdown:visible').getByText(label, { exact: true }).click()
  }
  await expect(row('corp::ext-u-100089').getByRole('checkbox')).toBeEnabled()
  await expect(row('corp::ext-u-100089').getByRole('button', { name: '调整权限' })).toBeVisible()
  await expect(row('corp::ext-u-100090').getByRole('checkbox')).toBeDisabled()
  await expect(page.locator('.sync-page__header')).toContainText(/最近拉取时间.*\d{4}-\d{2}-\d{2}/)
  await expectLayout(page, '.sync-page, .sync-toolbar, .table-area')
  await capture(page, 'sync')
  await expect(page.locator('.sync-page th.external-role')).toHaveText('外部角色')
  await expect(row('corp::ext-u-100086').locator('td.external-role')).toHaveText('-')
  await page.evaluate(() => window.setLocale('ja'))
  const heading = page.locator('.sync-page th.external-role')
  await expect(heading).toHaveText('外部ロール')
  await expectLayout(page, '.sync-page, .sync-toolbar, .table-area, th.external-role')
  assert.equal(await heading.evaluate(element => getComputedStyle(element).whiteSpace), 'nowrap')
  await page.evaluate(() => window.setLocale('zh'))
  const table = page.locator('.sync-page .ant-table-body')
  if (width === 960) assert.ok(await table.evaluate(element => element.scrollWidth > element.clientWidth))
  await page.locator('.ant-pagination-next').click()
  await expect(row('dev::ext-u-100086').locator('td.external-role')).toHaveText('审核员')
  await syncFilter('roleId').selectOption({ label: '审核员' })
  await expect(counts).toHaveText(['9', '9', '0'])
  await expect(page.locator('.sync-page tr.ant-table-row')).toHaveCount(9)
  await syncFilter('channelId').selectOption({ label: '集团统一认证' })
  await expect(syncFilter('roleId')).toHaveCount(0)
  await expect(counts).toHaveText(['18', '17', '1'])
  await row('corp::ext-u-100086').getByRole('button', { name: /同\s*步/ }).click()
  await expect(organizations).toBeDisabled()
  await expect(roles).toBeDisabled()
  await drawer.getByRole('button', { name: /取\s*消/ }).click()
  await syncFilter('channelId').selectOption('')
  await expect(counts).toHaveText(['36', '34', '2'])
  await button('重新拉取').click()
  await expect(page.locator('.failures, .ant-message-warning')).toHaveCount(0)
  await expect(row('corp::ext-u-100086')).toBeVisible()
  await capture(page, 'sync-failure')
  const segments = page.locator('.ant-segmented-item')
  await segments.nth(2).click()
  await expect(page.locator('.sync-page tr.ant-table-row')).toHaveCount(2)
  await expect(counts).toHaveText(['36', '34', '2'])
  await segments.first().click()
  await row('corp::ext-u-100086').getByRole('checkbox').check()
  await row('corp::ext-u-100087').getByRole('checkbox').check()
  await row('corp::ext-u-100091').getByRole('checkbox').check()
  await page.locator('.ant-pagination-next').click()
  await row('dev::ext-u-100086').getByRole('checkbox').check()
  await expect(page.locator('.sync-page .sab-hint')).toContainText('已选 4 人（来自 2 个渠道）')
  await syncFilter('channelId').selectOption({ label: '研发平台认证' })
  await expect(counts).toHaveText(['18', '17', '1'])
  await expect(row('dev::ext-u-100086').getByRole('checkbox')).toBeChecked()
  await syncFilter('groupId').selectOption({ label: '平台研发部' })
  await expect(counts).toHaveText(['6', '5', '1'])
  const search = syncFilter('keyword')
  await search.fill('ext-u-100086')
  await search.press('Enter')
  await expect(counts).toHaveText(['1', '1', '0'])
  await button('同步到平台').click()
  await expect(provisionRows).toHaveCount(4)
  await expect.poll(() => usernames.evaluateAll(inputs => inputs.map(input => input.value).sort()))
    .toEqual(['corp_liuyang', 'corp_liwen', 'corp_zhangsan', 'dev_zhangsan'])
  await keyword.fill('刘洋')
  await expect(provisionRows).toHaveCount(1)
  await expect(button('应用到当前筛选 1 人')).toBeDisabled()
  await expect(usernames).toHaveValue('corp_liuyang')
  await keyword.fill('张三')
  await expect(provisionRows).toHaveCount(2)
  await keyword.clear()
  await expect(provisionRows).toHaveCount(4)
  await expect(organizations).not.toBeChecked()
  await expect(roles).not.toBeChecked()
  await expect(drawer.locator('.sync-options-bar__note')).toHaveCount(0)
  await roles.check()
  await expect(organizations).not.toBeChecked()
  await expect(drawer.locator('.sync-options-bar__note')).toContainText('增量合并')
  await organizations.check()
  await expectLayout(page, '.drawer-shell, .drawer-body, .drawer-foot')
  await select(drawer.locator('.batch-bar .org-list-warp'), '平台组织')
  await drawer.locator('.batch-bar__title').click()
  await expect(button('确认同步')).toBeDisabled()
  await expect(drawer.locator('.batch-bar__head .pending')).toBeVisible()
  await drawer.locator('.batch-bar .role-list-warp .ant-select-selector').click()
  await page.locator('.ant-select-dropdown:visible .ant-select-tree-switcher_close').click()
  await page.locator('.ant-select-dropdown:visible').getByText('平台角色', { exact: true }).click()
  await drawer.locator('.batch-bar__title').click()
  await button('应用到全部 4 人').click()
  await expect(button('确认同步')).toBeEnabled()
  await expect(provisionRows.last().locator('.org-list-warp')).toContainText('平台组织')
  await expect(provisionRows.last().locator('.role-list-warp')).toContainText('平台角色')
  await capture(page, 'sync-confirm')
  await button('确认同步').click()
  await expect(text('成功 3 人，失败 1 人')).toBeVisible()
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
  await expect(provisionRows).toHaveCount(1)
  await expect(usernames).toHaveValue('corp_liuyang')
  await usernames.fill('corp_liuyang2')
  await button('确认同步').click()
  await expect(text('成功 1 人，失败 0 人')).toBeVisible()
  assert.deepEqual(submissions[2].items.map(item => item.externalUserId), ['ext-u-100091'])
  assert.equal(submissions[2].items[0].username, 'corp_liuyang2')
  assert.deepEqual(submissions[2].items[0].orgIdList, ['org'])
  assert.deepEqual(submissions[2].items[0].roleIdList, ['role'])
  assert.equal(submissions[2].syncExternalOrganizations, true)
  assert.equal(submissions[2].syncExternalRoles, true)
  await button('完成并关闭').click()
  await expect(counts).toHaveText(['1', '0', '1'])
  await expect(row('dev::ext-u-100086')).toContainText('已同步')
  await expect(row('dev::ext-u-100086')).toContainText('dev_zhangsan')
  await expect(row('dev::ext-u-100086').getByRole('button', { name: '调整权限' })).toBeVisible()
  await expect(row('dev::ext-u-100086').getByRole('checkbox')).toBeEnabled()
  await expect(page.locator('.sync-page .sticky-action-bar')).toHaveCount(0)
  await search.fill('not-a-user')
  await search.press('Enter')
  await expect(counts).toHaveText(['0', '0', '0'])
  await expect(page.locator('.jtable-pagination')).toHaveCount(0)
  await search.fill('zhouyu')
  await search.press('Enter')
  await row('dev::dev-ext-u-100094').getByRole('button', { name: /同\s*步/ }).click()
  await expect(provisionRows).toHaveCount(1)
  await drawer.getByRole('button', { name: /取\s*消/ }).click()

  // 1-step manual bind existing accounts flow
  await button('手工录入 / 精准查找').click()
  await expect(drawer).toContainText('点击下方渠道直接进入')
  await expectLayout(page, '.drawer-shell, .channel-picker')
  await drawer.locator('.channel-row').filter({ hasText: '伙伴门户认证' }).click()
  await expect(drawer).toContainText('回调返回的身份标识')
  await expect(drawer.getByRole('button', { name: '去开启外部通讯录' })).toBeVisible()
  const bindRows = drawer.locator('.bind-table tr.ant-table-row')
  const zhangyuRow = bindRows.filter({ hasText: 'zhangyu' })
  const linfengRow = bindRows.filter({ hasText: 'linfeng' })
  await zhangyuRow.locator('input').fill('partner-1')
  await linfengRow.locator('input').fill('partner-1')
  await expect(drawer.locator('.duplicate-tip')).toHaveCount(2)
  await expect(button('确认绑定')).toBeDisabled()
  await linfengRow.locator('input').fill('')
  await expect(button('确认绑定')).toBeEnabled()
  await button('确认绑定').click()
  await expect(drawer).toContainText('已同步 · zhangyu')
  assert.equal(submissions[3].items[0].mode, 'bind_existing')
  assert.equal(submissions[3].items[0].targetUserId, 'u-existing-01')
  assert.equal(submissions[3].syncExternalOrganizations, false)
  assert.equal(submissions[3].syncExternalRoles, false)
  await button('完成并关闭').click()

  // 1-step manual create accounts flow
  await button('手工录入 / 精准查找').click()
  await drawer.locator('.channel-row').filter({ hasText: '伙伴门户认证' }).click()
  await drawer.getByText('新建并绑定账号', { exact: true }).click()
  await drawer.getByRole('button').filter({ hasText: '添加外部用户' }).click()
  const manualRows = drawer.locator('tr.ant-table-row')
  for (const entry of await manualRows.all()) {
    await entry.locator('input').nth(0).fill('partner-new-1')
    await entry.locator('input').nth(1).fill('Alice')
  }
  await expect(drawer.locator('.duplicate')).toHaveCount(2)
  await expect(button('确认创建')).toBeDisabled()
  await manualRows.last().locator('button').click()
  await expect(button('确认创建')).toBeEnabled()
  await button('确认创建').click()
  await expect(drawer).toContainText('已同步 · partner_partner-new-1')
  assert.equal(submissions[4].items[0].mode, 'create')
  assert.equal(submissions[4].items[0].externalUserId, 'partner-new-1')
  assert.equal(submissions[4].syncExternalOrganizations, false)
  assert.equal(submissions[4].syncExternalRoles, false)
  await button('完成并关闭').click()

  // Exact lookup flow
  await button('手工录入 / 精准查找').click()
  await select(drawer.locator('.ant-select').first(), '精准查询渠道')
  await expect(drawer).toContainText('外部唯一标识字段：')
  await expect(drawer).toContainText('尚未添加待同步人员')
  const term = page.getByPlaceholder('输入完整的用户名、邮箱或外部唯一标识')
  await term.fill('zhang')
  await button('查询并加入').click()
  await expect(drawer).toContainText('未找到匹配的外部用户')
  await term.fill('zhangsan@example.com')
  await button('查询并加入').click()
  await expect(drawer.locator('tr.ant-table-row')).toHaveCount(1)
  await button('下一步').click()
  await expect(organizations).toBeDisabled()
  await expect(roles).not.toBeChecked()
  await roles.check()
  await button('确认同步').click()
  await expect(drawer).toContainText('已同步 · exact_zhangsan')
  assert.equal(submissions[5].syncExternalOrganizations, false)
  assert.equal(submissions[5].syncExternalRoles, true)
  assert.deepEqual(submissions[5].items[0].orgIdList, [])
  assert.deepEqual(submissions[5].items[0].roleIdList, [])
  await button('完成并关闭').click()
  await button('返回用户管理').click()
  await expect(batch).toBeVisible()
  await page.evaluate(() => { window.denied = true; return window.router.push('/Sync') })
  await expect(page.locator('.ant-result-403')).toContainText('没有新增用户的权限')
  await expect(page.locator('.sync-page')).toHaveCount(0)
}

async function addGroupVariable(groups, path) {
  await groups.getByRole('button', { name: '新增变量' }).click()
  await groups.getByPlaceholder('变量名').fill('groupId')
  await groups.locator('.variable-row .ant-select input').fill(path)
  await groups.locator('.variable-row .ant-select input').press('Tab')
}

test('directory health: hover the failed channel and open its external directory tab', async context => {
  const api = applicationApi({
    id: 'corp', provider: 'third-party', name: '集团登录', state: 'enabled',
    sso: {
      configuration: { type: 'oidc', oidc: { client: { secretRef: 'saved-ref' } } },
      userSync: { enabled: true, usersUrl: 'https://corp.example/users', authType: 'bearer_token', clientSecret: 'fixture-only' },
    },
  })
  const error = 'HTTP 403 Forbidden: insufficient scope https://corp.example/users'
  let checks = 0
  const page = await openPage(context, 960, login, (method, url, body) => {
    if (url !== '/user/third-party/user-sync/channels') return api.request(method, url, body)
    const health = ++checks === 1 ? { status: 'unknown' } : { status: 'failed', error }
    return { success: true, result: [{ id: 'corp', userSync: { enabled: true }, health }] }
  })
  const icon = page.locator('.entry-sync-error-icon')
  await icon.hover()
  await expect(page.locator('.ant-tooltip:visible')).toContainText('外部通讯录无法访问')
  await expect(page.locator('.entry-sync-detail')).toHaveText(error)
  await capture(page, 'directory-health')
  await icon.click()
  await expect(page.locator('.ant-tabs-tab-active')).toContainText('外部通讯录')
  assert.deepEqual(await page.evaluate(() => window.router.currentRoute.value.query), { id: 'corp', tab: 'userSync' })
})

test('user sync variable insertion across endpoints', async context => {
  const api = applicationApi({
    id: 'corp', provider: 'third-party', name: '集团登录', state: 'enabled',
    sso: {
      configuration: { type: 'oidc', oidc: { client: { secretRef: 'saved-ref' } } },
      userSync: {
        enabled: true, fetchGroups: true, fetchRoles: true, authType: 'bearer_token',
        groupsUrl: 'https://corp.example/groups/', rolesUrl: 'https://corp.example/roles/', usersUrl: 'https://corp.example/users/',
      },
    },
  })
  const page = await openPage(context, 1280, login, api.request)
  await page.getByRole('button', { name: '编辑' }).click()
  await page.locator('.ant-tabs-tab').filter({ hasText: '外部通讯录' }).click()
  const card = key => page.locator(`[data-section="${key}"]`)
  const step = key => page.locator(`.login-save__stepper [data-step="${key}"]`).click()
  const members = card('members')
  const openPicker = async (section, target) => {
    await section.getByRole('button', { name: '插入变量' }).click()
    const popover = page.locator(`.variable-picker-popover--${target}:visible`)
    await expect(popover).toBeVisible()
    return popover
  }
  await step('members')
  await expect(members.locator('.variable-tag')).toHaveCount(0)
  const initialPicker = await openPicker(members, 'users')
  await expect(initialPicker.locator('.variable-picker__token')).toHaveText(['{page}', '{pageSize}', '{keyword}'])
  await members.getByRole('button', { name: '插入变量' }).click()
  await expect(initialPicker).toBeHidden()
  await step('connection')
  const connection = card('connection')
  await connection.getByText('公共静态变量', { exact: true }).click()
  await connection.getByRole('button', { name: '新增变量' }).click()
  await connection.getByPlaceholder('变量名').fill('tenant')
  await connection.getByPlaceholder('固定值').fill('acme')
  for (const [target, stepKey] of [['groups', 'groups'], ['roles', 'groups'], ['users', 'members']]) {
    await step(stepKey)
    const section = target === 'users' ? members : card(target)
    const picker = await openPicker(section, target)
    const item = picker.locator('.variable-tag').filter({ hasText: '{tenant}' })
    await expect(item).toHaveAttribute('title', 'acme')
    await item.click()
    await expect(section.locator(`input[id$="userSync_${target}Url"]`)).toHaveValue(`https://corp.example/${target}/{tenant}`)
    await expect(section.locator('.url-preview__value')).toHaveText(`https://corp.example/${target}/acme`)
  }
  await step('groups')
  await addGroupVariable(card('groups'), 'id')
  await step('members')
  const memberPicker = await openPicker(members, 'users')
  await memberPicker.locator('.variable-tag').filter({ hasText: '{groupId}' }).click()
  await expect(members.locator('input[id$="userSync_usersUrl"]')).toHaveValue('https://corp.example/users/{tenant}{groupId}')
  await step('groups')
  await card('groups').getByRole('switch').click()
  await step('members')
  const afterDisable = await openPicker(members, 'users')
  await expect(afterDisable.locator('.variable-tag').filter({ hasText: '{groupId}' })).toHaveCount(0)
  await capture(page, 'variable-insertion')
})

test('editing a raw application never fills the user sync secret input', async context => {
  const api = applicationApi({
    id: 'corp', provider: 'third-party', name: '集团登录', state: 'enabled',
    sso: {
      configuration: { type: 'oidc', oidc: { client: { secretRef: 'saved-ref' } } },
      userSync: { enabled: true, provider: 'default', authType: 'bearer_token', usersUrl: 'https://corp.example/Users', clientSecret: 'fixture-only' },
    },
  })
  const page = await openPage(context, 960, login, api.request)
  await page.getByRole('button', { name: '编辑' }).click()
  await page.locator('.ant-tabs-tab').filter({ hasText: '外部通讯录' }).click()
  const secret = page.locator('input[id$="userSync_clientSecret"]')
  await expect(secret).toHaveValue('')
  await expect(secret).toHaveAttribute('placeholder', /留空保留/)
  await page.locator('.login-save__stepper [data-step="members"]').click()
  await page.locator('input[id$="userSync_usersUrl"]').fill('https://other.example/Users')
  await page.locator('.login-save__stepper [data-step="connection"]').click()
  await expect(secret).not.toHaveAttribute('placeholder', /留空保留/)
  await expect(secret).toHaveValue('')
})

for (const width of [960, 1440]) {
  test(`snapshot refresh ${width}px: channel failures do not interrupt user selection`, async context => {
    const { page, button, counts } = await openProvisioning(context, width)
    await button('重新拉取').click()
    await expect(page.locator('.failures, .ant-message-warning, .ant-message-error')).toHaveCount(0)
    await expect(page.locator('tr[data-row-key="corp::ext-u-100086"]')).toBeVisible()
    await capture(page, 'sync-failure')
    await expect(counts).toHaveText(['36', '34', '2'])
    const query = { syncStatus: 'all', pageIndex: 0, pageSize: 12 }
    assert.deepEqual(await page.evaluate(() => JSON.parse(JSON.stringify(window.snapshotRequests))), [
      ['query', query], ['refresh', query],
    ])
  })
  test(`third-party login ${width}px: layout, navigation, SCIM reuse, independent credentials, Bearer, save, retry and edit`,
    context => checkLogin(context, width))
  test(`external provisioning ${width}px: cross-page selection, failed-only retry, binding, group filters and manual duplicates`,
    context => checkProvisioning(context, width))
}
