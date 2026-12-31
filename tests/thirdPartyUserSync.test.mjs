import assert from 'node:assert/strict'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'
import { lastValueFrom, toArray } from 'rxjs'

const moduleRoot = fileURLToPath(new URL('..', import.meta.url))
const bundleOptions = {
  absWorkingDir: moduleRoot,
  stdin: {
    resolveDir: moduleRoot,
    contents: `export * from './api/system/thirdPartyUserSync'; export { fixture } from '@jetlinks-web/core'`,
  },
  bundle: true, write: false, platform: 'node', format: 'esm',
  plugins: [{ name: 'user-sync-io', setup(plugin) {
    plugin.onResolve({ filter: /^(@jetlinks-web\/core|@jetlinks-web-core\/(locales|utils|utils\/consts))$/ },
      () => ({ path: 'userSync', namespace: 'fixture' }))
    plugin.onLoad({ filter: /.*/, namespace: 'fixture' }, () => ({ resolveDir: moduleRoot, contents: `
      export const fixture = { tenant: 'tenant', project: 'project', applications: [], channels: [], accounts: [], calls: [] }
      export const getRequestTenantDomain = () => fixture.tenant
      export const getProjectIdFromPathname = () => fixture.project
      export default { global: { t: key => key } }
      export const ndJson = {}
      export const langKey = 'Accept-Language'
      export const getRequestBaseApi = () => fixture.baseApi ?? '/api'
      export const getRequestHeaders = ({ url }) => {
        fixture.headerPath = url
        return { 'Content-Type': 'application/json', 'X-Access-Token': 'test-token', 'Time-Zone': 'Asia/Shanghai' }
      }
      export const request = { async get(path) {
        fixture.calls.push('GET ' + path)
        if (fixture.offline) throw new Error('offline')
        if (fixture.denied) return { success: false }
        if (path === '/user/third-party/user-sync/channels') return { result: fixture.channels }
        if (path.startsWith('/user/third-party/user-sync/') && path.endsWith('/bindings')) return { result: fixture.bindings ?? { current: {}, others: {} } }
        throw new Error(path)
      }, async post(path, body, config) {
        fixture.calls.push(path)
        fixture.lastPostConfig = config
        if (fixture.offline) throw new Error('offline')
        if (fixture.denied) return { success: false }
        if (path === '/application/_query') return { result: { data: fixture.applications } }
        if (path === '/user/_query/no-paging') return { result: fixture.accounts }
        if (path.startsWith('/user/third-party/') || path.startsWith('/application/sso/')) return { result: { path, body } }
        throw new Error(path)
      } }
    ` }))
  } }],
}
const real = await build({ ...bundleOptions, metafile: true })
const mock = await build({
  ...bundleOptions,
  stdin: {
    ...bundleOptions.stdin,
    contents: `export * from './tests/mocks/thirdPartyUserSync.mock'; export { fixture } from '@jetlinks-web/core'`,
  },
})

async function setup(context, { outputFiles }) {
  const api = await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].text).toString('base64')}#${encodeURIComponent(context.name)}`)
  const users = (id, query) => api.queryUserSyncExternalUsers(id, {
    pageIndex: 0, pageSize: 12, queryMode: 'list_and_search', ...query,
  })
  const snapshots = query => api.queryUserSyncSnapshots({ pageIndex: 0, pageSize: 12, syncStatus: 'all', ...query })
  return { ...api, users, snapshots }
}

const create = (externalUserId, username) => ({
  mode: 'create', externalUserId, username, name: 'Alice', orgIdList: [], roleIdList: [],
})
const bind = (externalUserId, targetUserId) => ({
  mode: 'bind_existing', externalUserId, targetUserId, orgIdList: [], roleIdList: [],
})
const application = (id, type, state = 'enabled', userSync) => ({
  id, name: id, provider: 'third-party', state,
  sso: { configuration: { type }, userSync, usernamePrefix: 'acme_', orgIdList: ['org'], roleIdList: ['role'] },
})

test('inspection scopes credentials and samples to the correct draft or saved endpoint', async context => {
  const { inspectUserSyncEndpoint } = await setup(context, real)
  const userSync = { authType: 'reuse_sso_credentials' }
  const sso = { clientId: 'id' }
  const sampleVariables = { org: 'ops' }
  assert.deepEqual(await inspectUserSyncEndpoint('', 'groups', userSync, sso, sampleVariables), {
    path: '/application/sso/_draft/user-sync/_inspect', body: { userSync, target: 'groups', sso },
  })
  userSync.authType = 'bearer_token'
  assert.deepEqual(await inspectUserSyncEndpoint('a/b', 'users', userSync, sso, sampleVariables), {
    path: '/application/sso/a%2Fb/user-sync/_inspect', body: { userSync, target: 'users', sampleVariables },
  })
})

test('falls back after empty, unavailable or fully filtered queries; never lists disabled or unrelated channels', async context => {
  const api = await setup(context, mock)
  const channels = await api.listPreProvisionChannels()
  assert.deepEqual(channels.map(({ name, method, userSync }) => [name, method, userSync.enabled, userSync.fetchGroups]), [
    [api.MOCK_TEXT.corp, 'oidc', true, false], [api.MOCK_TEXT.dev, 'oauth2', true, true], [api.MOCK_TEXT.partner, 'oidc', false, false],
  ])
  api.fixture.applications = [application('off', 'oidc', 'disabled'), application('other', 'custom')]
  assert.deepEqual(await api.listPreProvisionChannels(), channels)
  api.fixture.offline = true
  assert.deepEqual(await api.listPreProvisionChannels(), channels)
  assert.ok((await api.listPreProvisionAccounts()).length > 1)
  assert.deepEqual([...new Set(api.fixture.calls)], ['/application/_query', '/user/_query/no-paging'])
})

