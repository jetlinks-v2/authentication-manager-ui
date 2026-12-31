import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import test from 'node:test'
import { build } from 'esbuild'

const moduleRoot = fileURLToPath(new URL('..', import.meta.url))
const { outputFiles } = await build({
  entryPoints: [
    fileURLToPath(new URL('../views/system/ThirdPartyLogin/presets.ts', import.meta.url)),
    fileURLToPath(new URL('../views/system/ThirdPartyLogin/model.ts', import.meta.url)),
  ],
  bundle: true,
  write: false,
  platform: 'node',
  format: 'esm',
  outdir: 'out',
  plugins: [{
    name: 'mock-locales',
    setup(plugin) {
      plugin.onResolve({ filter: /^@jetlinks-web-core\/locales$/ }, args => ({ path: args.path, namespace: 'fixture' }))
      plugin.onLoad({ filter: /.*/, namespace: 'fixture' }, () => ({
        contents: 'export default { global: { t: key => key } }',
      }))
    },
  }],
})

const presetsFile = outputFiles.find(item => item.path.endsWith('presets.js'))
const modelFile = outputFiles.find(item => item.path.endsWith('model.js'))
const presets = await import(`data:text/javascript;base64,${Buffer.from(presetsFile.text).toString('base64')}`)
const model = await import(`data:text/javascript;base64,${Buffer.from(modelFile.text).toString('base64')}`)

test('applyPresetToDraft populates protocol fields while preserving user credentials and name', () => {
  const draft = model.createDraft('oauth2')
  draft.name = 'Corporate GitHub'
  draft.clientId = 'my-client-id'
  draft.secret = 'my-client-secret'
  draft.logoUrl = '/logo.png'
  const github = presets.findPreset('oauth2', 'github')
  assert.ok(github)

  presets.applyPresetToDraft(draft, github)
  assert.equal(draft.name, 'Corporate GitHub')
  assert.equal(draft.clientId, 'my-client-id')
  assert.equal(draft.secret, 'my-client-secret')
  assert.equal(draft.logoUrl, '/logo.png')
  assert.equal(draft.authorizationUrl, 'https://github.com/login/oauth/authorize')
  assert.equal(draft.tokenUrl, 'https://github.com/login/oauth/access_token')
  assert.equal(draft.userInfoUrl, 'https://api.github.com/user')
  assert.equal(draft.userIdField, 'id')
})

test('dynamic template variables assemble URLs and detect unresolved placeholders', () => {
  const entra = presets.findPreset('oidc', 'entra-id')
  assert.ok(entra)
  const unresolved = presets.resolvePresetPatch(entra, {})
  assert.equal(unresolved.issuer, 'https://login.microsoftonline.com/{tenantId}/v2.0')
  assert.equal(presets.hasUnresolvedPlaceholder(unresolved.issuer), true)

  const resolved = presets.resolvePresetPatch(entra, { tenantId: 'contoso-tenant-id' })
  assert.equal(resolved.issuer, 'https://login.microsoftonline.com/contoso-tenant-id/v2.0')
  assert.equal(presets.hasUnresolvedPlaceholder(resolved.issuer), false)

  const gitlab = presets.findPreset('oauth2', 'gitlab')
  assert.ok(gitlab)
  assert.equal(gitlab.variables, undefined)
  const gitlabPatch = presets.resolvePresetPatch(gitlab)
  assert.equal(gitlabPatch.authorizationUrl, 'https://gitlab.com/oauth/authorize')
  assert.equal(gitlabPatch.tokenUrl, 'https://gitlab.com/oauth/token')
  assert.equal(gitlabPatch.userInfoUrl, 'https://gitlab.com/api/v4/user')
})

test('inferPresetId matches saved provider domains without altering unknown custom hosts', () => {
  assert.equal(
    presets.inferPresetId({ method: 'oidc', issuer: 'https://login.microsoftonline.com/abc/v2.0', authorizationUrl: '' }),
    'entra-id',
  )
  assert.equal(
    presets.inferPresetId({ method: 'oauth2', issuer: '', authorizationUrl: 'https://github.com/login/oauth/authorize' }),
    'github',
  )
  assert.equal(
    presets.inferPresetId({ method: 'oidc', issuer: 'https://idp.company.internal', authorizationUrl: '' }),
    presets.CUSTOM_PRESET_ID,
  )
})

test('all preset and guide i18n keys exist in zh, en and ja locales', async () => {
  const requiredKeys = new Set([
    'ThirdPartyLogin.preset.title',
    'ThirdPartyLogin.preset.custom',
    'ThirdPartyLogin.preset.unresolvedPlaceholder',
    'ThirdPartyLogin.guide.title',
    'ThirdPartyLogin.guide.empty',
    'ThirdPartyLogin.guide.callbackTitle',
    'ThirdPartyLogin.guide.callbackPendingHint',
    'ThirdPartyLogin.guide.referenceTitle',
    'ThirdPartyLogin.guide.referenceHint',
    'ThirdPartyLogin.guide.applyReference',
    'ScimConfig.doc.title',
  ])

  for (const preset of presets.providerPresets) {
    requiredKeys.add(preset.labelKey)
    for (const variable of preset.variables || []) {
      requiredKeys.add(variable.labelKey)
      requiredKeys.add(variable.placeholderKey)
    }
    for (const item of preset.referenceItems || []) {
      requiredKeys.add(item.labelKey)
    }
  }

  for (const lang of ['zh', 'en', 'ja']) {
    const messages = JSON.parse(await readFile(`${moduleRoot}locales/lang/${lang}.json`, 'utf8'))
    for (const key of requiredKeys) {
      assert.ok(messages[key]?.trim(), `${lang}: missing translation for ${key}`)
    }
  }
})
