<template>
  <BasisSection plain data-section="connection" :title="$t('ScimConfig.connection')">
    <div class="user-sync-banner">
      <div>
        <div class="login-entry-switch">
          <a-switch v-model:checked="userSync.enabled" :aria-label="$t('ScimConfig.enabled')" />
          <span>{{ $t('ScimConfig.enabled') }}</span>
        </div>
        <div class="form-help">{{ $t('ScimConfig.description') }}</div>
      </div>
      <a-button v-if="showGoSync" type="link" @click="emit('go-sync')">
        {{ $t('ThirdPartyLogin.goSyncUsers') }}
      </a-button>
    </div>
    <div v-if="userSync.enabled" class="user-sync-fields user-sync-fields--auth">
      <a-form-item
        :label="$t('ScimConfig.authType')" :name="['userSync', 'authType']"
        :extra="reuseDisabled ? $t('ScimConfig.reuseDisabled') : undefined"
      >
        <a-select v-model:value="userSync.authType" :options="authTypes" />
      </a-form-item>
      <a-form-item v-if="reuse || oauth" :label="$t('ScimConfig.scope')" :name="['userSync', 'scope']">
        <a-input v-model:value="userSync.scope" :placeholder="$t('ScimConfig.scopeExample')" />
      </a-form-item>
      <template v-if="oauth">
        <a-form-item class="full-width" :label="$t('ThirdPartyLogin.tokenUrl')" :name="['userSync', 'tokenUrl']" :rules="tokenUrlRules">
          <a-input v-model:value="userSync.tokenUrl" :placeholder="$t('ScimConfig.tokenUrlExample')" />
        </a-form-item>
        <a-form-item :label="$t('ThirdPartyLogin.clientId')" :name="['userSync', 'clientId']" :rules="requiredRules">
          <a-input v-model:value="userSync.clientId" />
        </a-form-item>
      </template>
      <a-form-item
        v-if="namedToken" :label="$t(queryToken ? 'ScimConfig.paramName' : 'ScimConfig.headerName')"
        :name="['userSync', 'tokenParamName']" :rules="tokenNameRules"
      >
        <a-input v-model:value="userSync.tokenParamName" :placeholder="queryToken ? 'access_token' : 'X-Api-Key'" />
      </a-form-item>
      <a-form-item
        v-if="!reuse" :key="userSync.authType"
        :label="$t(oauth ? 'ThirdPartyLogin.clientSecret' : namedToken ? 'ScimConfig.tokenValue' : 'ScimConfig.bearerToken')"
        :name="['userSync', 'clientSecret']" :rules="keepSecret ? keepSecretRules : requiredRules"
      >
        <a-input-password
          v-model:value="userSync.clientSecret" autocomplete="new-password"
          :placeholder="$t(keepSecret ? 'ThirdPartyLogin.keepSecretPlaceholder' : 'ThirdPartyLogin.secretPlaceholder')"
        />
      </a-form-item>
      <a-collapse ghost class="mapping full-width">
        <a-collapse-panel key="variables" force-render :header="$t('ScimConfig.staticVariables')">
          <a-form-item :name="['userSync', 'variables']" :rules="variableRules('variables')" :extra="$t('ScimConfig.staticHint')">
            <div v-for="(row, index) in rows.variables" :key="index" class="variable-row">
              <a-input v-model:value="row.name" :placeholder="$t('ScimConfig.variableName')" />
              <a-input v-model:value="row.value" :placeholder="$t('ScimConfig.fixedValue')" />
              <a-button type="link" danger @click="rows.variables.splice(index, 1)">{{ $t('ScimConfig.removeVariable') }}</a-button>
            </div>
            <a-button type="dashed" @click="rows.variables.push({ name: '', value: '' })">{{ $t('ScimConfig.addVariable') }}</a-button>
          </a-form-item>
        </a-collapse-panel>
      </a-collapse>
    </div>
  </BasisSection>

  <template v-if="userSync.enabled">
    <BasisSection v-for="section in endpoints" :key="section.target" plain :data-section="section.title" :title="$t(`ScimConfig.${section.title}`)">
      <div class="user-sync-fields">
        <div :class="section.toggle ? 'sync-row full-width' : 'full-width'">
          <a-form-item v-if="section.toggle" :label="$t(`ScimConfig.${section.toggle}`)"
            :name="['userSync', section.toggle]" :extra="$t(`ScimConfig.${section.target}Hint`)">
            <a-switch v-model:checked="userSync[section.toggle]" :aria-label="$t(`ScimConfig.${section.toggle}`)" />
          </a-form-item>
          <a-form-item v-if="!section.toggle || userSync[section.toggle]" :label="$t(`ScimConfig.${section.url}`)" :name="['userSync', section.url]"
            :rules="section.toggle ? listRules : usersRules" :extra="section.toggle ? undefined : $t('ScimConfig.usersHint')">
            <div class="endpoint-row">
              <a-input v-model:value="userSync[section.url]" :placeholder="$t(`ScimConfig.${section.url}Example`)" />
              <j-permission-button has-permission="system/ThirdPartyLogin:save" :loading="loading[section.target]"
                @click="inspect(section.target)">{{ $t('ScimConfig.inspect') }}</j-permission-button>
            </div>
            <div v-for="source in variableSources(section.target)" :key="source.label" class="variable-bar">
                <span class="form-help">{{ $t(`ScimConfig.${source.label}`) }}</span>
                <span class="variable-tags">
                  <a-tag
                    v-for="name in source.names"
                    :key="name"
                    class="variable-tag"
                    role="button"
                    tabindex="0"
                    :title="examples.get(name) || undefined"
                    @click="insertUrlVariable(section.url, name)"
                    @keydown.enter.prevent="insertUrlVariable(section.url, name)"
                  >
                    {{ '{' + name + '}' }}
                  </a-tag>
                </span>
            </div>
          </a-form-item>
        </div>
        <template v-if="!section.toggle || userSync[section.toggle]">
          <a-alert v-if="errors[section.target]" class="full-width" type="error" show-icon :message="errors[section.target]" />
          <div class="endpoint-workspace full-width" :class="{ 'endpoint-workspace--split': Boolean(results[section.target]) }">
            <div class="endpoint-config">
              <div v-if="section.target === 'users'" class="user-sync-options">
                <a-form-item :label="$t('ScimConfig.externalIdField')" :name="['userSync', 'externalIdField']" :extra="$t('ScimConfig.externalIdHint')">
                  <a-auto-complete v-model:value="userSync.externalIdField" :options="choices.users.fields.length ? choices.users.fields : idFields" placeholder="id">
                    <template #option="{ value, label }">
                      <a-tag class="field-option-tag">{{ label || value || '$' }}</a-tag>
                    </template>
                  </a-auto-complete>
                </a-form-item>
                <a-form-item :label="$t('ScimConfig.queryMode')" :name="['userSync', 'queryMode']">
                  <a-select v-model:value="userSync.queryMode" :options="queryModes" />
                </a-form-item>
              </div>
              <a-collapse v-model:active-key="panels[section.target]" ghost class="mapping">
                <a-collapse-panel key="mapping" :header="$t('ScimConfig.mapping')">
                  <div class="form-help mapping-hint">{{ $t('ScimConfig.mappingHint') }}</div>
                  <div class="user-sync-fields">
                    <a-form-item v-for="[key, placeholder, options] in section.fields" :key="key" :class="{ 'full-width': section.toggle && options === 'paths' }"
                      :label="$t(`ScimConfig.${key}`)" :name="['userSync', 'mapping', key]">
                      <a-auto-complete v-model:value="userSync.mapping[key]" :options="choices[section.target][options]" :placeholder="placeholder">
                        <template #option="{ value, label }">
                          <a-tag class="field-option-tag">{{ label || value || '$' }}</a-tag>
                        </template>
                      </a-auto-complete>
                    </a-form-item>
                  </div>
                </a-collapse-panel>
              </a-collapse>
              <a-form-item v-if="section.exports" :label="$t('ScimConfig.exports')"
                :name="['userSync', 'mapping', section.exports]" :rules="variableRules(section.exports)">
                <div v-for="(row, index) in rows[section.exports]" :key="index" class="variable-row">
                  <a-input v-model:value="row.name" :placeholder="$t('ScimConfig.variableName')" />
                  <a-auto-complete v-model:value="row.value" :options="choices[section.target].fields" :placeholder="$t('ScimConfig.fieldPath')">
                    <template #option="{ value, label }">
                      <a-tag class="field-option-tag">{{ label || value || '$' }}</a-tag>
                    </template>
                  </a-auto-complete>
                  <a-button type="link" danger @click="rows[section.exports].splice(index, 1)">{{ $t('ScimConfig.removeVariable') }}</a-button>
                </div>
                <a-button type="dashed" @click="rows[section.exports].push({ name: '', value: '' })">{{ $t('ScimConfig.addVariable') }}</a-button>
              </a-form-item>
            </div>
            <aside v-if="results[section.target]" class="endpoint-sample">
              <div class="endpoint-sample__header">{{ $t('ScimConfig.rawSample') }}</div>
              <pre class="sample-json">{{ JSON.stringify(results[section.target]?.rawSample, null, 2) }}</pre>
            </aside>
          </div>
        </template>
      </div>
    </BasisSection>

    <BasisSection plain data-section="preview" :title="$t('ScimConfig.preview')">
      <j-permission-button has-permission="system/ThirdPartyLogin:save" :loading="testing" :disabled="!testConnection" @click="test">
        {{ $t('ScimConfig.test') }}
      </j-permission-button>
      <a-alert
        v-if="preview" class="user-sync-preview" show-icon role="status"
        :type="previewType"
        :message="$t(preview.usersConnected ? 'ScimConfig.connected' : reuse ? 'ScimConfig.reuseFailed' : 'ScimConfig.failed')"
      >
        <template v-if="hasPreviewDescription" #description>
          <div v-if="userSync.fetchGroups && (!preview.supportsGroups || preview.groups?.length)">
            <template v-if="!preview.supportsGroups">
              {{ $t('ScimConfig.groupsUnsupported') }}
              <div>{{ userSync.groupsUrl.trim() }}</div>
            </template>
            <div v-else-if="preview.groups?.length">
              {{ $t('ScimConfig.groupSamples') }}:
              <a-tag v-for="group in preview.groups" :key="group.id">
                {{ group.displayName }}{{ group.memberCount ? ` (${group.memberCount})` : '' }}
              </a-tag>
            </div>
          </div>
          <div v-if="userSync.fetchRoles && (!preview.supportsRoles || preview.roles?.length)" class="role-preview">
            <template v-if="!preview.supportsRoles">
              {{ $t('ScimConfig.rolesUnsupported') }}
              <div>{{ userSync.rolesUrl.trim() }}</div>
            </template>
            <div v-else-if="preview.roles?.length">
              {{ $t('ScimConfig.roleSamples') }}:
              <a-tag v-for="role in preview.roles" :key="role.id">
                {{ role.displayName }}{{ role.memberCount ? ` (${role.memberCount})` : '' }}
              </a-tag>
            </div>
          </div>
        </template>
      </a-alert>
      <div v-if="preview?.usersConnected && preview.samples.length" class="sample-limit-hint">
        {{ $t('ScimConfig.sampleLimitHint') }}
      </div>
      <a-table
        v-if="preview?.usersConnected && preview.samples.length" class="user-sync-samples"
        :columns="sampleColumns" :data-source="sampleRows" :pagination="false" size="small"
        table-layout="fixed" :scroll="{ x: 720 }"
      >
        <template #bodyCell="{ column, record, text }">
          <strong v-if="column.dataIndex === 'externalUserId'">{{ text }}</strong>
          <template v-else-if="column.dataIndex === 'departmentNames'">
            {{ record.departmentNames?.length ? record.departmentNames.join('、') : $t('comm.table.empty') }}
          </template>
          <j-badge-status
            v-else-if="column.dataIndex === 'active'" :status="record.active ? 'success' : 'error'"
            :text="$t(record.active ? 'PreProvision.active' : 'PreProvision.inactive')"
          />
          <template v-else>{{ text || $t('comm.table.empty') }}</template>
        </template>
      </a-table>
    </BasisSection>
  </template>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import type { FormInstance } from 'ant-design-vue'
