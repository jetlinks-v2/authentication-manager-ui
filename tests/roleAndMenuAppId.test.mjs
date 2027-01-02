import assert from 'node:assert/strict'
import test from 'node:test'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { build } from 'esbuild'
import { compileScript, parse } from 'vue/compiler-sfc'
import { createRenderer, defineComponent, h, nextTick } from 'vue'

const require = createRequire(import.meta.url)
const vueUrl = pathToFileURL(require.resolve('vue/dist/vue.runtime.esm-bundler.js')).href
const moduleRoot = fileURLToPath(new URL('..', import.meta.url))
const core = fileURLToPath(new URL('../../../jetlinks-web-core/src', import.meta.url))

const roleBoundaries = {
  '@jetlinks-web-core/layout/components/AiChat/useAgentPageFields': 'export const useAgentPageFields = () => {};',
  '@jetlinks-web/core': `
    export const http = { calls: [], handler: null };
    export const request = Object.fromEntries(['get', 'post', 'put'].map(method => [method, (url, data, config) => {
      http.calls.push({ method, url, data, config }); return http.handler(method, url, data);
    }]));`,
  '@jetlinks-web-core/utils': 'export const notices = []; export const onlyMessage = (...args) => notices.push(args);',
  '@jetlinks-web/utils': 'export { notices, onlyMessage } from "@jetlinks-web-core/utils";',
  'vue-i18n': 'export const useI18n = () => ({ t: key => key, te: () => false });',
  'vue-router': `import { reactive } from 'vue'; export const route = reactive({ params: { id: 'role-1' } }); export const useRoute = () => route; export const useRouter = () => ({});`,
  '@jetlinks-web-core/hooks': `export { useMenuAssetPermissionEditor } from '${core}/hooks/useMenuAssetPermissionEditor';
    export const useRegistryOptions = ({ baseOptions }) => ({ mergedOptions: baseOptions });`,
  '@jetlinks-web-core/components': `export { default as MenuAssetPermissionEditor } from '${core}/components/MenuAssetPermissionEditor/index.vue';`,
  '@jetlinks-web-core/utils/utils': 'export const isNoCommunity = true;',
  '@jetlinks-web-core/utils/consts': "export const USER_CENTER_MENU_CODE = 'account-center';",
  '@jetlinks-web-core/layout/runtime/subscribedModules': `
    const metas = [
      { moduleName: 'fire-control-saas-ui', priority: 10, meta: { appId: 'fire-control', nameKey: 'fire.name', fallbackName: '智慧消防', sortIndex: 10 } },
      { moduleName: 'jetlinks-smart-park-ui', priority: -100, meta: { appId: 'smart-park', nameKey: 'park.name', fallbackName: '智慧园区', sortIndex: 20 } },
      { moduleName: 'jetlinks-eldercare-ui', priority: -100, meta: { appId: 'eldercare', nameKey: 'elder.name', fallbackName: '智慧养老', sortIndex: 30 } },
    ];
    export const listSubscribedAppMetas = () => metas;
    export const getSubscribedAppMeta = appId => metas.find(item => item.meta.appId === appId);
    export const resolveSubscribedAppName = meta => meta.fallbackName || meta.appId;
    export const resolveModuleAppDisplayName = (appId, _t, _te, fallback) => {
      const meta = getSubscribedAppMeta(appId)?.meta;
      return meta ? resolveSubscribedAppName(meta) : (fallback || appId);
    };
  `,
}

const roleBundle = await build({
  stdin: {
    resolveDir: moduleRoot,
    contents: `
      export { default as PermissionTree } from './views/system/Role/Detail/components/PermissionTree.vue';
      export * from './views/system/Role/Detail/components/roleMenuPermissions.ts';
      export { http } from '@jetlinks-web/core';
      export { route } from 'vue-router';
    `,
  },
  alias: { '@jetlinks-web-core': core, '@authentication-manager-ui': moduleRoot },
  platform: 'node',
  format: 'esm',
  bundle: true,
  write: false,
  define: { 'import.meta.env': JSON.stringify({ VITE_APP_ENVIRONMENT: '' }) },
  plugins: [{
    name: 'role-appid-boundaries',
    setup(plugin) {
      plugin.onResolve({ filter: /^vue$/ }, () => ({ path: import.meta.resolve('vue'), external: true }))
      plugin.onResolve({ filter: /.*/ }, ({ path }) => Object.hasOwn(roleBoundaries, path) ? { path, namespace: 'fixture' } : undefined)
      plugin.onLoad({ filter: /.*/, namespace: 'fixture' }, ({ path }) => ({ contents: roleBoundaries[path], resolveDir: moduleRoot }))
      plugin.onLoad({ filter: /\.vue$/ }, async ({ path }) => {
        const { descriptor } = parse(await readFile(path, 'utf8'), { filename: path })
        const { content } = compileScript(descriptor, { id: path, inlineTemplate: true })
        return { contents: `import { computed, ref, watch } from 'vue';\n${content}`, loader: 'ts' }
      })
    },
  }],
})

