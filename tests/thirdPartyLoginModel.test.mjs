import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { build } from 'esbuild'
import ts from 'typescript'
import { computed, ref } from 'vue'
import { coreI18nPlugin } from '../../../jetlinks-web-core/tests/helpers/coreI18nPlugin.mjs'

const { outputFiles } = await build({
  entryPoints: [new URL('../views/system/ThirdPartyLogin/model.ts', import.meta.url).pathname],
  bundle: true,
  write: false,
  platform: 'node',
  format: 'esm',
  plugins: [coreI18nPlugin()],
})
const model = await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].text).toString('base64')}`)
const {
  createDraft,
  filterConfigs,
  fromApplication,
  identifierOf,
  isSupportedApplication,
  loginMethods,
  toApplicationPayload,
} = model

test('only exposes login methods backed by existing providers', () => {
  assert.deepEqual(loginMethods, ['oauth2', 'oidc', 'wechat', 'dingtalk'])
  const draft = createDraft('wechat')
  assert.equal(draft.name, '')
  assert.equal(draft.logoUrl, '')
  assert.equal(draft.enabled, false)
  assert.equal(draft.showOnLogin, true)
  assert.equal(draft.autoCreateUser, true)
  assert.equal(draft.defaultPasswd, '')
  assert.equal(draft.usernamePrefix, '')
  assert.deepEqual(draft.roleIdList, [])
  assert.deepEqual(draft.orgIdList, [])
  assert.equal('syncOrganization' in draft, false)
})

const oidcApplication = (oidc, configurations) => ({
  id: 'oidc-1', name: 'Identity', provider: 'third-party', configurations,
  sso: { defaultPasswd: 'SavedPass123', configuration: { type: 'oidc', oidc } },
})

test('new OIDC uses discovery and Basic without carrying over unrelated protocol settings', () => {
  const draft = createDraft('oidc')
  assert.equal(draft.discovery, true)
  assert.equal(draft.fetchUserInfo, false)
  assert.equal(draft.authenticationMethod, 'client_secret_basic')
  assert.equal(draft.scope, 'openid profile email')
  assert.equal(draft.hasSecretRef, false)
  assert.equal(draft.usingSharedClient, false)
  assert.equal(draft.customCallbackParams, false)
  assert.equal(draft.autoCreateUser, true)
  assert.equal(draft.showOnLogin, true)
  assert.equal(draft.enabled, false)
  const payload = toApplicationPayload({
    ...draft, issuer: ' https://issuer.test ', clientId: ' client ', secret: 'client-secret',
    userIdField: 'sub', customCallbackParams: true, authorizationUrl: 'https://old.test',
  })
  assert.equal(payload.provider, 'third-party')
  assert.deepEqual(payload.sso.configuration, {
    type: 'oidc', oidc: {
      issuer: 'https://issuer.test', discovery: true, fetchUserInfo: false, scope: 'openid profile email',
      client: { clientId: 'client', clientSecret: 'client-secret', authenticationMethod: 'client_secret_basic' },
    },
  })
  for (const method of ['wechat', 'dingtalk', 'oauth2']) {
    const other = toApplicationPayload({ ...createDraft(method), issuer: 'https://old.test' })
    assert.equal('oidc' in other.sso.configuration, false)
  }
})

test('only OIDC normalizes runs of ASCII scope whitespace on save', () => {
  const scope = '  profile\t\nopenid\r\f\v  email '
  const oidc = toApplicationPayload({ ...createDraft('oidc'), scope })
  const oauth2 = toApplicationPayload({ ...createDraft('oauth2'), scope })
  assert.equal(oidc.sso.configuration.oidc.scope, 'profile openid email')
  assert.equal(oauth2.sso.configuration.oauth2.scope, scope.trim())
})

test('protocol and authentication enums accept backend value objects and reject unknown methods', () => {
  const current = oidcApplication({ useSharedClient: true }, { authentication: {} })
  for (const type of ['OAuth2', { value: 'OAUTH2' }]) {
    current.sso.configuration.type = type
    assert.equal(fromApplication(current).method, 'oauth2')
    assert.equal(fromApplication(current).usingSharedClient, false)
  }
  current.sso.configuration.type = { value: 'OIDC', text: 'OpenID Connect' }
  assert.equal(isSupportedApplication(current), true)
  for (const method of ['client_secret_basic', 'client_secret_post', 'none', 'other']) {
    current.configurations.authentication.authenticationMethod = { value: method }
    const draft = fromApplication(current)
    assert.equal(draft.method, 'oidc')
    assert.equal(draft.authenticationMethod, method === 'other' ? 'client_secret_basic' : method)
    assert.equal(toApplicationPayload(draft, current).configurations.authentication.authenticationMethod, draft.authenticationMethod)
  }
  current.configurations.authentication.authenticationMethod = 'unsupported'
  assert.equal(fromApplication(current).authenticationMethod, 'client_secret_basic')
})

function loginHooks(applications, jumps = [], lifecycle = {}) {
  const constantsSource = readFileSync(new URL('../views/system/ThirdPartyLogin/constants.ts', import.meta.url), 'utf8')
  const constantsModule = {}
  new Function('exports', ts.transpileModule(constantsSource, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText)(constantsModule)
  const imports = {
    vue: { computed, ref, onMounted() {}, onActivated() {}, onDeactivated() {}, ...lifecycle },
    '@authentication-manager-ui/api/system/thirdPartyUserSync': { listPreProvisionChannels: applications.listPreProvisionChannels ?? (async () => []) },
    '@jetlinks-web-core/store/menu': { useMenuStore: () => ({ jumpPage: (...args) => jumps.push(args) }) },
    '@jetlinks-web-core/store/auth': { useAuthStore: () => ({ hasPermission: () => true }) },
    '@authentication-manager-ui/api/system/thirdPartyLogin': { getSystemPaths: async () => ({ result: {} }), ...applications },
    './constants': constantsModule,
    './model': model,
  }
  const source = readFileSync(new URL('../views/system/ThirdPartyLogin/useThirdPartyLogin.ts', import.meta.url), 'utf8')
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  })
  const exported = {}
  new Function('require', 'exports', outputText)(id => imports[id], exported)
  return exported
}

test('directory health never blocks the list, ignores stale results and reloads after activation', async () => {
  const stale = Promise.withResolvers()
  const current = Promise.withResolvers()
  const requests = [stale, current]
  const lifecycle = {}
  const page = loginHooks({
    queryThirdPartyApplications: async () => ({ result: { data: [oidcApplication({})] } }),
    listPreProvisionChannels: options => {
      assert.deepEqual(options, { hiddenError: true })
      return requests.shift()?.promise ?? Promise.reject(Error('offline'))
    },
  }, [], {
    onActivated(callback) { lifecycle.activate = callback },
    onDeactivated(callback) { lifecycle.deactivate = callback },
  }).useThirdPartyLogin()
  await page.loadRecords()
  assert.equal(page.records.value.length, 1)
  assert.equal(page.loading.value, false)
  lifecycle.deactivate()
  lifecycle.activate()
  const health = { status: 'failed', error: 'HTTP 403 Forbidden' }
  current.resolve([{ id: 'oidc-1', health }])
  stale.resolve([{ id: 'oidc-1', health: { status: 'healthy' } }])
  await new Promise(resolve => setImmediate(resolve))
  assert.deepEqual(page.health.value.get('oidc-1'), health)
  await page.loadRecords()
  assert.equal(page.health.value.size, 0)
  assert.equal(page.error.value, false)
})

test('the login list counts supported protocols separately and searches OIDC by client ID', async () => {
  const jumps = []
  const data = [
    oidcApplication({ client: { clientId: ' oidc-CLIENT ' } }),
    { id: 'oauth', provider: 'third-party', name: 'OAuth', sso: { configuration: { type: 'oauth2' } } },
    { id: 'other', provider: 'third-party', name: 'Unknown', sso: { configuration: { type: 'other' } } },
    { id: 'empty', provider: 'third-party', name: 'No SSO' },
  ]
  data[0].sso.userSync = { enabled: true, authType: 'bearer_token', clientSecret: 'first' }
  data[1].sso.userSync = { enabled: false, authType: 'bearer_token', clientSecret: 'second' }
  let queries = 0
  const page = loginHooks({ queryThirdPartyApplications: async () => {
    queries++
    return { result: { data } }
  } }, jumps).useThirdPartyLogin()
  await page.loadRecords()
  assert.equal(queries, 1)
  assert.deepEqual(page.records.value.map(record => record.userSync.enabled), [true, false])
  assert.ok(page.records.value.every(record => !('clientSecret' in record.userSync)))
  assert.equal(page.error.value, false)
  assert.equal(page.countFor('all'), 2)
  assert.equal(page.countFor('oidc'), 1)
  assert.equal(page.countFor('oauth2'), 1)
  page.openCreate()
  page.selectedMethod.value = 'oidc'
  page.filterTerms.value = [{ value: 'OIDC-client' }]
  assert.deepEqual(page.visibleRecords.value.map(identifierOf), ['oidc-CLIENT'])
  page.openCreate()
  page.openEdit(page.visibleRecords.value[0])
  assert.deepEqual(jumps, [
    ['system/ThirdPartyLogin/Save', { query: {} }],
    ['system/ThirdPartyLogin/Save', { query: { method: 'oidc' } }],
    ['system/ThirdPartyLogin/Save', { query: { id: data[0].id } }],
  ])
  assert.equal(fromApplication(data[2]), undefined)
})

test('one application update saves the sync configuration and preserves shared credentials even when disabling', async () => {
  const userSync = model.createUserSyncConfig()
  userSync.enabled = true
  Object.assign(userSync, { usersUrl: 'https://old.test', authType: 'bearer_token', clientSecret: 'saved-token' })
  const authentication = { clientId: 'shared', secretRef: 'login-ref', extra: 'keep' }
  const current = oidcApplication({ useSharedClient: true }, { authentication, other: true })
  current.sso.userSync = userSync
  const writes = []
  const reads = []
  const editor = loginHooks({
    getThirdPartyApplication: async id => { reads.push(id); return { result: current } },
    updateThirdPartyApplication: async (id, payload) => {
      assert.equal(id, current.id)
      writes.push(payload)
      return { result: writes.length > 1 }
    },
  }).useLoginEditor()
  await editor.load(current.id)
  assert.deepEqual(reads, [current.id])
  const draft = { ...editor.editing.value, userSync: model.userSyncDraft(editor.editing.value.userSync) }
  assert.equal(draft.userSync.clientSecret, undefined)
  assert.equal(draft.userSync.hasSecret, true)
  draft.clientId = 'changed'
  draft.userSync.enabled = false
  draft.userSync.clientSecret = 'discard'
  await assert.rejects(editor.save(draft))
  assert.equal(writes.length, 1)
  assert.equal(current.sso.userSync.clientSecret, 'saved-token')
  assert.equal(await editor.save(draft), true)
  assert.equal(writes.length, 2)
  assert.deepEqual(writes[0], writes[1])
  assert.equal(writes[1].sso.userSync.enabled, false)
  assert.equal(writes[1].sso.userSync.clientSecret, undefined)
  assert.equal(writes[1].sso.userSync.hasSecret, true)
  assert.equal(writes[1].sso.userSync.usersUrl, 'https://old.test')
  assert.deepEqual(writes[1].configurations, {
    authentication: { ...authentication, clientId: 'changed', authenticationMethod: 'client_secret_basic' }, other: true,
  })
})

test('editor ignores stale application detail and rejects failed updates and missing create ids', async () => {
  const current = oidcApplication({})
  const draft = createDraft('oidc')
  draft.userSync.enabled = true
  const pending = Promise.withResolvers()
  const editor = loginHooks({
    getThirdPartyApplication: () => pending.promise,
    updateThirdPartyApplication: async () => ({ result: false }),
    createThirdPartyApplication: async () => ({ result: {} }),
  }).useLoginEditor()
  const loading = editor.load(current.id)
  await Promise.resolve()
  editor.reset()
  pending.resolve({ result: current })
  await loading
  assert.equal(editor.editing.value, undefined)
  await editor.load(current.id)
  await assert.rejects(editor.save(draft))
  editor.reset()
  await assert.rejects(editor.save(draft))
  assert.equal(editor.error.value, true)
})

test('editor loads callbackBasePath in create mode so guide doc displays the real host URL', async () => {
  const editor = loginHooks({
    getSystemPaths: async () => ({ result: { 'base-path': 'https://cloud.example/api///' } }),
  }).useLoginEditor()
  await editor.load()
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(editor.editing.value, undefined)
  assert.equal(editor.callbackBasePath.value, 'https://cloud.example/api')
})

test('OIDC detail preserves manual endpoints, opaque fields and references without exposing list secrets', () => {
  const client = { clientId: 'client', authenticationMethod: 'client_secret_post', secretRef: 'ref-1', extra: true }
  const oidc = {
    issuer: 'issuer-id', discovery: false, fetchUserInfo: true, scope: 'email openid', client,
    authorizationUrl: 'https://id.test/auth', tokenUrl: 'https://id.test/token',
    jwksUrl: 'https://id.test/keys', userInfoUrl: 'https://id.test/me',
    signatureAlgorithm: 'RS256', trustedAudiences: ['other'], useSharedClient: false,
  }
  const current = oidcApplication(oidc, { retained: true })
  const inline = oidcApplication({ client: { clientSecret: 'stored' } })
  const record = fromApplication(inline)
  assert.equal(record.secret, '')
  assert.equal(record.defaultPasswd, '')
  assert.equal(record.discovery, true)
  assert.equal(record.fetchUserInfo, false)
  assert.equal(record.authenticationMethod, 'client_secret_basic')
  assert.equal(fromApplication(inline, true).secret, 'stored')
  const draft = fromApplication(current, true)
  assert.equal(draft.method, 'oidc')
  assert.equal(draft.hasSecretRef, true)
  assert.equal(draft.secret, '')
  assert.equal(draft.customCallbackParams, false)
  assert.equal(draft.defaultPasswd, current.sso.defaultPasswd)
  assert.equal(draft.authenticationMethod, 'client_secret_post')
  for (const field of ['issuer', 'scope', 'discovery', 'fetchUserInfo', 'authorizationUrl', 'tokenUrl', 'jwksUrl', 'userInfoUrl']) {
    assert.equal(draft[field], oidc[field], field)
  }
  const saved = toApplicationPayload(draft, current)
  assert.deepEqual(saved.sso.configuration, current.sso.configuration)
  assert.deepEqual(saved.configurations, current.configurations)
  const changed = toApplicationPayload({
    ...draft, discovery: true, issuer: 'https://new.test', secret: 'new-secret',
    authorizationUrl: '', tokenUrl: '', jwksUrl: '', userInfoUrl: '',
  }, current)
  assert.equal(changed.sso.configuration.oidc.discovery, true)
  assert.equal(changed.sso.configuration.oidc.issuer, 'https://new.test')
  for (const field of ['authorizationUrl', 'tokenUrl', 'jwksUrl', 'userInfoUrl']) {
    assert.equal(changed.sso.configuration.oidc[field], oidc[field], field)
  }
  assert.equal(changed.sso.configuration.oidc.client.clientSecret, 'new-secret')
  assert.equal('secretRef' in changed.sso.configuration.oidc.client, false)
  assert.equal(client.secretRef, 'ref-1')
})

test('shared OIDC credentials stay in configurations.authentication and retain their reference on blank input', () => {
  const authentication = { clientId: 'shared', authenticationMethod: 'client_secret_post', secretRef: 'shared-ref', extra: 1 }
  const current = oidcApplication({ useSharedClient: true, client: { clientId: 'local' } }, { authentication, other: true })
  const draft = fromApplication(current, true)
  assert.equal(draft.clientId, 'shared')
  assert.equal(draft.usingSharedClient, true)
  assert.equal(draft.authenticationMethod, 'client_secret_post')
  assert.equal(draft.hasSecretRef, true)
  const saved = toApplicationPayload(draft, current)
  assert.doesNotMatch(JSON.stringify(saved), /"usingSharedClient":/)
  assert.deepEqual(saved.configurations, current.configurations)
  assert.equal(saved.sso.configuration.oidc.useSharedClient, true)
  assert.deepEqual(saved.sso.configuration.oidc.client, { clientId: 'local' })
  const rotated = toApplicationPayload({ ...draft, clientId: 'updated', authenticationMethod: 'client_secret_basic', secret: 'replacement' }, current)
  assert.equal(rotated.configurations.authentication.clientId, 'updated')
  assert.equal(rotated.configurations.authentication.authenticationMethod, 'client_secret_basic')
  assert.equal(rotated.configurations.authentication.clientSecret, 'replacement')
  assert.equal('secretRef' in rotated.configurations.authentication, false)
  assert.equal(authentication.secretRef, 'shared-ref')
  const noSecret = toApplicationPayload({ ...draft, authenticationMethod: 'none', secret: 'hidden' }, current)
  assert.equal(noSecret.configurations.authentication.secretRef, 'shared-ref')
  assert.equal('clientSecret' in noSecret.configurations.authentication, false)
})

test('missing shared authentication disables sharing and saves the independent OIDC client', () => {
  for (const configurations of [undefined, { other: true }]) {
    const current = oidcApplication({ useSharedClient: true, client: { clientId: 'local' } }, configurations)
    const draft = fromApplication(current, true)
    assert.equal(draft.clientId, 'local')
    const saved = toApplicationPayload({ ...draft, secret: 'replacement' }, current)
    assert.equal(saved.sso.configuration.oidc.useSharedClient, false)
    assert.equal(draft.usingSharedClient, false)
    assert.deepEqual(saved.sso.configuration.oidc.client, {
      clientId: 'local', authenticationMethod: 'client_secret_basic', clientSecret: 'replacement',
    })
    assert.deepEqual(saved.configurations, configurations)
    assert.equal(current.sso.configuration.oidc.useSharedClient, true)
  }
})

test('empty OIDC references do not hide an inline secret or allow retaining a missing secret', () => {
  for (const secretRef of ['', '  ', {}]) {
    const current = oidcApplication({ client: { secretRef, clientSecret: 'stored' } })
    const draft = fromApplication(current, true)
    assert.equal(draft.hasSecretRef, false)
    assert.equal(draft.secret, 'stored')
    const saved = toApplicationPayload(draft, current)
    assert.equal('secretRef' in saved.sso.configuration.oidc.client, false)
    assert.equal(saved.sso.configuration.oidc.client.clientSecret, 'stored')
    assert.equal(toApplicationPayload(fromApplication(current), current).sso.configuration.oidc.client.clientSecret, 'stored')
  }
})

test('independent OIDC keeps its reference through none and back to Basic', () => {
  const secretRef = { id: 'stored-ref' }
  const current = oidcApplication({ client: { clientId: 'local', secretRef, clientSecret: 'stale' } }, { authentication: { clientId: 'other' } })
  const draft = fromApplication(current, true)
  assert.equal(draft.usingSharedClient, false)
  assert.equal(draft.hasSecretRef, true)
  assert.equal(draft.secret, '')
  const saved = toApplicationPayload({ ...draft, authenticationMethod: 'none' }, current)
  assert.deepEqual(saved.sso.configuration.oidc.client, { clientId: 'local', authenticationMethod: 'none', secretRef })
  const reopened = fromApplication(saved, true)
  assert.equal(reopened.hasSecretRef, true)
  const restored = toApplicationPayload({ ...reopened, authenticationMethod: 'client_secret_basic' }, saved)
  assert.deepEqual(restored.sso.configuration.oidc.client, { clientId: 'local', authenticationMethod: 'client_secret_basic', secretRef })
  assert.deepEqual(restored.configurations, current.configurations)
})

test('OIDC none does not resubmit a hidden client secret', () => {
  const current = oidcApplication({ client: { clientId: 'public', authenticationMethod: 'none', clientSecret: 'stale' } })
  const draft = fromApplication(current, true)
  assert.equal(draft.authenticationMethod, 'none')
  assert.equal(draft.secret, '')
  const saved = toApplicationPayload({ ...draft, secret: 'hidden' }, current)
  assert.deepEqual(saved.sso.configuration.oidc.client, { clientId: 'public', authenticationMethod: 'none' })
})

test('OAuth2 callback parameters default off for new applications and on for legacy records', () => {
  const draft = createDraft('oauth2')
  assert.equal(draft.customCallbackParams, false)
  assert.equal(toApplicationPayload(draft).sso.configuration.oauth2.customCallbackParams, false)
  const legacy = {
    id: 'legacy', provider: 'third-party', name: 'Example',
    sso: { configuration: { type: 'oauth2', oauth2: { tokenRequestType: 'POST_URI' } } },
  }
  const editing = fromApplication(legacy)
  assert.equal(editing.customCallbackParams, true)
  for (const enabled of [true, false]) {
    const payload = toApplicationPayload({ ...editing, customCallbackParams: enabled }, legacy)
    assert.equal(payload.sso.configuration.oauth2.customCallbackParams, enabled)
    assert.equal(payload.sso.configuration.oauth2.tokenRequestType, 'POST_URI')
    assert.equal(fromApplication(payload).customCallbackParams, enabled)
  }
  for (const method of ['wechat', 'dingtalk']) {
    const payload = toApplicationPayload(createDraft(method))
    assert.equal('oauth2' in payload.sso.configuration, false)
    assert.equal(JSON.stringify(payload).includes('customCallbackParams'), false)
  }
})

test('method-specific identifiers use backend fields', () => {
  assert.equal(identifierOf({ ...createDraft('wechat'), appId: 'wx-1' }), 'wx-1')
  assert.equal(identifierOf({ ...createDraft('dingtalk'), appKey: 'ding-1' }), 'ding-1')
  assert.equal(identifierOf({ ...createDraft('oauth2'), clientId: 'client-1' }), 'client-1')
})

test('type and text filters search names and identifiers', () => {
  const wechat = { ...createDraft('wechat'), id: '1', name: '官方', appId: 'wx-1', createdAt: 'now' }
  const oauth = { ...createDraft('oauth2'), id: '2', name: '外部身份源', clientId: 'client-2', createdAt: 'now' }
  assert.deepEqual(filterConfigs([wechat, oauth], 'wechat', '').map(item => item.id), ['1'])
  assert.deepEqual(filterConfigs([wechat, oauth], 'all', 'CLIENT-2').map(item => item.id), ['2'])
  assert.deepEqual(filterConfigs([wechat, oauth], 'oauth2', '微信'), [])
  assert.deepEqual(filterConfigs([wechat, oauth], 'all', [{ column: 'keyword', termType: 'like', value: 'CLIENT-2' }]).map(item => item.id), ['2'])
  assert.deepEqual(filterConfigs([wechat, oauth], 'all', [
    { value: '外部' },
    { value: 'client-2', type: 'and' },
  ]).map(item => item.id), ['2'])
  assert.deepEqual(filterConfigs([wechat, oauth], 'all', [
    { value: 'wx-1' },
    { value: 'client-2', type: 'or' },
  ]).map(item => item.id), ['1', '2'])
})

test('filters applications by provider and OAuth2 type without hiding disabled login entries', () => {
  const base = { id: '1', name: 'app', integrationModes: [{ value: 'ssoClient', text: 'SSO' }] }
  assert.equal(isSupportedApplication({ ...base, provider: 'wechat-official-account' }), true)
  assert.equal(isSupportedApplication({ ...base, provider: 'wechat-webapp' }), false)
  assert.equal(isSupportedApplication({ ...base, provider: 'wechat-miniapp' }), false)
  assert.equal(isSupportedApplication({ ...base, provider: 'dingtalk-ent-app' }), true)
  assert.equal(isSupportedApplication({ ...base, provider: 'wecom' }), false)
  assert.equal(isSupportedApplication({ ...base, provider: 'wechat-official-account', integrationModes: ['page'] }), true)
  assert.equal(isSupportedApplication({
    ...base,
    provider: 'third-party',
    sso: { configuration: { type: 'oauth2' } },
  }), true)
  assert.equal(isSupportedApplication({
    ...base,
    provider: 'third-party',
    sso: { configuration: { type: 'bearer' } },
  }), false)
})

test('maps supported login providers to page records without list secrets', () => {
  const cases = [
    ['wechat-official-account', 'wechat'],
    ['dingtalk-ent-app', 'dingtalk'],
    ['third-party', 'oauth2'],
  ]

  for (const [provider, method] of cases) {
    const record = fromApplication({
      id: provider,
      name: provider,
      provider,
      logoUrl: 'https://example.com/icon.png',
      state: { value: 'enabled' },
      integrationModes: ['ssoClient'],
      sso: {
        autoCreateUser: true,
        defaultPasswd: 'ExistingPass123',
        usernamePrefix: 'external-',
        roleIdList: ['role-1'],
        orgIdList: ['org-1'],
        configuration: {
          type: provider === 'third-party' ? 'oauth2' : undefined,
          appSecret: 'secret',
          oauth2: { clientSecret: 'oauth-secret' },
        },
      },
    })
    assert.equal(record?.method, method)
    assert.equal(record?.logoUrl, 'https://example.com/icon.png')
    assert.equal(record?.enabled, true)
    assert.equal(record?.showOnLogin, true)
    assert.equal(record?.autoCreateUser, true)
    assert.equal(record?.usernamePrefix, 'external-')
    assert.deepEqual(record?.roleIdList, ['role-1'])
    assert.deepEqual(record?.orgIdList, ['org-1'])
    assert.equal(record?.secret, '')
    assert.equal(record?.defaultPasswd, '')
  }
})

test('keeps login entry visibility independent from application enabled state', () => {
  const application = {
    id: 'wechat-login',
    name: '微信公众号',
    provider: 'wechat-official-account',
    state: { value: 'enabled' },
    integrationModes: [{ value: 'page' }],
    sso: { configuration: { appId: 'wx-id' } },
  }

  const record = fromApplication(application)
  assert.equal(record?.enabled, true)
  assert.equal(record?.showOnLogin, false)

  const visible = toApplicationPayload({ ...record, showOnLogin: true }, application)
  assert.equal(visible.state, 'enabled')
  assert.deepEqual(visible.integrationModes, ['page', 'ssoClient'])

  const hidden = toApplicationPayload({ ...record, showOnLogin: false }, {
    ...application,
    integrationModes: visible.integrationModes,
  })
  assert.equal(hidden.state, 'enabled')
  assert.deepEqual(hidden.integrationModes, ['page'])
})

test('builds existing application payloads without prototype-only fields', () => {
  const wechat = toApplicationPayload({
    ...createDraft('wechat'),
    name: '公众号登录',
    logoUrl: 'https://example.com/wechat.png',
    appId: 'wx-id',
    secret: 'wx-secret',
    showOnLogin: true,
    defaultPasswd: 'WechatPass123',
    usernamePrefix: 'wechat-',
    roleIdList: ['role-1'],
    orgIdList: ['org-1'],
  })
  assert.equal(wechat.provider, 'wechat-official-account')
  assert.equal(wechat.logoUrl, 'https://example.com/wechat.png')
  assert.deepEqual(wechat.integrationModes, ['ssoClient'])
  assert.equal(wechat.sso.configuration.appId, 'wx-id')
  assert.equal(wechat.sso.configuration.appSecret, 'wx-secret')
  assert.equal(wechat.sso.autoCreateUser, true)
  assert.equal(wechat.sso.usernamePrefix, 'wechat-')
  assert.deepEqual(wechat.sso.roleIdList, ['role-1'])
  assert.deepEqual(wechat.sso.orgIdList, ['org-1'])
  assert.equal(wechat.sso.defaultPasswd, 'WechatPass123')

  const dingTalk = toApplicationPayload({
    ...createDraft('dingtalk'),
    name: '钉钉登录',
    appKey: 'ding-key',
    secret: 'ding-secret',
    showOnLogin: false,
  })
  assert.equal(dingTalk.provider, 'dingtalk-ent-app')
  assert.equal(dingTalk.sso.configuration.appKey, 'ding-key')
  assert.equal(dingTalk.sso.configuration.appSecret, 'ding-secret')
  assert.equal(dingTalk.sso.autoCreateUser, true)
  assert.deepEqual(dingTalk.integrationModes, [])

  const oauth2 = toApplicationPayload({
    ...createDraft('oauth2'),
    name: 'OAuth2 登录',
    authorizationUrl: 'https://id.example.com/authorize',
    tokenUrl: 'https://id.example.com/token',
    userInfoUrl: 'https://id.example.com/userinfo',
    clientId: 'client-id',
    secret: 'client-secret',
    userIdField: 'sub',
  }, {
    id: 'oauth-app',
    name: 'OAuth2 登录',
    provider: 'third-party',
    integrationModes: [{ value: 'page' }, { value: 'ssoClient' }],
    sso: { configuration: { type: 'oauth2' } },
  })
  assert.equal(oauth2.provider, 'third-party')
  assert.deepEqual(oauth2.integrationModes, ['page', 'ssoClient'])
  assert.equal(oauth2.sso.configuration.type, 'oauth2')
  assert.equal(oauth2.sso.configuration.oauth2.clientSecret, 'client-secret')
  assert.equal(oauth2.sso.configuration.oauth2.userProperty.userId, 'sub')
  assert.equal(oauth2.sso.configuration.oauth2.tokenRequestType, 'POST_BODY')

  const serialized = JSON.stringify([wechat, dingTalk, oauth2])
  for (const unsupported of ['displayName', 'syncOrganization', 'corpId', 'agentId', 'iconDataUrl']) {
    assert.equal(serialized.includes(unsupported), false)
  }
})

test('saves the selected auto-create and password while retaining unrelated SSO settings', () => {
  const current = {
    id: 'oauth-app',
    name: 'OAuth2 登录',
    provider: 'third-party',
    integrationModes: ['ssoClient'],
    sso: {
      configuration: { type: 'oauth2', oauth2: {} },
      autoCreateUser: false,
      usernamePrefix: 'gitee-',
      defaultPasswd: 'ExistingPass123',
      roleIdList: ['role-1'],
      orgIdList: ['org-1'],
      retained: { value: 'keep' },
    },
  }
  const payload = toApplicationPayload({
    ...createDraft('oauth2'),
    name: current.name,
    authorizationUrl: 'https://gitee.com/oauth/authorize',
    tokenUrl: 'https://gitee.com/oauth/token',
    userInfoUrl: 'https://gitee.com/api/v5/user',
    clientId: 'client-id',
    secret: 'client-secret',
    userIdField: 'id',
    autoCreateUser: false,
    defaultPasswd: 'UpdatedPass456!',
    usernamePrefix: 'gitee-',
    roleIdList: ['role-2'],
    orgIdList: ['org-2'],
  }, current)

  assert.equal(payload.sso.autoCreateUser, false)
  assert.equal(payload.sso.usernamePrefix, 'gitee-')
  assert.equal(payload.sso.defaultPasswd, 'UpdatedPass456!')
  assert.deepEqual(payload.sso.retained, { value: 'keep' })
  assert.deepEqual(payload.sso.roleIdList, ['role-2'])
  assert.deepEqual(payload.sso.orgIdList, ['org-2'])

  const cleared = toApplicationPayload({
    ...createDraft('oauth2'),
    name: current.name,
    autoCreateUser: false,
    usernamePrefix: '  ',
  }, current)
  assert.equal(cleared.sso.autoCreateUser, false)
  assert.equal('usernamePrefix' in cleared.sso, false)
  assert.deepEqual(cleared.sso.roleIdList, [])
  assert.deepEqual(cleared.sso.orgIdList, [])
})

test('default permissions round-trip independently of auto-create and external role collection', () => {
  for (const method of ['oauth2', 'oidc']) {
    const draft = createDraft(method)
    draft.autoCreateUser = false
    draft.userSync.enabled = true
    draft.userSync.fetchRoles = true
    draft.userSync.usersUrl = 'https://example.com/Users'
    draft.userSync.rolesUrl = ' https://example.com/Roles '
    draft.roleIdList = ['platform-role']
    const saved = toApplicationPayload(draft)
    const reopened = fromApplication(saved, true)
    assert.equal(reopened.autoCreateUser, false)
    assert.equal(saved.configurations, undefined)
    assert.equal(reopened.userSync.enabled, true)
    assert.equal(reopened.userSync.fetchRoles, true)
    assert.equal(reopened.userSync.rolesUrl, 'https://example.com/Roles')
    assert.deepEqual(reopened.roleIdList, ['platform-role'])
    reopened.userSync.fetchRoles = false
    const updated = toApplicationPayload(reopened, saved)
    assert.equal(updated.sso.userSync.rolesUrl, '')
    assert.deepEqual(updated.sso.roleIdList, ['platform-role'])
    assert.deepEqual(updated.sso.orgIdList, [])
  }
})

test('editing each provider preserves disabled auto-create and existing password, roles and organizations', () => {
  for (const provider of ['wechat-official-account', 'dingtalk-ent-app', 'third-party']) {
    const current = {
      id: provider, name: provider, provider, integrationModes: ['ssoClient'],
      sso: {
        autoCreateUser: false, defaultPasswd: 'ExistingPass123', usernamePrefix: 'external-',
        roleIdList: ['role-1'], orgIdList: ['org-1'],
        configuration: { type: 'oauth2', oauth2: { redirectUri: 'https://example.com/callback' } },
      },
    }
    const draft = fromApplication(current, true)
    assert.equal(draft.autoCreateUser, false)
    assert.equal(draft.defaultPasswd, current.sso.defaultPasswd)
    const payload = toApplicationPayload({ ...draft, name: 'renamed' }, current)
    for (const key of ['autoCreateUser', 'defaultPasswd', 'usernamePrefix', 'roleIdList', 'orgIdList']) {
      assert.deepEqual(payload.sso[key], current.sso[key], `${provider}: ${key}`)
    }
    assert.equal(payload.sso.configuration.oauth2.redirectUri, 'https://example.com/callback')
    const enabled = toApplicationPayload({ ...draft, autoCreateUser: true, defaultPasswd: 'NewPass123!' }, current)
    assert.equal(enabled.sso.autoCreateUser, true)
    assert.equal(enabled.sso.defaultPasswd, 'NewPass123!')
  }
})

test('missing legacy auto-create is false and a missing password is never generated in the draft or payload', () => {
  const application = { id: 'legacy', name: 'legacy', provider: 'wechat-official-account' }
  const draft = fromApplication(application, true)
  assert.equal(draft.autoCreateUser, false)
  assert.equal(draft.defaultPasswd, '')
  assert.equal(toApplicationPayload(draft, application).sso.defaultPasswd, '')
})

test('editor reload refreshes editing in place without toggling loading after save', async () => {
  let version = 1
  const editor = loginHooks({
    getThirdPartyApplication: async id => ({
      result: { ...oidcApplication({}), id, name: `OIDC v${version}` },
    }),
    updateThirdPartyApplication: async () => {
      version = 2
      return { result: true }
    },
  }).useLoginEditor()

  await editor.load('app-reload')
  assert.equal(editor.editing.value?.name, 'OIDC v1')
  assert.equal(editor.loading.value, false)

  const draft = { ...editor.editing.value, name: 'OIDC v2', userSync: model.userSyncDraft(editor.editing.value.userSync) }
  assert.equal(await editor.save(draft), true)
  await editor.reload()
  assert.equal(editor.loading.value, false)
  assert.equal(editor.editing.value?.name, 'OIDC v2')
})