import type { UserSyncSsoCredentials, ThirdPartyUserSyncTestResult, ThirdPartyUserSyncConfig, testUserSyncConnection } from '@authentication-manager-ui/api/system/thirdPartyUserSync'
import type { InspectResult, InspectTarget, inspectUserSyncEndpoint } from '@authentication-manager-ui/api/system/thirdPartyUserSync'
import { canKeepUserSyncSecret, userSyncPayload, userSyncSamples, isUserSyncTokenName, isUserSyncUrl, listVariables, userVariables, missingUserSyncDimension, validVariableNames } from '../model'
import { inspectFields } from './inspectFields'

const props = defineProps<{
  sso: UserSyncSsoCredentials
  userSync: ThirdPartyUserSyncConfig
  saved?: ThirdPartyUserSyncConfig
  appId: string
  showGoSync?: boolean
  form?: FormInstance
  testConnection?: typeof testUserSyncConnection
  inspectEndpoint: typeof inspectUserSyncEndpoint
}>()
const emit = defineEmits<{ (event: 'go-sync'): void }>()
const { t } = useI18n()
const endpoints = [
  {
    target: 'groups', title: 'groups', toggle: 'fetchGroups', url: 'groupsUrl', exports: 'groupVariables',
    fields: [['groupsListPath', 'Resources', 'paths'], ['groupIdField', 'id', 'fields'], ['groupNameField', 'displayName', 'fields']],
  },
  {
    target: 'roles', title: 'roles', toggle: 'fetchRoles', url: 'rolesUrl', exports: 'roleVariables',
    fields: [['rolesListPath', 'Resources', 'paths'], ['roleIdField', 'id', 'fields'], ['roleNameField', 'displayName', 'fields']],
  },
  {
    target: 'users', title: 'members', toggle: undefined, url: 'usersUrl', exports: undefined,
    fields: [
      ['usersListPath', 'Resources', 'paths'], ['usersTotalPath', 'totalResults', 'totals'],
      ['usernameField', 'userName', 'fields'], ['displayNameField', 'displayName', 'fields'],
      ['emailField', 'emails', 'fields'], ['telephoneField', 'phoneNumbers', 'fields'],
      ['activeField', 'active', 'fields'], ['activeValue', 'true', 'activeValues'],
    ],
  },
] as const
const panels = reactive<Record<InspectTarget, string[]>>({ groups: [], roles: [], users: [] })
for (const { target, fields } of endpoints) {
  if (fields.some(([key]) => props.userSync.mapping[key]?.trim())) panels[target] = ['mapping']
}