const roleMod = await import(`data:text/javascript;base64,${Buffer.from(roleBundle.outputFiles[0].text).toString('base64')}`)

const settingDir = fileURLToPath(new URL('../views/system/Menu/Setting/', import.meta.url))
const menuSettingBundle = await build({
  stdin: {
    contents: `
      export * from './utils';
      export * from './menuTree';
      export * from './useMenuSetting';
    `,
    resolveDir: settingDir,
  },
  bundle: true,
  write: false,
  format: 'esm',
  platform: 'node',
  plugins: [{
    name: 'menu-setting-appid-fixture',
    setup(plugin) {
      plugin.onResolve({ filter: /^vue$/ }, () => ({ path: vueUrl, external: true }))
      plugin.onResolve({ filter: /^@authentication-manager-ui\// }, args => ({
        path: fileURLToPath(new URL(`../${args.path.replace('@authentication-manager-ui/', '')}.ts`, import.meta.url)),
      }))
      plugin.onResolve({ filter: /^@jetlinks-web-core\/(api\/initHome|views\/init-home\/data\/baseMenu|utils\/application-scope)$/ }, args => ({
        path: fileURLToPath(new URL(`../../../jetlinks-web-core/src/${args.path.replace('@jetlinks-web-core/', '')}.ts`, import.meta.url)),
      }))
      plugin.onResolve({ filter: /^(@jetlinks-web\/core|@jetlinks-web-core\/utils\/|vue-i18n)/ }, args => ({ path: args.path, namespace: 'fixture' }))
      plugin.onLoad({ filter: /.*/, namespace: 'fixture' }, args => ({
        contents: {
          '@jetlinks-web/core': `export const request = Object.fromEntries(['get','post','patch'].map(method => [method, (url, data) => globalThis.__menuAppIdFixture.request(method, url, data)]));`,
          '@jetlinks-web-core/utils/modules': `export const getModulesMenu = () => globalThis.__menuAppIdFixture.definitions;`,
          '@jetlinks-web-core/utils/consts': `export const USER_CENTER_MENU_CODE = 'account-center'; export const messageSubscribe = 'message-subscribe'; export const USER_CENTER_MENU_BUTTON_CODE = 'password'; export const USER_CENTER_PERSONAL_TOKEN_ADD_BUTTON_CODE = 'personal-token-add'; export const ACCESS_AI_AGENT_CODE = 'access-ai-agent-code';`,
          '@jetlinks-web-core/utils/comm': `export const onlyMessage = () => {};`,
          'vue-i18n': `export const useI18n = () => ({ t: key => key });`,
        }[args.path],
      }))
    },
  }],
})

const menuMod = await import(`data:text/javascript;base64,${Buffer.from(menuSettingBundle.outputFiles[0].text).toString('base64')}`)

const element = tag => ({ tag, props: {}, style: {}, children: [], parent: null, closest: () => null })
const detach = node => {
  if (node.parent) node.parent.children = node.parent.children.filter(child => child !== node)
  node.parent = null
}
const renderer = createRenderer({
  createElement: element,
  insert(node, parent, anchor) {
    detach(node)
    parent.children.splice(anchor ? parent.children.indexOf(anchor) : parent.children.length, 0, node)
    node.parent = parent
  },
  remove: detach,
  setElementText: (node, text) => { node.children = []; node.text = text },
  createText: text => ({ ...element('#text'), text }),
  createComment: text => ({ ...element('#comment'), text }),
  setText: (node, text) => { node.text = text },
  parentNode: node => node.parent,
  nextSibling: node => node.parent?.children[node.parent.children.indexOf(node) + 1] || null,
  patchProp: (node, key, _, value) => { node.props[key] = value },
})
const flatten = (items = []) => items.flatMap(item => [item, ...flatten(item.children || [])])
const flush = async () => { await new Promise(resolve => setImmediate(resolve)); await nextTick() }
const makeMenu = (id, owner, fields = {}) => ({ id, code: id, owner, name: id, granted: true, buttons: [{ id: 'view', granted: true }], ...fields })

