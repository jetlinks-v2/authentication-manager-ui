import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import test from 'node:test'

const require = createRequire(import.meta.url)
const { build, transformSync } = require('esbuild')
const vue = require('vue')
const { compileScript, parse } = require('vue/compiler-sfc')
const { renderToString } = require('vue/server-renderer')
const root = fileURLToPath(new URL('../', import.meta.url))
const base = path.join(root, 'visDashboard/Base/Saas')
const { outputFiles } = await build({
  entryPoints: [path.join(base, 'services/presentation.ts')],
  bundle: true, write: false, platform: 'node', format: 'cjs', packages: 'external',
})
const module = { exports: {} }
Function('module', 'exports', 'require', outputFiles[0].text)(module, module.exports, require)

test('overview keeps its expansion label and anchors the support popover outside edit mode', () => {
  const source = readFileSync(path.join(base, 'SaasQuotas.vue'), 'utf8')
  assert.match(source, /from '@jetlinks-web-core\/hooks\/useProjectExpansionContact'/)
  assert.match(source, /const \{ canExpand \} = useProjectExpansionContact\(\)/)
  assert.match(source, /<template v-if="canExpand && !isEdit" #extra>/)
  assert.match(source, /<ProjectSupportPopover>\s*<a-button[^>]+>\{\{ \$t\('packages.ProjectHome.saasExpansion'\) \}\}/)
})

test('support is restricted to project owners and managers', async () => {
  const file = path.resolve(root, '../../jetlinks-web-core/src/hooks/useProjectExpansionContact.ts')
  const source = transformSync(readFileSync(file, 'utf8'), { loader: 'ts', format: 'cjs' }).code
  const userInfo = vue.reactive({ type: { id: 'projectOwner' } })
  const dependencies = {
    'vue-router': { useRoute: () => ({ path: '/system/project-usage' }) },
    '../store/user': { useUserStore: () => ({ userInfo }) },
    '../utils/consts': { isSaaS: true },
    '../utils/project-runtime': { getProjectCodeFromLocation: () => 'project-a', isApplicationRuntime: () => false },
  }
  const mod = { exports: {} }
  Function('require', 'exports', 'module', source)(id => dependencies[id] ?? require(id), mod.exports, mod)
  const scope = vue.effectScope()
  try {
    const { canExpand } = scope.run(() => mod.exports.useProjectExpansionContact())
    assert.equal(canExpand.value, true)
    userInfo.type.id = 'projectManager'
    assert.equal(canExpand.value, true)
    userInfo.type.id = 'projectMember'
    assert.equal(canExpand.value, false)
  } finally { scope.stop() }
})

test('shared support popover anchors the centered QR code and official link to its trigger', async () => {
  const file = path.resolve(root, '../../jetlinks-web-core/src/components/ProjectSupportPopover.vue')
  const { descriptor } = parse(readFileSync(file, 'utf8'), { filename: file })
  const script = compileScript(descriptor, { id: file, inlineTemplate: true }).content
  const source = transformSync(script, { loader: 'ts', format: 'cjs' }).code
  const dependencies = {
    'vue-i18n': { useI18n: () => ({ t: key => key }) },
    'ant-design-vue': { QRCode: { props: ['value'], render() { return vue.h('img', { 'data-url': this.value }) } } },
  }
  const mod = { exports: {} }
  Function('require', 'exports', 'module', source)(id => dependencies[id] ?? require(id), mod.exports, mod)
  const app = vue.createSSRApp({
    render: () => vue.h(mod.exports.default, null, () => vue.h('button', '申请扩容')),
  })
  app.component('a-popover', {
    props: ['title', 'trigger', 'placement'],
    render() {
      assert.equal(this.trigger, 'click')
      assert.equal(this.placement, 'bottomRight')
      return vue.h('section', [this.title, this.$slots.default(), this.$slots.content()])
    },
  })
  const html = await renderToString(app)
  assert.match(html, /ProjectExpansion.contactTitle/)
  assert.match(html, /<button>申请扩容<\/button>/)
  assert.match(html, /data-url="https:\/\/www\.jetlinks\.cn\/contact"/)
  assert.match(html, /href="https:\/\/www\.jetlinks\.cn\/contact"/)
  assert.match(descriptor.styles[0].content, /justify-items: center/)
})

test('today end reflects the request timestamp and failed labels identify affected metrics', () => {
  const api = module.exports
  const date = new Date(2026, 9, 29, 13, 47).getTime()
  assert.equal(api.todayWindowEnd([{ date }]), '13:47')
  assert.equal(api.todayWindowEnd([]), undefined)
  assert.equal(api.todayWindowEnd([{ date: 'invalid' }]), undefined)
  assert.equal(api.failedMetricLabels([{ id: 'a', failed: true, label: '大屏' }, { id: 'b', failed: true, labelKey: 'saasVideo' }, { id: 'c' }], key => `T:${key}`), '大屏、T:packages.ProjectHome.saasVideo')
})
