import assert from 'node:assert/strict'
import test from 'node:test'
import { build } from 'esbuild'
import { coreI18nPlugin } from '../../../jetlinks-web-core/tests/helpers/coreI18nPlugin.mjs'

const { outputFiles } = await build({
  entryPoints: [new URL('../views/system/ThirdPartyLogin/model.ts', import.meta.url).pathname],
  bundle: true, write: false, platform: 'node', format: 'esm', plugins: [coreI18nPlugin()],
})
const {
  createUserSyncConfig, createDraft, fromApplication, loginMethods, toApplicationPayload,
  canKeepUserSyncSecret, userSyncPayload, userSyncSamples, isUserSyncUrl,
  userSyncDraft, missingUserSyncDimension, isUserSyncTokenName, validVariableNames,
  isUserSyncHeaderName, isUserSyncJsonBody,
} = await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].text).toString('base64')}`)

function application(method = 'oidc') {
  const userSync = {
    ...createUserSyncConfig(), enabled: true, authType: 'oauth2_client_credentials',
    usersUrl: 'https://example.com/Users', tokenUrl: 'https://login.example.com/token', clientId: 'userSync',
    hasSecret: true, pageSize: 25, timeoutSeconds: 20,
  }
  return {
    id: 'channel', provider: 'third-party', name: 'Channel',
    sso: { userSync, configuration: { type: method, oidc: { useSharedClient: true } } },
    configurations: { other: true, authentication: { clientId: 'login', secretRef: 'login-ref' } },
  }
}

test('each draft owns disabled HTTP defaults and an independent mapping', () => {
  assert.deepEqual(loginMethods, ['oauth2', 'oidc', 'wechat', 'dingtalk'])
  const config = createUserSyncConfig()
  assert.deepEqual(config, {
    enabled: false, provider: 'default', externalIdField: 'id', fetchGroups: false, fetchRoles: false,
    usersUrl: '', groupsUrl: '', rolesUrl: '', authType: 'reuse_sso_credentials', hasSecret: false, tokenUrl: '', clientId: '',
    tokenParamName: '', scope: '', queryMode: 'list_and_search', pageSize: 50, timeoutSeconds: 10,
    variables: {},
    mapping: {
      groupVariables: {}, roleVariables: {},
      usersListPath: '', usersTotalPath: '', usernameField: '', displayNameField: '', emailField: '', telephoneField: '',
      activeField: '', activeValue: '', groupsListPath: '', groupIdField: '', groupNameField: '', rolesListPath: '',
      roleIdField: '', roleNameField: '',
    },
  })
  for (const method of ['oauth2', 'oidc', 'wechat', 'dingtalk']) {
    const draft = createDraft(method)
    draft.userSync.clientSecret = 'unused'
    draft.userSync.mapping.usernameField = 'login'
    assert.deepEqual(createDraft(method).userSync, config)
    assert.equal(toApplicationPayload(draft).sso.userSync, undefined)
    assert.equal(toApplicationPayload(draft).configurations, undefined)
    const current = { ...toApplicationPayload(draft), configurations: { other: true } }
    assert.deepEqual(fromApplication(current).userSync, config)
    assert.deepEqual(toApplicationPayload(draft, current).configurations, { other: true })
    draft.userSync.enabled = true
    assert.equal(toApplicationPayload(draft).configurations, undefined)
    assert.equal(!!toApplicationPayload(draft).sso.userSync, method === 'oauth2' || method === 'oidc')
  }
})

test('missing and empty provider select default; unknown fields and secrets never enter a draft', () => {
  for (const provider of [undefined, null, '', '   ', 'default']) {
    const draft = userSyncDraft({ provider, authType: 'query_token', clientSecret: 'private', extra: 'discard' })
    assert.equal(draft.provider, 'default')
    assert.equal(draft.hasSecret, true)
    assert.equal('clientSecret' in draft, false)
    assert.equal('extra' in draft, false)
  }
})

test('only sso.userSync supplies settings, including when explicitly disabled', () => {
  const current = application()
  const active = current.sso.userSync
  current.sso.directory = active
  current.configurations.directory = active
  for (const empty of [undefined, {}, { enabled: false }]) {
    current.sso.userSync = empty
    assert.deepEqual(fromApplication(current, true).userSync, createUserSyncConfig())
  }
})

test('token names match the backend alphabet and only headers exclude transport names', () => {
  for (const header of [true, false]) {
    for (const valid of ['access_token', 'X-Api-Key', 'a.0~']) assert.equal(isUserSyncTokenName(valid, header), true)
    for (const invalid of ['', ' ', 'name=value', 'x/y', 'a b', '名字']) assert.equal(isUserSyncTokenName(invalid, header), false)
  }
  for (const name of ['Host', 'CONTENT-LENGTH', 'transfer-encoding', 'Connection', 'Upgrade', 'TE', 'Trailer', 'Expect', 'proxy-authorization', 'Proxy-Connection']) {
    assert.equal(isUserSyncTokenName(name, true), false)
    assert.equal(isUserSyncTokenName(name, false), true)
  }
})

test('variable maps round trip independently and whitelist by source and authority', () => {
  const saved = application().sso.userSync
  saved.variables = { tenant: 'a/b' }
  saved.mapping.groupVariables = { org: 'profile.login' }
  saved.mapping.usersListPath = null
  saved.mapping.roleVariables = { code: 'code' }
  const config = userSyncDraft(saved)
  assert.equal(config.mapping.usersListPath, '')
  config.variables.tenant = ' other '
  config.mapping.groupVariables.org = ' login '
  assert.equal(saved.variables.tenant, 'a/b')
  assert.equal(saved.mapping.groupVariables.org, 'profile.login')
  config.usersUrl = 'https://example.com/{tenant}/{org}/{code}?q={keyword}'
  assert.equal(isUserSyncUrl(config.usersUrl, 'users', config), true)
  assert.equal(isUserSyncUrl(config.usersUrl, 'list', config), false)
  assert.equal(missingUserSyncDimension(config), 'groupId')
  config.fetchGroups = true
  config.groupsUrl = 'https://example.com/{tenant}/groups'
  assert.equal(missingUserSyncDimension(config), 'roleId')
  config.fetchRoles = true
  config.rolesUrl = 'https://example.com/{tenant}/roles'
  assert.equal(missingUserSyncDimension(config), undefined)
  const payload = userSyncPayload(config, saved)
  assert.equal(payload.variables.tenant, 'other')
  assert.equal(payload.mapping.groupVariables.org, 'login')
  assert.equal(canKeepUserSyncSecret(config, saved), true)
  for (const url of ['{tenant}://example.com', 'https://{tenant}/list', 'https://example.com:{tenant}', 'https://example.com/{unknown}']) {
    assert.equal(isUserSyncUrl(url, 'users', config), false)
  }
  assert.equal(validVariableNames(['groupId', 'roleId']), true)
  for (const name of ['page', 'pageSize', 'keyword', '1bad', 'bad-name', '_x', '']) {
    assert.equal(validVariableNames([name]), false)
  }
  config.mapping.roleVariables.org = 'id'
  assert.equal(isUserSyncUrl(config.usersUrl, 'users', config), false)
})

test('list templates validate only static variables and pagination, users validate all sources', () => {
  const config = createUserSyncConfig()
  config.usersUrl = 'https://example.com/{groupId}/{roleId}'
  assert.equal(isUserSyncUrl(config.usersUrl, 'users', config), false)
  config.variables = { groupId: 'fixed', roleId: 'fixed' }
  assert.equal(isUserSyncUrl(config.usersUrl, 'users', config), true)
  assert.equal(missingUserSyncDimension(config), undefined)
  const list = config.usersUrl + '?p={page}&size={pageSize}'
  assert.equal(isUserSyncUrl(list + '&q={keyword}', 'list', config), false)
  for (const exports of [{ groupId: 'id' }, { dept: '  ' }, { '': 'id' }]) {
    config.mapping.groupVariables = exports
    assert.equal(isUserSyncUrl(list, 'list', config), true)
    assert.equal(isUserSyncUrl(config.usersUrl, 'users', config), false)
  }
  config.variables.roleId = ' '
  assert.equal(isUserSyncUrl(list, 'list', config), false)
})

test('inspection checks saved secret origins only for actual requests, while saving checks all', () => {
  const saved = application().sso.userSync
  const config = { ...userSyncDraft(saved), fetchGroups: true, groupsUrl: 'https://example.com/g',
    fetchRoles: true, rolesUrl: 'https://other.test/r', usersUrl: '' }
  config.mapping.groupVariables = { groupId: 'id' }
  config.mapping.roleVariables = { code: 'code', roleId: 'id' }
  assert.equal(canKeepUserSyncSecret(config, saved, 'groups'), true)
  assert.equal(canKeepUserSyncSecret(config, saved, 'roles'), false)
  config.usersUrl = 'https://example.com/{groupId}'
  assert.equal(canKeepUserSyncSecret(config, saved, 'users'), true)
  assert.equal(canKeepUserSyncSecret(config, saved), false)
  config.usersUrl += '/{code}/{roleId}'
  assert.equal(canKeepUserSyncSecret(config, saved, 'users', { code: 'ops' }), false)
  assert.equal(canKeepUserSyncSecret(config, saved, 'users', { code: 'ops', roleId: '1' }), true)
  config.mapping.roleVariables = { constructor: 'code' }
  config.usersUrl = 'https://example.com/{constructor}'
  assert.equal(canKeepUserSyncSecret(config, saved, 'users', {}), false)
  config.tokenUrl = 'https://other.test/token'
  assert.equal(canKeepUserSyncSecret(config, saved, 'groups'), false)
})

test('the list and OAuth token endpoints reject unsupported variables', () => {
  assert.equal(isUserSyncUrl('https://example.com/{groupId}', 'list'), false)
  assert.equal(isUserSyncUrl('https://example.com/{roleId}', 'list'), false)
  assert.equal(isUserSyncUrl('https://example.com/list?page={page}', 'list'), true)
  assert.equal(isUserSyncUrl('https://example.com/list?page={page}', 'token'), false)
})

test('Gitee-style templates, existing query parameters and nested response fields survive an edit', () => {
  const current = application()
  const draft = fromApplication(current, true)
  const usersUrl = 'https://gitee.com/api/v5/orgs/{groupId}/members?type=all&page={page}&per_page={pageSize}&q={keyword}'
  const groupsUrl = 'https://gitee.com/api/v5/user/orgs'
  assert.equal(isUserSyncUrl(usersUrl), false)
  draft.userSync.mapping.groupVariables = { groupId: 'login' }
  assert.equal(isUserSyncUrl(usersUrl, 'users', draft.userSync), true)
  Object.assign(draft.userSync, {
    usersUrl: ` ${usersUrl} `, fetchGroups: true, groupsUrl: ` ${groupsUrl} `, rolesUrl: 'unused',
    authType: 'query_token', tokenParamName: ' access_token ', clientSecret: 'replacement', externalIdField: ' uid ',
  })
  Object.assign(draft.userSync.mapping, { usernameField: ' login ', displayNameField: 'name', groupIdField: 'login', activeValue: '0' })
  const saved = toApplicationPayload(draft, current)
  const config = saved.sso.userSync
  assert.equal(config.usersUrl, usersUrl)
  assert.equal(config.groupsUrl, groupsUrl)
  assert.equal(config.rolesUrl, '')
  assert.equal(config.tokenParamName, 'access_token')
  assert.equal(config.externalIdField, 'uid')
  assert.equal(config.clientSecret, 'replacement')
  assert.equal(config.hasSecret, true)
  assert.deepEqual(config.mapping, { ...createUserSyncConfig().mapping, groupVariables: { groupId: 'login' }, usernameField: 'login', displayNameField: 'name', groupIdField: 'login', activeValue: '0' })
  for (const key of ['tokenUrl', 'clientId', 'scope']) assert.equal(config[key], '')
  const reopened = fromApplication(saved, true)
  assert.deepEqual(reopened.userSync.mapping, config.mapping)
  assert.equal(reopened.userSync.clientSecret, undefined)
  assert.equal(current.sso.userSync.mapping.usernameField, '')
})

for (const [variable, toggle, field] of [['groupId', 'fetchGroups', 'groupsUrl'], ['roleId', 'fetchRoles', 'rolesUrl']]) {
  test(`${variable} requires the corresponding switch and an absolute endpoint`, () => {
    const config = { ...createUserSyncConfig(), usersUrl: `https://example.com/{${variable}}/members`, [field]: 'https://example.com/list' }
    assert.equal(isUserSyncUrl(config.usersUrl, 'users', config), false)
    config.mapping[variable === 'groupId' ? 'groupVariables' : 'roleVariables'] = { [variable]: 'id' }
    assert.equal(isUserSyncUrl(config.usersUrl, 'users', config), true)
    assert.equal(missingUserSyncDimension(config), variable)
    config[toggle] = true
    assert.equal(missingUserSyncDimension(config), undefined)
    for (const value of ['', ' ', '/list', '//example.com/list', 'http://example.com/list']) {
      config[field] = value
      assert.equal(missingUserSyncDimension(config), variable)
    }
  })
}