test('role permission tree groups iot + subscribed appId modules, omits unsubscribed modules, and submits unified snapshot with explicit revocation', async t => {
  roleMod.route.params.id = 'role-1'
  roleMod.http.calls = []

  const detailMenus = [
    makeMenu('iot-device', 'iot'),
    makeMenu('fire-root', 'app', {
      appId: 'fire-control',
      children: [
        makeMenu('fire-room', 'app', { appId: 'fire-control' }),
        makeMenu('fire-patrol', 'app', { appId: 'fire-control' }),
      ],
    }),
    makeMenu('park-cockpit', 'app', { appId: 'smart-park' }),
    // Legacy app menu without appId stays untouched
    makeMenu('legacy-no-appid', 'app'),
  ]
  const userMenus = [
    makeMenu('iot-device', 'iot'),
    makeMenu('fire-root', 'app', {
      appId: 'fire-control',
      children: [
        makeMenu('fire-room', 'app', { appId: 'fire-control' }),
        makeMenu('fire-patrol', 'app', { appId: 'fire-control' }),
      ],
    }),
    makeMenu('park-cockpit', 'app', { appId: 'smart-park' }),
    makeMenu('legacy-no-appid', 'app'),
  ]

  roleMod.http.handler = async (method, url) => {
    if (method === 'get' && url.endsWith('/_grant/detail')) return { success: true, result: { menus: detailMenus, assetAccesses: [] } }
    if (method === 'post' && url === '/menu/user-own/tree') return { success: true, result: userMenus }
    if (method === 'get' && url === '/asset/types') return { success: true, result: [] }
    assert.fail(`Unexpected ${method} ${url}`)
  }

  let treeRef
  const app = renderer.createApp({
    setup() {
      return () => h(roleMod.PermissionTree, { ref: el => { treeRef = el } })
    },
  })
  app.config.globalProperties.$t = key => key
  for (const tag of ['a-tabs', 'a-tab-pane', 'a-spin', 'a-checkbox', 'a-alert', 'a-button', 'a-select', 'a-radio-group', 'a-radio', 'AIcon', 'CloudEmpty']) {
    app.component(tag, defineComponent({ inheritAttrs: false, setup: (_, { attrs, slots }) => () => h(tag, attrs, slots.default?.()) }))
  }
  app.component('a-segmented', defineComponent({
    props: ['value', 'options'],
    emits: ['update:value'],
    setup: (props, { emit }) => () => h('a-segmented', {
      value: props.value,
      options: props.options,
      onSelect: val => emit('update:value', val),
    }),
  }))
  app.component('a-table', defineComponent({
    props: ['dataSource', 'columns'],
    setup: (props, { slots }) => () => h('a-table', { records: props.dataSource }, [
      ...props.columns.map(column => slots.headerCell({ column })),
      ...flatten(props.dataSource).flatMap(record => props.columns.map(column => slots.bodyCell({ record, column }))),
    ]),
  }))

  const root = element('root')
  app.mount(root)
  t.after(() => app.unmount())
  await flush()

  const findAll = tag => flatten([root]).filter(node => node.tag === tag)
  const segmented = findAll('a-segmented')[0]
  assert.ok(segmented, 'should render a-segmented when subscribed appId groups exist')
  assert.equal(findAll('a-tabs').length, 0, 'should not render duplicate inner a-tabs')

  const options = segmented.props.options
  assert.deepEqual(options.map(item => item.value), ['iot', 'app:fire-control', 'app:smart-park'])
  assert.deepEqual(options.map(item => item.payload.label), ['Role.globalPermissions.projectPlatform', '智慧消防', '智慧园区'])
  assert.deepEqual(options.map(item => [item.payload.selected, item.payload.total]), [[1, 1], [2, 2], [1, 1]])

  // Switch segmented to fire-control and uncheck all menus in fire-control
  segmented.props.onSelect('app:fire-control')
  await nextTick()
  const fireRows = flatten(findAll('a-table')[0].props.records)
  assert.deepEqual(fireRows.map(row => row.id), ['fire-root', 'fire-room', 'fire-patrol'])

  // Header checkbox toggles all menus in active fire-control group to unchecked
  findAll('a-checkbox')[0].props.onChange({ target: { checked: false } })
  await nextTick()

  const updatedFireOption = findAll('a-segmented')[0].props.options.find(item => item.value === 'app:fire-control')
  assert.equal(updatedFireOption.payload.selected, 0)
  assert.equal(updatedFireOption.payload.total, 2)

  // Save submits complete unified snapshot with explicit granted=false on fire-control, keeping iot, smart-park and legacy untouched
  const snapshot = await treeRef.onSave()
  const saved = new Map(flatten(snapshot.menus).map(item => [item.id, item]))
  assert.equal(saved.get('fire-root').granted, false)
  assert.equal(saved.get('fire-room').granted, false)
  assert.equal(saved.get('fire-room').buttons[0].granted, false)
  assert.equal(saved.get('fire-patrol').granted, false)
  assert.equal(saved.get('iot-device').granted, true)
  assert.equal(saved.get('park-cockpit').granted, true)
  assert.equal(saved.get('legacy-no-appid').granted, true)
})