function entries(variables?: Record<string, string>) {
  return Object.entries(variables ?? {}).map(([name, value]) => ({ name, value }))
}
const rows = reactive({
  variables: entries(props.userSync.variables),
  groupVariables: entries(props.userSync.mapping.groupVariables),
  roleVariables: entries(props.userSync.mapping.roleVariables),
})
type Source = keyof typeof rows
for (const source of Object.keys(rows) as Source[]) {
  watch(rows[source], values => {
    const map = Object.fromEntries(values.map(row => [row.name, row.value]))
    if (source === 'variables') props.userSync.variables = map
    else props.userSync.mapping[source] = map
  }, { flush: 'sync' })
}
function variableRules(source: Source) {
  return [{ async validator() {
    const names = (source === 'variables' ? rows.variables : Object.values(rows).flat()).map(row => row.name)
    if (rows[source].some(row => !validVariableNames([row.name]) || names.filter(name => name === row.name).length > 1 || !row.value.trim())) {
      throw new Error(t('ScimConfig.invalidVariable'))
    }
  } }]
}

const results = reactive<Partial<Record<InspectTarget, InspectResult>>>({})
const loading = reactive<Partial<Record<InspectTarget, boolean>>>({})
const errors = reactive<Partial<Record<InspectTarget, string>>>({})
const choices = computed(() => {
  const mapping = props.userSync.mapping
  return {
    groups: inspectFields(results.groups, mapping.groupsListPath),
    roles: inspectFields(results.roles, mapping.rolesListPath),
    users: inspectFields(results.users, mapping.usersListPath, mapping.activeField),
  }
})
const samples = computed(() => {
  const values: [string, string][] = []
  for (const { target, toggle, exports } of endpoints) {
    if (!toggle || !props.userSync[toggle]) continue
    for (const row of rows[exports]) values.push([row.name, choices.value[target].example(row.value)])
  }
  return Object.fromEntries(values.filter(([name, value]) => name && value))
})
const examples = computed(() => new Map(Object.entries({ ...props.userSync.variables, ...samples.value })))
function variableSources(target: InspectTarget) {
  const users = target === 'users'
  const names = (variables?: Record<string, string>) => Object.keys(variables ?? {}).filter(name => validVariableNames([name]))
  return [
    { label: 'fromGroups', names: users && props.userSync.fetchGroups ? names(props.userSync.mapping.groupVariables) : [] },
    { label: 'fromRoles', names: users && props.userSync.fetchRoles ? names(props.userSync.mapping.roleVariables) : [] },
    { label: 'staticVariables', names: names(props.userSync.variables) },
    { label: users ? 'paging' : 'listPaging', names: users ? userVariables : listVariables },
  ].filter(source => source.names.length)
}

