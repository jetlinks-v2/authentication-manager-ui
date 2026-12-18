import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import test, { beforeEach } from 'node:test'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'
import { createSSRApp, defineComponent, h, reactive } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { createI18n } from 'vue-i18n'
import { compileScript, compileStyle, parse } from 'vue/compiler-sfc'

const moduleRoot = fileURLToPath(new URL('..', import.meta.url))
const zh = JSON.parse(await readFile(new URL('../locales/lang/zh.json', import.meta.url), 'utf8'))
const baseMenu = JSON.parse(await readFile(new URL('../baseMenu.json', import.meta.url), 'utf8'))

const http = {
  calls: [],
  handler: null,
  currentUserId: 'operator-1',
}
globalThis.__projectAppIncrementalRoleHttp = http

const fixtures = {
  '@jetlinks-web/core': `
    const push = (method, url, data, config) => {
      const state = globalThis.__projectAppIncrementalRoleHttp;
      state.calls.push({ method, url, data: structuredClone(data), config });
      return state.handler(method, url, data, config);
    };
    export const request = {
      get: (url, data, config) => push('get', url, data, config),
      post: (url, data, config) => push('post', url, data, config),
      put: (url, data, config) => push('put', url, data, config),
      patch: (url, data, config) => push('patch', url, data, config),
      remove: (url, data, config) => push('remove', url, data, config),
    };
  `,
  '@jetlinks-web-core/locales': `
    export default { global: { t: key => key } };
  `,
  '@jetlinks-web-core/layout/runtime/layoutVariant': `
    export const normalizeBasicLayoutVariant = value => value || 'application';
  `,
  '@jetlinks-web-core/store/user': `
    export const useUserStore = () => ({
      get userInfo() { return { id: globalThis.__projectAppIncrementalRoleHttp.currentUserId }; },
    });
  `,
  './UserCreateModal.vue': `
    import { defineComponent } from 'vue';
    export default defineComponent({ name: 'UserCreateModalStub', render: () => null });
  `,
}

const { outputFiles } = await build({
  stdin: {
    contents: `
      export * from './views/application-center/ProjectApplication/applicationUserService';
      export { useProjectApplication } from './views/application-center/ProjectApplication/useProjectApplication';
      export { default as UserManagement } from './views/application-center/ProjectApplication/Detail/components/UserManagement.vue';
    `,
    resolveDir: moduleRoot,
  },
  bundle: true,
  write: false,
  format: 'esm',
  plugins: [{
    name: 'project-app-incremental-role-boundaries',
    setup(plugin) {
      plugin.onResolve({ filter: /^(vue|vue-i18n|dayjs)$/ }, args => ({ path: import.meta.resolve(args.path), external: true }))
      plugin.onResolve({ filter: /^@authentication-manager-ui\// }, args => ({
        path: `${moduleRoot}/${args.path.slice('@authentication-manager-ui/'.length)}.ts`,
      }))
      plugin.onResolve({ filter: /.*/ }, args => Object.hasOwn(fixtures, args.path) ? { path: args.path, namespace: 'fixture' } : undefined)
      plugin.onLoad({ filter: /.*/, namespace: 'fixture' }, args => ({ contents: fixtures[args.path], resolveDir: moduleRoot }))
      plugin.onLoad({ filter: /\.vue$/ }, async args => {
        const source = await readFile(args.path, 'utf8')
        const { descriptor } = parse(source, { filename: args.path })
        for (const style of descriptor.styles) {
          const compiled = compileStyle({ source: style.content, filename: args.path, id: 'inc-role', scoped: Boolean(style.scoped) })
          assert.deepEqual(compiled.errors, [])
        }
        return {
          contents: compileScript(descriptor, { id: 'inc-role', inlineTemplate: true }).content,
          loader: 'ts',
          resolveDir: dirname(args.path),
        }
      })
    },
  }],
})