test('menu setting groups app tab by appId, prevents cross-module drag, and preserves appId on save and sync', () => {
  const base = [
    { id: 'iot-1', code: 'iot-1', name: '设备', owner: 'iot' },
    {
      id: 'fire-1', code: 'fire-1', name: '消控室', owner: 'app', appId: 'fire-control',
      children: [{ id: 'fire-2', code: 'fire-2', name: '消防值守', owner: 'app', appId: 'fire-control' }],
    },
    { id: 'park-1', code: 'park-1', name: '智慧园区', owner: 'app', appId: 'smart-park' },
    { id: 'other-1', code: 'other-1', name: '未分组应用', owner: 'app' },
  ]
  // Simulate legacy server records that previously had appId: null
  const saved = [
    { id: 'fire-1', code: 'fire-1', name: '消控室', owner: 'app', appId: null, options: { show: true } },
    { id: 'fire-2', code: 'fire-2', name: '消防值守', owner: 'app', parentId: 'fire-1', appId: '', options: { show: true } },
    { id: 'park-1', code: 'park-1', name: '智慧园区', owner: 'app', options: { show: true } },
  ]

  const { drafts, preserved } = menuMod.createMenuDrafts(base, saved)
  const groups = menuMod.collectAppMenuGroups(drafts.app, ['fire-control', 'smart-park'])
  assert.deepEqual(groups, [
    { key: 'fire-control', appId: 'fire-control', count: 2 },
    { key: 'smart-park', appId: 'smart-park', count: 1 },
    { key: '__ungrouped__', count: 1 },
  ])

  const fireOnly = menuMod.filterMenuTreeByAppId(drafts.app, 'fire-control')
  assert.deepEqual(fireOnly.map(node => node.id), ['fire-1'])
  assert.deepEqual(fireOnly[0].children.map(node => node.id), ['fire-2'])

  // Cross-module drag is rejected
  const crossDrag = menuMod.moveMenu(drafts.app, { dragId: 'park-1', targetId: 'fire-1', placement: 'inside' })
  assert.equal(crossDrag.find(node => node.id === 'park-1')?.parentId, null)

  // Save & sync preserve fixed appId on every node
  const synced = menuMod.synchronizeMenuDefinitions(drafts, base)
  const payloads = menuMod.buildMenuPayloads(synced, preserved)
  const byId = new Map(payloads.app.map(item => [item.id, item]))
  assert.equal(byId.get('fire-1').appId, 'fire-control')
  assert.equal(byId.get('fire-2').appId, 'fire-control')
  assert.equal(byId.get('park-1').appId, 'smart-park')
  assert.equal(byId.get('other-1').appId, undefined)
})