function insertUrlVariable(url: typeof endpoints[number]['url'], variable: string) {
  props.userSync[url] = `${props.userSync[url] || ''}{${variable}}`
}
const reuse = computed(() => props.userSync.authType === 'reuse_sso_credentials')
const reuseDisabled = computed(() => props.sso.method === 'oidc' && props.sso.authenticationMethod === 'none')
const oauth = computed(() => props.userSync.authType === 'oauth2_client_credentials')
const queryToken = computed(() => props.userSync.authType === 'query_token')
const namedToken = computed(() => queryToken.value || props.userSync.authType === 'header_token')
const keepSecret = computed(() => canKeepUserSyncSecret(props.userSync, props.saved))
const authTypes = computed(() => [
  { value: 'reuse_sso_credentials', label: t('ScimConfig.reuseSso'), disabled: reuseDisabled.value },
  { value: 'oauth2_client_credentials', label: t('ScimConfig.clientCredentials') },
  { value: 'bearer_token', label: t('ScimConfig.bearerToken') },
  { value: 'query_token', label: t('ScimConfig.queryToken') },
  { value: 'header_token', label: t('ScimConfig.headerToken') },
])
const idFields = ['id', 'externalId', 'userName'].map(value => ({ value, label: value }))
const queryModes = computed(() => [
  { value: 'list_and_search', label: t('ScimConfig.listAndSearch') },
  { value: 'exact_lookup', label: t('ScimConfig.exactLookup') },
])
const requiredRules = computed(() => [{ required: true, whitespace: true, message: t('ThirdPartyLogin.required') }])
const tokenNameRules = computed(() => [...requiredRules.value, {
  async validator(_rule: unknown, value: string) {
    if (value?.trim() && !isUserSyncTokenName(value, !queryToken.value)) throw new Error(t('ScimConfig.invalidTokenName'))
  },
}])
const urlRules = (kind: 'users' | 'list' | 'token') => computed(() => [...requiredRules.value, {
  async validator(_rule: unknown, value: string) {
    if (!value?.trim()) return
    if (!isUserSyncUrl(value, kind, props.userSync)) throw new Error(t('ScimConfig.invalidUrl'))
    if (kind !== 'users') return
    const missing = missingUserSyncDimension(props.userSync)
    if (missing) throw new Error(t(missing === 'groupId' ? 'ScimConfig.groupRequired' : 'ScimConfig.roleRequired'))
  },
}])
const usersRules = urlRules('users')
const listRules = urlRules('list')
const tokenUrlRules = urlRules('token')
const keepSecretRules = [{
  async validator(_rule: unknown, value: string) {
    if (value && !value.trim()) throw new Error(t('ThirdPartyLogin.secretBlankInvalid'))
  },
}]