test('reuses active application defaults, strips secrets and uses configured binding fields', async context => {
  const api = await setup(context, mock)
  const [{ userSync }] = await api.listPreProvisionChannels()
  userSync.clientSecret = 'secret-value'
  userSync.externalIdField = 'userName'
  const login = application('login', { value: 'oidc' }, { value: 'enabled' })
  login.sso.userSync = userSync
  api.fixture.applications = [
    login,
    application('legacy', 'oauth2'), application('off', 'oidc', 'disabled'), application('other', 'custom'),
  ]
  const channels = await api.listPreProvisionChannels()
  assert.deepEqual(channels.map(channel => channel.id), ['login', 'legacy'])
  assert.equal(channels[0].usernamePrefix, 'acme_')
  assert.deepEqual(channels[0].orgIdList, ['org'])
  assert.deepEqual(channels[0].roleIdList, ['role'])
  assert.equal(channels[1].userSync.enabled, false)
  assert.ok(!JSON.stringify(channels).includes('secret-value'))
  const [user] = (await api.users('login')).data
  assert.equal(user.externalUserId, user.username)
  assert.equal((await api.preProvisionExternalUsers('login', [create(user.username, 'local')]))[0].success, true)
  assert.equal((await api.users('login')).data[0].boundUsername, 'local')
  assert.equal((await api.users('off')).total, 0)
  assert.equal((await api.preProvisionExternalUsers('off', [create('new', 'local2')]))[0].success, false)
})

test('paginates filtered results and keeps groups optional and consistent with member counts', async context => {
  const api = await setup(context, mock)
  const [corp, dev, partner] = await api.listPreProvisionChannels()
  assert.deepEqual(await api.queryUserSyncExternalGroups(corp.id, {}), [])
  assert.deepEqual(await api.users(partner.id), { data: [], total: 0 })
  const first = await api.users(corp.id)
  assert.equal(first.data.length, 12)
  assert.deepEqual(first.data[0].departmentNames, [])
  const second = await api.users(corp.id, { pageIndex: 1 })
  assert.equal(first.total, first.data.length + second.data.length)
  assert.ok(second.data.length > 0)
  const [user] = first.data
  for (const keyword of [user.displayName, user.username.slice(0, -1), user.employeeNumber, user.email.toUpperCase()]) {
    assert.equal((await api.users(corp.id, { keyword })).data[0].externalUserId, user.externalUserId)
  }
  const groups = await api.queryUserSyncExternalGroups(dev.id, {})
  assert.equal(groups.length, 3)
  for (const group of groups) {
    const page = await api.users(dev.id, { groupId: group.id, pageSize: 2 })
    assert.equal(page.total, group.memberCount)
    assert.equal(page.data.length, 2)
    assert.ok(page.data.every(row => row.departmentNames.includes(group.displayName)))
  }
  assert.equal((await api.users(dev.id, { groupId: groups[1].id, keyword: user.username })).total, 0)
})

test('queryMode enforces exact single-user lookup even on a list-enabled sample', async context => {
  const api = await setup(context, mock)
  const [corp] = await api.listPreProvisionChannels()
  const [user] = (await api.users(corp.id)).data
  const exact = (keyword, externalIdField) => api.users(corp.id, { keyword, queryMode: 'exact_lookup', externalIdField })
  for (const keyword of [undefined, '  ', user.username.slice(0, -1), user.displayName]) {
    assert.deepEqual(await exact(keyword), { data: [], total: 0 })
  }
  for (const keyword of [user.username, ` ${user.email.toUpperCase()} `, user.externalUserId]) {
    assert.deepEqual(await exact(keyword), { data: [user], total: 1 })
  }
  assert.equal((await exact(user.employeeNumber, 'externalId')).data[0].externalUserId, user.employeeNumber)
  assert.equal((await exact(user.username, 'userName')).data[0].externalUserId, user.username)
  corp.userSync.queryMode = 'exact_lookup'
  api.fixture.applications = [application('restricted', 'oidc', 'enabled', corp.userSync)]
  await api.listPreProvisionChannels()
  assert.equal((await api.users('restricted')).total, 0)
  assert.equal((await api.users('restricted', { keyword: user.username })).total, 1)
})

test('production user sync API has no mock, view-model, or application-management runtime dependencies', () => {
  const dependencies = Object.keys(real.metafile.inputs)
  assert.ok(dependencies.includes('api/system/thirdPartyUserSync.ts'))
  assert.ok(!dependencies.includes('api/system/thirdPartyUserSync.mock.ts'))
  assert.ok(!dependencies.includes('tests/mocks/thirdPartyUserSync.mock.ts'))
  assert.ok(!dependencies.includes('api/system/thirdPartyLogin.ts'))
  assert.ok(!dependencies.includes('views/system/ThirdPartyLogin/model.ts'))
})

test('real channels use only GET summaries, with no application query or sample fallback', async context => {
  const api = await setup(context, real)
  const summary = { id: 'corp', method: 'oidc', userSync: { enabled: true } }
  api.fixture.channels = [summary]
  assert.deepEqual(await api.listPreProvisionChannels(), [summary])
  api.fixture.channels = []
  assert.deepEqual(await api.listPreProvisionChannels(), [])
  api.fixture.offline = true
  await assert.rejects(api.listPreProvisionChannels(), /offline/)
  assert.deepEqual(api.fixture.calls, Array(3).fill('GET /user/third-party/user-sync/channels'))
  await assert.rejects(api.listPreProvisionAccounts(), /offline/)
  api.fixture.offline = false
  assert.equal((await api.listPreProvisionAccounts()).length, 0)
})

