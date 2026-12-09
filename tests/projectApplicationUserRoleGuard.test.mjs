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
const en = JSON.parse(await readFile(new URL('../locales/lang/en.json', import.meta.url), 'utf8'))
const ja = JSON.parse(await readFile(new URL('../locales/lang/ja.json', import.meta.url), 'utf8'))

const state = {
  currentUserId: 'self-user',
  updatedCalls: [],
  boundRoleCalls: [],
  unboundRoleCalls: [],
  userRolesByUserId: {
    'self-user': ['app-role-1'],
    'other-user': ['app-role-1'],
  },
}

globalThis.__projectApplicationUserRoleGuardState = state

const fixtures = {
  '@jetlinks-web-core/store/user': `
    export const useUserStore = () => ({
      get userInfo() { return { id: globalThis.__projectApplicationUserRoleGuardState.currentUserId }; },
    });
  `,
  './UserCreateModal.vue': `
    import { defineComponent } from 'vue';
    export default defineComponent({ name: 'UserCreateModalStub', render: () => null });
  `,
  '@authentication-manager-ui/api/application-center/businessApplication': `
    export const bindBusinessApplicationUsers = async () => {};
    export const bindBusinessApplicationRoleUsers = async (roleId, userIds) => {
      globalThis.__projectApplicationUserRoleGuardState.boundRoleCalls.push({ roleId, userIds });
      return { success: true };
    };
    export const unbindBusinessApplicationRoleUsers = async (roleId, userIds) => {
      globalThis.__projectApplicationUserRoleGuardState.unboundRoleCalls.push({ roleId, userIds });
      return { success: true };
    };
    export const queryBusinessApplicationUserRoles = async (_applicationId, query) => {
      const userIdTerm = (query?.terms || []).find(term => term.column === 'userId');
      const roleIds = userIdTerm ? (globalThis.__projectApplicationUserRoleGuardState.userRolesByUserId[userIdTerm.value] || []) : [];
      return {
        success: true,
        result: {
          data: roleIds.map(roleId => ({ userId: userIdTerm.value, roleId })),
          total: roleIds.length,
          pageIndex: query?.pageIndex || 0,
          pageSize: query?.pageSize || 100,
        },
      };
    };
    export const getCurrentUserBusinessApplications = async () => ({ result: [] });
    export const getCurrentUserDetail = async () => ({ result: { id: globalThis.__projectApplicationUserRoleGuardState.currentUserId } });
    export const queryBusinessApplicationUsers = async () => ({ result: { data: [] } });
    export const queryUserDetails = async () => ({ result: { data: [] } });
    export const unbindBusinessApplicationUsers = async () => ({ result: 0 });
    export const unbindCurrentUserFromBusinessApplication = async () => ({ result: 0 });
    export const updateBusinessApplicationUser = async (userId, payload) => {
      globalThis.__projectApplicationUserRoleGuardState.updatedCalls.push({ userId, payload });
      return { result: userId };
    };
  `,
  './applicationModel': `
    export const listOf = response => response?.result?.data || response?.result || [];
    export const resultOf = response => response?.result ?? response;
  `,
}

const { outputFiles } = await build({
  stdin: {
    contents: `
      export { default as UserManagement } from './views/application-center/ProjectApplication/Detail/components/UserManagement.vue';
      export { updateBoundBusinessApplicationUser } from './views/application-center/ProjectApplication/applicationUserService';
    `,
    resolveDir: moduleRoot,
  },
  bundle: true,
  write: false,
  format: 'esm',
  plugins: [{
    name: 'project-application-user-role-guard',
    setup(plugin) {
      plugin.onResolve({ filter: /^(vue|vue-i18n)$/ }, args => ({ path: import.meta.resolve(args.path), external: true }))
      plugin.onResolve({ filter: /.*/ }, args => Object.hasOwn(fixtures, args.path) ? { path: args.path, namespace: 'fixture' } : undefined)
      plugin.onLoad({ filter: /.*/, namespace: 'fixture' }, args => ({ contents: fixtures[args.path], resolveDir: moduleRoot }))
      plugin.onLoad({ filter: /\.vue$/ }, async args => {
        const source = await readFile(args.path, 'utf8')
        const { descriptor } = parse(source, { filename: args.path })
        for (const style of descriptor.styles) {
          const compiled = compileStyle({ source: style.content, filename: args.path, id: 'user-management-guard', scoped: Boolean(style.scoped) })
          assert.deepEqual(compiled.errors, [])
        }
        return {
          contents: compileScript(descriptor, { id: 'user-management-guard', inlineTemplate: true }).content,
          loader: 'ts',
          resolveDir: dirname(args.path),
        }
      })
    },
  }],
})

const { UserManagement, updateBoundBusinessApplicationUser } = await import(
  `data:text/javascript;base64,${Buffer.from(outputFiles[0].text).toString('base64')}`,
)

const sampleUsers = () => ([
  {
    id: 'self-user',
    name: 'Self User',
    username: 'self',
    phone: '',
    email: '',
    position: '',
    organization: 'Org A',
    roleId: 'app-role-1',
    roleIds: ['global-role', 'app-role-1'],
    orgIds: ['org-a'],
    positionIds: [],
    enabled: true,
  },
  {
    id: 'admin-user',
    name: 'Admin',
    username: 'admin',
    phone: '',
    email: '',
    position: '',
    organization: 'Root',
    roleId: '',
    roleIds: [],
    orgIds: [],
    positionIds: [],
    enabled: true,
  },
  {
    id: 'other-user',
    name: 'Other User',
    username: 'other',
    phone: '',
    email: '',
    position: '',
    organization: 'Org B',
    roleId: 'app-role-1',
    roleIds: ['global-role', 'app-role-1'],
    orgIds: ['org-b'],
    positionIds: [],
    enabled: true,
  },
])