watch(() => props.userSync.authType, () => {
  delete props.userSync.clientSecret
  props.userSync.tokenParamName = ''
}, { flush: 'sync' })
watch(keepSecret, keep => {
  props.userSync.hasSecret = keep
}, { flush: 'sync' })
watch(reuseDisabled, disabled => {
  if (disabled && reuse.value) props.userSync.authType = 'oauth2_client_credentials'
}, { immediate: true })

const testing = ref(false)
const preview = ref<Pick<ThirdPartyUserSyncTestResult,
  'supportsGroups' | 'groups' | 'supportsRoles' | 'roles'> & {
  usersConnected: boolean
  samples: ReturnType<typeof userSyncSamples>
}>()
const previewType = computed(() => {
  const result = preview.value
  if (!result?.usersConnected) return 'error'
  if (props.userSync.fetchGroups && !result.supportsGroups) return 'warning'
  if (props.userSync.fetchRoles && !result.supportsRoles) return 'warning'
  return 'success'
})
const hasPreviewDescription = computed(() => {
  const result = preview.value
  if (!result) return false
  const hasGroup = props.userSync.fetchGroups && (!result.supportsGroups || !!result.groups?.length)
  const hasRole = props.userSync.fetchRoles && (!result.supportsRoles || !!result.roles?.length)
  return hasGroup || hasRole
})
const sampleColumns = computed(() => [
  { dataIndex: 'externalUserId', title: t('ScimConfig.bindingKey'), width: '20%' },
  { dataIndex: 'displayName', title: t('ScimConfig.displayName') },
  { dataIndex: 'username', title: t('ScimConfig.username') },
  { dataIndex: 'departmentNames', title: t('ScimConfig.groups') },
  { dataIndex: 'email', title: t('ScimConfig.email'), width: '18%' },
  { dataIndex: 'active', title: t('ThirdPartyLogin.status'), width: '12%' },
])
const sampleRows = computed(() => preview.value?.samples.map((sample, key) => ({ ...sample, key })))
let revision = 0
function resetPreview() {
  revision++
  preview.value = undefined
  testing.value = false
}
watch(() => [props.userSync, props.appId, props.testConnection, reuse.value && props.sso], resetPreview, { deep: true })
onBeforeUnmount(resetPreview)