test('list and edit strip secrets and keep the saved indicator for same-origin changes only', () => {
  for (const method of ['oauth2', 'oidc']) {
    const current = application(method)
    for (const editing of [false, true]) {
      const draft = fromApplication(current, editing)
      assert.equal(draft.userSync.clientSecret, undefined)
      assert.equal(draft.userSync.hasSecret, true)
      draft.userSync.usersUrl = 'https://EXAMPLE.com:443/people?page={page}'
      draft.userSync.mapping.usersListPath = 'data.items'
      const saved = toApplicationPayload(draft, current).sso.userSync
      assert.equal(saved.hasSecret, true)
      assert.equal('clientSecret' in saved, false)
      assert.equal(saved.pageSize, 25)
      assert.equal(saved.timeoutSeconds, 20)
    }
  }
})

for (const field of ['usersUrl', 'groupsUrl', 'rolesUrl', 'tokenUrl']) {
  test(`retaining the secret checks protocol, host and port on ${field} but not the path`, () => {
    const saved = { ...application().sso.userSync, fetchGroups: true, fetchRoles: true,
      groupsUrl: 'https://groups.test/list', rolesUrl: 'https://roles.test/list', [field]: 'https://10.1.2.3/list' }
    const draft = userSyncDraft(saved)
    draft[field] = 'https://10.1.2.3:443/updated'
    assert.equal(canKeepUserSyncSecret(draft, saved), true)
    for (const address of ['http://10.1.2.3/list', 'https://10.1.2.4/list', 'https://10.1.2.3:8443/list', '', '/list']) {
      draft[field] = address
      assert.equal(canKeepUserSyncSecret(draft, saved), false)
      assert.equal(userSyncPayload(draft, saved).hasSecret, false)
    }
  })
}