test('real bindings route uses user-sync prefix, accounts return raw status, and parse omits manual multipart header', async context => {
  const api = await setup(context, real)
  api.fixture.bindings = { current: { u1: 'ext-1' }, others: { u2: [{ channelId: 'dev', channelName: 'Dev', externalUserId: 'ext-2' }] } }
  const bindings = await api.listChannelBindings('corp/id')
  assert.deepEqual(bindings, api.fixture.bindings)
  assert.ok(api.fixture.calls.includes('GET /user/third-party/user-sync/corp%2Fid/bindings'))

  api.fixture.accounts = [
    { id: 'u-admin', username: 'admin', name: 'Admin', status: 1 },
    { id: 'u-off', username: 'disabled', name: 'Off', status: 0 },
    { id: '', username: 'missing-id', name: 'Invalid', status: 1 },
    { id: 'u-ok', username: 'alice', name: 'Alice', status: 1 },
  ]
  assert.deepEqual(await api.listPreProvisionAccounts(), [
    { id: 'u-admin', username: 'admin', name: 'Admin', status: 1 },
    { id: 'u-off', username: 'disabled', name: 'Off', status: 0 },
    { id: 'u-ok', username: 'alice', name: 'Alice', status: 1 },
  ])

  const file = new File(['externalUserId,username\next-1,alice'], 'bind.csv', { type: 'text/csv' })
  await api.parsePreProvisionFile('corp/id', file, 'bind_existing')
  assert.ok(api.fixture.calls.includes('/user/third-party/corp%2Fid/pre-provision/_parse?mode=bind_existing'))
  assert.equal(api.fixture.lastPostConfig, undefined)
})

async function setupImport(context, fetch) {
  const api = await setup(context, real)
  context.mock.method(globalThis, 'fetch', fetch)
  const storage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true, value: { getItem: key => key === 'Accept-Language' ? 'zh-CN' : null },
  })
  context.after(() => {
    if (storage) Object.defineProperty(globalThis, 'localStorage', storage)
    else delete globalThis.localStorage
  })
  const file = new File(['externalUserId,username\next-1,alice'], 'bind.csv', { type: 'text/csv' })
  const stream = api.streamImportManualExternalUsers('corp/id', file, { autoCreateOrganizations: true })
  return { api, stream }
}

test('stream import preserves runtime headers and decodes split UTF-8, data prefix and final unterminated line', async context => {
  const progress = { stage: 'progress', processed: 0, total: 2, successCount: 0, errorCount: 0 }
  const complete = { stage: 'complete', processed: 2, total: 2, successCount: 1, errorCount: 1, detailFile: '/file/temp/明细.xlsx' }
  const bytes = new TextEncoder().encode('data: ' + JSON.stringify(progress) + '\r\n\n' + JSON.stringify({ result: complete }))
  const split = bytes.indexOf(0xe6) + 1
  let request
  const { api, stream } = await setupImport(context, async (url, init) => {
    request = { url, ...init }
    return new Response(new ReadableStream({
      start(controller) {
        controller.enqueue(bytes.slice(0, 7))
        controller.enqueue(bytes.slice(7, split))
        controller.enqueue(bytes.slice(split))
        controller.close()
      },
    }))
  })
  api.fixture.baseApi = 'https://runtime.example/api'
  assert.deepEqual(await lastValueFrom(stream.pipe(toArray())), [progress, complete])
  const path = '/user/third-party/corp%2Fid/pre-provision/_import-stream?autoCreateOrganizations=true&autoCreateRoles=false'
  assert.equal(request.url, api.fixture.baseApi + path)
  assert.equal(api.fixture.headerPath, path)
  assert.equal(request.method, 'POST')
  assert.equal(request.body.get('file').name, 'bind.csv')
  assert.equal(request.headers.has('Content-Type'), false)
  assert.equal(request.headers.get('Accept'), 'application/x-ndjson')
  assert.equal(request.headers.get('Accept-Language'), 'zh-CN')
  assert.equal(request.headers.get('X-Access-Token'), 'test-token')
  assert.equal(request.headers.get('Time-Zone'), 'Asia/Shanghai')
  assert.equal(request.signal.aborted, false)
})

for (const [status, message] of [[400, '导入文件表头与模板不匹配，请下载最新模板后重试。'], [403, '没有组织新增权限']]) {
  test('stream import reads HTTP ' + status + ' body before teardown', async context => {
    const { api, stream } = await setupImport(context, async (url, { signal }) => {
      assert.ok(url.startsWith('/api/user/third-party/'))
      assert.ok(signal instanceof AbortSignal)
      const response = new Response(JSON.stringify({ message: ' ' + message + ' ' }), { status })
      const read = response.text.bind(response)
      response.text = async () => {
        if (signal.aborted) throw new DOMException('aborted', 'AbortError')
        const body = await read()
        if (signal.aborted) throw new DOMException('aborted', 'AbortError')
        return body
      }
      return response
    })
    await assert.rejects(lastValueFrom(stream),
      err => err instanceof api.StreamImportServerError && err.status === status && err.message === message)
  })
}

test('stream import reports single-line business errors and rejects invalid progress', async context => {
  let payload = { success: false, status: 400, message: '导入文件表头与模板不匹配' }
  const { api, stream } = await setupImport(context, async () => new Response(JSON.stringify(payload)))
  await assert.rejects(lastValueFrom(stream),
    err => err instanceof api.StreamImportServerError && err.status === 400 && err.message === payload.message)
  payload = { stage: 'progress', total: 1, processed: 2, successCount: 0, errorCount: 0 }
  await assert.rejects(lastValueFrom(stream), /Invalid import progress/)
})

