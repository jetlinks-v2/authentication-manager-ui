import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import ts from 'typescript'
import { compile, computed, createSSRApp, effectScope, h, nextTick, onScopeDispose, reactive, ref, watch } from 'vue'
import { renderToString } from 'vue/server-renderer'

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8')
const source = read('../views/application-center/Template/useApplicationTemplateList.ts')
const page = read('../views/application-center/Template/index.vue')
const grant = 'application-center/Template:update'

function fixture(initialGrants = [], options = {}) {
  const grants = ref(initialGrants)
  const calls = []
  const route = reactive({ query: { ...(options.query || {}) } })
  const routerCalls = []
  const messages = []
  const apiCalls = { query: [], status: [], remove: [] }
  const registry = options.registry || []
  const imports = {
    vue: { computed, onScopeDispose, reactive, ref, watch },
    'vue-router': {
      useRoute: () => route,
      useRouter: () => ({
        replace: payload => {
          routerCalls.push(payload)
          Object.keys(route.query).forEach(key => delete route.query[key])
          Object.assign(route.query, payload?.query || {})
        },
      }),
    },
    'vue-i18n': { useI18n: () => ({ t: (key, params) => params ? `${key}:${JSON.stringify(params)}` : key }) },
    '@jetlinks-web-core/store/menu': { useMenuStore: () => ({ jumpPage: (...args) => calls.push(args) }) },
    '@jetlinks-web-core/store/auth': { useAuthStore: () => ({ hasPermission: key => grants.value.includes(key) }) },
    '@jetlinks-web-core/utils': { onlyMessage: (text, type = 'success') => messages.push({ text, type }) },
    '@jetlinks-web-core/utils/components-registry': {
      componentsRegistry: { getRegistry: () => registry },
    },
    '@jetlinks-web-core/components/ConditionFilter': {
      encodeConditionFilterQuery: terms => (terms?.length ? JSON.stringify(terms) : ''),
      decodeConditionFilterQuery: raw => {
        if (!raw || typeof raw !== 'string') return []
        try { return JSON.parse(raw) } catch { return [] }
      },
      buildQueryFilter: terms => ({ terms: Array.isArray(terms) ? terms : [] }),
    },
    '@authentication-manager-ui/api/application-center/applicationTemplate': {
      queryApplicationTemplates: async (params, reqOptions) => {
        apiCalls.query.push({ params, reqOptions })
        if (options.queryHandler) return options.queryHandler(params, reqOptions)
        return { success: true, result: { data: [], total: 0 } }
      },
      updateApplicationTemplateStatus: async (id, state) => {
        apiCalls.status.push({ id, state })
        if (options.statusHandler) return options.statusHandler(id, state)
        return { success: true }
      },
      deleteApplicationTemplate: async id => {
        apiCalls.remove.push(id)
        if (options.deleteHandler) return options.deleteHandler(id)
        return { success: true }
      },
    },
  }
  const js = ts.transpileModule(source, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  }).outputText
  const module = { exports: {} }
  new Function('require', 'module', 'exports', js)(id => {
    assert.ok(id in imports, `Unexpected dependency: ${id}`)
    return imports[id]
  }, module, module.exports)
  return { ...module.exports.useApplicationTemplateList(), grants, calls, route, routerCalls, messages, apiCalls }
}

test('query, create, delete and status grants cannot replace template edit permission', () => {
  for (const grants of [[], ['business-application-template:save'],
    ...['view', 'add', 'delete', 'action'].map(action => [`application-center/Template:${action}`])]) {
    const f = fixture(grants)
    assert.equal(f.canEdit?.value, false, JSON.stringify(grants))
    f.table.viewDetail({ id: 'template-1' })
    assert.deepEqual(f.calls, [], JSON.stringify(grants))
  }
})

test('edit permission preserves the detail route and template ID', () => {
  const f = fixture([grant])
  assert.equal(f.canEdit?.value, true)
  f.table.viewDetail({ id: 'template-1' })
  assert.deepEqual(f.calls, [['application-center/Template/Save', { query: { id: 'template-1' } }]])
})