test('a newly enabled endpoint cannot redirect a saved token to another host', () => {
  const saved = application().sso.userSync
  const draft = { ...saved, fetchGroups: true, groupsUrl: 'https://other.test/list' }
  assert.equal(canKeepUserSyncSecret(draft, saved), false)
  draft.groupsUrl = 'https://example.com/list'
  assert.equal(canKeepUserSyncSecret(draft, saved), true)
  draft.fetchGroups = false
  draft.groupsUrl = 'https://other.test/list'
  assert.equal(canKeepUserSyncSecret(draft, saved), true)
  assert.equal(userSyncPayload(draft, saved).groupsUrl, '')
})

test('changing authentication discards inactive credentials; only fresh input is sent', () => {
  const saved = application().sso.userSync
  assert.equal(canKeepUserSyncSecret({ ...saved, provider: 'other' }, saved), false)
  assert.equal(canKeepUserSyncSecret({ ...saved, provider: '' }, saved), true)
  const draft = { ...saved, tokenParamName: 'access_token', scope: 'read' }
  for (const authType of ['bearer_token', 'header_token', 'query_token', 'reuse_sso_credentials']) {
    draft.authType = authType
    assert.equal(canKeepUserSyncSecret(draft, saved), false)
    const config = userSyncPayload(draft, saved)
    assert.equal(config.hasSecret, false)
    assert.equal(config.clientSecret, undefined)
    assert.equal(config.tokenUrl, '')
    assert.equal(config.clientId, '')
    const fresh = userSyncPayload({ ...draft, clientSecret: 'new' }, saved)
    assert.equal(fresh.clientSecret, authType === 'reuse_sso_credentials' ? undefined : 'new')
    assert.equal(fresh.scope, authType === 'reuse_sso_credentials' ? 'read' : '')
    assert.equal(fresh.tokenParamName, ['header_token', 'query_token'].includes(authType) ? 'access_token' : '')
  }
})