function authFields(keep = false) {
  const fields = ['variables']
  if (!reuse.value && !keep) fields.push('clientSecret')
  if (namedToken.value) fields.push('tokenParamName')
  if (oauth.value) fields.push('tokenUrl', 'clientId')
  return fields.map(field => ['userSync', field])
}

const inspections = { groups: 0, roles: 0, users: 0 }
function clearInspection(target: InspectTarget) {
  inspections[target]++
  delete results[target]
  delete errors[target]
  loading[target] = false
}
for (const { target, url, toggle } of endpoints) {
  watch(() => [props.appId, props.userSync.enabled, props.userSync[url], toggle && props.userSync[toggle],
    props.userSync.authType, props.userSync.clientId, props.userSync.clientSecret, props.userSync.tokenUrl,
    props.userSync.tokenParamName, props.userSync.scope, props.userSync.variables, reuse.value && props.sso], () => {
    clearInspection(target)
    if (toggle) clearInspection('users')
  }, { deep: true })
  onBeforeUnmount(() => clearInspection(target))
}
watch(() => JSON.stringify(samples.value), () => clearInspection('users'))

async function inspect(target: InspectTarget) {
  if (!props.form || loading[target]) return
  clearInspection(target)
  const request = inspections[target]
  loading[target] = true
  const config = userSyncPayload(props.userSync, props.saved)
  const sampleVariables = target === 'users' ? samples.value : undefined
  const keep = !props.userSync.clientSecret && canKeepUserSyncSecret(config, props.saved, target, sampleVariables)
  config.hasSecret = !!config.clientSecret || keep
  const fields = authFields(keep)
  fields.push(['userSync', `${target}Url`])
  if (target === 'users') fields.push(['userSync', 'mapping', 'groupVariables'], ['userSync', 'mapping', 'roleVariables'])
  try {
    await props.form.validateFields(fields)
  } catch {
    if (request === inspections[target]) loading[target] = false
    return
  }
  if (request !== inspections[target]) return
  try {
    const result = await props.inspectEndpoint(props.appId, target, config, reuse.value ? props.sso : undefined, sampleVariables)
    if (request !== inspections[target]) return
    if (!result.connected) errors[target] = result.error || t('ScimConfig.inspectFailed')
    else {
      results[target] = result
      panels[target] = ['mapping']
    }
  } catch {
    if (request === inspections[target]) errors[target] = t('ScimConfig.inspectFailed')
  } finally {
    if (request === inspections[target]) loading[target] = false
  }
}

