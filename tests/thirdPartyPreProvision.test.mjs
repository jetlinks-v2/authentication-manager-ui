import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'

const { outputFiles } = await build({
  entryPoints: [fileURLToPath(new URL('../views/system/User/preProvision.ts', import.meta.url))],
  bundle: true, platform: 'node', format: 'esm', write: false,
})
const model = await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].text).toString('base64')}`)
const channel = { id: 'corp', name: 'Corp', method: 'oidc', usernamePrefix: 'corp_', orgIdList: ['org'], roleIdList: ['role'] }
const dev = { ...channel, id: 'dev', name: 'Dev', usernamePrefix: 'dev_', roleIdList: ['developer'] }
const user = (id, source = channel) => ({ ...model.emptyUser(0), externalUserId: id, displayName: 'Alice',
  active: true, bound: false, channelId: source.id, channelName: source.name, channelMethod: source.method })

test('manual entry rejects duplicate trimmed IDs but respects case and ignores empty rows', () => {
  const rows = ['abc', ' abc ', 'ABC', '', ' ', 'xyz'].map(id => user(id))
  assert.deepEqual([...model.duplicateIds(rows)], ['abc'])
  rows.splice(1, 1)
  assert.equal(model.duplicateIds(rows).size, 0)
})

test('user sync is a child route and uses the add grant between import and export', () => {
  const entry = readFileSync(new URL('../index.ts', import.meta.url), 'utf8')
  const user = readFileSync(new URL('../views/system/User/index.vue', import.meta.url), 'utf8')
  assert.match(entry, /'system\/User':\s*\[\s*\{\s*code: 'Sync',\s*url: '\/Sync',[\s\S]*?import\('\.\/views\/system\/User\/Sync\/index\.vue'\)/)
  assert.match(user, /key="import"[\s\S]*?key="sync"\s*>\s*<j-permission-button :hasPermission="`\$\{permission\}:add`" @click="onSyncUsers">[\s\S]*?key="export"/)
  assert.match(user, /menu\.jumpPage\('system\/User\/Sync', \{\}\)/)
})

test('selection survives page changes, removes unchecked rows and excludes inactive and bound users', () => {
  const first = user('first')
  const page = [user('second'), { ...user('inactive'), active: false }, { ...user('linked'), bound: true }]
  const selected = model.updateSelection([first], page, page.map(model.userSelectionKey))
  assert.deepEqual(selected, [first, page[0]])
  assert.deepEqual(model.updateSelection(selected, [first], []), [page[0]])
  assert.deepEqual(model.updateSelection(selected, [first], [model.userSelectionKey(first)]), [page[0], first])
})

test('selection keys use the channelId::externalUserId table row contract', () => {
  assert.equal(model.userSelectionKey(user('ext-u-100091')), 'corp::ext-u-100091')
  assert.equal(model.userSelectionKey(user('ext-u-100091', dev)), 'dev::ext-u-100091')
})

test('selection and deselection isolate identical external IDs across channels', () => {
  const first = user('same')
  const second = user('same', dev)
  const selected = model.updateSelection([first], [second], [model.userSelectionKey(second)])
  assert.deepEqual(selected, [first, second])
  assert.deepEqual(model.updateSelection(selected, [first], []), [second])
  assert.notEqual(model.userSelectionKey(user('dev:same')), model.userSelectionKey(user('same', { id: 'corp:dev' })))
})

test('confirmation refuses stale, duplicate and unavailable selections without submitting a partial batch', () => {
  const first = user('same')
  for (const invalid of [user('other', dev), user(' same '), user(' '), { ...user('inactive'), active: false }, { ...user('linked'), bound: true }]) {
    assert.deepEqual(model.syncGroups([first, invalid], [channel]), [])
  }
})

test('external sync availability depends on the selected users, not the channel defaults', () => {
  const manual = model.manualUsers([user('manual')], channel)
  const organization = { ...user('same'), departmentNames: ['Engineering'] }
  const role = { ...user('same', dev), roleNames: ['Developer', 'Reviewer'] }
  assert.deepEqual(model.externalSyncAvailability(manual), { organizations: false, roles: false })
  assert.deepEqual(model.externalSyncAvailability([organization]), { organizations: true, roles: false })
  assert.deepEqual(model.externalSyncAvailability([role]), { organizations: false, roles: true })
  assert.deepEqual(model.externalSyncAvailability([organization, role]), { organizations: true, roles: true })
  assert.deepEqual(model.externalSyncAvailability([{ ...user('blank'), departmentNames: [' '], roleNames: [''] }]),
    { organizations: false, roles: false })
})

test('external role names prefer the snapshot labels and also support role objects from exact lookup', () => {
  const exact = model.snapshotUser({ ...user('lookup'), roles: [{ id: 'review', displayName: 'Reviewer' }] }, dev)
  assert.deepEqual(model.externalRoleNames(user('none')), [])
  assert.deepEqual(model.externalRoleNames(exact), ['Reviewer'])
  assert.deepEqual(model.externalRoleNames({ ...exact, roleNames: ['Preferred'] }), ['Preferred'])
  assert.equal(model.externalSyncAvailability([exact]).roles, true)
})

test('external sync flags stay at batch level across channels and on a failed-only retry', async () => {
  const groups = model.syncGroups([user('same'), { ...user('same', dev), departmentNames: ['Dev'], roleNames: ['Reviewer'] }], [channel, dev])
  model.applyGrants(groups, { orgIdList: [], roleIdList: [] })
  const options = { syncExternalOrganizations: true, syncExternalRoles: true }
  const calls = []
  const submit = async (id, items, flags) => {
    calls.push({ id, items, flags })
    return [{ externalUserId: 'same', success: calls.length !== 2 }]
  }
  assert.deepEqual(await model.submitGroups(groups, submit, 'failed', options), ['corp::same'])
  assert.deepEqual(await model.submitGroups(model.retryGroups(groups), submit, 'failed', options), ['dev::same'])
  assert.deepEqual(calls.map(call => call.id), ['corp', 'dev', 'dev'])
  for (const { items, flags } of calls) {
    assert.deepEqual(flags, options)
    assert.equal(items.length, 1)
    assert.equal(model.canSubmit(items[0]), true)
    assert.deepEqual(model.copyGrants(items[0]), { orgIdList: [], roleIdList: [] })
    assert.ok(!('syncExternalOrganizations' in items[0] || 'syncExternalRoles' in items[0] || 'roleNames' in items[0]))
  }
})

test('one grant action spans channels, respects per-user overrides and scopes a retry to its only remaining user', async () => {
  const groups = model.syncGroups([user('same'), user('same', dev)], [channel, dev])
  const first = groups[0].items[0]
  const second = groups[1].items[0]
  Object.assign(second, { mode: 'bind_existing', targetUserId: 'existing' })
  const grants = { orgIdList: ['shared-org'], roleIdList: ['shared-role'] }
  model.applyGrants(groups, grants)
  for (const item of [first, second]) {
    assert.deepEqual(model.copyGrants(item), grants)
    assert.notEqual(item.orgIdList, grants.orgIdList)
  }
  second.roleIdList.push('individual')
  assert.deepEqual(first.roleIdList, ['shared-role'])
  await model.submitGroups(groups, async id => [{ externalUserId: 'same', success: id === 'corp' }], 'failed')
  const retry = model.retryGroups(groups)
  assert.deepEqual(retry[0].items[0].roleIdList, ['shared-role', 'individual'])
  model.applyGrants(retry, { orgIdList: [], roleIdList: ['retry-role'] })
  assert.deepEqual(model.copyGrants(first), grants)
  assert.deepEqual(model.toProvisionItem(second), { mode: 'bind_existing', externalUserId: 'same', targetUserId: 'existing',
    orgIdList: [], roleIdList: ['retry-role'] })
})

test('manual input requires complete and unique rows, trims IDs and attaches source metadata', () => {
  const alice = { ...model.emptyUser(0), externalUserId: ' alice ', displayName: ' Alice ' }
  const source = { ...channel, logoUrl: '/logo.png' }
  for (const invalid of [model.emptyUser(1), { ...alice, displayName: ' ' }, { ...alice, externalUserId: 'alice' }]) {
    assert.deepEqual(model.manualUsers([alice, invalid], source), [])
  }
  const [row] = model.manualUsers([alice], source)
  assert.deepEqual(row, { externalUserId: 'alice', displayName: 'Alice', username: '', email: '', telephone: '',
    employeeNumber: '', title: '', departmentNames: [], active: true, bound: false,
    channelId: 'corp', channelName: 'Corp', channelMethod: 'oidc', channelLogoUrl: '/logo.png' })
})

test('channel batches match unordered responses, keep missing or rejected rows and retry only failures', async () => {
  const groups = model.syncGroups([user('same'), user('same', dev), user('missing'), user('ok')], [channel, dev])
  const [corpBatch, devBatch] = groups
  assert.equal(corpBatch.items[0].username, 'corp_same')
  assert.equal(devBatch.items[0].username, 'dev_same')
  assert.deepEqual(devBatch.items[0].roleIdList, ['developer'])
  Object.assign(devBatch.items[0], { mode: 'bind_existing', targetUserId: 'existing' })
  const calls = []
  const keys = await model.submitGroups(groups, async (id, items) => {
    calls.push([id, items])
    if (id === 'dev') throw Error('offline')
    return [{ externalUserId: 'ok', success: false, error: 'conflict' }, { externalUserId: 'same', success: true }]
  }, 'failed')
  assert.deepEqual(keys, ['corp::same'])
  assert.deepEqual(calls.map(([id, items]) => [id, items.map(item => item.externalUserId)]),
    [['corp', ['same', 'missing', 'ok']], ['dev', ['same']]])
  assert.ok(!('username' in calls[1][1][0]))
  const retry = model.retryGroups(groups)
  assert.deepEqual(retry[0].items.map(item => item.externalUserId), ['missing', 'ok'])
  assert.equal(retry[0].errors.get('ok'), 'conflict')
  assert.equal(retry[0].errors.get('missing'), 'failed')
  assert.equal(retry[1].errors.get('same'), 'failed')
  assert.equal(retry[1].items[0].targetUserId, 'existing')
  const retried = await model.submitGroups(retry, async (_, items) => items.map(item => ({ ...item, success: true })), 'failed')
  assert.deepEqual(retried, ['corp::missing', 'corp::ok', 'dev::same'])
  assert.deepEqual(model.retryGroups(retry), [])
})

test('account drafts apply the prefix and isolate platform grants from the channel, other rows and external groups', () => {
  const rows = [{ ...user('id1'), username: ' alice ', departmentNames: ['external'] }, user(' id2 ')]
  const drafts = model.accountDrafts(rows, channel)
  assert.deepEqual(drafts.map(item => item.username), ['corp_alice', 'corp_id2'])
  drafts[0].roleIdList.push('new-role')
  assert.deepEqual(channel.roleIdList, ['role'])
  assert.deepEqual(drafts[1].roleIdList, ['role'])
  assert.deepEqual(drafts[0].orgIdList, ['org'])
  assert.equal(model.accountDrafts(rows.slice(0, 1), channel, drafts)[0], drafts[0])
})

test('switching modes never submits stale account details, alternative targets or passwords', () => {
  const [draft] = model.accountDrafts([user('id')], channel)
  draft.mode = 'bind_existing'
  assert.equal(model.canSubmit(draft), false)
  draft.targetUserId = 'existing'
  assert.equal(model.canSubmit(draft), true)
  assert.deepEqual(model.toProvisionItem(draft), {
    mode: 'bind_existing', externalUserId: 'id', targetUserId: 'existing', orgIdList: ['org'], roleIdList: ['role'],
  })
  draft.mode = 'create'
  draft.username = ' '
  assert.equal(model.canSubmit(draft), false)
  draft.username = ' alice '
  const payload = model.toProvisionItem(draft)
  assert.equal(payload.username, 'alice')
  assert.ok(!('password' in payload) && !('targetUserId' in payload))
})

test('a mixed result retries only failed identities without losing manual settings', () => {
  const drafts = model.accountDrafts([user('one'), user('two')], channel)
  drafts[1].mode = 'bind_existing'
  drafts[1].targetUserId = 'existing'
  const retry = model.failedItems(drafts, [{ externalUserId: 'two', success: false }, { externalUserId: 'one', success: true }])
  assert.deepEqual(retry, [drafts[1]])
  assert.equal(model.toProvisionItem(retry[0]).targetUserId, 'existing')
})

test('directory and provisioning translations have the same keys and interpolation parameters in all locales', () => {
  const shape = locale => {
    const messages = JSON.parse(readFileSync(new URL(`../locales/lang/${locale}.json`, import.meta.url), 'utf8'))
    return Object.fromEntries(Object.entries(messages).filter(([key]) => /^(ScimConfig|Scim|PreProvision)\./.test(key))
      .map(([key, text]) => [key, text.match(/\{\w+\}/g)?.sort() || []]))
  }
  const source = shape('zh')
  assert.ok(source['PreProvision.title'] && source['ScimConfig.enabled'] && source['Scim.corp'])
  for (const key of ['externalRole', 'syncExternalOrganizations', 'syncExternalOrganizationsHint', 'noExternalOrganizations',
    'syncExternalRoles', 'syncExternalRolesHint', 'noExternalRoles', 'mergeGrantsHint']) {
    assert.deepEqual(source[`PreProvision.${key}`], [], key)
  }
  for (const locale of ['en', 'ja']) assert.deepEqual(shape(locale), source)
})
