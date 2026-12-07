import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import test from 'node:test'

const require = createRequire(import.meta.url)
const { build } = require('esbuild')
const root = fileURLToPath(new URL('../', import.meta.url))
const base = path.join(root, 'visDashboard/Base/Saas')
const { outputFiles } = await build({
  entryPoints: [path.join(base, 'services/presentation.ts')],
  bundle: true, write: false, platform: 'node', format: 'cjs', packages: 'external',
})
const module = { exports: {} }
Function('module', 'exports', 'require', outputFiles[0].text)(module, module.exports, require)

test('overview expansion reuses the administrator contact dialog outside edit mode', () => {
  const source = readFileSync(path.join(base, 'SaasQuotas.vue'), 'utf8')
  assert.match(source, /from '@jetlinks-web-core\/hooks\/useProjectExpansionContact'/)
  assert.match(source, /const \{ canExpand, expand \} = useProjectExpansionContact\(\)/)
  assert.match(source, /<template v-if="canExpand && !isEdit" #extra>/)
  assert.match(source, /@click="expand\(\)"/)
})

test('today end reflects the request timestamp and failed labels identify affected metrics', () => {
  const api = module.exports
  const date = new Date(2026, 9, 29, 13, 47).getTime()
  assert.equal(api.todayWindowEnd([{ date }]), '13:47')
  assert.equal(api.todayWindowEnd([]), undefined)
  assert.equal(api.todayWindowEnd([{ date: 'invalid' }]), undefined)
  assert.equal(api.failedMetricLabels([{ id: 'a', failed: true, label: '大屏' }, { id: 'b', failed: true, labelKey: 'saasVideo' }, { id: 'c' }], key => `T:${key}`), '大屏、T:packages.ProjectHome.saasVideo')
})