test('disabling restores saved settings, without submitting new secrets or changing SSO references', () => {
  const current = application()
  const draft = fromApplication(current, true)
  Object.assign(draft.userSync, { enabled: false, clientSecret: 'discard', usersUrl: 'incomplete', authType: 'bearer_token' })
  const payload = toApplicationPayload(draft, current)
  assert.deepEqual(payload.sso.userSync, { ...current.sso.userSync, enabled: false })
  assert.equal(payload.configurations.authentication.secretRef, 'login-ref')
})

test('user sync endpoints accept private IPv4 HTTP for local development, not public HTTP or metadata', () => {
  for (const url of ['http://192.168.32.172:19680', 'http://10.0.0.2/scim', 'http://172.31.2.3:9000']) {
    assert.equal(isUserSyncUrl(url), true)
  }
  for (const url of ['http://169.254.169.254', 'http://127.0.0.1', 'http://172.32.0.1', 'https://{groupId}.example/list', 'https://a.example/{other}', 'https://a.example/#fragment', '/Groups', '/Roles']) {
    assert.equal(isUserSyncUrl(url), false)
  }
})

test('public user sync endpoints must be absolute HTTPS URLs without inline credentials', () => {
  assert.equal(isUserSyncUrl(' https://example.com:443/scim/v2 '), true)
  for (const url of ['', 'http://example.com', 'https:example.com', 'https://', 'https://a b', 'https://user:pass@example.com',
    'https://example.com:', 'https://example.com:0/users', 'https://example.com//users', 'https://example.com/users?key=%xy']) {
    assert.equal(isUserSyncUrl(url), false)
  }
})

