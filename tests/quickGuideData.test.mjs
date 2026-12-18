import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'
import test from 'node:test'
import { build } from 'esbuild'

const built = await build({
  entryPoints: [fileURLToPath(new URL('../visDashboard/Base/QuickGuide/apiQuickGuide.ts', import.meta.url))],
  bundle: true, write: false, format: 'esm', define: { 'import.meta.env.VITE_APP_ENVIRONMENT': '"saas"' },
  plugins: [{
    name: 'quick-guide-request-fixture',
    setup(plugin) {
      plugin.onResolve({ filter: /^\.\.\/shared\/resources$/ }, args => ({ path: args.path, namespace: 'resources' }))
      plugin.onLoad({ filter: /.*/, namespace: 'resources' }, () => ({ contents: 'export const resourceRowAvailable = row => row.id !== \"alarm\" || globalThis.quickGuideVision !== false' }))
      plugin.onResolve({ filter: /^\.\.\/Saas\/services\/access$/ }, args => ({ path: args.path, namespace: 'access' }))
      plugin.onLoad({ filter: /.*/, namespace: 'access' }, () => ({
        contents: 'export const getSaasGrantedMenus=()=>globalThis.quickGuideMenus || new Set(["space/Situation","machine-vision/VisualAlarm","iot-user/device/alarm"]); export const hasSaasTarget=(menus,target)=>target.menus.some(code=>menus.has(code))',
      }))
      plugin.onResolve({ filter: /^@jetlinks-web\/core$/ }, args => ({ path: args.path, namespace: 'request' }))
      plugin.onLoad({ filter: /.*/, namespace: 'request' }, () => ({
        contents: 'export const request = { post: (...args) => globalThis.quickGuideRequest(...args) }',
      }))
    },
  }],
})
const { loadQuickGuideRows } = await import(`data:text/javascript;base64,${Buffer.from(built.outputFiles[0].text).toString('base64')}`)

function fixture(t, respond, menus) {
  const calls = []
  globalThis.quickGuideRequest = async (path, data, options) => {
    calls.push({ path, data, options })
    return respond(path, data)
  }
  if (menus) globalThis.quickGuideMenus = new Set(menus)
  t.after(() => {
    delete globalThis.quickGuideRequest
    delete globalThis.quickGuideMenus
  })
  return calls
}

test('space completion counts bindings and alarm completion unions authorized IoT and visual configs', async t => {
  const calls = fixture(t, path => {
    if (path === '/space/_query/tree') return { result: [{ id: 'parent', children: [{ id: 'child' }, { id: 'parent' }] }] }
    if (path === '/space/data-bind/_count') return { result: 2 }
    if (path === '/alarm/config/_count') return { result: 0 }
    if (path === '/ai/trigger/tasks/_query') return { result: { data: [{ id: 'visual' }], total: 3 } }
    throw new Error(`Unexpected endpoint ${path}`)
  })
  assert.deepEqual(await loadQuickGuideRows(), [{ id: 'space', value: 2 }, { id: 'alarm', value: 3 }])
  assert.deepEqual(calls.find(call => call.path === '/space/data-bind/_count').data, {
    terms: [{ column: 'spaceId', termType: 'in', value: ['parent', 'child'] }],
  })
  assert.ok(calls.every(call => call.options.hiddenError === true))
  assert.deepEqual(calls.find(call => call.path === '/ai/trigger/tasks/_query').data, {
    paging: true, pageIndex: 0, pageSize: 1,
    terms: [{ column: 'type', termType: 'eq', value: 'visualAlarm' }],
  })
})

test('IoT-only project counts /alarm/config/_count even when vision is disabled', async t => {
  globalThis.quickGuideVision = false
  t.after(() => { delete globalThis.quickGuideVision })
  const calls = fixture(t, path => {
    if (path === '/space/_query/tree') return { result: [] }
    if (path === '/alarm/config/_count') return { result: 2 }
    throw new Error(`Unexpected endpoint ${path}`)
  })
  assert.deepEqual(await loadQuickGuideRows(), [{ id: 'space', value: 0 }, { id: 'alarm', value: 2 }])
  assert.deepEqual(calls.map(item => item.path), ['/space/_query/tree', '/alarm/config/_count'])
})

test('a failed alarm source stays unknown unless another authorized alarm source is configured', async t => {
  fixture(t, path => {
    if (path === '/space/_query/tree') return { result: [{ id: 's1' }] }
    if (path === '/space/data-bind/_count') return { result: 1 }
    if (path === '/alarm/config/_count') throw new Error('Unavailable')
    return { result: { data: [], total: 0 } }
  })
  assert.deepEqual(await loadQuickGuideRows(), [{ id: 'space', value: 1 }, { id: 'alarm', failed: true }])

  fixture(t, path => {
    if (path === '/space/_query/tree') return { result: [{ id: 's1' }] }
    if (path === '/space/data-bind/_count') return { result: 1 }
    if (path === '/alarm/config/_count') throw new Error('Unavailable')
    return { result: { data: [{ id: 'v1' }], total: 1 } }
  })
  assert.deepEqual(await loadQuickGuideRows(), [{ id: 'space', value: 1 }, { id: 'alarm', value: 1 }])
})

test('an empty space tree remains incomplete and skips the binding query', async t => {
  const calls = fixture(t, path => {
    if (path === '/space/_query/tree') return { result: [] }
    if (path === '/alarm/config/_count') return { result: 0 }
    if (path === '/ai/trigger/tasks/_query') return { result: { data: [], total: 0 } }
    throw new Error(`Unexpected endpoint ${path}`)
  })
  assert.deepEqual(await loadQuickGuideRows(), [{ id: 'space', value: 0 }, { id: 'alarm', value: 0 }])
  assert.equal(calls.length, 3)
})

test('missing vision and deviceAlarm skips all alarm queries while retaining space', async t => {
  globalThis.quickGuideVision = false
  t.after(() => { delete globalThis.quickGuideVision })
  const calls = fixture(t, () => ({ result: [] }), ['space/Situation', 'machine-vision/VisualAlarm'])
  assert.deepEqual(await loadQuickGuideRows(), [{ id: 'space', value: 0 }])
  assert.deepEqual(calls.map(item => item.path), ['/space/_query/tree'])
})
