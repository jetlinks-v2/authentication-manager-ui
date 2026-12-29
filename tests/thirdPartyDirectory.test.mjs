import assert from 'node:assert/strict'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'

const moduleRoot = fileURLToPath(new URL('..', import.meta.url))
const bundleOptions = {
  absWorkingDir: moduleRoot,
  stdin: {
    resolveDir: moduleRoot,
    contents: `export * from './api/system/thirdPartyDirectory'; export { fixture } from '@jetlinks-web/core'`,
  },
  bundle: true, write: false, platform: 'node', format: 'esm',
  plugins: [{ name: 'directory-io', setup(plugin) {
    plugin.onResolve({ filter: /^(@jetlinks-web\/core|@jetlinks-web-core\/(locales|utils))$/ },
      () => ({ path: 'directory', namespace: 'fixture' }))
    plugin.onLoad({ filter: /.*/, namespace: 'fixture' }, () => ({ contents: `
      export const fixture = { tenant: 'tenant', project: 'project', applications: [], channels: [], accounts: [], calls: [] }
      export const getRequestTenantDomain = () => fixture.tenant
      export const getProjectIdFromPathname = () => fixture.project
      export default { global: { t: key => key } }
      export const ndJson = {}
      export const request = { async get(path) {
        fixture.calls.push('GET ' + path)
        if (fixture.offline) throw new Error('offline')
        if (fixture.denied) return { success: false }
        if (path === '/user/third-party/directory/channels') return { result: fixture.channels }
        throw new Error(path)
      }, async post(path, body) {
        fixture.calls.push(path)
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
    contents: `export * from './api/system/thirdPartyDirectory.mock'; export { fixture } from '@jetlinks-web/core'`,
  },
})

async function setup(context, { outputFiles }) {
  const api = await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].text).toString('base64')}#${encodeURIComponent(context.name)}`)
  const users = (id, query) => api.queryExternalDirectoryUsers(id, {
    pageIndex: 0, pageSize: 12, queryMode: 'list_and_search', ...query,
  })
  const snapshots = query => api.queryDirectorySnapshots({ pageIndex: 0, pageSize: 12, syncStatus: 'all', ...query })
  return { ...api, users, snapshots }
}

const create = (externalUserId, username) => ({
  mode: 'create', externalUserId, username, name: 'Alice', orgIdList: [], roleIdList: [],
})
const bind = (externalUserId, targetUserId) => ({
  mode: 'bind_existing', externalUserId, targetUserId, orgIdList: [], roleIdList: [],
})
const application = (id, type, state = 'enabled') => ({
  id, name: id, provider: 'third-party', state,
  sso: { configuration: { type }, usernamePrefix: 'acme_', orgIdList: ['org'], roleIdList: ['role'] },
})

test('falls back after empty, unavailable or fully filtered queries; never lists disabled or unrelated channels', async context => {
  const api = await setup(context, mock)
  const channels = await api.listPreProvisionChannels()
  assert.deepEqual(channels.map(({ name, method, directory }) => [name, method, directory.enabled, directory.fetchGroups]), [
    ['Scim.corp', 'oidc', true, false], ['Scim.dev', 'oauth2', true, true], ['Scim.partner', 'oidc', false, false],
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
  const [{ directory }] = await api.listPreProvisionChannels()
  directory.scim2.clientSecret = 'secret-value'
  directory.externalIdField = 'userName'
  api.fixture.applications = [
    { ...application('login', { value: 'oidc' }, { value: 'enabled' }), configurations: { directory } },
    application('legacy', 'oauth2'), application('off', 'oidc', 'disabled'), application('other', 'custom'),
  ]
  const channels = await api.listPreProvisionChannels()
  assert.deepEqual(channels.map(channel => channel.id), ['login', 'legacy'])
  assert.equal(channels[0].usernamePrefix, 'acme_')
  assert.deepEqual(channels[0].orgIdList, ['org'])
  assert.deepEqual(channels[0].roleIdList, ['role'])
  assert.equal(channels[1].directory.enabled, false)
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
  assert.deepEqual(await api.queryExternalDirectoryGroups(corp.id, {}), [])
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
  const groups = await api.queryExternalDirectoryGroups(dev.id, {})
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
  corp.directory.scim2.queryMode = 'exact_lookup'
  api.fixture.applications = [{ ...application('restricted', 'oidc'), configurations: { directory: corp.directory } }]
  await api.listPreProvisionChannels()
  assert.equal((await api.users('restricted')).total, 0)
  assert.equal((await api.users('restricted', { keyword: user.username })).total, 1)
})

test('production directory API has no mock or application-management runtime dependencies', () => {
  const dependencies = Object.keys(real.metafile.inputs)
  assert.ok(dependencies.includes('api/system/thirdPartyDirectory.ts'))
  assert.ok(!dependencies.includes('api/system/thirdPartyDirectory.mock.ts'))
  assert.ok(!dependencies.includes('api/system/thirdPartyLogin.ts'))
})

test('real channels use only GET summaries, with no application query or sample fallback', async context => {
  const api = await setup(context, real)
  const summary = { id: 'corp', method: 'oidc', directory: { enabled: true } }
  api.fixture.channels = [summary]
  assert.deepEqual(await api.listPreProvisionChannels(), [summary])
  api.fixture.channels = []
  assert.deepEqual(await api.listPreProvisionChannels(), [])
  api.fixture.offline = true
  await assert.rejects(api.listPreProvisionChannels(), /offline/)
  assert.deepEqual(api.fixture.calls, Array(3).fill('GET /user/third-party/directory/channels'))
  await assert.rejects(api.listPreProvisionAccounts(), /offline/)
  api.fixture.offline = false
  assert.deepEqual(await api.listPreProvisionAccounts(), [])
})

test('real directory access rejects unsuccessful responses instead of reporting empty or successful operations', async context => {
  const api = await setup(context, real)
  api.fixture.denied = true
  await assert.rejects(api.listPreProvisionChannels())
  await assert.rejects(api.refreshDirectorySnapshots())
  await assert.rejects(api.preProvisionExternalUsers('corp', [bind('external', 'target')]))
  assert.deepEqual(api.fixture.calls, [
    'GET /user/third-party/directory/channels', '/user/third-party/directory/_refresh', '/user/third-party/corp/_pre-provision',
  ])
})

test('real connection tests wrap drafts and omit SSO credentials for independent authentication', async context => {
  const api = await setup(context, real)
  const directory = { enabled: true, scim2: { authType: 'reuse_sso_credentials' } }
  const sso = {
    method: 'oauth2', authenticationMethod: 'client_secret_basic', discovery: false, issuer: '',
    tokenUrl: 'https://login.example/token', clientId: 'corp', clientSecret: 'new-input', hasSecret: true,
  }
  assert.deepEqual(await api.testDirectoryConnection('', directory, sso), {
    path: '/application/sso/_draft/directory/_test', body: { directory, sso },
  })
  const independent = { enabled: true, scim2: { authType: 'bearer_token', hasSecret: true } }
  assert.deepEqual(await api.testDirectoryConnection('corp/id', independent, sso), {
    path: '/application/sso/corp%2Fid/directory/_test', body: { directory: independent },
  })
})

test('real single-channel queries and provisioning encode the channel and keep the request shapes', async context => {
  const api = await setup(context, real)
  const query = { keyword: 'alice', pageIndex: 0, pageSize: 1, queryMode: 'exact_lookup', externalIdField: 'id' }
  assert.deepEqual(await api.queryExternalDirectoryUsers('corp/id', query), {
    path: '/application/sso/corp%2Fid/directory/users/_query', body: query,
  })
  assert.deepEqual(await api.queryExternalDirectoryGroups('corp/id', {}), {
    path: '/application/sso/corp%2Fid/directory/groups/_query', body: {},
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

test('non-static snapshot requests use the user directory paths and separate query and refresh bodies', async context => {
  const api = await setup(context, real)
  const query = { pageIndex: 1, pageSize: 12, channelId: 'corp', roleId: 'editor', syncStatus: 'unbound' }
  assert.deepEqual(await api.queryDirectorySnapshots(query), { path: '/user/third-party/directory/users/_query', body: query })
  const channels = { pageIndex: 0, pageSize: 12, channelIds: ['dev', 'corp'], queryMode: 'exact_lookup', keyword: 'alice', syncStatus: 'all' }
  assert.deepEqual(await api.queryDirectorySnapshots(channels), { path: '/user/third-party/directory/users/_query', body: channels })
  assert.deepEqual(await api.refreshDirectorySnapshots(['dev']), {
    path: '/user/third-party/directory/_refresh', body: { channelIds: ['dev'] },
  })
})

test('external role filtering precedes counts and pagination and does not alter bindings', async context => {
  const api = await setup(context, mock)
  const [corp, dev] = await api.listPreProvisionChannels()
  const page = await api.snapshots()
  assert.deepEqual((await api.snapshots({ channelId: corp.id })).roles, [])
  assert.equal(page.roles.length, 2)
  const [role] = page.roles
  const filtered = await api.snapshots({ roleId: role.id, pageIndex: 1, pageSize: 2 })
  assert.equal(filtered.total, role.memberCount)
  assert.equal(filtered.counts.all, role.memberCount)
  assert.equal(filtered.data.length, 2)
  assert.ok(filtered.data.every(user => user.channelId === dev.id && user.roles[0].id === role.id && user.roleNames.includes(role.displayName)))
  assert.equal((await api.snapshots({ roleId: role.id, groupId: page.groups[0].id })).total, 3)
  assert.equal((await api.snapshots({ roleId: 'unknown' })).total, 0)
  assert.deepEqual((await api.refreshDirectorySnapshots()).counts, page.counts)
  const items = [create(filtered.data[1].externalUserId, 'external-user')]
  for (const invalid of [{ syncExternalRoles: 'false' }, { syncExternalOrganizations: 1 }]) {
    await assert.rejects(api.preProvisionExternalUsers(dev.id, items, invalid), TypeError)
  }
  const [result] = await api.preProvisionExternalUsers(dev.id, items, { syncExternalRoles: true })
  assert.equal(result.success, true)
})

test('roles come from users or a separate endpoint, degrading independently of groups', async context => {
  const api = await setup(context, mock)
  const [corp, dev] = await api.listPreProvisionChannels()
  const check = directory => api.testDirectoryConnection('', directory)
  assert.deepEqual((await check(corp.directory)).roles, [])
  const config = dev.directory
  const embedded = await check(config)
  assert.equal(embedded.supportsRoles, true)
  assert.equal(embedded.resolvedRolesUrl, undefined)
  assert.equal(embedded.samples[0].roleNames[0], embedded.roles[0].displayName)
  config.scim2.rolesUrl = ' /Roles '
  assert.equal((await check(config)).resolvedRolesUrl, `${config.scim2.baseUrl}/Roles`)
  config.scim2.rolesUrl = 'https://roles-fail.example.com/Roles'
  const partial = await check(config)
  assert.ok(partial.usersConnected && partial.supportsGroups && !partial.supportsRoles)
  assert.equal(partial.resolvedRolesUrl, config.scim2.rolesUrl)
  assert.deepEqual(partial.roles, [])
  assert.ok(partial.samples.length)
  config.scim2.groupsUrl = 'https://groups-fail.example.com/Groups'
  config.scim2.rolesUrl = 'https://other.example.com/Roles'
  const independent = await check(config)
  assert.ok(independent.usersConnected && !independent.supportsGroups && independent.supportsRoles)
  assert.equal(independent.resolvedRolesUrl, config.scim2.rolesUrl)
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
  assert.deepEqual(await api.refreshDirectorySnapshots([]), await api.snapshots())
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
  corp.directory.fetchGroups = true
  api.fixture.applications = [corp, dev].map(({ id, method, directory }) => ({ ...application(id, method), configurations: { directory } }))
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
  corp.directory.externalIdField = 'externalId'
  api.fixture.applications = [{ ...application('restricted', 'oidc'), logoUrl, configurations: { directory: corp.directory } }]
  const [channel] = await api.listPreProvisionChannels()
  assert.equal(channel.logoUrl, logoUrl)
  const { data: [user], total } = await api.snapshots({ keyword: 'zhangsan' })
  assert.equal(total, 1)
  assert.equal(user.channelId, channel.id)
  assert.equal(user.channelLogoUrl, logoUrl)
  assert.equal(user.externalUserId, user.employeeNumber)
  corp.directory.scim2.queryMode = 'exact_lookup'
  api.fixture.applications.push(application('manual', 'oauth2'))
  await api.listPreProvisionChannels()
  await api.refreshDirectorySnapshots()
  assert.equal((await api.users('restricted', { keyword: 'zhangsan' })).total, 1)
  assert.deepEqual(await api.snapshots({ keyword: 'zhangsan' }), {
    data: [], total: 0, counts: { all: 0, unbound: 0, bound: 0 }, groups: [], roles: [], channelStatuses: [],
  })
})

test('refresh retains the last good snapshot on failure and retries only requested channels per scope', async context => {
  context.mock.timers.enable({ apis: ['Date'], now: 1000 })
  const api = await setup(context, mock)
  const [corp, dev] = await api.listPreProvisionChannels()
  dev.directory.scim2.baseUrl = 'https://fail-once.example.com/scim/v2'
  api.fixture.applications = [corp, dev].map(({ id, method, directory }) => ({
    ...application(id, method), configurations: { directory },
  }))
  await api.listPreProvisionChannels()
  const before = await api.snapshots({ channelId: dev.id })
  context.mock.timers.tick(1000)
  await api.refreshDirectorySnapshots()
  const failed = await api.snapshots()
  assert.deepEqual(failed.channelStatuses, [
    { channelId: corp.id, channelName: corp.id, status: 'success' },
    { channelId: dev.id, channelName: dev.id, status: 'failed', error: 'Scim.connectionFailed' },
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
  await api.refreshDirectorySnapshots([dev.id])
  const recovered = await api.snapshots({ channelId: dev.id })
  assert.deepEqual(recovered.channelStatuses, [{ channelId: dev.id, channelName: dev.id, status: 'success' }])
  assert.equal(recovered.lastSyncedAt, 3000)
  assert.equal((await api.snapshots({ channelId: corp.id })).lastSyncedAt, 2000)
  assert.ok(api.fixture.calls.every(path => path === '/application/_query'))
})

test('connection feedback resolves optional group paths and keeps masked users on a group-only failure', async context => {
  const api = await setup(context, mock)
  const [, { directory }] = await api.listPreProvisionChannels()
  const check = () => api.testDirectoryConnection('', directory)
  const { scim2 } = directory
  assert.equal((await check()).resolvedGroupsUrl, `${scim2.baseUrl}/Groups`)
  scim2.groupsUrl = '/Teams'
  assert.equal((await check()).resolvedGroupsUrl, `${scim2.baseUrl}/Teams`)
  scim2.groupsUrl = 'https://other.example.com/Organizations'
  assert.equal((await check()).resolvedGroupsUrl, scim2.groupsUrl)
  scim2.groupsUrl = 'https://groups-fail.example.com/scim/v2/Groups'
  const partial = await check()
  assert.equal(partial.connected, false)
  assert.deepEqual(partial.groups, [])
  assert.equal(partial.usersConnected, true)
  assert.equal(partial.supportsGroups, false)
  assert.equal(partial.message, 'Scim.groupsConnectionFailed')
  assert.equal(partial.samples.length, 3)
  assert.ok(partial.samples.every(row => row.username.includes('*') && !row.departmentNames.length))
  scim2.groupsUrl = '//invalid.example.com'
  assert.equal((await check()).resolvedGroupsUrl, undefined)
  assert.equal((await check()).supportsGroups, false)
  directory.fetchGroups = false
  const usersOnly = await check()
  assert.ok(usersOnly.usersConnected && usersOnly.connected && !usersOnly.supportsGroups)
  assert.equal(usersOnly.resolvedGroupsUrl, undefined)
  directory.fetchGroups = true
  scim2.groupsUrl = ''
  scim2.hasSecret = false
  const failed = await check()
  assert.equal(failed.usersConnected, false)
  assert.equal(failed.supportsGroups, false)
  assert.equal(failed.message, 'Scim.connectionFailed')
  assert.deepEqual(failed.samples, [])
  assert.deepEqual(api.fixture.calls, ['/application/_query'])
})

test('connection preview validates independent OAuth2 and bearer without sending or disclosing credentials', async context => {
  const api = await setup(context, mock)
  const [corp, dev, partner] = await api.listPreProvisionChannels()
  const check = config => api.testDirectoryConnection('', config)
  assert.equal((await check(partner.directory)).connected, false)
  assert.equal((await check(corp.directory)).supportsGroups, false)
  const config = dev.directory
  const preview = await check(config)
  assert.ok(preview.connected && preview.supportsGroups)
  assert.deepEqual(preview.groups, await api.queryExternalDirectoryGroups(dev.id, {}))
  assert.equal(preview.samples.length, 3)
  const original = (await api.users(dev.id)).data[0]
  for (const key of ['displayName', 'username', 'email', 'telephone', 'employeeNumber']) {
    assert.notEqual(preview.samples[0][key], original[key])
  }
  assert.equal(preview.samples[0].externalUserId, original.externalUserId)
  const byUsername = await check({ ...config, externalIdField: 'userName' })
  assert.ok(!JSON.stringify(byUsername).includes(original.username))
  Object.assign(config.scim2, { authType: 'oauth2_client_credentials', hasSecret: false, clientSecret: 'private-value' })
  assert.deepEqual((await check(config)).samples, [])
  Object.assign(config.scim2, { clientId: 'client', tokenUrl: 'https://id.example.com/token' })
  const result = await check(config)
  assert.ok(result.connected && !JSON.stringify(result).includes('private-value'))
  config.scim2.baseUrl = 'http://id.example.com'
  assert.equal((await check(config)).connected, false)
  assert.deepEqual(api.fixture.calls, ['/application/_query'])
})

test('SSO reuse validates the active login endpoint and secret state, ignoring stale directory credentials', async context => {
  const api = await setup(context, mock)
  const [{ directory }] = await api.listPreProvisionChannels()
  Object.assign(directory.scim2, {
    authType: 'reuse_sso_credentials', tokenUrl: 'https://old.example.com/token', clientId: 'old', hasSecret: true,
  })
  const original = structuredClone(directory)
  const check = async sso => (await api.testDirectoryConnection('app', directory, sso)).connected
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
  assert.deepEqual(directory, original)
  directory.scim2.hasSecret = false
  assert.equal(await check(oidc), true)
  directory.scim2.baseUrl = 'http://directory.example.com'
  assert.equal(await check(oidc), false)
  assert.deepEqual(api.fixture.calls, ['/application/_query'])
})

test('a sample username conflict is repeatable until corrected and does not reserve the external ID', async context => {
  const api = await setup(context, mock)
  const [corp] = await api.listPreProvisionChannels()
  const [user] = (await api.users(corp.id, { keyword: 'liuyang' })).data
  const draft = create(user.externalUserId, corp.usernamePrefix + user.username)
  const submit = () => api.preProvisionExternalUsers(corp.id, [draft])
  assert.equal((await submit())[0].error, 'Scim.usernameConflict')
  assert.equal((await submit())[0].error, 'Scim.usernameConflict')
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
  assert.deepEqual(results.map(row => row.error), [undefined, 'Scim.usernameConflict', undefined, 'Scim.inactiveUser', 'Scim.alreadyBound', 'Scim.invalidEntry'])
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
  assert.deepEqual(outcomes.map(row => row.error), ['Scim.accountUnavailable', undefined, 'Scim.accountBound', 'Scim.invalidEntry', undefined])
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