test('stream import normalizes trailing baseApi slashes and tolerates missing or throwing localStorage', async context => {
  const complete = { stage: 'complete', processed: 1, total: 1, successCount: 1, errorCount: 0 }
  const urls = []
  const langHeaders = []
  const { api } = await setupImport(context, async (url, init) => {
    urls.push(url)
    langHeaders.push(init.headers.get('Accept-Language'))
    return new Response(JSON.stringify(complete) + '\n')
  })
  const file = new File(['外部唯一标识\next-1'], 'ok.csv', { type: 'text/csv' })

  // Trailing slash on baseApi and unavailable localStorage.
  api.fixture.baseApi = 'https://runtime.example/api///'
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: undefined })
  assert.deepEqual(await lastValueFrom(api.streamImportManualExternalUsers('corp', file).pipe(toArray())), [complete])

  // Root slash baseApi and throwing localStorage.getItem.
  api.fixture.baseApi = '/'
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: { getItem() { throw new Error('SecurityError') } },
  })
  assert.deepEqual(await lastValueFrom(api.streamImportManualExternalUsers('corp', file).pipe(toArray())), [complete])

  const expectedPath = '/user/third-party/corp/pre-provision/_import-stream?autoCreateOrganizations=false&autoCreateRoles=false'
  assert.deepEqual(urls, ['https://runtime.example/api' + expectedPath, expectedPath])
  assert.deepEqual(langHeaders, [null, null])
})

test('unsubscribing aborts pending import without reporting an error', async context => {
  let pending
  const { stream } = await setupImport(context, (_, { signal }) => new Promise((resolve, reject) => {
    pending = signal
    signal.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')))
  }))
  const error = context.mock.fn()
  const sub = stream.subscribe({ error })
  sub.unsubscribe()
  assert.equal(pending.aborted, true)
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(error.mock.callCount(), 0)
})

test('real user sync access rejects unsuccessful responses instead of reporting empty or successful operations', async context => {
  const api = await setup(context, real)
  api.fixture.denied = true
  await assert.rejects(api.listPreProvisionChannels())
  await assert.rejects(api.refreshUserSyncSnapshots())
  await assert.rejects(api.preProvisionExternalUsers('corp', [bind('external', 'target')]))
  assert.deepEqual(api.fixture.calls, [
    'GET /user/third-party/user-sync/channels', '/user/third-party/user-sync/_refresh', '/user/third-party/corp/_pre-provision',
  ])
})

test('real connection tests wrap drafts and omit SSO credentials for independent authentication', async context => {
  const api = await setup(context, real)
  const userSync = { enabled: true, authType: 'reuse_sso_credentials' }
  const sso = {
    method: 'oauth2', authenticationMethod: 'client_secret_basic', discovery: false, issuer: '',
    tokenUrl: 'https://login.example/token', clientId: 'corp', clientSecret: 'new-input', hasSecret: true,
  }
  assert.deepEqual(await api.testUserSyncConnection('', userSync, sso), {
    path: '/application/sso/_draft/user-sync/_test', body: { userSync, sso },
  })
  const independent = { enabled: true, authType: 'bearer_token', hasSecret: true }
  assert.deepEqual(await api.testUserSyncConnection('corp/id', independent, sso), {
    path: '/application/sso/corp%2Fid/user-sync/_test', body: { userSync: independent },
  })
})

test('real single-channel queries and provisioning encode the channel and keep the request shapes', async context => {
  const api = await setup(context, real)
  const query = { keyword: 'alice', pageIndex: 0, pageSize: 1, queryMode: 'exact_lookup', externalIdField: 'id' }
  assert.deepEqual(await api.queryUserSyncExternalUsers('corp/id', query), {
    path: '/application/sso/corp%2Fid/user-sync/users/_query', body: query,
  })
  assert.deepEqual(await api.queryUserSyncExternalGroups('corp/id', {}), {
    path: '/application/sso/corp%2Fid/user-sync/groups/_query', body: {},
  })
  const items = [create('external-1', 'alice'), bind('external-2', 'user-2')]
  assert.deepEqual(await api.preProvisionExternalUsers('corp/id', items), {
    path: '/user/third-party/corp%2Fid/_pre-provision', body: { items, syncExternalOrganizations: false, syncExternalRoles: false },
  })
  for (const options of [{ syncExternalRoles: true }, { syncExternalOrganizations: true }, { syncExternalOrganizations: true, syncExternalRoles: true }]) {
    const { body } = await api.preProvisionExternalUsers('corp/id', items, options)
    assert.deepEqual(body, { items, syncExternalOrganizations: false, syncExternalRoles: false, ...options })
  }
})

test('non-static snapshot requests use the user-sync paths and separate query and refresh bodies', async context => {
  const api = await setup(context, real)
  const query = { pageIndex: 1, pageSize: 12, channelId: 'corp', roleId: 'editor', syncStatus: 'unbound' }
  assert.deepEqual(await api.queryUserSyncSnapshots(query), { path: '/user/third-party/user-sync/users/_query', body: query })
  const channels = { pageIndex: 0, pageSize: 12, channelIds: ['dev', 'corp'], queryMode: 'exact_lookup', keyword: 'alice', syncStatus: 'all' }
  assert.deepEqual(await api.queryUserSyncSnapshots(channels), { path: '/user/third-party/user-sync/users/_query', body: channels })
  const refresh = { ...query, pageIndex: 0, channelIds: ['corp'], keyword: 'alice', groupId: 'sales' }
  assert.deepEqual(await api.refreshUserSyncSnapshots(refresh), {
    path: '/user/third-party/user-sync/_refresh', body: refresh,
  })
})

