import assert from 'node:assert/strict'
import test from 'node:test'
import { build } from 'esbuild'
import { coreI18nPlugin } from '../../../jetlinks-web-core/tests/helpers/coreI18nPlugin.mjs'

const { outputFiles } = await build({
  entryPoints: [new URL('../views/system/ThirdPartyLogin/model.ts', import.meta.url).pathname],
  bundle: true, write: false, platform: 'node', format: 'esm', plugins: [coreI18nPlugin()],
})
const {
  createDirectoryConfig, createDraft, fromApplication, loginMethods, toApplicationPayload,
  canKeepDirectorySecret, directoryPayload, directorySamples, isDirectoryUrl,
  isDirectoryGroupsUrl, isDirectoryRolesUrl, resolveDirectoryGroupsUrl,
} = await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].text).toString('base64')}`)

function application(method = 'oidc') {
  const directory = createDirectoryConfig()
  directory.enabled = true
  Object.assign(directory.scim2, {
    authType: 'oauth2_client_credentials',
    baseUrl: 'https://example.com/scim', tokenUrl: 'https://example.com/token', clientId: 'directory',
    hasSecret: true, clientSecret: 'never-echo', pageSize: 25, timeoutSeconds: 20,
  })
  return {
    id: 'channel', provider: 'third-party', name: 'Channel',
    sso: { configuration: { type: method, oidc: { useSharedClient: true } } },
    configurations: { directory, other: true, authentication: { clientId: 'login', secretRef: 'login-ref' } },
  }
}

test('each draft owns disabled SCIM defaults and legacy payloads stay unchanged', () => {
  assert.deepEqual(loginMethods, ['oauth2', 'oidc', 'wechat', 'dingtalk'])
  const config = createDirectoryConfig()
  assert.deepEqual(config, {
    enabled: false, protocol: 'scim2', externalIdField: 'id', fetchGroups: false, fetchRoles: false,
    scim2: {
      baseUrl: '', groupsUrl: '', rolesUrl: '', authType: 'reuse_sso_credentials', hasSecret: false, tokenUrl: '', clientId: '',
      scope: '', queryMode: 'list_and_search', pageSize: 50, timeoutSeconds: 10,
    },
  })
  for (const method of ['oauth2', 'oidc', 'wechat', 'dingtalk']) {
    const draft = createDraft(method)
    draft.directory.scim2.clientSecret = 'unused'
    assert.deepEqual(createDraft(method).directory, config)
    assert.equal(toApplicationPayload(draft).configurations, undefined)
    const current = { ...toApplicationPayload(draft), configurations: { other: true } }
    assert.deepEqual(fromApplication(current).directory, config)
    assert.deepEqual(toApplicationPayload(draft, current).configurations, { other: true })
    draft.directory.enabled = true
    assert.equal(Boolean(toApplicationPayload(draft).configurations?.directory), ['oauth2', 'oidc'].includes(method))
  }
})

test('optional groups endpoint keeps the base path, validates overrides and clears disabled values', () => {
  const base = 'https://example.com/scim/v2/'
  for (const value of ['', '/Organizations', 'https://other.example/groups']) assert.ok(isDirectoryGroupsUrl(value))
  for (const value of ['groups', '//other', '/a b', '/a\\b', '/#anchor', '/../groups', 'http://other.example']) {
    assert.equal(isDirectoryGroupsUrl(value), false, value)
  }
  assert.equal(resolveDirectoryGroupsUrl(base), base + 'Groups')
  assert.equal(resolveDirectoryGroupsUrl(base, '/Organizations'), base + 'Organizations')
  assert.equal(resolveDirectoryGroupsUrl(base, 'https://other.example/groups'), 'https://other.example/groups')
  const directory = createDirectoryConfig()
  directory.scim2.groupsUrl = ' /Teams '
  assert.equal(directoryPayload(directory).scim2.groupsUrl, '')
  directory.fetchGroups = true
  assert.equal(directoryPayload(directory).scim2.groupsUrl, '/Teams')
})

test('legacy directories default roles off; role paths are optional, trimmed and independent of groups', () => {
  const current = application()
  delete current.configurations.directory.fetchRoles
  delete current.configurations.directory.scim2.rolesUrl
  const { directory } = fromApplication(current, true)
  assert.equal(directory.fetchRoles, false)
  assert.equal(directory.scim2.rolesUrl, '')
  directory.fetchRoles = true
  directory.scim2.groupsUrl = '/Teams'
  for (const url of ['//other', 'http://10.0.0.2/Roles', 'http://example.com/Roles', '/../Roles']) {
    assert.equal(isDirectoryRolesUrl(url), false, url)
  }
  for (const url of ['', '/Roles', 'https://roles.example/v2/Roles']) {
    assert.ok(isDirectoryRolesUrl(url))
    directory.scim2.rolesUrl = ` ${url} `
    const { scim2 } = directoryPayload(directory)
    assert.equal(scim2.rolesUrl, url)
    assert.equal(scim2.groupsUrl, '')
  }
  directory.fetchGroups = true
  directory.fetchRoles = false
  const { scim2 } = directoryPayload(directory)
  assert.equal(scim2.rolesUrl, '')
  assert.equal(scim2.groupsUrl, '/Teams')
  assert.equal(directory.scim2.rolesUrl, ' https://roles.example/v2/Roles ')
})

test('changing to a new absolute role endpoint requires fresh directory credentials', () => {
  const current = application()
  const saved = current.configurations.directory
  const { directory } = fromApplication(current, true)
  directory.fetchRoles = true
  directory.scim2.rolesUrl = '/Roles'
  assert.equal(canKeepDirectorySecret(directory, saved), true)
  directory.scim2.rolesUrl = 'https://roles.example/v2/Roles'
  assert.equal(canKeepDirectorySecret(directory, saved), false)
  saved.fetchRoles = true
  saved.scim2.rolesUrl = directory.scim2.rolesUrl
  assert.equal(canKeepDirectorySecret(directory, saved), true)
})

test('SSO reuse keeps directory scope but never saves login or independent credentials', () => {
  for (const method of ['oauth2', 'oidc']) {
    const current = application(method)
    const draft = fromApplication(current, true)
    draft.clientId = 'sso-client'
    draft.tokenUrl = 'https://sso.example.com/token'
    draft.secret = 'sso-only'
    Object.assign(draft.directory.scim2, {
      authType: 'reuse_sso_credentials', scope: ' users.read groups.read ', clientSecret: 'discard',
    })
    const original = structuredClone(draft.directory)
    assert.equal(canKeepDirectorySecret(draft.directory, draft.directory), false)
    const payload = toApplicationPayload(draft, current)
    const { scim2 } = payload.configurations.directory
    assert.deepEqual(scim2, {
      baseUrl: 'https://example.com/scim', groupsUrl: '', rolesUrl: '', authType: 'reuse_sso_credentials', scope: 'users.read groups.read',
      tokenUrl: '', clientId: '', hasSecret: false, queryMode: 'list_and_search', pageSize: 25, timeoutSeconds: 20,
    })
    assert.deepEqual(draft.directory, original)
    assert.deepEqual(fromApplication(payload, true).directory.scim2, scim2)
  }
})

test('reopening and disabling SSO reuse keeps the OIDC reference only on the login client', () => {
  const current = application()
  current.configurations.directory.scim2.authType = 'reuse_sso_credentials'
  const draft = fromApplication(current, true)
  assert.equal(draft.hasSecretRef, true)
  assert.equal(draft.secret, '')
  draft.directory.enabled = false
  const { authentication, directory } = toApplicationPayload(draft, current).configurations
  assert.equal(authentication.secretRef, 'login-ref')
  assert.equal(directory.enabled, false)
  assert.deepEqual(directory.scim2, {
    ...createDirectoryConfig().scim2, baseUrl: 'https://example.com/scim', pageSize: 25, timeoutSeconds: 20,
  })
})

test('list and edit strip secrets; edit retains the saved reference independently of shared login credentials', () => {
  for (const method of ['oauth2', 'oidc']) {
    const current = application(method)
    const original = structuredClone(current)
    const draft = fromApplication(current, true)
    assert.equal('clientSecret' in fromApplication(current).directory.scim2, false)
    assert.equal('clientSecret' in draft.directory.scim2, false)
    draft.directory.scim2.clientSecret = ''
    draft.directory.scim2.queryMode = 'exact_lookup'
    draft.directory.externalIdField = 'externalId'
    draft.directory.fetchGroups = true
    const { directory, authentication, other } = toApplicationPayload(draft, current).configurations
    assert.equal('clientSecret' in directory.scim2, false)
    assert.equal(directory.scim2.hasSecret, true)
    assert.equal(directory.scim2.queryMode, 'exact_lookup')
    assert.equal(directory.scim2.pageSize, 25)
    assert.equal(directory.scim2.timeoutSeconds, 20)
    assert.equal(directory.externalIdField, 'externalId')
    assert.equal(directory.fetchGroups, true)
    assert.equal(other, true)
    assert.equal(authentication.secretRef, 'login-ref')
    draft.directory.scim2.clientSecret = 'replacement'
    assert.equal(toApplicationPayload(draft, current).configurations.directory.scim2.clientSecret, 'replacement')
    assert.deepEqual(current, original)
  }
})

test('disabling persists the switch but neither unsaved edits nor old or new inline secrets', () => {
  const current = application()
  const draft = fromApplication(current, true)
  draft.directory.enabled = false
  draft.directory.scim2.baseUrl = 'incomplete'
  draft.directory.scim2.clientSecret = 'discard'
  draft.directory.scim2.authType = 'bearer_token'
  const payload = toApplicationPayload(draft, current)
  const saved = payload.configurations.directory
  assert.equal(saved.enabled, false)
  assert.equal(saved.scim2.baseUrl, current.configurations.directory.scim2.baseUrl)
  assert.equal(saved.scim2.authType, 'oauth2_client_credentials')
  assert.equal(saved.scim2.hasSecret, true)
  assert.equal('clientSecret' in saved.scim2, false)
  assert.equal(fromApplication(payload).directory.enabled, false)
})

test('saved credentials are specific to the authentication method, endpoints and client', () => {
  const current = application()
  const saved = current.configurations.directory
  const draft = fromApplication(current, true).directory
  assert.equal(canKeepDirectorySecret(draft), false)
  assert.equal(canKeepDirectorySecret(draft, saved), true)
  for (const key of ['baseUrl', 'clientId', 'tokenUrl']) {
    draft.scim2[key] += '-changed'
    assert.equal(canKeepDirectorySecret(draft, saved), false)
    draft.scim2[key] = saved.scim2[key]
  }
  draft.scim2.authType = 'bearer_token'
  draft.scim2.scope = 'old-scope'
  assert.equal(canKeepDirectorySecret(draft, saved), false)
  const bearer = directoryPayload(draft, saved)
  assert.equal(bearer.scim2.hasSecret, false)
  assert.equal('clientSecret' in bearer.scim2, false)
  for (const key of ['tokenUrl', 'clientId', 'scope']) assert.equal(bearer.scim2[key], '')
  draft.scim2.clientSecret = 'new-token'
  assert.equal(directoryPayload(draft, saved).scim2.clientSecret, 'new-token')
  bearer.scim2.hasSecret = true
  delete draft.scim2.clientSecret
  assert.equal(canKeepDirectorySecret(draft, bearer), true)
  assert.equal('clientSecret' in directoryPayload(draft, bearer).scim2, false)
  draft.scim2.authType = 'oauth2_client_credentials'
  assert.equal(canKeepDirectorySecret(draft, bearer), false)
})

test('directory endpoints accept private IPv4 HTTP for local development, not public HTTP or metadata', () => {
  for (const url of ['http://192.168.32.172:19680', 'http://10.0.0.2/scim', 'http://172.31.2.3:9000']) {
    assert.equal(isDirectoryUrl(url), true)
  }
  for (const url of ['http://169.254.169.254', 'http://127.0.0.1', 'http://172.32.0.1', 'https://a.example?token=1']) {
    assert.equal(isDirectoryUrl(url), false)
  }
})

test('public directory endpoints must be absolute HTTPS URLs without inline credentials', () => {
  assert.equal(isDirectoryUrl(' https://example.com:443/scim/v2 '), true)
  for (const url of ['', 'http://example.com', 'https:example.com', 'https://', 'https://a b', 'https://user:pass@example.com']) {
    assert.equal(isDirectoryUrl(url), false)
  }
})

test('preview keeps only five safe columns for up to three users and masks personal identifiers', () => {
  const samples = ['ext-123', 'alice@example.com', '13300000000', 'fourth'].map(externalUserId => ({
    externalUserId, displayName: 'Alice', username: 'alice', telephone: '13300000000', email: 'alice@example.com', active: externalUserId === 'ext-123',
  }))
  assert.deepEqual(directorySamples(samples, 'id'), [
    { displayName: 'A***', externalUserId: 'ext-123', username: 'a***', email: 'a***', active: true },
    { displayName: 'A***', externalUserId: 'a***', username: 'a***', email: 'a***', active: false },
    { displayName: 'A***', externalUserId: '1***', username: 'a***', email: 'a***', active: false },
  ])
  assert.equal(directorySamples([{ displayName: 'A', externalUserId: 'alice' }], 'userName')[0].externalUserId, 'a***')
})
