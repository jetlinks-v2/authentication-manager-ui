import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import ts from 'typescript'
import { computed, effectScope, nextTick, onScopeDispose, reactive, ref, watch } from 'vue'
import { parse } from 'vue/compiler-sfc'

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8')
const page = read('../views/application-center/ProjectApplication/index.vue')
const source = read('../views/application-center/ProjectApplication/useApplicationList.ts')
const addPermission = 'application-center/ProjectApplication:add'

function fixture(initialGrants = [], action) {
  const grants = ref(initialGrants)
  const route = reactive({ query: { action, type: 'business' } })
  const replacements = []
  const actionsCalled = []
  const messages = []
  const lifecycle = {}
  const store = reactive({ applications: [], templates: [],
    fetchTemplates: async () => [
      { id: 't1', provider: 'third-party', name: 'Portal', description: 'OAuth access' },
      { id: 't2', provider: 'third-party', name: 'SSO', description: 'Inactive', disabled: true },
      { id: 'old', provider: 'official', name: 'Internal' },
      { id: 'legacy', name: 'Legacy' },
    ],
    createApplication: async draft => ({ id: 'created', ...draft }),
    updateApplication: async (id, patch) => { actionsCalled.push(['update', id, patch]); return null },
    loadApplications: async () => {}, loadTemplates: async () => {} })
  const dependencies = {
    vue: { computed, nextTick, onScopeDispose, reactive, ref, watch, onMounted() {},
      onActivated(fn) { lifecycle.activate = fn }, onDeactivated(fn) { lifecycle.deactivate = fn } },
    'vue-router': { useRoute: () => route, useRouter: () => ({ replace: async ({ query }) => {
      replacements.push(query)
      route.query = query
    } }) },
    'vue-i18n': { useI18n: () => ({ t: key => key }) },
    '@jetlinks-web-core/utils': { onlyMessage(...args) { messages.push(args) } },
    '@jetlinks-web-core/store/menu': { useMenuStore: () => ({ jumpPage: (name, options) => actionsCalled.push([name, options]) }) },
    '@jetlinks-web-core/store/auth': { useAuthStore: () => ({ hasPermission: key => grants.value.includes(key) }) },
    '@jetlinks-web-core/store/user': { useUserStore: () => ({ userInfo: { id: 'user' } }) },
    '@jetlinks-web-core/components/AssetOwnershipCondition': { createAssetOwnershipField: () => ({}) },
    './ownershipSelectors': { createOwnershipCreatorSelector() {} },
    './useApplicationDeletion': { useApplicationDeletion: () => ({ deletingApplicationIds: new Set(), deleteApplication: async ({ id }) => { actionsCalled.push(['remove', id]); return true } }) },
    './useApplicationOpenGuard': { useApplicationOpenGuard: () => ({ openingApplicationIds: ref([]), openApplication() {} }) },
    './useProjectApplication': { useProjectApplication: () => store },
  }
  function loadModule(sourceText) {
    const js = ts.transpileModule(sourceText, {
      compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
    }).outputText
    const module = { exports: {} }
    new Function('require', 'module', 'exports', js)(id => {
      assert.ok(id in dependencies, `Unexpected dependency: ${id}`)
      return dependencies[id]
    }, module, module.exports)
    return module.exports
  }
  dependencies['./applicationPermissions'] = loadModule(read('../views/application-center/ProjectApplication/applicationPermissions.ts'))
  dependencies['../applicationPermissions'] = dependencies['./applicationPermissions']
  dependencies['../useProjectApplication'] = dependencies['./useProjectApplication']
  dependencies['../applicationModel'] = { resultOf: response => response.result }
  dependencies['@authentication-manager-ui/api/application-center/applicationTemplate'] = {
    getApplicationTemplate: async id => ({ result: { id } }),
  }
  dependencies['@authentication-manager-ui/api/application-center/businessApplication'] = {
    getBusinessApplicationTemplateMenus: async () => ({ result: { menus: [] } }),
  }
  dependencies['./templatePreviewModel'] = { buildTemplatePreviewMenus: () => [] }
  dependencies['./useTemplatePreview'] = loadModule(read('../views/application-center/ProjectApplication/Create/useTemplatePreview.ts'))
  const { useApplicationCreate } = loadModule(read('../views/application-center/ProjectApplication/Create/useApplicationCreate.ts'))
  const create = options => scope.run(() => useApplicationCreate(options))
  const { useApplicationList } = loadModule(source)
  const scope = effectScope()
  const state = scope.run(useApplicationList)
  return { ...state, create, store, lifecycle, messages, grants, route, replacements, actionsCalled, stop: () => scope.stop() }
}