test('external role filtering precedes counts and pagination and does not alter bindings', async context => {
  const api = await setup(context, mock)
  const [corp, dev] = await api.listPreProvisionChannels()
  const page = await api.snapshots()
  assert.deepEqual((await api.snapshots({ channelId: corp.id })).roles, [])
  assert.equal(page.roles.length, 2)
  const [role] = page.roles
  assert.equal((await api.users(dev.id, { roleId: role.id })).total, role.memberCount)
  assert.equal((await api.users(corp.id, { roleId: role.id })).total, 0)
  const filtered = await api.snapshots({ roleId: role.id, pageIndex: 1, pageSize: 2 })
  assert.equal(filtered.total, role.memberCount)
  assert.equal(filtered.counts.all, role.memberCount)
  assert.equal(filtered.data.length, 2)
  assert.ok(filtered.data.every(user => user.channelId === dev.id && user.roles[0].id === role.id && user.roleNames.includes(role.displayName)))
  assert.equal((await api.snapshots({ roleId: role.id, groupId: page.groups[0].id })).total, 3)
  assert.equal((await api.snapshots({ roleId: 'unknown' })).total, 0)
  assert.deepEqual((await api.refreshUserSyncSnapshots()).counts, page.counts)
  const items = [create(filtered.data[1].externalUserId, 'external-user')]
  for (const invalid of [{ syncExternalRoles: 'false' }, { syncExternalOrganizations: 1 }]) {
    await assert.rejects(api.preProvisionExternalUsers(dev.id, items, invalid), TypeError)
  }
  const [result] = await api.preProvisionExternalUsers(dev.id, items, { syncExternalRoles: true })
  assert.equal(result.success, true)
})

test('roles require a separate endpoint, degrading independently of groups', async context => {
  const api = await setup(context, mock)
  const [corp, dev] = await api.listPreProvisionChannels()
  const check = userSync => api.testUserSyncConnection('', userSync)
  assert.deepEqual((await check(corp.userSync)).roles, [])
  const config = dev.userSync
  const result = await check(config)
  assert.equal(result.supportsRoles, true)
  assert.equal(result.samples[0].roleNames[0], result.roles[0].displayName)
  for (const rolesUrl of ['', ' /Roles ', 'https://example.com/{groupId}']) {
    assert.equal((await check({ ...config, rolesUrl })).supportsRoles, false)
  }
  config.rolesUrl = 'https://roles-fail.example.com/Roles'
  const partial = await check(config)
  assert.ok(partial.usersConnected && partial.supportsGroups && !partial.supportsRoles)
  assert.deepEqual(partial.roles, [])
  assert.ok(partial.samples.length)
  config.groupsUrl = 'https://groups-fail.example.com/Groups'
  config.rolesUrl = 'https://other.example.com/Roles'
  const independent = await check(config)
  assert.ok(independent.usersConnected && !independent.supportsGroups && independent.supportsRoles)
})

test('snapshot channel lists and exact lookup scope results, and refresh returns a full page', async context => {
  const api = await setup(context, mock)
  const [corp, dev] = await api.listPreProvisionChannels()
  const query = { channelIds: [dev.id], queryMode: 'exact_lookup', keyword: 'zhangsan' }
  const page = await api.snapshots(query)
  assert.deepEqual(page.data.map(row => row.channelId), [dev.id])
  assert.deepEqual(page.channelStatuses.map(row => row.channelId), [dev.id])
  assert.deepEqual(page.groups, [])
  assert.equal((await api.snapshots({ ...query, keyword: 'zhang' })).total, 0)
  assert.equal((await api.snapshots({ ...query, channelIds: [corp.id, dev.id] })).total, 2)
  assert.equal((await api.snapshots({ ...query, channelIds: [] })).total, 2)
  assert.deepEqual(await api.refreshUserSyncSnapshots({ channelIds: [] }), await api.snapshots())
})

test('snapshot searches and paginates across channels without refreshing or crossing bindings', async context => {
  const api = await setup(context, mock)
  const [corp, dev] = await api.listPreProvisionChannels()
  const first = await api.snapshots()
  assert.deepEqual(first.channelStatuses.map(row => [row.channelId, row.status]), [['corp', 'success'], ['dev', 'success']])
  assert.ok(first.lastSyncedAt > 0)
  assert.equal(first.total, 36)
  assert.deepEqual(first.counts, { all: 36, unbound: 34, bound: 2 })
  assert.equal(first.data.length, 12)
  const next = await api.snapshots({ pageIndex: 1 })
  assert.equal(next.lastSyncedAt, first.lastSyncedAt)
  assert.deepEqual([...new Set(next.data.map(row => row.channelId))], [corp.id, dev.id])
  const keyword = first.data[0].email.toUpperCase()
  const matches = await api.snapshots({ keyword })
  assert.deepEqual(matches.data.map(row => [row.channelName, row.channelMethod, row.externalUserId]),
    [corp, dev].map(channel => [channel.name, channel.method, first.data[0].externalUserId]))
  const [group] = first.groups
  const filtered = await api.snapshots({ groupId: group.id })
  assert.equal(filtered.total, group.memberCount)
  assert.ok(filtered.data.every(row => row.channelId === dev.id && row.departmentNames.includes(group.displayName)))
  assert.deepEqual((await api.snapshots({ channelId: corp.id })).groups, [])
  assert.equal((await api.snapshots({ channelId: dev.id, keyword, groupId: group.id })).total, 1)
  assert.deepEqual(api.fixture.calls, ['/application/_query'])
  await api.preProvisionExternalUsers(corp.id, [create(first.data[0].externalUserId, 'alice')])
  const updated = await api.snapshots({ keyword })
  assert.deepEqual(updated.data.map(row => row.boundUsername), ['alice', undefined])
  assert.deepEqual(updated.counts, { all: 2, unbound: 1, bound: 1 })
})

