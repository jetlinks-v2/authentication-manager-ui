import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import test from 'node:test'

const read = relative => readFileSync(fileURLToPath(new URL(relative, import.meta.url)), 'utf8')
const page = read('../views/resources/Dashboard/resourcePage.css')
const ranking = read('../visDashboard/ResourceCenter/components/resourceRanking.css')
const summary = read('../views/resources/Dashboard/components/ResourceSummaryCard.vue')
const message = read('../views/resources/Dashboard/useResourceMessage.ts')
const theme = read('../views/resources/Dashboard/useResourceChartTheme.ts')
const supplemental = read('../views/resources/Dashboard/useResourceSupplemental.ts')
const map = read('../views/resources/Dashboard/components/ResourceDeviceMap.vue')
const panels = [
  '../views/resources/Dashboard/components/ResourceMessagePanel.vue',
  '../visDashboard/ResourceCenter/components/GatewayStatusPanel.vue',
  '../visDashboard/ResourceCenter/VisionTaskRanking/VisionTaskRanking.vue',
  '../views/resources/Dashboard/components/ResourceSupplementalPanel.vue',
].map(read)

function styleOf(source) {
  return [...source.matchAll(/<style\b([^>]*)>([\s\S]*?)<\/style>/g)].map(match => match[2]).join('\n')
}

function assertNoLegacyColor(source, label) {
  assert.doesNotMatch(source, /#[0-9a-fA-F]{3,8}\b/, `${label} keeps a hardcoded hex color`)
  assert.doesNotMatch(source, /--jet-theme-/, `${label} keeps a deprecated theme alias`)
  assert.doesNotMatch(source, /transition\s*:[^;{]*\ball\b/, `${label} uses transition: all`)
}

test('resource page grid keeps a 2px clip gutter and aligned shell cards', () => {
  const grid = page.match(/\.dashboard-grid\)\s*\{([^}]*)\}/)
  assert.ok(grid, 'dashboard-grid rule exists')
  assert.match(grid[1], /width:\s*auto/)
  assert.match(grid[1], /margin-inline:\s*-2px/)
  assert.match(grid[1], /padding-inline:\s*2px/)
  assert.match(page, /border-radius:\s*var\(--r-5\)/)
  assert.match(page, /min-height:\s*3\.5rem/)
  assert.match(page, /var\(--shell-border\)/)
  assert.match(page, /var\(--shell-surface-solid\)/)
  assert.match(page, /background-color:\s*var\(--shell-accent-sky-bg\)/)
  assert.match(page, /color:\s*var\(--shell-status-info-text\)/)
  assertNoLegacyColor(page, 'resourcePage.css')
})

test('ranking stylesheet uses the 30px segmented control and shell tokens', () => {
  assert.match(ranking, /\.ranking-switch\s*\{[^}]*--jet-segmented-control-height:\s*1\.875rem;/)
  assert.match(ranking, /min-height:\s*1\.5rem/)
  assert.match(ranking, /padding-inline:\s*var\(--space-3\)/)
  assert.match(ranking, /font-size:\s*var\(--fs-12\)/)
  assert.match(ranking, /border-radius:\s*var\(--r-5\)/)
  assert.match(ranking, /min-height:\s*3\.5rem/)
  assert.match(ranking, /color:\s*var\(--shell-ink-2\)/)
  assert.match(ranking, /color:\s*var\(--shell-accent-sky-ink\)/)
  assertNoLegacyColor(ranking, 'resourceRanking.css')
})

test('ranking segmented controls no longer force the small size', () => {
  for (const source of panels) {
    const tags = source.match(/<a-segmented\b[^>]*class="ranking-switch"[^>]*\/?>/g) || []
    assert.ok(tags.length > 0)
    assert.ok(tags.every(tag => !/\ssize="small"/.test(tag) && !/^size="small"/.test(tag.trim().slice(12))))
    assert.ok(tags.every(tag => !tag.includes('size="small"')))
  }
})

test('summary cards wake sky on intent and quiet zero values', () => {
  const style = styleOf(summary)
  assert.match(summary, /:class="\{ 'is-zero': status\.value === 0 \}"/)
  assert.match(style, /\.is-zero\s*\{[^}]*color:\s*var\(--shell-btn-disabled-ink\)/)
  assert.match(style, /\.summary-value\.zero strong\s*\{[^}]*color:\s*var\(--shell-btn-disabled-ink\)/)
  assert.match(style, /background-color:\s*var\(--shell-surface-subtle\)/)
  assert.match(style, /background-color:\s*var\(--shell-accent-sky-bg\)/)
  assert.match(style, /color:\s*var\(--shell-accent-sky-ink\)/)
  assert.match(style, /box-shadow:\s*var\(--shell-focus-ring\)/)
  assert.match(style, /@container \(max-width: 225px\)/)
  assert.match(style, /@container \(max-width: 160px\)/)
  assertNoLegacyColor(style, 'ResourceSummaryCard.vue')
})

test('message chart uses the optical sky theme instead of the primary color wall', () => {
  assert.match(message, /useResourceChartTheme/)
  assert.match(message, /barMaxWidth:\s*16/)
  assert.match(message, /barCategoryGap:\s*'34%'/)
  assert.match(message, /color:\s*theme\.colors\.bar/)
  assert.match(message, /borderRadius:\s*\[4,\s*4,\s*0,\s*0\]/)
  assert.match(message, /appendTo:\s*'body'/)
  assert.match(message, /\.\.\.theme\.tooltip/)
  assert.match(message, /axisPointer:\s*theme\.axisPointer/)
  assert.match(message, /splitLine:\s*theme\.splitLine/)
  assert.doesNotMatch(message, /colorPrimary/)
  assert.match(theme, /bar:\s*'#0284c7'/)
  assert.match(theme, /line:\s*'#0284c7'/)
  assert.match(theme, /bar:\s*'#38bdf8'/)
  assert.match(theme, /line:\s*'#38bdf8'/)
  assert.match(theme, /bar:\s*tone\.bar/)
  assert.match(theme, /line:\s*tone\.line/)
  assert.match(theme, /MutationObserver/)
  assert.match(theme, /data-theme-style/)
  assert.match(theme, /getCurrentScope\(\)/)
  assert.match(theme, /backgroundColor:\s*surface/)
  assert.match(theme, /borderRadius:\s*10/)
  assert.match(supplemental, /color:\s*tone\.colors\.bar/)
  assert.match(supplemental, /color:\s*tone\.colors\.line/)
  assert.match(supplemental, /smooth:\s*0\.25/)
  assert.match(supplemental, /smoothMonotone:\s*'x'/)
  for (const source of [theme, message, supplemental]) {
    assert.doesNotMatch(source, /linear/)
    assert.doesNotMatch(source, /colorStops/)
    assert.doesNotMatch(source, /Gradient/)
    assert.doesNotMatch(source, /areaStyle/)
  }
})

test('device map viewport closes with a fine border and inner radius', () => {
  const style = styleOf(map)
  assert.match(style, /\.resource-device-map :deep\(\.device-map-card__map\)\s*\{[^}]*border:\s*1px solid var\(--shell-border\);[^}]*border-radius:\s*var\(--r-3\);[^}]*overflow:\s*hidden;/)
  assertNoLegacyColor(style, 'ResourceDeviceMap.vue')
})