test('revoked permission blocks an existing navigation callback and responds to reauthorization', () => {
  const f = fixture([grant])
  const open = f.table.viewDetail
  assert.equal(f.canEdit?.value, true)
  f.grants.value = []
  assert.equal(f.canEdit?.value, false)
  open({ id: 'template-1' })
  assert.deepEqual(f.calls, [])
  f.grants.value = [grant]
  assert.equal(f.canEdit?.value, true)
  open({ id: 'template-2' })
  assert.deepEqual(f.calls, [['application-center/Template/Save', { query: { id: 'template-2' } }]])
})

test('creation still closes and refreshes, without opening details for add-only users', () => {
  for (const canEdit of [false, true]) {
    const f = fixture(['application-center/Template:add', ...(canEdit ? [grant] : [])])
    let reloads = 0
    f.tableRef.value = { reload: () => reloads++ }
    f.createDialogOpen.value = true
    f.table.handleCreated('new-template')
    assert.equal(f.createDialogOpen.value, false)
    assert.equal(reloads, 1)
    assert.deepEqual(f.calls, canEdit
      ? [['application-center/Template/Save', { query: { id: 'new-template' } }]] : [])
  }
})

test('the actual name slot uses EntityNameLink and toggles clickability by edit permission', async () => {
  const slot = page.match(/<template #name="slotProps">([\s\S]*?)<\/template>/)?.[1]
  assert.ok(slot)
  assert.match(page, /const \{\s*permission,\s*canEdit,/)
  assert.match(page, /<StatusTag[\s\S]*?:bordered="false"/)
  assert.match(page, /<TableActionsItem separated>/)
  assert.doesNotMatch(page, /<a-spin\b/)
  const render = compile(`<div>${slot}</div>`)
  for (const authorized of [false, true]) {
    const f = fixture(authorized ? [grant] : [])
    const app = createSSRApp({
      setup: () => ({
        canEdit: f.canEdit,
        table: f.table,
        getDisplayName: f.getDisplayName,
        slotProps: { id: 'template-1', name: '应用模板名称', code: 'tpl-code', icon: 'color:#2563eb' },
      }),
      components: {
        IconValueView: { props: ['value', 'fallbackText'], setup: p => () => h('span', { 'data-icon': p.value }) },
        EntityNameLink: {
          props: ['text', 'clickable'],
          setup: p => () => h(p.clickable ? 'button' : 'span', { 'data-clickable': String(p.clickable) }, p.text),
        },
        'a-tooltip': { setup: (_, { slots }) => () => slots.default?.() },
        AIcon: { props: ['type'], setup: p => () => h('i', { 'data-icon-type': p.type }) },
      },
      render,
    })
    app.config.globalProperties.$t = key => key
    const html = await renderToString(app)
    assert.match(html, /应用模板名称/)
    assert.match(html, /tpl-code/)
    if (authorized) assert.match(html, /<button[^>]*data-clickable="true"/)
    else assert.match(html, /<span[^>]*data-clickable="false"/)
  }
})

test('requestTable guards stale responses, checks !response.success consistently, and ignores cancellations', async () => {
  const controller1 = new AbortController()
  const controller2 = new AbortController()
  let resolveSlow
  const slow = new Promise(resolve => { resolveSlow = resolve })
  const f = fixture([], {
    queryHandler: async (params, reqOptions) => {
      if (params.slow) return slow
      if (params.failBusiness) return { success: false, message: 'service busy' }
      if (params.missingSuccess) return { result: { data: [], total: 0 } }
      if (params.abort) {
        controller2.abort()
        const err = new Error('aborted')
        err.name = 'AbortError'
        throw err
      }
      return { success: true, result: { data: [], total: 0 } }
    },
  })

  await f.requestTable({ pageIndex: 0, failBusiness: true }, { signal: controller1.signal })
  assert.equal(f.loadError.value, true)
  assert.equal(f.loadedSuccessfully.value, false)
  assert.equal(f.apiCalls.query[0].reqOptions.signal, controller1.signal)

  await f.requestTable({ pageIndex: 0, missingSuccess: true }, { signal: controller1.signal })
  assert.equal(f.loadError.value, true)
  assert.equal(f.loadedSuccessfully.value, false)

  const staleReq = f.requestTable({ pageIndex: 0, slow: true }, { signal: controller1.signal })
  await f.requestTable({ pageIndex: 0 }, { signal: controller2.signal })
  assert.equal(f.loadError.value, false)
  assert.equal(f.loadedSuccessfully.value, true)

  resolveSlow({ success: false, message: 'stale failure' })
  await staleReq
  assert.equal(f.loadError.value, false)
  assert.equal(f.loadedSuccessfully.value, true)

  await assert.rejects(() => f.requestTable({ pageIndex: 0, abort: true }, { signal: controller2.signal }))
  assert.equal(f.loadError.value, false)
})

test('status and delete actions check HTTP 200 success:false, catch rejections, and preserve state on failure', async () => {
  let reloads = 0
  const f = fixture(['application-center/Template:action', 'application-center/Template:delete'], {
    statusHandler: async () => ({ success: false, message: 'cannot disable' }),
    deleteHandler: async () => { throw new Error('network down') },
  })
  f.tableRef.value = { reload: () => reloads++ }
  const row = { id: 'tpl-1', name: '园区模板', state: 'enabled' }

  f.table.changeStatus(row, false)
  assert.equal(f.confirmDialog.open, true)
  assert.equal(f.confirmDialog.tone, 'info')
  await f.table.submitConfirm()
  assert.equal(row.state, 'enabled')
  assert.equal(reloads, 0)
  assert.equal(f.messages.at(-1)?.type, 'error')
  assert.equal(f.messages.at(-1)?.text, 'cannot disable')

  f.table.clickDel(row)
  assert.equal(f.confirmDialog.open, true)
  assert.equal(f.confirmDialog.tone, 'danger')
  await f.table.submitConfirm()
  assert.equal(reloads, 0)
  assert.equal(f.confirmDialog.submitting, false)
  assert.equal(f.messages.at(-1)?.type, 'error')
  assert.equal(f.messages.at(-1)?.text, 'network down')
})

test('state mapping respects enum text/value, uses rem column widths, and hides third-party provider filter when registry hides it', () => {
  const f = fixture([], {
    registry: [{ mode: 'hide', target: 'third-party' }],
  })
  assert.equal(f.getStateStatus({ value: 'enabled', text: '已启用' }), 'success')
  assert.equal(f.getStateText({ value: 'enabled', text: '已启用' }), '已启用')
  assert.equal(f.getStateStatus('disabled'), 'disabled')
  assert.equal(f.getStateStatus('unknown'), 'default')
  assert.equal(f.getStateStatus(undefined), 'default')

  const providerCol = f.columns.value.find(col => col.key === 'provider')
  assert.equal(providerCol.width, '12rem')

  const providerField = f.filterFields.value.find(field => field.dataIndex === 'provider')
  assert.deepEqual(providerField.search.options.map(item => item.value), ['official'])
})

test('ConditionFilter handleSearch never writes escaped %like% output back into filterDraft or URL q', async () => {
  const scope = effectScope()
  const f = scope.run(() => fixture([], { query: {} }))
  try {
    const rawDraft = [{ column: 'name', termType: 'like', value: 'campus' }]
    const escapedQueryTerms = [{ column: 'name', termType: 'like', value: '%campus%' }]
    f.filterDraft.value = rawDraft

    f.table.handleSearch({ terms: escapedQueryTerms, filter: { terms: escapedQueryTerms } })
    assert.deepEqual(f.filterDraft.value, rawDraft)
    assert.deepEqual(f.queryParams.value, { terms: escapedQueryTerms })
    assert.equal(f.route.query.q, JSON.stringify(rawDraft))

    // 用户在路由更新期间继续输入新草稿，不应被自身触发的 route.query.q watcher 覆盖。
    const editingDraft = [...rawDraft, { column: 'code', termType: 'like', value: 'draft' }]
    f.filterDraft.value = editingDraft
    await nextTick()
    assert.deepEqual(f.filterDraft.value, editingDraft)

    // 外部导航修改 route.query.q 时应正常回填草稿与查询。
    const externalTerms = [{ column: 'state', termType: 'eq', value: 'disabled' }]
    f.route.query.q = JSON.stringify(externalTerms)
    await nextTick()
    assert.deepEqual(f.filterDraft.value, externalTerms)
    assert.deepEqual(f.queryParams.value, { terms: externalTerms })
  } finally {
    scope.stop()
  }
})