test('only the existing add button grant opens the create dialog', () => {
  for (const grants of [[], ['business-application:save'],
    ...['view', 'update', 'remove', 'action'].map(id => [`application-center/ProjectApplication:${id}`]), [addPermission]]) {
    const f = fixture(grants)
    try {
      assert.equal(f.canCreate?.value, grants.includes(addPermission))
      assert.equal(typeof f.openCreate, 'function')
      f.openCreate()
      assert.equal(f.createOpen.value, grants.includes(addPermission))
    } finally { f.stop() }
  }
})

test('one-time route creation respects add permission and preserves other query fields', () => {
  for (const authorized of [true, false]) {
    const f = fixture(authorized ? [addPermission] : [], 'create')
    try {
      assert.equal(f.createOpen.value, authorized)
      assert.deepEqual(f.replacements, [{ type: 'business' }])
      assert.equal(f.route.query.action, undefined)
    } finally { f.stop() }
  }
})

test('revoking permission closes the dialog and blocks a saved open callback', () => {
  const f = fixture([addPermission])
  try {
    assert.equal(typeof f.openCreate, 'function')
    const open = f.openCreate
    open()
    assert.equal(f.createOpen.value, true)
    f.grants.value = []
    assert.equal(f.canCreate?.value, false)
    assert.equal(f.createOpen.value, false)
    open()
    assert.equal(f.createOpen.value, false)
    f.grants.value = [addPermission]
    open()
    assert.equal(f.createOpen.value, true)
  } finally { f.stop() }
})

test('only application records form the grid and the inline create node and styles are removed', () => {
  const { descriptor, errors } = parse(page)
  assert.deepEqual(errors, [])
  const grid = descriptor.template.content.match(/<ResponsiveGrid\b[\s\S]*?<\/ResponsiveGrid>/)?.[0]
  assert.ok(grid)
  assert.match(grid, /<ApplicationCard\b/)
  assert.doesNotMatch(grid, /<button\b|create-card|createCard/)
  assert.doesNotMatch(page, /create-card|ProjectApplication\.list\.createCard/)
})

