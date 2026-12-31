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

test('user sync is a child route and uses the add grant after import and export', () => {
  const entry = readFileSync(new URL('../index.ts', import.meta.url), 'utf8')
  const user = readFileSync(new URL('../views/system/User/index.vue', import.meta.url), 'utf8')
  assert.match(entry, /'system\/User':\s*\[\s*\{\s*code: 'Sync',\s*url: '\/Sync',[\s\S]*?import\('\.\/views\/system\/User\/Sync\/index\.vue'\)/)
  assert.match(user, /key="import"[\s\S]*?key="export"[\s\S]*?key="sync"\s*>\s*<j-permission-button :hasPermission="`\$\{permission\}:add`" @click="onSyncUsers">/)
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
  assert.equal(model.userSelectionKey(user(' ext-u-100091 ')), 'corp::ext-u-100091')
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

test('mixed unbound and bound users create separate create and update_grants drafts without duplicating accounts', () => {
  const unbound = user('ext-new')
  const bound = {
    ...user('ext-bound'), bound: true, boundUserId: 'u-bound', boundUsername: 'bound-user',
    boundOrgIds: ['org-old'], boundRoleIds: ['role-old'],
  }
  assert.equal(model.selectable(bound), true)
  const groups = model.syncGroups([unbound, bound], [channel])
  assert.equal(groups.length, 1)
  assert.deepEqual(groups[0].items.map(item => item.mode), ['create', 'update_grants'])
  assert.deepEqual(groups[0].items[1].orgIdList, ['org-old'])
  assert.deepEqual(groups[0].items[1].roleIdList, ['role-old'])
  assert.equal(model.canSubmit(groups[0].items[1]), true)
  assert.deepEqual(model.toProvisionItem(groups[0].items[1]), {
    externalUserId: 'ext-bound', mode: 'update_grants', targetUserId: 'u-bound',
    orgIdList: ['org-old'], roleIdList: ['role-old'],
  })
  assert.equal(model.removeFromGroups(groups, model.userSelectionKey(bound))[0].items.length, 1)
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

test('provision rows follow current group order and retain the matching snapshot, draft and retry error', async () => {
  const first = { ...user(' same '), departmentNames: ['Support'] }
  const second = { ...user('same', dev), departmentNames: ['Engineering'] }
  const users = [first, second, user('other')]
  const groups = model.syncGroups(users, [channel, dev])
  const rows = model.provisionRows(groups, users)
  assert.deepEqual(rows.map(row => row.key), ['corp::same', 'corp::other', 'dev::same'])
  assert.equal(rows[0].user, first)
  assert.equal(rows[2].user, second)
  assert.equal(rows[2].item, groups[1].items[0])
  rows[2].item.username = 'edited'
  const success = await model.submitGroups(groups, async (id, items) => items.map(({ externalUserId }) => ({
    externalUserId, success: id === 'corp', error: id === 'dev' ? 'conflict' : undefined,
  })), 'failed')
  assert.deepEqual(success, [model.userSelectionKey(first), 'corp::other'])
  const retry = model.provisionRows(model.retryGroups(groups), users)
  assert.deepEqual(retry, [{ key: 'dev::same', user: second, item: rows[2].item, error: 'conflict', initialUsername: 'dev_same' }])
  assert.equal(retry[0].item.username, 'edited')
  assert.equal(retry[0].item, rows[2].item)
  assert.deepEqual(model.filterProvisionRows(retry, { keyword: 'dev_same' }), retry)
  assert.deepEqual(model.provisionRows([], users), [])
})

test('filters combine channel, external department and role with stable account searches during edits', () => {
  const users = [
    { ...user('ext-42'), username: ' Original ', departmentNames: ['Support', 'Dev'], roleNames: ['Reviewer', 'Admin'] },
    { ...user('ext-42', dev), displayName: 'Bob', departmentNames: ['DevOps'], roles: [{ displayName: 'Reviewer' }] },
    { ...user('manual'), displayName: 'Carol', email: 'contact@example.com', employeeNumber: 'EMP-123' },
  ]
  const groups = model.syncGroups(users, [channel, dev])
  const rows = model.provisionRows(groups, users)
  const [first, manual, second] = rows
  const filter = filters => model.filterProvisionRows(rows, filters)
  assert.deepEqual(filter({ channelId: '', keyword: '  ' }), rows)
  assert.deepEqual(filter({ channelId: 'corp' }), [first, manual])
  assert.deepEqual(filter({ channelId: 'dev', keyword: 'EXT-42' }), [second])
  assert.deepEqual(filter({ channelId: 'dev', department: 'Dev' }), [])
  assert.deepEqual(filter({ department: 'Dev' }), [first])
  assert.deepEqual(filter({ role: 'Reviewer' }), [first, second])
  assert.deepEqual(filter({ role: 'Review' }), [])
  assert.equal(filter({ keyword: 'corp_original' })[0], first)
  Object.assign(first.item, { username: 'Edited', name: 'Edited name' })
  for (const keyword of [' alice ', 'EXT-42', 'ORIG', 'corp_original']) {
    assert.deepEqual(filter({ channelId: 'corp', department: 'Dev', role: 'Admin', keyword }), [first])
  }
  assert.deepEqual(filter({ keyword: 'edited' }), [])
  for (const keyword of ['contact', 'EMP-123']) assert.deepEqual(filter({ keyword }), [manual])
  assert.deepEqual(filter({ department: 'DevOps', role: 'Admin' }), [])
  assert.deepEqual(filter({ department: 'Dev', keyword: 'Bob' }), [])
})

test('same department keys include the source and direct matches only, ignoring blank departments', () => {
  const source = { ...user(' source '), departmentNames: ['Dev', ' QA ', ' '] }
  const users = [source, { ...user('source', dev), departmentNames: ['QA', 'Support'] },
    { ...user('both'), departmentNames: ['Dev', 'QA'] }, { ...user('indirect'), departmentNames: ['Support'] },
    { ...user('blank'), departmentNames: [' '] }, user('manual')]
  assert.deepEqual(model.sameDepartmentKeys(users, source), new Set(['corp::source', 'dev::source', 'corp::both']))
  assert.deepEqual(model.sameDepartmentKeys(users, users[4]), new Set())
  assert.deepEqual(model.sameDepartmentKeys(users, users[5]), new Set())
})

test('targeted replacement respects channel keys, empty targets and independent grant arrays', () => {
  const groups = model.syncGroups([user('same'), user('same', dev), user('other')], [channel, dev])
  const [first, other] = groups[0].items
  const [second] = groups[1].items
  const grants = { orgIdList: ['team'], roleIdList: [] }
  model.applyGrants(groups, grants, { targetKeys: new Set() })
  assert.deepEqual(model.copyGrants(first), model.copyGrants(channel))
  model.applyGrants(groups, grants, { targetKeys: new Set(['dev::same', 'corp::other']), mergeMode: 'replace' })
  assert.deepEqual(model.copyGrants(first), model.copyGrants(channel))
  assert.deepEqual(model.copyGrants(second), grants)
  assert.deepEqual(model.copyGrants(other), grants)
  second.orgIdList.push('local')
  assert.deepEqual(other.orgIdList, ['team'])
  assert.deepEqual(grants.orgIdList, ['team'])
})

test('append preserves individual grants, deduplicates in order and scopes row copies to department peers', () => {
  const users = [{ ...user('a'), departmentNames: ['Dev'] }, { ...user('b', dev), departmentNames: ['Dev'] }, user('c')]
  const groups = model.syncGroups(users, [channel, dev])
  const [source, unrelated] = groups[0].items
  const [peer] = groups[1].items
  source.orgIdList.push('team', 'team')
  const targetKeys = model.sameDepartmentKeys(users, users[0])
  targetKeys.delete('corp::a')
  for (let pass = 0; pass < 2; pass++) model.applyGrants(groups, source, { targetKeys, mergeMode: 'append' })
  assert.deepEqual(model.copyGrants(peer), { orgIdList: ['org', 'team'], roleIdList: ['developer', 'role'] })
  assert.deepEqual(model.copyGrants(unrelated), model.copyGrants(channel))
  assert.deepEqual(source.orgIdList, ['org', 'team', 'team'])
  model.applyGrants(groups, { orgIdList: [], roleIdList: ['new', 'new'] }, { mergeMode: 'append' })
  assert.deepEqual(peer.orgIdList, ['org', 'team'])
  assert.deepEqual(peer.roleIdList, ['developer', 'role', 'new'])
  assert.deepEqual(unrelated.roleIdList, ['role', 'new'])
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

test('user sync and provisioning translations have the same keys and interpolation parameters in all locales', () => {
  const shape = locale => {
    const messages = JSON.parse(readFileSync(new URL(`../locales/lang/${locale}.json`, import.meta.url), 'utf8'))
    return Object.fromEntries(Object.entries(messages).filter(([key]) => /^(ScimConfig|Scim|PreProvision|ThirdPartyLogin)\./.test(key))
      .map(([key, text]) => [key, text.match(/\{\w+\}/g)?.sort() || []]))
  }
  const source = shape('zh')
  assert.deepEqual(source['ThirdPartyLogin.directoryUnavailable'], [])
  assert.ok(source['PreProvision.title'] && source['ScimConfig.enabled'] && source['Scim.alreadyBound'] && source['Scim.invalidEntry'])
  assert.deepEqual(source['ScimConfig.undefinedVariables'], ['{variables}'])
  for (const key of ['usersUrl', 'groupsUrl', 'rolesUrl', 'queryToken', 'headerToken', 'invalidTokenName', 'mapping']) {
    assert.deepEqual(source[`ScimConfig.${key}`], [], key)
  }
  for (const key of ['externalRole', 'syncExternalOrganizations', 'syncExternalOrganizationsHint', 'noExternalOrganizations',
    'syncExternalRoles', 'syncExternalRolesHint', 'noExternalRoles', 'mergeGrantsHint',
    'guideTitle', 'guideDesc', 'exactGuideDesc', 'manualGuideDesc', 'quickPickChannel',
    'pendingList', 'exactEmptyHeading', 'exactEmptyDesc', 'manualBanner', 'manualListTitle']) {
    assert.deepEqual(source[`PreProvision.${key}`], [], key)
  }
  for (const key of ['bindingFieldHint', 'exactBanner']) {
    assert.deepEqual(source[`PreProvision.${key}`], ['{field}'], key)
  }
  for (const key of ['applySelected', 'applyFiltered', 'applyAll', 'applied', 'copyDepartment', 'copyAll']) {
    assert.deepEqual(source[`PreProvision.${key}`], ['{count}'], key)
  }
  for (const locale of ['en', 'ja']) assert.deepEqual(shape(locale), source)
})

test('manual create items omit email and phone and auto-generate username when empty', () => {
  const rows = [
    { ...model.emptyUser(0), externalUserId: ' sub-1 ', displayName: ' 张三 ', username: '' },
    { ...model.emptyUser(1), externalUserId: ' sub-2 ', displayName: ' 李四 ', username: ' custom_li ' },
  ]
  const items = model.manualCreateItems(rows, channel, { orgIdList: ['org-a'], roleIdList: ['role-a'] })
  assert.deepEqual(items, [
    { mode: 'create', externalUserId: 'sub-1', username: 'corp_sub-1', name: '张三', orgIdList: ['org-a'], roleIdList: ['role-a'] },
    { mode: 'create', externalUserId: 'sub-2', username: 'custom_li', name: '李四', orgIdList: ['org-a'], roleIdList: ['role-a'] },
  ])
  assert.deepEqual(model.manualCreateItems([rows[0], { ...rows[1], externalUserId: 'sub-1' }], channel, { orgIdList: [], roleIdList: [] }), [])
  assert.deepEqual(model.manualCreateItems([{ ...rows[0], displayName: ' ' }], channel, { orgIdList: [], roleIdList: [] }), [])
})

test('manual bind items list existing platform accounts, detect input and bound duplicates, and apply Excel rows', () => {
  const accounts = [
    { id: 'u1', username: 'alice', name: 'Alice' },
    { id: 'u2', username: 'bob', name: 'Bob' },
    { id: 'u3', username: 'charlie', name: 'Charlie' },
  ]
  const boundMap = { u1: 'ext-bound' }
  const inputs = {}
  const summary = model.applyParsedBindRows([
    { line: 2, username: 'ALICE', externalUserId: 'ext-new-1', displayName: 'Alice' },
    { line: 3, username: 'bob', externalUserId: 'ext-2', displayName: 'Bob' },
    { line: 4, username: 'unknown_user', externalUserId: 'ext-4', displayName: 'Unknown' },
  ], accounts, boundMap, inputs)
  assert.deepEqual(summary, { matched: 1, alreadyBound: 1, notFound: ['unknown_user'] })
  assert.deepEqual(inputs, { u2: 'ext-2' })

  assert.equal(model.bindDuplicateIds(inputs, boundMap).size, 0)
  assert.deepEqual(model.manualBindItems(accounts, inputs, boundMap), [
    { mode: 'bind_existing', externalUserId: 'ext-2', targetUserId: 'u2', name: 'Bob', username: 'bob', orgIdList: [], roleIdList: [] },
  ])

  // Duplicate against an already bound external ID blocks submission
  inputs.u3 = 'ext-bound'
  assert.deepEqual([...model.bindDuplicateIds(inputs, boundMap)], ['ext-bound'])
  assert.deepEqual(model.manualBindItems(accounts, inputs, boundMap), [])

  // Duplicate across two inputs also blocks submission
  inputs.u3 = 'ext-2'
  assert.deepEqual([...model.bindDuplicateIds(inputs, boundMap)], ['ext-2'])
  assert.deepEqual(model.manualBindItems(accounts, inputs, boundMap), [])
})

test('mergeParsedCreateRows replaces initial blank row and appends onto existing rows', () => {
  const first = model.mergeParsedCreateRows([model.emptyUser(0)], [
    { line: 2, externalUserId: 'ext-1', displayName: '张三', username: '' },
  ], 0)
  assert.equal(first.rows.length, 1)
  assert.equal(first.rows[0].externalUserId, 'ext-1')
  assert.equal(first.rows[0].displayName, '张三')

  const second = model.mergeParsedCreateRows(first.rows, [
    { line: 2, externalUserId: 'ext-2', displayName: '李四', username: 'lisi' },
  ], first.nextKey)
  assert.equal(second.rows.length, 2)
  assert.equal(second.rows[1].username, 'lisi')
  assert.notEqual(second.rows[0].key, second.rows[1].key)
})

test('manual table uses VirtualTable with external 4 columns and manual drawer supports streaming external import with error download', () => {
  const tableSource = readFileSync(new URL('../views/system/User/components/UserSyncManualTable.vue', import.meta.url), 'utf8')
  assert.ok(tableSource.includes('VirtualTable'))
  assert.ok(tableSource.includes('organizationsText') && tableSource.includes('rolesText') && tableSource.includes('syncListStatus'))
  const drawerSource = readFileSync(new URL('../views/system/User/Sync/ManualOrExactSyncDrawer.vue', import.meta.url), 'utf8')
  assert.ok(drawerSource.includes('streamImportManualExternalUsers'))
  assert.ok(drawerSource.includes('downloadPreProvisionTemplate'))
  assert.ok(drawerSource.includes('getFileDownloadUrl') && drawerSource.includes('downloadStreamErrorFile'))
  assert.ok(drawerSource.includes('autoCreateOrganizations') && drawerSource.includes('autoCreateRoles'))
  assert.ok(drawerSource.includes('a-progress') && drawerSource.includes('PreProvision.downloadErrorDetailFile'))
  const bindPanelSource = readFileSync(new URL('../views/system/User/components/ManualBindAccountsPanel.vue', import.meta.url), 'utf8')
  assert.ok(bindPanelSource.includes('VirtualTable'))
  assert.ok(bindPanelSource.includes(':pagination="false"') && bindPanelSource.includes('VIRTUAL_SCROLL_THRESHOLD'))
  assert.ok(!bindPanelSource.includes('MANUAL_BIND_PAGE_SIZE'))
  assert.ok(drawerSource.includes('VirtualTable'))
  assert.ok(drawerSource.includes('ManualBindAccountsPanel'))
  assert.ok(drawerSource.includes('PreProvision.manualBindGuide'))
  assert.ok(drawerSource.includes('PreProvision.batchImportAction') && drawerSource.includes('DownOutlined'))
  assert.ok(!drawerSource.includes('PreProvision.externalImportTitle'))
  const syncIndexSource = readFileSync(new URL('../views/system/User/Sync/index.vue', import.meta.url), 'utf8')
  assert.ok(syncIndexSource.includes('VirtualTable') && syncIndexSource.includes('resetSyncedUserPasswords'))
  assert.ok(!syncIndexSource.includes('default-pwd-chip'))
  assert.ok(syncIndexSource.includes('THIRD_PARTY_PERMISSION.userUpdate') && syncIndexSource.includes('Modal.confirm'))
  const preAccountsSource = readFileSync(new URL('../views/system/User/components/PreProvisionAccounts.vue', import.meta.url), 'utf8')
  assert.ok(preAccountsSource.includes('VirtualTable') && preAccountsSource.includes('PreProvision.batchGuide'))
  assert.ok(!preAccountsSource.includes('applyToEmpty'))
  const confirmDrawerSource = readFileSync(new URL('../views/system/User/Sync/SyncConfirmDrawer.vue', import.meta.url), 'utf8')
  assert.ok(confirmDrawerSource.includes('VirtualTable') && confirmDrawerSource.includes('generateRandomPrefix') && confirmDrawerSource.includes('applyBatchPasswordToGroups'))
})

test('prefix toggle reuses channel prefix or random 6-char fallback without clobbering manually edited rows', () => {
  const random = model.generateRandomPrefix(6)
  assert.match(random, /^[a-z0-9]{6}_$/)
  const noPrefixChannel = { ...channel, id: 'plain', name: 'Plain', usernamePrefix: '' }
  const users = [{ ...user('u1'), username: 'alice' }, { ...user('u2', noPrefixChannel), username: 'bob' }]
  const groups = model.syncGroups(users, [channel, noPrefixChannel], { prefixEnabled: true, fallbackPrefix: 'abc123_' })
  assert.equal(groups[0].items[0].username, 'corp_alice')
  assert.equal(groups[1].items[0].username, 'abc123_bob')

  const edited = new Set(['plain::u2'])
  groups[1].items[0].username = 'custom_bob'
  model.applyPrefixToGroups(groups, users, { enabled: false, fallbackPrefix: 'abc123_', editedKeys: edited })
  assert.equal(groups[0].items[0].username, 'alice')
  assert.equal(groups[1].items[0].username, 'custom_bob')
})

test('applyRowGrantsToEmptyRows fills only unconfigured empty org/role fields without overwriting existing rows', () => {
  const emptyChannel = { ...channel, orgIdList: [], roleIdList: [] }
  const users = [user('u1', emptyChannel), user('u2', emptyChannel), user('u3', emptyChannel), user('u4', emptyChannel)]
  const groups = model.syncGroups(users, [emptyChannel])
  const [r1, r2, r3, r4] = groups[0].items
  r1.orgIdList = ['org-1']
  r1.roleIdList = ['role-1']
  r2.orgIdList = ['org-existing']
  r2.roleIdList = []
  r3.orgIdList = []
  r3.roleIdList = []
  r4.orgIdList = ['org-4']
  r4.roleIdList = ['role-4']

  assert.equal(model.countEmptyGrantTargets(groups, 'corp::u1', r1), 2)
  const updated = model.applyRowGrantsToEmptyRows(groups, 'corp::u1', r1)
  assert.equal(updated, 2)
  assert.deepEqual(r2.orgIdList, ['org-existing'])
  assert.deepEqual(r2.roleIdList, ['role-1'])
  assert.deepEqual(r3.orgIdList, ['org-1'])
  assert.deepEqual(r3.roleIdList, ['role-1'])
  assert.deepEqual(r4.orgIdList, ['org-4'])
  assert.deepEqual(r4.roleIdList, ['role-4'])
  assert.equal(model.countEmptyGrantTargets(groups, 'corp::u1', r1), 0)
})

test('batch password applies only to create rows and executeResetPasswordBatches chunks by 500', async () => {
  const users = [user('u1'), { ...user('u2'), bound: true, boundUserId: 'bound-2' }]
  const groups = model.syncGroups(users, [channel])
  model.applyBatchPasswordToGroups(groups, 'Batch@2026')
  assert.equal(model.toProvisionItem(groups[0].items[0]).password, 'Batch@2026')
  assert.ok(!('password' in model.toProvisionItem(groups[0].items[1])))

  const targets = Array.from({ length: 505 }, (_, i) => ({ ...user(`b-${i}`), bound: true, boundUserId: `u-${i}` }))
  const chunkSizes = []
  const outcome = await model.executeResetPasswordBatches(targets, async (_id, ids, pwd) => {
    chunkSizes.push(ids.length)
    assert.equal(pwd, 'Reset@2026')
    return ids.map(externalUserId => ({ externalUserId, displayName: externalUserId, success: true }))
  }, 'Reset@2026')
  assert.deepEqual(chunkSizes, [500, 5])
  assert.equal(outcome.succeededKeys.length, 505)
  assert.equal(outcome.failedCount, 0)
})

test('pre-provision and unbind split batches exceeding 500 items and aggregate partial chunk results', async () => {
  assert.equal(model.MAX_SYNC_BATCH_SIZE, 500)
  const users = Array.from({ length: 1205 }, (_, index) => user(`ext-${index + 1}`))
  const groups = model.syncGroups(users, [channel])
  const provisionChunkSizes = []
  const succeeded = await model.submitGroups(groups, async (_channelId, chunk) => {
    provisionChunkSizes.push(chunk.length)
    if (provisionChunkSizes.length === 2) throw new Error('chunk 2 network error')
    return chunk.map(item => ({ externalUserId: item.externalUserId, displayName: item.name, success: true }))
  }, 'submit failed')
  assert.deepEqual(provisionChunkSizes, [500, 500, 205])
  assert.equal(succeeded.length, 705)
  assert.equal(groups[0].results.length, 1205)
  const retry = model.retryGroups(groups)
  assert.equal(retry[0].items.length, 500)
  assert.equal(retry[0].items[0].externalUserId, 'ext-501')

  const unbindTargets = users.map(item => ({ ...item, bound: true, boundUserId: `u-${item.externalUserId}` }))
  const unbindChunkSizes = []
  const unbindOutcome = await model.executeUnbindBatches(unbindTargets, async (_channelId, ids) => {
    unbindChunkSizes.push(ids.length)
    return ids.map((externalUserId, idx) => idx === 0 && unbindChunkSizes.length === 2
      ? { externalUserId, displayName: externalUserId, success: false, error: 'backend busy' }
      : { externalUserId, displayName: externalUserId, success: true })
  }, { disableUser: true })
  assert.deepEqual(unbindChunkSizes, [500, 500, 205])
  assert.equal(unbindOutcome.succeededKeys.length, 1204)
  assert.equal(unbindOutcome.failedCount, 1)
  assert.deepEqual(unbindOutcome.errors, ['backend busy'])

  let cancelled = false
  let cancelledCalls = 0
  const aborted = await model.executeUnbindBatches(unbindTargets, async (_channelId, ids) => {
    cancelledCalls++
    cancelled = true
    return ids.map(externalUserId => ({ externalUserId, displayName: externalUserId, success: true }))
  }, undefined, () => cancelled)
  assert.equal(cancelledCalls, 1)
  assert.equal(aborted, undefined)
})

test('filterManageablePreProvisionAccounts excludes disabled, admin, and invalid accounts', () => {
  const accounts = [
    { id: 'u-admin', username: 'admin', name: 'Admin', status: 1 },
    { id: 'u-admin-upper', username: 'ADMIN', name: 'Admin2', status: 1 },
    { id: 'u-off', username: 'disabled', name: 'Off', status: 0 },
    { id: '', username: 'no-id', name: 'NoId', status: 1 },
    { id: 'u-ok', username: 'alice', name: 'Alice', status: 1 },
  ]
  assert.deepEqual(model.filterManageablePreProvisionAccounts(accounts), [
    { id: 'u-ok', username: 'alice', name: 'Alice' },
  ])
})

test('pre-provision username conflict lookup supports tenant-scoped usernames, bindability, and one-click switch', () => {
  const accounts = [
    { id: 'u-yb', username: 'gitee_yangbo_1@pyr7sc28', name: 'yangbo', status: 1 },
    { id: 'u-lz', username: 'gitee_SuperCarryL@pyr7sc28', name: '刘洲', status: 1 },
    { id: 'u-off', username: 'old_user@pyr7sc28', name: 'Old', status: 0 },
    { id: 'u-admin', username: 'admin', name: 'Admin', status: 1 },
    { id: 'u-plain', username: 'plain_user', name: 'Plain', status: 1 },
  ]
  const index = model.buildExistingAccountIndex(accounts)
  const resolveTenant = raw => (raw.includes('@') ? raw : `${raw}@pyr7sc28`)

  const tenantMatch = model.findExistingPreProvisionAccount(' gitee_yangbo_1 ', index, resolveTenant)
  assert.deepEqual(tenantMatch, { account: accounts[0], bindable: true })

  const caseInsensitiveMatch = model.findExistingPreProvisionAccount('gitee_supercarryl', index, resolveTenant)
  assert.deepEqual(caseInsensitiveMatch, { account: accounts[1], bindable: true })

  const disabledMatch = model.findExistingPreProvisionAccount('old_user', index, resolveTenant)
  assert.deepEqual(disabledMatch, { account: accounts[2], bindable: false })

  // Tenant-scoped create only conflicts with the tenant-resolved username, never an unscoped username.
  assert.equal(model.findExistingPreProvisionAccount('plain_user', index, resolveTenant), undefined)
  assert.equal(model.findExistingPreProvisionAccount('admin', index, resolveTenant), undefined)

  const adminMatch = model.findExistingPreProvisionAccount('admin', index)
  assert.deepEqual(adminMatch, { account: accounts[3], bindable: false })

  const plainMatch = model.findExistingPreProvisionAccount('plain_user', index)
  assert.deepEqual(plainMatch, { account: accounts[4], bindable: true })

  assert.equal(model.findExistingPreProvisionAccount('brand_new', index, resolveTenant), undefined)
  assert.equal(model.findExistingPreProvisionAccount('   ', index, resolveTenant), undefined)

  const groups = model.syncGroups([user('1996259')], [channel])
  const item = groups[0].items[0]
  groups[0].errors.set('1996259', '平台账号已存在')
  model.switchCreateRowToBindExisting(item, 'u-yb', groups[0].errors)
  assert.equal(item.mode, 'bind_existing')
  assert.equal(item.targetUserId, 'u-yb')
  assert.equal(groups[0].errors.has('1996259'), false)
  assert.equal(model.canSubmit(item), true)
  assert.deepEqual(model.toProvisionItem(item), {
    externalUserId: '1996259',
    mode: 'bind_existing',
    targetUserId: 'u-yb',
    orgIdList: ['org'],
    roleIdList: ['role'],
  })

  const preAccountsSource = readFileSync(new URL('../views/system/User/components/PreProvisionAccounts.vue', import.meta.url), 'utf8')
  assert.match(preAccountsSource, /row\.item\.mode !== PRE_PROVISION_MODE\.updateGrants/)
  assert.match(preAccountsSource, /findExistingPreProvisionAccount\(row\.item\.username,\s*accountIndex\.value,\s*resolveProjectValidationUsername\)/)
  assert.match(preAccountsSource, /record\.existingMatch/)
  assert.match(preAccountsSource, /switchRowToBindExisting/)
  assert.match(preAccountsSource, /onUsernameInput\(record\)/)
  assert.match(preAccountsSource, /clearRowError\(record\)/)
  assert.match(preAccountsSource, /itemHeight:\s*116/)

  for (const locale of ['zh', 'en', 'ja']) {
    const messages = JSON.parse(readFileSync(new URL(`../locales/lang/${locale}.json`, import.meta.url), 'utf8'))
    assert.ok(messages['PreProvision.usernameExistsHint']?.trim())
    assert.ok(messages['PreProvision.usernameExistsUnbindableHint']?.trim())
    assert.ok(messages['PreProvision.switchToBindExisting']?.trim())
  }
})