const {
  loadBusinessApplicationUsers,
  updateBoundBusinessApplicationUser,
  useProjectApplication,
  UserManagement,
} = await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].text).toString('base64')}`)

const ok = result => ({ success: true, status: 200, result })
const deferred = () => {
  let resolve, reject
  const promise = new Promise((yes, no) => { resolve = yes; reject = no })
  return { promise, resolve, reject }
}

const appRoles = [
  { id: 'app-r1', name: '应用管理员', applicationId: 'app-1', state: 'enabled' },
  { id: 'app-r2', name: '应用查看员', applicationId: 'app-1', state: 'enabled' },
  { id: 'app-r3', name: '应用运维', applicationId: 'app-1', state: 'enabled' },
]

function createBackendState() {
  const userRoles = new Map([
    ['u1', new Set(['platform-role', 'project-role', 'other-app-role'])],
    ['u2', new Set(['platform-role', 'app-r1'])],
    ['u3', new Set(['project-role', 'app-r1', 'app-r2'])],
    ['operator-1', new Set(['platform-role', 'app-r1'])],
  ])
  const appRoleSet = new Set(appRoles.map(role => role.id))
  const members = [
    { id: 'u1', name: '张三', username: 'zhangsan', status: 1 },
    { id: 'u2', name: '李四', username: 'lisi', status: 1 },
    { id: 'u3', name: '王五', username: 'wangwu', status: 1 },
  ]
  const detailsByUser = new Map([
    ['u1', { id: 'u1', name: '张三', username: 'zhangsan', status: 1, orgList: [{ id: 'org-1', name: '部门A' }] }],
    ['u2', { id: 'u2', name: '李四', username: 'lisi', status: 1, orgList: [{ id: 'org-1', name: '部门A' }] }],
    ['u3', { id: 'u3', name: '王五', username: 'wangwu', status: 1, orgList: [{ id: 'org-1', name: '部门A' }] }],
  ])

  const handler = async (method, url, data) => {
    if (method === 'post' && url === '/role/_query/') {
      return ok({ data: appRoles, total: appRoles.length })
    }
    if (method === 'post' && url === '/user/detail/business_application/app-1/_query') {
      return ok({ data: members, total: members.length })
    }
    if (method === 'get' && url === '/business-application/me') {
      return ok([{ id: 'app-1', name: '业务应用1' }])
    }
    if (method === 'get' && url === '/user/detail') {
      return ok({
        id: 'operator-1',
        name: '操作员',
        username: 'operator',
        status: 1,
        roleList: [...(userRoles.get('operator-1') || [])].map(id => ({ id })),
      })
    }
    if (method === 'post' && url === '/user/detail/_query') {
      const idsTerm = (data?.terms || []).find(term => term.column === 'id')
      const ids = Array.isArray(idsTerm?.value) ? idsTerm.value : []
      return ok({
        data: ids.filter(id => detailsByUser.has(id)).map(id => ({
          ...detailsByUser.get(id),
          roleList: [...(userRoles.get(id) || [])].map(roleId => ({ id: roleId })),
        })),
        total: ids.filter(id => detailsByUser.has(id)).length,
      })
    }
    if (method === 'post' && url === '/business-application/app-1/user-roles/_query') {
      const userIdTerm = (data?.terms || []).find(term => term.column === 'userId')
      const rows = []
      for (const [uid, roles] of userRoles.entries()) {
        if (!detailsByUser.has(uid)) continue
        if (userIdTerm && uid !== userIdTerm.value) continue
        for (const rid of roles) {
          if (appRoleSet.has(rid)) rows.push({ userId: uid, roleId: rid })
        }
      }
      const pageIndex = data?.pageIndex ?? 0
      const pageSize = data?.pageSize ?? 100
      const slice = rows.slice(pageIndex * pageSize, (pageIndex + 1) * pageSize)
      return ok({ data: slice, total: rows.length, pageIndex, pageSize })
    }
    const bindMatch = method === 'post' && url.match(/^\/role\/([^/]+)\/users\/_bind$/)
    if (bindMatch) {
      const roleId = decodeURIComponent(bindMatch[1])
      for (const uid of data || []) {
        if (!userRoles.has(uid)) userRoles.set(uid, new Set())
        userRoles.get(uid).add(roleId)
      }
      return ok(undefined)
    }
    const unbindMatch = method === 'post' && url.match(/^\/role\/([^/]+)\/users\/_unbind$/)
    if (unbindMatch) {
      const roleId = decodeURIComponent(unbindMatch[1])
      for (const uid of data || []) {
        userRoles.get(uid)?.delete(roleId)
      }
      return ok(undefined)
    }
    throw new Error(`Unexpected request: ${method} ${url}`)
  }

  return { userRoles, detailsByUser, handler }
}

beforeEach(() => {
  http.calls = []
  http.currentUserId = 'operator-1'
})

test('incremental bind, switch, clear, and historical multi-role convergence never overwrite platform/project roles', async () => {
  const backend = createBackendState()
  http.handler = backend.handler
  const store = useProjectApplication()

  await store.loadDetail('app-1')
  assert.equal(store.details['app-1'].users.find(u => u.id === 'u1')?.roleId, '')
  assert.equal(store.details['app-1'].users.find(u => u.id === 'u2')?.roleId, 'app-r1')
  // 当前登录用户不在 detailById 中时，保留其个人详情里的应用角色。
  assert.equal(store.details['app-1'].users.find(u => u.id === 'operator-1')?.roleId, 'app-r1')

  // 1. 首次绑定应用角色：仅增量绑定 app-r1，不动平台/项目/其他应用角色
  http.calls = []
  assert.equal(await store.updateUser('app-1', 'u1', { roleId: 'app-r1' }), true)
  const u1WriteUrls = http.calls.filter(c => c.url.includes('/_bind') || c.url.includes('/_unbind') || c.url.includes('/_update'))
  assert.deepEqual(u1WriteUrls.map(c => `${c.method} ${c.url}`), ['post /role/app-r1/users/_bind'])
  assert.deepEqual([...backend.userRoles.get('u1')], ['platform-role', 'project-role', 'other-app-role', 'app-r1'])
  assert.equal(store.details['app-1'].users.find(u => u.id === 'u1')?.roleId, 'app-r1')

  // 2. 切换应用角色：先增量绑定 app-r2，再增量解绑 app-r1，保留平台角色
  http.calls = []
  assert.equal(await store.updateUser('app-1', 'u2', { roleId: 'app-r2' }), true)
  const u2WriteUrls = http.calls.filter(c => c.url.includes('/_bind') || c.url.includes('/_unbind') || c.url.includes('/_update'))
  assert.deepEqual(u2WriteUrls.map(c => `${c.method} ${c.url}`), [
    'post /role/app-r2/users/_bind',
    'post /role/app-r1/users/_unbind',
  ])
  assert.deepEqual([...backend.userRoles.get('u2')], ['platform-role', 'app-r2'])
  assert.equal(store.details['app-1'].users.find(u => u.id === 'u2')?.roleId, 'app-r2')

  // 3. 历史多应用角色用户切换为 app-r3：先绑 app-r3，再解绑 app-r1 和 app-r2，收敛为唯一应用角色且保留项目角色
  http.calls = []
  assert.equal(await store.updateUser('app-1', 'u3', { roleId: 'app-r3' }), true)
  const u3WriteUrls = http.calls.filter(c => c.url.includes('/_bind') || c.url.includes('/_unbind') || c.url.includes('/_update'))
  assert.deepEqual(u3WriteUrls.map(c => `${c.method} ${c.url}`), [
    'post /role/app-r3/users/_bind',
    'post /role/app-r1/users/_unbind',
    'post /role/app-r2/users/_unbind',
  ])
  assert.deepEqual([...backend.userRoles.get('u3')], ['project-role', 'app-r3'])
  assert.equal(store.details['app-1'].users.find(u => u.id === 'u3')?.roleId, 'app-r3')

  // 4. 清空应用角色：仅增量解绑当前应用角色，保留项目角色
  http.calls = []
  assert.equal(await store.updateUser('app-1', 'u3', { roleId: '' }), true)
  const clearWriteUrls = http.calls.filter(c => c.url.includes('/_bind') || c.url.includes('/_unbind') || c.url.includes('/_update'))
  assert.deepEqual(clearWriteUrls.map(c => `${c.method} ${c.url}`), ['post /role/app-r3/users/_unbind'])
  assert.deepEqual([...backend.userRoles.get('u3')], ['project-role'])
  assert.equal(store.details['app-1'].users.find(u => u.id === 'u3')?.roleId, '')

  // 全程禁止调用全量覆盖接口 /user/detail/{id}/_update
  assert.equal(http.calls.some(c => c.url.includes('/_update')), false)
})

test('bind failure preserves previous application role; partial unbind failure reloads real server state', async () => {
  const backend = createBackendState()
  const store = useProjectApplication()
  http.handler = backend.handler
  await store.loadDetail('app-1')

  // 1. 绑定新角色失败时，绝不解绑旧角色 app-r1
  http.calls = []
  http.handler = async (method, url, data) => {
    if (method === 'post' && url === '/role/app-r2/users/_bind') return { success: false, message: 'denied' }
    return backend.handler(method, url, data)
  }
  await assert.rejects(() => store.updateUser('app-1', 'u2', { roleId: 'app-r2' }))
  assert.equal(http.calls.some(c => c.url.includes('/_unbind')), false)
  assert.deepEqual([...backend.userRoles.get('u2')], ['platform-role', 'app-r1'])
  assert.deepEqual(store.getUpdatingUserIds('app-1'), [])

  // 2. 绑定成功但解绑旧角色失败时，仍回刷真实服务端状态并释放 updating 状态
  http.calls = []
  http.handler = async (method, url, data) => {
    if (method === 'post' && url === '/role/app-r1/users/_unbind') throw new Error('unbind timeout')
    return backend.handler(method, url, data)
  }
  await assert.rejects(() => store.updateUser('app-1', 'u2', { roleId: 'app-r2' }), /unbind timeout/)
  assert.deepEqual([...backend.userRoles.get('u2')], ['platform-role', 'app-r1', 'app-r2'])
  assert.deepEqual(store.details['app-1'].users.find(u => u.id === 'u2')?.roleIds, ['platform-role', 'app-r1', 'app-r2'])
  assert.deepEqual(store.getUpdatingUserIds('app-1'), [])
})

test('rejects binding non-application roles and prevents concurrent updates on the same member', async () => {
  const backend = createBackendState()
  const store = useProjectApplication()
  http.handler = backend.handler
  await store.loadDetail('app-1')

  // 拒绝绑定不属于当前应用的角色
  await assert.rejects(() => updateBoundBusinessApplicationUser({
    applicationId: 'app-1',
    userId: 'u1',
    current: store.details['app-1'].users.find(u => u.id === 'u1'),
    patch: { roleId: 'platform-role' },
    applicationRoleIds: new Set(appRoles.map(role => role.id)),
    currentUserId: 'operator-1',
  }), /does not belong to current application/)

  // 同成员并发更新会被防重入拦截，期间暴露 updatingUserIds
  const gate = deferred()
  http.calls = []
  http.handler = async (method, url, data) => {
    if (method === 'post' && url === '/role/app-r2/users/_bind') {
      await gate.promise
      return backend.handler(method, url, data)
    }
    return backend.handler(method, url, data)
  }
  const first = store.updateUser('app-1', 'u1', { roleId: 'app-r2' })
  await new Promise(resolve => setImmediate(resolve))
  assert.deepEqual(store.getUpdatingUserIds('app-1'), ['u1'])
  const second = await store.updateUser('app-1', 'u1', { roleId: 'app-r3' })
  assert.equal(second, false)
  gate.resolve()
  assert.equal(await first, true)
  assert.deepEqual(store.getUpdatingUserIds('app-1'), [])
  assert.equal(store.details['app-1'].users.find(u => u.id === 'u1')?.roleId, 'app-r2')
})

test('loadBusinessApplicationUsers uses paginated user-roles/_query over stale detail cache and preserves non-app roles', async () => {
  const backend = createBackendState()
  // 模拟详情接口认证缓存滞后：u2 缓存里还是 app-r1，但数据库已清空；u1 缓存里没有，但数据库已绑 app-r2
  backend.userRoles.set('u1', new Set(['platform-role', 'app-r2']))
  backend.userRoles.set('u2', new Set(['platform-role']))
  http.handler = async (method, url, data) => {
    if (method === 'post' && url === '/user/detail/_query') {
      return ok({
        data: [
          { id: 'u1', name: '张三', username: 'zhangsan', status: 1, roleList: [{ id: 'platform-role', name: '平台角色' }] },
          { id: 'u2', name: '李四', username: 'lisi', status: 1, roleList: [{ id: 'platform-role', name: '平台角色' }, { id: 'app-r1', name: '应用管理员' }] },
          { id: 'u3', name: '王五', username: 'wangwu', status: 1, roleList: [{ id: 'project-role', name: '项目角色' }, { id: 'app-r1' }, { id: 'app-r2' }] },
        ],
        total: 3,
      })
    }
    if (method === 'post' && url === '/business-application/app-1/user-roles/_query') {
      // 强制每页返回 1 条验证分页合并
      const all = [
        { userId: 'u1', roleId: 'app-r2' },
        { userId: 'u3', roleId: 'app-r1' },
        { userId: 'u3', roleId: 'app-r2' },
      ]
      const pageIndex = data?.pageIndex ?? 0
      return ok({ data: all.slice(pageIndex, pageIndex + 1), total: all.length, pageIndex, pageSize: 1 })
    }
    return backend.handler(method, url, data)
  }

  const loaded = await loadBusinessApplicationUsers('app-1', new Set(appRoles.map(role => role.id)))
  const u1 = loaded.find(u => u.id === 'u1')
  const u2 = loaded.find(u => u.id === 'u2')
  const u3 = loaded.find(u => u.id === 'u3')
  assert.deepEqual(u1.roleList.map(r => r.id), ['platform-role', 'app-r2'])
  assert.deepEqual(u2.roleList.map(r => r.id), ['platform-role'])
  assert.deepEqual(u3.roleList.map(r => r.id), ['project-role', 'app-r1', 'app-r2'])
})

test('UserManagement shows loading/disabled for updating row and converges historical multi-role via re-select', async () => {
  const renderedSelects = []
  const emittedUpdates = []
  const i18n = createI18n({ legacy: false, locale: 'zh', messages: { zh }, missingWarn: false, fallbackWarn: false })

  const app = createSSRApp(defineComponent({
    setup() {
      const data = reactive({
        users: [
          {
            id: 'u-updating',
            name: 'Updating',
            username: 'u1',
            phone: '',
            email: '',
            position: '',
            organization: '',
            roleId: 'app-r1',
            roleIds: ['platform-role', 'app-r1'],
            orgIds: [],
            positionIds: [],
            enabled: true,
          },
          {
            id: 'u-multi',
            name: 'Multi',
            username: 'u2',
            phone: '',
            email: '',
            position: '',
            organization: '',
            roleId: 'app-r1',
            roleIds: ['platform-role', 'app-r1', 'app-r2'],
            orgIds: [],
            positionIds: [],
            enabled: true,
          },
        ],
        roles: appRoles.map(r => ({ id: r.id, name: r.name, description: '', status: 'enabled', statusText: 'enabled' })),
      })
      return () => h(UserManagement, {
        data,
        updatingUserIds: ['u-updating'],
        onUpdate: (user, patch) => emittedUpdates.push({ id: user.id, roleId: patch.roleId }),
      })
    },
  }))

  app.use(i18n)
  app.component('a-input', defineComponent({ render: () => null }))
  app.component('a-button', defineComponent({ setup: (_, { slots }) => () => h('button', slots.default?.()) }))
  app.component('a-space', defineComponent({ setup: (_, { slots }) => () => h('div', slots.default?.()) }))
  app.component('a-avatar', defineComponent({ setup: (_, { slots }) => () => h('span', slots.default?.()) }))
  app.component('a-popconfirm', defineComponent({ setup: (_, { slots }) => () => h('div', slots.default?.()) }))
  app.component('AIcon', defineComponent({ render: () => null }))
  app.component('MetaChip', defineComponent({ setup: (_, { slots }) => () => h('span', slots.default?.()) }))
  app.component('CloudEmpty', defineComponent({ render: () => null }))
  app.component('a-tooltip', defineComponent({ setup: (_, { slots }) => () => h('div', slots.default?.()) }))
  app.component('a-select', defineComponent({
    props: { disabled: Boolean, loading: Boolean, value: String, options: Array },
    emits: ['change', 'select'],
    setup(props, { emit }) {
      return () => {
        renderedSelects.push({
          disabled: props.disabled,
          loading: props.loading,
          value: props.value,
          triggerChange: next => emit('change', next),
          triggerSelect: next => emit('select', next),
        })
        return h('select', { disabled: props.disabled })
      }
    },
  }))
  app.component('a-table', defineComponent({
    props: { dataSource: Array, columns: Array },
    setup(props, { slots }) {
      return () => h('div', (props.dataSource || []).map(record =>
        h('div', (props.columns || []).map(column => slots.bodyCell?.({ column, record })))))
    },
  }))

  await renderToString(app)
  assert.equal(renderedSelects[0].loading, true)
  assert.equal(renderedSelects[0].disabled, true)
  assert.equal(renderedSelects[1].loading, false)
  assert.equal(renderedSelects[1].disabled, false)

  // 更新中的成员不触发新 emit
  renderedSelects[0].triggerChange('app-r2')
  // 历史多应用角色成员重选当前展示角色 app-r1 可触发收敛；点选不同角色仅由 change 触发一次
  renderedSelects[1].triggerSelect('app-r1')
  renderedSelects[1].triggerSelect('app-r2')
  renderedSelects[1].triggerChange('app-r2')

  assert.deepEqual(emittedUpdates, [
    { id: 'u-multi', roleId: 'app-r1' },
    { id: 'u-multi', roleId: 'app-r2' },
  ])
})

test('baseMenu grants role:save to ProjectApplication manage-user button', () => {
  const openMenu = baseMenu.find(item => item.code === 'application-center')
  const projectAppMenu = openMenu?.children?.find(item => item.code === 'application-center/ProjectApplication')
  const manageUserButton = projectAppMenu?.buttons?.find(button => button.id === 'manage-user')
  const rolePerm = manageUserButton?.permissions?.find(perm => perm.permission === 'role')
  assert.ok(rolePerm, 'manage-user must declare role permissions')
  assert.deepEqual(rolePerm.actions, ['query', 'save'])
})