test('migrated owner=iot business apps strip legacy appId, group by businessAppCode, block cross-group drag, and preserve sibling sort', () => {
  const base = [
    { id: 'iot-1', code: 'iot-1', name: '设备', owner: 'iot', sortIndex: 10 },
    { id: 'iot-2', code: 'iot-2', name: '空间', owner: 'iot', sortIndex: 20 },
    {
      id: 'park-1', code: 'cockpit', name: '综合驾驶舱', owner: 'iot', sortIndex: 10,
      options: { meta: { businessAppCode: 'smart-park' } },
      children: [
        { id: 'park-1-a', code: 'cockpit/a', name: '总览', owner: 'iot', sortIndex: 10, options: { meta: { businessAppCode: 'smart-park' } } },
      ],
    },
    { id: 'park-2', code: 'traffic', name: '通行管理', owner: 'iot', sortIndex: 20, options: { meta: { businessAppCode: 'smart-park' } } },
    { id: 'iframe-1', code: 'ext', name: '外部嵌入', owner: 'iot', appId: 'third-party-1', sortIndex: 90 },
  ]
  // Simulate legacy DB records that still carry owner='app' and top-level appId='smart-park'
  const saved = [
    { id: 'iot-1', code: 'iot-1', name: '设备', owner: 'iot', sortIndex: 10, options: { show: true } },
    { id: 'park-1', code: 'cockpit', name: '综合驾驶舱', owner: 'app', appId: 'smart-park', sortIndex: 10, options: { show: true } },
    { id: 'park-1-a', code: 'cockpit/a', name: '总览', owner: 'app', parentId: 'park-1', appId: 'smart-park', sortIndex: 10, options: { show: true } },
    { id: 'park-2', code: 'traffic', name: '通行管理', owner: 'app', appId: 'smart-park', sortIndex: 20, options: { show: true } },
    { id: 'iframe-1', code: 'ext', name: '外部嵌入', owner: 'iot', appId: 'third-party-1', sortIndex: 90, options: { show: true } },
  ]

  const { drafts, preserved } = menuMod.createMenuDrafts(base, saved)
  assert.equal(drafts.app.length, 0)
  const iotGroups = menuMod.collectAppMenuGroups(drafts.iot, ['fire-control', 'smart-park'])
  assert.deepEqual(iotGroups, [
    { key: 'smart-park', appId: 'smart-park', count: 3 },
    { key: '__ungrouped__', count: 3 },
  ])

  const parkOnly = menuMod.filterMenuTreeByAppId(drafts.iot, 'smart-park')
  assert.deepEqual(parkOnly.map(node => node.id), ['park-1', 'park-2'])

  // Cross-group drag between smart-park and IoT platform is rejected
  const crossDrag = menuMod.moveMenu(drafts.iot, { dragId: 'park-2', targetId: 'iot-1', placement: 'inside' })
  assert.equal(crossDrag.find(node => node.id === 'park-2')?.parentId, null)

  // Dragging within smart-park reorders only smart-park roots and keeps IoT platform sortIndex untouched
  const reordered = menuMod.moveMenu(drafts.iot, { dragId: 'park-2', targetId: 'park-1', placement: 'before' })
  assert.equal(reordered.find(node => node.id === 'park-2')?.sortIndex, 10)
  assert.equal(reordered.find(node => node.id === 'park-1')?.sortIndex, 20)
  assert.equal(reordered.find(node => node.id === 'iot-1')?.sortIndex, 10)
  assert.equal(reordered.find(node => node.id === 'iot-2')?.sortIndex, 20)

  // Save & sync strip legacy appId on migrated business apps while preserving businessAppCode and third-party iframe appId
  const synced = menuMod.synchronizeMenuDefinitions({ ...drafts, iot: reordered }, base)
  const payloads = menuMod.buildMenuPayloads(synced, preserved)
  const byId = new Map(payloads.iot.map(item => [item.id, item]))
  assert.equal(byId.get('park-1').owner, 'iot')
  assert.equal(byId.get('park-1').appId, undefined)
  assert.equal(byId.get('park-1').options.meta.businessAppCode, 'smart-park')
  assert.equal(byId.get('park-1-a').appId, undefined)
  assert.equal(byId.get('park-1-a').options.meta.businessAppCode, 'smart-park')
  assert.equal(byId.get('iframe-1').appId, 'third-party-1')
})

test('role permission tree groups migrated owner=iot businessAppCode menus into dedicated app groups and isolates revocation', () => {
  const candidates = [
    makeMenu('iot-device', 'iot'),
    makeMenu('fire-root', 'iot', {
      options: { meta: { businessAppCode: 'fire-control' } },
      children: [
        makeMenu('fire-room', 'iot', { options: { meta: { businessAppCode: 'fire-control' } } }),
      ],
    }),
    makeMenu('park-cockpit', 'iot', {
      options: { meta: { businessAppCode: 'smart-park' } },
    }),
  ]
  const groups = roleMod.buildGlobalRoleMenuGroups(candidates, candidates, {
    orderedAppIds: ['fire-control', 'smart-park'],
    iotLabel: '项目平台',
    resolveAppLabel: code => ({ 'fire-control': '智慧消防', 'smart-park': '智慧园区' }[code] || code),
  })
  assert.deepEqual(groups.map(group => [group.key, group.label, group.visibleOwner, group.menus.map(m => m.id)]), [
    ['iot', '项目平台', 'iot', ['iot-device']],
    ['app:fire-control', '智慧消防', 'iot', ['fire-root', 'fire-room']],
    ['app:smart-park', '智慧园区', 'iot', ['park-cockpit']],
  ])

  const editTree = roleMod.buildOwnerEditTree(candidates)
  assert.deepEqual(editTree.map(node => node.id), ['iot-device', 'fire-root', 'park-cockpit'])
  assert.equal(editTree[1].children[0].parentId, 'fire-root')
})