const sampleRoles = () => ([
  { id: 'app-role-1', name: 'Operator', description: '', status: 'enabled', statusText: 'enabled' },
  { id: 'app-role-2', name: 'Viewer', description: '', status: 'enabled', statusText: 'enabled' },
])

async function renderManagement(locale = 'zh') {
  const renderedRoles = []
  const renderedTooltips = []
  const emittedUpdates = []
  const i18n = createI18n({ legacy: false, locale, messages: { zh, en, ja }, missingWarn: false, fallbackWarn: false })

  const app = createSSRApp(defineComponent({
    setup() {
      const data = reactive({ users: sampleUsers(), roles: sampleRoles() })
      return () => h(UserManagement, {
        data,
        onUpdate: (user, patch) => emittedUpdates.push({ user, patch }),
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
  app.component('a-tooltip', defineComponent({
    props: { title: String },
    setup(props, { slots }) {
      return () => {
        renderedTooltips.push(props.title || '')
        return h('div', { 'data-tooltip': props.title || '' }, slots.default?.())
      }
    },
  }))
  app.component('a-select', defineComponent({
    props: { disabled: Boolean, value: String, options: Array },
    emits: ['change'],
    setup(props, { emit }) {
      return () => {
        renderedRoles.push({ disabled: props.disabled, value: props.value, triggerChange: next => emit('change', next) })
        return h('select', { disabled: props.disabled })
      }
    },
  }))
  app.component('a-table', defineComponent({
    props: { dataSource: Array, columns: Array },
    setup(props, { slots }) {
      return () => h('div', (props.dataSource || []).map(record =>
        h('div', { 'data-row-id': record.id }, (props.columns || []).map(column =>
          slots.bodyCell?.({ column, record })))))
    },
  }))

  const html = await renderToString(app)
  return { html, renderedRoles, renderedTooltips, emittedUpdates }
}

beforeEach(() => {
  state.currentUserId = 'self-user'
  state.updatedCalls = []
  state.boundRoleCalls = []
  state.unboundRoleCalls = []
  state.userRolesByUserId = {
    'self-user': ['app-role-1'],
    'other-user': ['app-role-1'],
  }
})

test('disables role selector with localized tooltip for current user and blocks self update emits', async () => {
  const { renderedRoles, renderedTooltips, emittedUpdates } = await renderManagement('zh')
  assert.equal(renderedRoles.length, 3)
  assert.equal(renderedRoles[0].disabled, true, 'current user role select must be disabled')
  assert.equal(renderedRoles[1].disabled, true, 'admin role select must remain disabled')
  assert.equal(renderedRoles[2].disabled, false, 'other member role select must stay enabled')
  assert.deepEqual(renderedTooltips, [zh['ProjectApplication.user.selfRoleDisabled'], '', ''])

  renderedRoles[0].triggerChange('app-role-2')
  renderedRoles[1].triggerChange('app-role-2')
  renderedRoles[2].triggerChange('app-role-2')

  assert.deepEqual(emittedUpdates.map(item => ({ id: item.user.id, roleId: item.patch.roleId })), [
    { id: 'other-user', roleId: 'app-role-2' },
  ])
})

test('provides en and ja translations for selfRoleDisabled tooltip', () => {
  assert.ok(zh['ProjectApplication.user.selfRoleDisabled'])
  assert.ok(en['ProjectApplication.user.selfRoleDisabled'])
  assert.ok(ja['ProjectApplication.user.selfRoleDisabled'])
})

test('updateBoundBusinessApplicationUser blocks role changes for self and admin and updates other members incrementally', async () => {
  const [selfUser, adminUser, otherUser] = sampleUsers()
  const appRoleIds = new Set(['app-role-1', 'app-role-2'])

  const selfChanged = await updateBoundBusinessApplicationUser({
    applicationId: 'app-1',
    userId: selfUser.id,
    current: selfUser,
    patch: { roleId: 'app-role-2' },
    applicationRoleIds: appRoleIds,
    currentUserId: 'self-user',
  })
  const adminChanged = await updateBoundBusinessApplicationUser({
    applicationId: 'app-1',
    userId: adminUser.id,
    current: adminUser,
    patch: { roleId: 'app-role-2' },
    applicationRoleIds: appRoleIds,
    currentUserId: 'self-user',
  })
  assert.equal(selfChanged, false)
  assert.equal(adminChanged, false)
  assert.equal(state.updatedCalls.length, 0)
  assert.equal(state.boundRoleCalls.length, 0)
  assert.equal(state.unboundRoleCalls.length, 0)

  const otherChanged = await updateBoundBusinessApplicationUser({
    applicationId: 'app-1',
    userId: otherUser.id,
    current: otherUser,
    patch: { roleId: 'app-role-2' },
    applicationRoleIds: appRoleIds,
    currentUserId: 'self-user',
  })
  assert.equal(otherChanged, true)
  assert.equal(state.updatedCalls.length, 0, 'must never call full user update endpoint')
  assert.deepEqual(state.boundRoleCalls, [{ roleId: 'app-role-2', userIds: ['other-user'] }])
  assert.deepEqual(state.unboundRoleCalls, [{ roleId: 'app-role-1', userIds: ['other-user'] }])
})