test('top and empty-state buttons use the existing add permission and guard dialog mounting', () => {
  const buttons = [...page.matchAll(/<j-permission-button\b([\s\S]*?)<\/j-permission-button>/g)]
  assert.equal(buttons.length, 1)
  assert.match(page, /<DefineEmptyCreate>\s*<j-permission-button/)
  assert.equal(page.match(/<EmptyCreateButton \/>/g)?.length, 2)
  const empty = page.match(/<CloudEmpty\s+v-else-if="!loading"[\s\S]*?<\/CloudEmpty>/)?.[0]
  assert.ok(empty)
  assert.match(empty, /:search="hasFilters"/)
  assert.ok(empty.includes("ProjectApplication.list.objectName"))
  assert.match(empty, /<EmptyCreateButton \/>\s*<template #search-action>/)
  assert.match(empty, /@click="clearFilters"/)
  for (const [, button] of buttons) {
    assert.ok(button.includes(':has-permission="`${permission}:add`"'))
    assert.match(button, /@click="openCreate"/)
  }
  assert.match(page, /<ApplicationCreateDialog\s+v-if="canCreate"/)
  assert.doesNotMatch(page, /@click="createOpen = true"/)
})

test('list and existing add permission labels consistently say add application', () => {
  for (const [locale, label] of [['zh', '新增应用'], ['en', 'Add Application'], ['ja', 'アプリケーションを追加']]) {
    const messages = JSON.parse(read(`../locales/lang/${locale}.json`))
    assert.equal(messages['ProjectApplication.list.create'], label)
    assert.equal(messages['ProjectApplication.list.createCard'], undefined)
  }
  const flatten = menus => menus.flatMap(menu => [menu, ...flatten(menu.children ?? [])])
  const menu = flatten(JSON.parse(read('../baseMenu.json'))).find(menu => menu.code === 'application-center/ProjectApplication')
  const button = menu.buttons.find(button => button.id === 'add')
  assert.equal(button.name, '新增应用')
  assert.equal(button.i18nMessages.zh_CN, '新增应用')
  assert.deepEqual(button.permissions, [{ permission: 'business-application', actions: ['save'] }])
})

test('each card handler reads its own live button grant', async t => {
  const menu = 'application-center/ProjectApplication'
  const app = { id: 'app-1', status: 'enabled' }
  const f = fixture()
  t.after(f.stop)
  const attemptAll = async () => {
    f.openDetail(app.id)
    await f.toggleApplicationStatus(app)
    await f.handleDelete(app)
    return f.actionsCalled.splice(0)
  }
  for (const [grant, expected] of [
    ['view', []],
    ['remove', [['remove', app.id]]],
    ['action', [['update', app.id, { status: 'disabled' }]]],
    ['update', [[menu + '/Detail', { params: { id: app.id } }]]],
  ]) {
    f.grants.value = [menu + ':' + grant]
    assert.deepEqual(await attemptAll(), expected)
    f.grants.value = []
    assert.deepEqual(await attemptAll(), [])
  }
})

test('standalone create chooses its destination using edit permission when creation completes', async t => {
  const menu = 'application-center/ProjectApplication'
  const f = fixture([addPermission, menu + ':update'])
  t.after(f.stop)
  const dialog = f.create({ open: () => true, embedded: () => false, onCreated() {} })
  await nextTick()
  dialog.form.templateId = 't1'
  dialog.form.name = 'New'
  await dialog.submit()
  assert.deepEqual(f.actionsCalled.pop(), [menu + '/Detail', { params: { id: 'created' } }])
  f.grants.value = [addPermission]
  await dialog.submit()
  assert.deepEqual(f.actionsCalled.pop(), [menu, {}])
})

const deferred = () => Promise.withResolvers()

function openDialog(t, prepare) {
  const f = fixture([addPermission])
  t.after(f.stop)
  prepare?.(f.store)
  const open = ref(true)
  const created = []
  const dialog = f.create({
    open: () => open.value,
    embedded: () => true,
    onOpenChange: value => { open.value = value },
    onCreated: app => created.push(app),
  })
  const fill = () => Object.assign(dialog.form, { name: ' New ', description: ' Draft ', templateId: 't1' })
  return { ...f, open, created, dialog, fill }
}

test('dialog omits the type selector and supplies translated retry, guidance and preview actions', () => {
  const source = read('../views/application-center/ProjectApplication/Create/index.vue')
  const hook = read('../views/application-center/ProjectApplication/Create/useApplicationCreate.ts')
  assert.doesNotMatch(source + hook, /applicationKind|businessApplication|a-radio|application-types/)
  assert.match(source, /:mask-closable="false"/)
  assert.match(source, /@cancel="cancelDialog"/)
  assert.match(source, /@click="selectPreview"/)
  assert.match(source, /@click="loadTemplates"/)
  assert.match(source, /:search="keyword"/)
  for (const lang of ['zh', 'en', 'ja']) {
    const messages = JSON.parse(read(`../locales/lang/${lang}.json`))
    for (const [key] of (source + hook).matchAll(/ProjectApplication\.(create|template)\.\w+/g)) {
      assert.ok(messages[key], lang + ' ' + key)
    }
  }
})

test('keyword matches template name or description and does not change a valid selection', async t => {
  const { dialog, fill } = openDialog(t)
  await nextTick()
  assert.deepEqual(dialog.templates.value.map(x => x.id), ['t1', 't2'])
  assert.deepEqual(dialog.templateCounts.value, { enabled: 1, disabled: 1 })
  assert.equal(dialog.statusText.value, 'ProjectApplication.create.nameAndTemplateRequired')
  dialog.form.templateId = 't1'
  assert.equal(dialog.statusText.value, 'ProjectApplication.create.nameRequired')
  fill()
  for (const [keyword, matches] of [[' portAL ', ['t1']], ['oauth', ['t1']], ['sso', ['t2']], ['unmatched', []]]) {
    dialog.keyword.value = keyword
    assert.deepEqual(dialog.visibleTemplates.value.map(x => x.id), matches)
    assert.equal(dialog.canSubmit.value, true)
    assert.equal(dialog.statusText.value, 'ProjectApplication.create.selected')
  }
  for (const value of ['old', 'legacy', 't2', '']) {
    dialog.form.templateId = value
    assert.equal(dialog.canSubmit.value, false)
    assert.equal(dialog.statusText.value, 'ProjectApplication.create.templateRequired')
  }
})

test('load failure is distinct from an empty catalog and retry preserves the draft', async t => {
  const { dialog, store, fill } = openDialog(t, store => {
    store.fetchTemplates = async () => { throw new Error('offline') }
  })
  fill()
  await nextTick()
  assert.equal(dialog.templatesError.value, true)
  assert.equal(dialog.statusText.value, 'ProjectApplication.create.retryHint')
  assert.equal(dialog.canSubmit.value, false)
  store.fetchTemplates = async () => []
  await dialog.loadTemplates()
  assert.equal(dialog.templatesError.value, false)
  assert.equal(dialog.visibleTemplates.value.length, 0)
  assert.equal(dialog.form.name, ' New ')
  store.fetchTemplates = async () => [{ id: 't1', provider: 'third-party' }]
  await dialog.loadTemplates()
  assert.equal(dialog.canSubmit.value, true)
})

test('cancel in preview returns to draft, selecting from preview is idempotent', async t => {
  const { dialog, open } = openDialog(t)
  await nextTick()
  dialog.form.name = 'Draft'
  dialog.keyword.value = 'Portal'
  const item = dialog.visibleTemplates.value[0]
  dialog.openPreview(item)
  dialog.cancelDialog()
  assert.equal(open.value, true)
  assert.equal(dialog.preview.template, undefined)
  assert.equal(dialog.form.templateId, '')
  for (let i = 0; i < 2; i++) {
    dialog.openPreview(item)
    dialog.selectPreview()
    assert.equal(dialog.preview.template, undefined)
    assert.equal(dialog.form.templateId, 't1')
    assert.equal(dialog.form.name, 'Draft')
    assert.equal(dialog.keyword.value, 'Portal')
  }
})

test('locks before validation, releases on validation failure and rechecks permission before writing', async t => {
  const { dialog, grants, fill, created, open } = openDialog(t)
  await nextTick()
  fill()
  let validations = 0
  const gate = deferred()
  dialog.formRef.value = { validate: () => { validations++; return gate.promise } }
  const first = dialog.submit()
  assert.equal(dialog.submitting.value, true)
  await dialog.submit()
  assert.equal(validations, 1)
  grants.value = []
  gate.resolve()
  await first
  assert.equal(created.length, 0)
  assert.equal(dialog.submitting.value, false)
  grants.value = [addPermission]
  dialog.formRef.value.validate = async () => { throw new Error('invalid') }
  await dialog.submit()
  assert.equal(dialog.submitting.value, false)
  assert.equal(open.value, true)
  assert.equal(created.length, 0)
  dialog.formRef.value.validate = async () => {}
  await dialog.submit()
  assert.equal(created.length, 1)
  assert.equal(created[0].name, 'New')
  assert.equal(created[0].description, 'Draft')
  assert.equal(open.value, false)
})

test('a rejected create keeps the draft, reports the reason and permits retry', async t => {
  const { dialog, fill, messages, open, created, store } = openDialog(t)
  await nextTick()
  fill()
  store.createApplication = async () => { throw new Error('duplicate') }
  await dialog.submit()
  assert.deepEqual(messages, [['duplicate', 'error']])
  assert.equal(dialog.form.name, ' New ')
  assert.equal(dialog.submitting.value, false)
  assert.equal(created.length, 0)
  assert.equal(open.value, true)
  // Axios 请求异常与二次验证取消由请求层处理，不能重复弹错或暴露内部英文文案。
  store.createApplication = async () => {
    throw Object.assign(new Error('Request failed with status code 400'), { isAxiosError: true, response: { status: 400 } })
  }
  await dialog.submit()
  store.createApplication = async () => { throw new Error('verify_canceled') }
  await dialog.submit()
  assert.deepEqual(messages, [['duplicate', 'error']])
  assert.equal(dialog.submitting.value, false)
  assert.equal(open.value, true)
  store.createApplication = async () => ({ name: 'New' })
  await dialog.submit()
  assert.equal(created.length, 1)
})

test('a late template load and validation cannot change a reopened session', async t => {
  const pending = deferred()
  const { dialog, open, fill, store, created } = openDialog(t, store => {
    store.fetchTemplates = () => pending.promise
  })
  open.value = false
  store.fetchTemplates = async () => [{ id: 't1', provider: 'third-party' }]
  open.value = true
  await nextTick()
  pending.resolve([{ id: 'stale', provider: 'third-party' }])
  await nextTick()
  assert.deepEqual(dialog.templates.value.map(x => x.id), ['t1'])
  fill()
  const validation = deferred()
  dialog.formRef.value = { validate: () => validation.promise, clearValidate() {} }
  const first = dialog.submit()
  open.value = false
  open.value = true
  await nextTick()
  assert.equal(dialog.form.name, '')
  fill()
  validation.resolve()
  await first
  assert.equal(created.length, 0)
  assert.equal(open.value, true)
})

test('late saves cannot close or unlock a new session after reopening, deactivation or disposal', async t => {
  for (const mode of ['reopen', 'deactivate', 'dispose']) {
    const { dialog, open, fill, store, created, messages, lifecycle, stop } = openDialog(t)
    await nextTick()
    fill()
    const save = deferred()
    store.createApplication = () => save.promise
    const first = dialog.submit()
    await nextTick()
    if (mode === 'dispose') stop()
    else if (mode === 'deactivate') {
      lifecycle.deactivate()
      assert.equal(open.value, false)
      assert.equal(dialog.dialogOpen.value, false)
      lifecycle.activate()
      await nextTick()
      // 停用后切回不应自动重开空白创建弹窗。
      assert.equal(open.value, false)
      assert.equal(dialog.dialogOpen.value, false)
    } else {
      open.value = false
      open.value = true
      await nextTick()
      fill()
      dialog.form.name = 'New session'
      const another = deferred()
      store.createApplication = () => another.promise
      void dialog.submit()
    }
    save.resolve({ name: 'Old session' })
    await first
    assert.equal(created.length, 0)
    assert.deepEqual(messages, [])
    if (mode === 'reopen') {
      assert.equal(open.value, true)
      assert.equal(dialog.form.name, 'New session')
      assert.equal(dialog.submitting.value, true)
    } else if (mode === 'deactivate') {
      assert.equal(open.value, false)
      assert.equal(dialog.submitting.value, false)
    } else {
      assert.equal(open.value, true)
    }
  }
})

test('standalone create route preserves draft across KeepAlive deactivation and reactivation', async t => {
  const f = fixture([addPermission])
  t.after(f.stop)
  const created = []
  const dialog = f.create({
    open: () => false,
    embedded: () => false,
    onOpenChange() {},
    onCreated: value => created.push(value),
  })
  await nextTick()
  dialog.form.name = 'Standalone draft'
  dialog.form.templateId = 't1'
  const pending = deferred()
  f.store.createApplication = () => pending.promise
  const submitTask = dialog.submit()
  await nextTick()
  f.lifecycle.deactivate()
  assert.equal(dialog.dialogOpen.value, false)
  assert.equal(dialog.submitting.value, false)
  f.lifecycle.activate()
  await nextTick()
  assert.equal(dialog.dialogOpen.value, true)
  assert.equal(dialog.form.name, 'Standalone draft')
  assert.equal(dialog.form.templateId, 't1')
  pending.resolve({ name: 'Standalone draft' })
  await submitTask
  assert.equal(created.length, 0)
})