test('snapshot counts honor the current filters but precede binding status and pagination', async context => {
  const api = await setup(context, mock)
  const [corp, dev] = await api.listPreProvisionChannels()
  const bound = await api.snapshots({ syncStatus: 'bound', pageSize: 1, pageIndex: 1 })
  assert.deepEqual(bound.counts, { all: 36, unbound: 34, bound: 2 })
  assert.equal(bound.total, 2)
  assert.equal(bound.data.length, 1)
  assert.ok(bound.data[0].bound)
  assert.equal(bound.data[0].channelId, dev.id)
  const unbound = await api.snapshots({ syncStatus: 'unbound', channelId: corp.id })
  assert.deepEqual(unbound.counts, { all: 18, unbound: 17, bound: 1 })
  assert.equal(unbound.total, 17)
  assert.ok(unbound.data.every(row => !row.bound && row.channelId === corp.id))
  const group = await api.snapshots({ groupId: bound.groups[0].id, syncStatus: 'bound' })
  assert.deepEqual(group.counts, { all: 6, unbound: 5, bound: 1 })
  assert.equal(group.total, 1)
  assert.equal(group.data[0].boundUsername, 'chenxi')
})

test('channels can share an ID while other users have distinct IDs and departments', async context => {
  const api = await setup(context, mock)
  const [corp, dev] = await api.listPreProvisionChannels()
  corp.userSync.fetchGroups = true
  api.fixture.applications = [corp, dev].map(({ id, method, userSync }) => application(id, method, 'enabled', userSync))
  await api.listPreProvisionChannels()
  const { data: [first, second] } = await api.snapshots({ keyword: 'xuning' })
  assert.notEqual(first.externalUserId, second.externalUserId)
  assert.notDeepEqual(first.departmentNames, second.departmentNames)
  assert.ok((await api.preProvisionExternalUsers(dev.id, [create(second.externalUserId, 'dev_xuning')]))[0].success)
  assert.deepEqual((await api.snapshots({ keyword: 'xuning' })).data.map(row => row.bound), [false, true])
})

test('snapshots preserve logos but omit manual and exact-only channels even on a full keyword match', async context => {
  const api = await setup(context, mock)
  const [corp] = await api.listPreProvisionChannels()
  const logoUrl = '/images/login.png'
  corp.userSync.externalIdField = 'externalId'
  api.fixture.applications = [{ ...application('restricted', 'oidc', 'enabled', corp.userSync), logoUrl }]
  const [channel] = await api.listPreProvisionChannels()
  assert.equal(channel.logoUrl, logoUrl)
  const { data: [user], total } = await api.snapshots({ keyword: 'zhangsan' })
  assert.equal(total, 1)
  assert.equal(user.channelId, channel.id)
  assert.equal(user.channelLogoUrl, logoUrl)
  assert.equal(user.externalUserId, user.employeeNumber)
  corp.userSync.queryMode = 'exact_lookup'
  api.fixture.applications.push(application('manual', 'oauth2'))
  await api.listPreProvisionChannels()
  await api.refreshUserSyncSnapshots()
  assert.equal((await api.users('restricted', { keyword: 'zhangsan' })).total, 1)
  assert.deepEqual(await api.snapshots({ keyword: 'zhangsan' }), {
    data: [], total: 0, counts: { all: 0, unbound: 0, bound: 0 }, groups: [], roles: [], channelStatuses: [],
  })
})

test('refresh retains the last good snapshot on failure and retries only requested channels per scope', async context => {
  context.mock.timers.enable({ apis: ['Date'], now: 1000 })
  const api = await setup(context, mock)
  const [corp, dev] = await api.listPreProvisionChannels()
  dev.userSync.usersUrl = 'https://fail-once.example.com/scim/v2'
  api.fixture.applications = [corp, dev].map(({ id, method, userSync }) => application(id, method, 'enabled', userSync))
  await api.listPreProvisionChannels()
  const before = await api.snapshots({ channelId: dev.id })
  context.mock.timers.tick(1000)
  const failed = await api.refreshUserSyncSnapshots()
  assert.deepEqual(failed.channelStatuses, [
    { channelId: corp.id, channelName: corp.id, status: 'success' },
    { channelId: dev.id, channelName: dev.id, status: 'failed', error: api.MOCK_TEXT.connectionFailed },
  ])
  assert.equal(failed.lastSyncedAt, 2000)
  await api.listPreProvisionChannels()
  const cached = await api.snapshots({ channelId: dev.id })
  assert.equal(cached.lastSyncedAt, before.lastSyncedAt)
  assert.deepEqual(cached.data, before.data)
  assert.equal(cached.channelStatuses[0].status, 'failed')
  for (const scope of ['tenant', 'project']) {
    api.fixture[scope] = 'different'
    await api.listPreProvisionChannels()
    assert.equal((await api.snapshots({ channelId: dev.id })).channelStatuses[0].status, 'success')
    api.fixture[scope] = scope
  }
  context.mock.timers.tick(1000)
  const retry = await api.refreshUserSyncSnapshots({ channelIds: [dev.id], keyword: 'zhangsan', pageSize: 1 })
  assert.deepEqual(retry, await api.snapshots({ channelId: dev.id, keyword: 'zhangsan', pageSize: 1 }))
  const recovered = await api.snapshots({ channelId: dev.id })
  assert.deepEqual(recovered.channelStatuses, [{ channelId: dev.id, channelName: dev.id, status: 'success' }])
  assert.equal(recovered.lastSyncedAt, 3000)
  assert.equal((await api.snapshots({ channelId: corp.id })).lastSyncedAt, 2000)
  assert.ok(api.fixture.calls.every(path => path === '/application/_query'))
})

