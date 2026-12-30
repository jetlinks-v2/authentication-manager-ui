import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { parse, compileTemplate } from 'vue/compiler-sfc'

const readSfc = (relPath) => {
  const url = new URL(`../views/system/Department/${relPath}`, import.meta.url)
  const source = readFileSync(url, 'utf8')
  const { descriptor } = parse(source)
  const compiled = compileTemplate({
    source: descriptor.template.content,
    filename: url.pathname,
    id: relPath.replace(/[^a-zA-Z0-9]/g, '-'),
  })
  assert.deepEqual(compiled.errors, [], `${relPath} template should compile cleanly`)
  return { source, descriptor }
}

test('Department main workspace follows Plan A single-header tabs and avoids nested FullPage', () => {
  const { descriptor } = readSfc('index.vue')
  const tpl = descriptor.template.content
  assert.doesNotMatch(tpl, /<FullPage\b|<j-page-container\b/)
  assert.match(tpl, /<ResponsiveSplitter[\s\S]*:default-size="248"[\s\S]*collapse-on-drag/)
  assert.match(tpl, /<SlantedTabs[\s\S]*size="auto"[\s\S]*flush/)
  assert.doesNotMatch(tpl, /<template #toolbar>/)
  assert.match(tpl, /department-scope-pill/)
})

test('LeftTree uses unified SplitterPane + NavigationTree with Unassigned appended at tree end and default block create button', () => {
  const { descriptor } = readSfc('components/LeftTree.vue')
  const tpl = descriptor.template.content
  const script = descriptor.scriptSetup.content
  assert.match(tpl, /<SplitterPane\b/)
  assert.match(tpl, /<NavigationTree[\s\S]*searchable/)
  assert.doesNotMatch(tpl, /<a-tree\b/)
  assert.doesNotMatch(tpl, /type="dashed"/)
  assert.match(script, /displayTree\s*=\s*computed\(\(\)\s*=>\s*\[\s*\.\.\.sourceTree\.value,\s*\{\s*id:\s*UNASSIGNED[\s\S]*isUnassigned:\s*true/)
  assert.match(tpl, /#node-meta="node"/)
  assert.match(tpl, /#node-suffix="node"/)
  assert.match(tpl, /#node-menu="node"/)
})

test('Member, Position, Space, Device and Product tabs use ResponsiveToolbar without nested ContentPanel or non-standard pagination', () => {
  const person = readSfc('person/index.vue')
  assert.doesNotMatch(person.descriptor.template.content, /<ContentPanel\b/)
  assert.match(person.descriptor.template.content, /<ResponsiveToolbar>/)
  assert.match(person.descriptor.template.content, /:alert-show="false"/)
  assert.match(person.descriptor.template.content, /<EmptyCreateButton v-if="!params\.terms\?\.length"/)

  const positions = readSfc('positions/index.vue')
  assert.equal(positions.descriptor.scriptSetup.lang, 'ts')
  assert.match(positions.descriptor.template.content, /<ResponsiveToolbar>/)

  const spaces = readSfc('property/components/Spaces.vue')
  assert.match(spaces.descriptor.template.content, /<ResponsiveToolbar>/)
  assert.match(spaces.descriptor.template.content, /<CorePagination\b/)
  assert.match(spaces.descriptor.template.content, /:pagination="false"/)

  for (const rel of ['device/index.vue', 'product/index.vue']) {
    const view = readSfc(rel)
    assert.match(view.descriptor.template.content, /<ResponsiveToolbar>/)
    assert.match(view.descriptor.template.content, /<EmptyCreateButton v-if="!queryParams\?\.terms\?\.length"/)
    assert.doesNotMatch(view.descriptor.template.content, /mode-value=|gridColumns|shape="round"/)
  }
})

test('Save and PersonForm dialogs lock submission and enforce validation', () => {
  const save = readSfc('components/Save.vue')
  assert.match(save.descriptor.template.content, /:ok-button-props="\{ disabled: !canWrite \}"/)
  assert.match(save.descriptor.scriptSetup.content, /findItemById\(treeData\.value, val\)/)

  const form = readSfc('person/PersonForm.vue')
  assert.match(form.descriptor.template.content, /name="accountUsername"/)
  assert.match(form.descriptor.template.content, /name="accountPassword"/)
  assert.doesNotMatch(form.descriptor.scriptSetup.content, /const formModel = computed\(/)
  assert.match(form.descriptor.scriptSetup.content, /const formModel = new Proxy\(/)

  const formHook = readFileSync(new URL('../views/system/Department/person/usePersonForm.ts', import.meta.url), 'utf8')
  assert.match(formHook, /async function confirm\(\)\s*\{\s*if \(!form\.value \|\| saving\.value\) return\s*saving\.value = true\s*try \{\s*await form\.value\.validate\(\)/)
})