test('preview keeps safe columns including departmentNames for up to three users and masks email while showing real names', () => {
  const samples = ['ext-123', 'alice@example.com', '13300000000', 'fourth'].map(externalUserId => ({
    externalUserId, displayName: 'Alice', username: 'alice', departmentNames: ['研发部'], telephone: '13300000000', email: 'alice@example.com', active: externalUserId === 'ext-123',
  }))
  assert.deepEqual(userSyncSamples(samples, 'id'), [
    { displayName: 'Alice', externalUserId: 'ext-123', username: 'alice', departmentNames: ['研发部'], email: 'a***', active: true },
    { displayName: 'Alice', externalUserId: 'alice@example.com', username: 'alice', departmentNames: ['研发部'], email: 'a***', active: false },
    { displayName: 'Alice', externalUserId: '13300000000', username: 'alice', departmentNames: ['研发部'], email: 'a***', active: false },
  ])
  assert.equal(userSyncSamples([{ displayName: 'Alice', externalUserId: 'alice' }], 'userName')[0].externalUserId, 'alice')
})

test('endpoint request config supports POST json/form, custom headers, validation and upstream variable detection', () => {
  const base = createUserSyncConfig()
  base.enabled = true
  base.usersUrl = 'https://api.corp.test/users/search'
  base.variables = { tenantId: 'corp_01' }
  base.mapping.groupVariables = { deptCode: 'code' }
  base.usersRequest = {
    method: 'POST',
    headers: { 'X-Tenant-Id': '{tenantId}' },
    bodyType: 'json',
    body: '{"dept":"{deptCode}","page":{page},"pageSize":{pageSize},"keyword":"{keyword}"}',
    formFields: { ignored: '1' },
  }

  assert.equal(missingUserSyncDimension(base), 'groupId')
  base.fetchGroups = true
  base.groupsUrl = 'https://api.corp.test/depts'
  assert.equal(missingUserSyncDimension(base), undefined)

  assert.equal(isUserSyncJsonBody(base.usersRequest.body, 'users', base), true)
  assert.equal(isUserSyncJsonBody('{"x":"{undeclared}"}', 'users', base), false)
  assert.equal(isUserSyncJsonBody('{bad json}', 'users', base), false)

  assert.equal(isUserSyncHeaderName('X-Tenant-Id', base), true)
  assert.equal(isUserSyncHeaderName('Host', base), false)
  assert.equal(isUserSyncHeaderName('Authorization', base), false)
  assert.equal(isUserSyncHeaderName('X-Api-Key', { ...base, authType: 'header_token', tokenParamName: 'X-Api-Key' }), false)

  const postJsonPayload = userSyncPayload(base)
  assert.deepEqual(postJsonPayload.usersRequest, {
    method: 'POST',
    headers: { 'X-Tenant-Id': '{tenantId}' },
    bodyType: 'json',
    body: '{"dept":"{deptCode}","page":{page},"pageSize":{pageSize},"keyword":"{keyword}"}',
  })

  base.usersRequest = {
    method: 'GET',
    headers: {},
    bodyType: 'json',
    body: '{"stale":true}',
    formFields: { stale: '1' },
  }
  assert.equal(userSyncPayload(base).usersRequest, undefined)
})