test('connection feedback checks absolute group URLs and keeps masked users on a group-only failure', async context => {
  const api = await setup(context, mock)
  const [, { userSync }] = await api.listPreProvisionChannels()
  const check = () => api.testUserSyncConnection('', userSync)
  assert.equal((await check()).supportsGroups, true)
  userSync.groupsUrl = '/Teams'
  assert.equal((await check()).supportsGroups, false)
  userSync.groupsUrl = 'https://other.example.com/Organizations'
  assert.equal((await check()).supportsGroups, true)
  userSync.groupsUrl = 'https://groups-fail.example.com/scim/v2/Groups'
  const partial = await check()
  assert.equal(partial.connected, false)
  assert.deepEqual(partial.groups, [])
  assert.equal(partial.usersConnected, true)
  assert.equal(partial.supportsGroups, false)
  assert.equal(partial.message, api.MOCK_TEXT.groupsConnectionFailed)
  assert.equal(partial.samples.length, 3)
  assert.ok(partial.samples.every(row => row.username.includes('*') && !row.departmentNames.length))
  userSync.groupsUrl = '//invalid.example.com'
  assert.equal((await check()).supportsGroups, false)
  userSync.fetchGroups = false
  const usersOnly = await check()
  assert.ok(usersOnly.usersConnected && usersOnly.connected && !usersOnly.supportsGroups)
  userSync.fetchGroups = true
  userSync.groupsUrl = ''
  userSync.hasSecret = false
  const failed = await check()
  assert.equal(failed.usersConnected, false)
  assert.equal(failed.supportsGroups, false)
  assert.equal(failed.message, api.MOCK_TEXT.connectionFailed)
  assert.deepEqual(failed.samples, [])
  assert.deepEqual(api.fixture.calls, ['/application/_query'])
})

test('connection preview validates independent OAuth2 and bearer without sending or disclosing credentials', async context => {
  const api = await setup(context, mock)
  const [corp, dev, partner] = await api.listPreProvisionChannels()
  const check = config => api.testUserSyncConnection('', config)
  assert.equal((await check(partner.userSync)).connected, false)
  assert.equal((await check(corp.userSync)).supportsGroups, false)
  const config = dev.userSync
  const preview = await check(config)
  assert.ok(preview.connected && preview.supportsGroups)
  assert.deepEqual(preview.groups, await api.queryUserSyncExternalGroups(dev.id, {}))
  assert.equal(preview.samples.length, 3)
  const original = (await api.users(dev.id)).data[0]
  for (const key of ['displayName', 'username', 'email', 'telephone', 'employeeNumber']) {
    assert.notEqual(preview.samples[0][key], original[key])
  }
  assert.equal(preview.samples[0].externalUserId, original.externalUserId)
  const byUsername = await check({ ...config, externalIdField: 'userName' })
  assert.ok(!JSON.stringify(byUsername).includes(original.username))
  Object.assign(config, { authType: 'oauth2_client_credentials', hasSecret: false, clientSecret: 'private-value' })
  assert.deepEqual((await check(config)).samples, [])
  Object.assign(config, { clientId: 'client', tokenUrl: 'https://id.example.com/token' })
  const result = await check(config)
  assert.ok(result.connected && !JSON.stringify(result).includes('private-value'))
  config.usersUrl = 'http://id.example.com'
  assert.equal((await check(config)).connected, false)
  assert.deepEqual(api.fixture.calls, ['/application/_query'])
})

test('query and header tokens need valid names and support default provider and URL templates', async context => {
  const api = await setup(context, mock)
  const [, { userSync }] = await api.listPreProvisionChannels()
  const check = config => api.testUserSyncConnection('', config)
  for (const [authType, tokenParamName] of [['query_token', 'access_token'], ['header_token', 'X-Api-Key']]) {
    const config = { ...userSync, provider: '', usersUrl: 'https://example.com/{groupId}/members?page={page}', authType, tokenParamName }
    assert.equal((await check(config)).usersConnected, false)
    config.mapping = { ...config.mapping, groupVariables: { groupId: 'id' } }
    config.variables = { tenant: 'acme' }
    config.groupsUrl = 'https://example.com/{tenant}/groups'
    config.fetchRoles = true
    config.rolesUrl = 'https://example.com/{tenant}/roles'
    assert.equal((await check(config)).connected, true)
    assert.equal((await check({ ...config, rolesUrl: 'https://roles-fail.example.com/{tenant}' })).supportsRoles, false)
    assert.equal((await check({ ...config, groupsUrl: 'https://groups-fail.example.com/{tenant}' })).supportsGroups, false)
    assert.equal((await check({ ...config, fetchGroups: false })).usersConnected, false)
    assert.equal((await check({ ...config, hasSecret: false })).connected, false)
    for (const invalid of ['', 'name=value', 'token name']) {
      assert.equal((await check({ ...config, tokenParamName: invalid })).connected, false)
    }
  }
})