async function test() {
  if (!props.form || !props.testConnection || testing.value) return
  resetPreview()
  const request = revision
  testing.value = true
  const fields = [...authFields(), ['userSync', 'usersUrl']]
  if (props.userSync.fetchGroups) fields.push(['userSync', 'groupsUrl'], ['userSync', 'mapping', 'groupVariables'])
  if (props.userSync.fetchRoles) fields.push(['userSync', 'rolesUrl'], ['userSync', 'mapping', 'roleVariables'])
  try {
    await props.form.validateFields(fields)
  } catch {
    if (request === revision) testing.value = false
    return
  }
  if (request !== revision) return
  try {
    const config = userSyncPayload(props.userSync, props.saved)
    const result = await props.testConnection(props.appId, config, reuse.value ? props.sso : undefined)
    if (request !== revision) return
    preview.value = {
      usersConnected: result.usersConnected ?? result.connected,
      supportsGroups: result.supportsGroups, groups: result.groups,
      supportsRoles: result.supportsRoles, roles: result.roles,
      samples: userSyncSamples(result.samples, config.externalIdField),
    }
  } catch {
    if (request === revision) preview.value = { usersConnected: false, supportsGroups: false, samples: [] }
  } finally {
    if (request === revision) testing.value = false
  }
}
</script>

<style scoped lang="less">
.user-sync-fields {
  container-type: inline-size;
}

.full-width {
  grid-column: 1 / -1;
}

.user-sync-fields,
.user-sync-options,
.sync-row,
.variable-row {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  column-gap: var(--space-4);
}

.user-sync-fields > *, .user-sync-options > *, .sync-row > *, .variable-row > * {
  min-width: 0;
}

.sync-row {
  grid-template-columns: minmax(0, 1fr) minmax(0, 2fr);
}

.endpoint-row {
  display: flex;
  gap: var(--space-2);
}

.variable-row {
  grid-template-columns: minmax(0, 1fr) minmax(0, 2fr) auto;
  align-items: center;
  gap: var(--space-2);
  margin-bottom: var(--space-2);
}

.endpoint-workspace {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--space-4);
  align-items: start;
}

.endpoint-workspace--split {
  grid-template-columns: minmax(0, 1.35fr) minmax(18rem, 1fr);
}

.endpoint-config {
  min-width: 0;
}

.endpoint-sample {
  position: sticky;
  top: 0;
  min-width: 0;
  border: 1px solid var(--border-color-split);
  border-radius: var(--r-2);
  background: var(--bg-subtle, var(--bg-hover));
  overflow: hidden;
}

.endpoint-sample__header {
  padding: var(--space-2) var(--space-3);
  border-bottom: 1px solid var(--border-color-split);
  color: var(--text-color);
  font-size: var(--fs-12);
  font-weight: 600;
}

.sample-json {
  margin: 0;
  padding: var(--space-3);
  max-height: 26rem;
  overflow: auto;
  font-size: var(--fs-12);
  line-height: 1.5;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.field-option-tag {
  margin-inline-end: 0;
}

@container (max-width: 48rem) {
  .endpoint-workspace--split {
    grid-template-columns: minmax(0, 1fr);
  }

  .endpoint-sample {
    position: static;
  }
}

@container (max-width: 32rem) {
  .sync-row {
    grid-template-columns: 1fr;
  }

  .variable-row {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .endpoint-row {
    flex-wrap: wrap;
  }
}

.user-sync-banner {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--space-3);
  flex-wrap: wrap;
}

.login-entry-switch {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--space-2);
}

.form-help {
  color: var(--text-color-secondary);
  font-size: var(--fs-12);
  margin-top: var(--space-1);
}

.user-sync-fields--auth {
  margin-top: var(--space-4);
}

.variable-bar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--space-2);
  margin-top: var(--space-1);
}

.variable-tags {
  display: inline-flex;
  flex-wrap: wrap;
  gap: var(--space-1);
}

.variable-tag {
  margin-inline-end: 0;
  white-space: normal;
  overflow-wrap: anywhere;
  cursor: pointer;
}

.mapping {
  margin-bottom: var(--space-2);
  overflow-wrap: anywhere;

  :deep(.ant-collapse-header) {
    padding-inline: 0 !important;
  }

  :deep(.ant-collapse-content-box) {
    padding-inline: 0 !important;
  }
}

.mapping-hint {
  margin-bottom: var(--space-3);
}

.sample-limit-hint {
  margin-top: var(--space-3);
  color: var(--text-color-secondary);
  font-size: var(--fs-12);
}

.user-sync-preview,
.user-sync-samples {
  margin-top: var(--space-2);
  min-width: 0;
}

.user-sync-preview,
.user-sync-preview .ant-tag {
  white-space: normal;
  overflow-wrap: anywhere;
}

.user-sync-samples strong {
  color: var(--primary-color);
  overflow-wrap: anywhere;
}
</style>