test('full field path helpers format, split and inspect full options from sample structure', async () => {
  const { outputFiles: inspectBundle } = await build({
    entryPoints: [new URL('../views/system/ThirdPartyLogin/components/inspectFields.ts', import.meta.url).pathname],
    bundle: true, write: false, platform: 'node', format: 'esm',
  })
  const { formatFullFieldPath, splitFullFieldPath, inspectFields } = await import(
    `data:text/javascript;base64,${Buffer.from(inspectBundle[0].text).toString('base64')}`,
  )

  const sampleResult = {
    connected: true,
    detectedListPaths: ['data.result', 'other'],
    rawSample: {
      data: { result: [{ login: 'rd-01', name: '研发部' }] },
      other: [{ code: 'alt' }],
    },
  }

  assert.equal(formatFullFieldPath('data.result', 'login'), 'data.result.login')
  assert.equal(formatFullFieldPath('', 'login'), 'login')
  assert.equal(formatFullFieldPath('data.result', ''), '')

  const inspected = inspectFields(sampleResult, '')
  assert.deepEqual(
    inspected.fullFields.map(item => item.value),
    ['data.result.login', 'data.result.name', 'other.code'],
  )
  assert.equal(inspected.example('data.result.login'), 'rd-01')
  assert.equal(inspected.example('other.code'), 'alt')

  assert.deepEqual(
    splitFullFieldPath('data.result.login', '', sampleResult),
    { listPath: 'data.result', fieldPath: 'login' },
  )
  assert.deepEqual(
    splitFullFieldPath('other.code', 'data.result', sampleResult),
    { listPath: 'other', fieldPath: 'code' },
  )
  assert.deepEqual(
    splitFullFieldPath('data.result[].login', ''),
    { listPath: 'data.result', fieldPath: 'login' },
  )
  assert.deepEqual(
    splitFullFieldPath('data.result.name', 'data.result'),
    { listPath: 'data.result', fieldPath: 'name' },
  )
})