test('SSO reuse validates the active login endpoint and secret state, ignoring stale user sync credentials', async context => {
  const api = await setup(context, mock)
  const [{ userSync }] = await api.listPreProvisionChannels()
  Object.assign(userSync, {
    authType: 'reuse_sso_credentials', tokenUrl: 'https://old.example.com/token', clientId: 'old', hasSecret: true,
  })
  const original = structuredClone(userSync)
  const check = async sso => (await api.testUserSyncConnection('app', userSync, sso)).connected
  const oidc = {
    method: 'oidc', authenticationMethod: 'client_secret_basic', discovery: true,
    issuer: 'https://id.example.com', tokenUrl: '', clientId: 'login', hasSecret: true,
  }
  const manual = { ...oidc, authenticationMethod: 'client_secret_post', discovery: false, issuer: 'tenant', tokenUrl: 'https://id.example.com/token' }
  const oauth = { ...oidc, method: 'oauth2', issuer: '', tokenUrl: manual.tokenUrl }
  assert.equal(await check(), false)
  assert.equal(await check({ ...oidc, method: 'wechat' }), false)
  assert.equal(await check({ ...oidc, issuer: 'invalid', tokenUrl: manual.tokenUrl }), false)
  for (const login of [oidc, manual, oauth]) {
    assert.equal(await check(login), true)
    assert.equal(await check({ ...login, clientId: '  ' }), false)
    assert.equal(await check({ ...login, hasSecret: false }), false)
    if (login.method === 'oidc') assert.equal(await check({ ...login, authenticationMethod: 'none' }), false)
    if (login !== oidc) assert.equal(await check({ ...login, issuer: oidc.issuer, tokenUrl: 'invalid' }), false)
  }
  assert.deepEqual(userSync, original)
  userSync.hasSecret = false
  assert.equal(await check(oidc), true)
  userSync.usersUrl = 'http://user-sync.example.com'
  assert.equal(await check(oidc), false)
  assert.deepEqual(api.fixture.calls, ['/application/_query'])
})

test('a sample username conflict is repeatable until corrected and does not reserve the external ID', async context => {
  const api = await setup(context, mock)
  const [corp] = await api.listPreProvisionChannels()
  const [user] = (await api.users(corp.id, { keyword: 'liuyang' })).data
  const draft = create(user.externalUserId, corp.usernamePrefix + user.username)
  const submit = () => api.preProvisionExternalUsers(corp.id, [draft])
  assert.equal((await submit())[0].error, api.MOCK_TEXT.usernameConflict)
  assert.equal((await submit())[0].error, api.MOCK_TEXT.usernameConflict)
  draft.username += '_2'
  const [result] = await submit()
  assert.equal(result.success, true)
  assert.ok((await api.listPreProvisionAccounts()).some(account => account.id === result.userId && account.username === draft.username))
})

test('returns independent outcomes and allows correction without overwriting successes or disabled rows', async context => {
  const api = await setup(context, mock)
  const [corp] = await api.listPreProvisionChannels()
  const { data } = await api.users(corp.id)
  const [first, second, third] = data
  const [target] = await api.listPreProvisionAccounts()
  const items = [
    create(first.externalUserId, 'alice'), create(second.externalUserId, 'ALICE'), bind(third.externalUserId, target.id),
    create(data.find(user => !user.active).externalUserId, 'disabled'),
    create(data.find(user => user.bound).externalUserId, 'taken'), create('missing', 'missing'),
  ]
  const results = await api.preProvisionExternalUsers(corp.id, items)
  assert.deepEqual(results.map(row => row.error), [
    undefined, api.MOCK_TEXT.usernameConflict, undefined, api.MOCK_TEXT.inactiveUser, 'Scim.alreadyBound', 'Scim.invalidEntry',
  ])
  assert.equal(results[2].username, target.username)
  assert.equal(results[2].userId, target.id)
  const retry = await api.preProvisionExternalUsers(corp.id, [create(second.externalUserId, 'bob'), create(first.externalUserId, 'eve')])
  assert.equal(retry[0].success, true)
  assert.equal(retry[1].error, 'Scim.alreadyBound')
  await api.listPreProvisionChannels()
  const page = await api.users(corp.id)
  assert.deepEqual(page.data.slice(0, 3).map(row => row.boundUsername), ['alice', 'bob', target.username])
  assert.ok(!page.data.find(user => !user.active).bound)
})

test('manual mode checks target availability and isolates bindings by channel, tenant and project', async context => {
  const api = await setup(context, mock)
  const [corp, dev, partner] = await api.listPreProvisionChannels()
  const target = { id: 'local', username: 'account', name: 'Alice' }
  api.fixture.accounts = [{ ...target, status: 1, unrelated: true }, { ...target, id: 'off', status: 0 }]
  assert.deepEqual(await api.listPreProvisionAccounts(), [target])
  const outcomes = await api.preProvisionExternalUsers(partner.id, [
    bind('one', 'off'), bind('one', target.id), bind('two', target.id), create('  ', 'new'), create('three', 'new'),
  ])
  assert.deepEqual(outcomes.map(row => row.error), [
    api.MOCK_TEXT.accountUnavailable, undefined, api.MOCK_TEXT.accountBound, 'Scim.invalidEntry', undefined,
  ])
  const [user] = (await api.users(corp.id)).data
  const [bound] = await api.preProvisionExternalUsers(corp.id, [bind(user.externalUserId, target.id)])
  assert.equal(bound.username, target.username)
  assert.equal((await api.users(dev.id)).data[0].bound, false)
  for (const key of ['tenant', 'project']) {
    api.fixture[key] = 'other'
    await api.listPreProvisionChannels()
    assert.equal((await api.users(corp.id)).data[0].bound, false)
    assert.deepEqual(await api.listPreProvisionAccounts(), [target])
    api.fixture[key] = key
  }
  assert.equal((await api.users(corp.id)).data[0].boundUserId, target.id)
})
