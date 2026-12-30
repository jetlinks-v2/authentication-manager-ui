<template>
  <section v-show="activeSection === 'connection'" class="sync-stack" data-section="connection">
    <div class="panel-block">
      <div class="setting-row">
        <div class="setting-row__copy">
          <div class="setting-row__title">{{ $t('ScimConfig.enabled') }}</div>
          <div class="setting-row__desc">{{ $t('ScimConfig.description') }}</div>
        </div>
        <div class="setting-row__actions">
          <a-button v-if="showGoSync" size="small" @click="emit('go-sync')">
            {{ $t('ThirdPartyLogin.goSyncUsers') }}
          </a-button>
          <a-switch v-model:checked="userSync.enabled" :aria-label="$t('ScimConfig.enabled')" />
        </div>
      </div>

      <div v-if="userSync.enabled" class="preset-strip">
        <div class="preset-strip__header">
          <span class="preset-strip__title">{{ $t('ScimConfig.presetTitle') }}</span>
          <span class="preset-strip__hint">{{ $t('ScimConfig.presetHint') }}</span>
        </div>
        <div class="preset-strip__options" role="group" :aria-label="$t('ScimConfig.presetTitle')">
          <a-button
            v-for="preset in directoryPresets"
            :key="preset.id"
            size="small"
            :type="selectedPreset === preset.id ? 'primary' : 'default'"
            :class="['preset-strip__option', { 'preset-strip__option--active': selectedPreset === preset.id }]"
            @click="applyDirectoryPreset(preset.id)"
          >
            {{ $t(preset.labelKey) }}
          </a-button>
        </div>
      </div>
    </div>

    <div v-if="userSync.enabled" class="panel-block">
      <div class="panel-block__head">
        <span class="panel-block__title">{{ $t('ScimConfig.connection') }}</span>
      </div>
      <div class="user-sync-fields">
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
        <a-collapse v-model:active-key="staticPanel" ghost class="mapping full-width">
          <a-collapse-panel key="variables" force-render :header="staticVariablesHeader">
            <a-form-item class="no-bottom" :name="['userSync', 'variables']" :rules="variableRules('variables')" :extra="$t('ScimConfig.staticHint')">
              <div v-for="(row, index) in rows.variables" :key="index" class="variable-row">
                <a-input v-model:value="row.name" :placeholder="$t('ScimConfig.variableName')" />
                <a-input v-model:value="row.value" :placeholder="$t('ScimConfig.fixedValue')" />
                <a-button type="link" danger @click="rows.variables.splice(index, 1)">{{ $t('ScimConfig.removeVariable') }}</a-button>
              </div>
              <a-button type="dashed" size="small" @click="rows.variables.push({ name: '', value: '' })">{{ $t('ScimConfig.addVariable') }}</a-button>
            </a-form-item>
          </a-collapse-panel>
        </a-collapse>
      </div>
    </div>
  </section>

  <template v-if="userSync.enabled">
    <section
      v-for="section in endpoints"
      :key="section.target"
      v-show="activeSection === (section.target === 'users' ? 'members' : 'groups')"
      class="panel-block"
      :class="{ 'panel-block--spaced': section.target === 'roles' }"
      :data-section="section.title"
    >
      <div v-if="section.toggle && !userSync[section.toggle]" class="sync-row setting-row">
        <a-form-item class="setting-row__form-item" :label="$t(`ScimConfig.${section.toggle}`)"
          :name="['userSync', section.toggle]" :extra="$t(`ScimConfig.${section.target}Hint`)">
          <div class="setting-row__control">
            <a-switch v-model:checked="userSync[section.toggle]" :aria-label="$t(`ScimConfig.${section.toggle}`)" />
            <span class="setting-row__state">{{ $t('ScimConfig.optionalDisabled') }}</span>
          </div>
        </a-form-item>
      </div>
      <div v-else class="user-sync-fields">
        <div class="panel-block__head full-width">
          <span class="panel-block__title">{{ $t(`ScimConfig.${section.title}`) }}</span>
          <a-button size="small" class="mapping-strip__toggle" @click="toggleMapping(section.target)">
            {{ $t(panels[section.target].length ? 'ScimConfig.collapseMapping' : 'ScimConfig.expandMapping') }}
          </a-button>
        </div>
        <div :class="section.toggle ? 'sync-row full-width' : 'full-width'">
          <a-form-item v-if="section.toggle" :label="$t(`ScimConfig.${section.toggle}`)"
            :name="['userSync', section.toggle]" :extra="$t(`ScimConfig.${section.target}Hint`)">
            <a-switch v-model:checked="userSync[section.toggle]" :aria-label="$t(`ScimConfig.${section.toggle}`)" />
          </a-form-item>
          <a-form-item :label="$t(`ScimConfig.${section.url}`)" :name="['userSync', section.url]"
            :rules="section.toggle ? listRules : usersRules">
            <div class="endpoint-row">
              <a-input
                v-model:value="userSync[section.url]"
                :placeholder="$t(`ScimConfig.${section.url}Example`)"
                @blur="rememberCursor(section.url, $event)"
                @keyup="rememberCursor(section.url, $event)"
                @mouseup="rememberCursor(section.url, $event)"
              />
              <a-popover
                v-model:open="pickerOpen[section.target]"
                trigger="click"
                placement="bottomRight"
                :overlay-class-name="`variable-picker-popover variable-picker-popover--${section.target}`"
              >
                <template #content>
                  <div class="variable-picker">
                    <div v-for="source in variableSources(section.target)" :key="source.label" class="variable-picker__group">
                      <div class="variable-picker__title">{{ $t(`ScimConfig.${source.label}`) }}</div>
                      <div class="variable-picker__items">
                        <button
                          v-for="name in source.names"
                          :key="name"
                          type="button"
                          class="variable-picker__item variable-tag"
                          :title="variableDetail(name) || undefined"
                          @click="insertUrlVariable(section.url, name, section.target)"
                        >
                          <code class="variable-picker__token">{{ '{' + name + '}' }}</code>
                          <span v-if="variableDetail(name)" class="variable-picker__meta">{{ variableDetail(name) }}</span>
                        </button>
                      </div>
                    </div>
                    <div class="variable-picker__footer">
                      <a-button size="small" @click="quickAddStaticVariable(section.target)">
                        <template #icon><AIcon type="PlusOutlined" /></template>
                        {{ $t('ScimConfig.addStaticVariable') }}
                      </a-button>
                    </div>
                  </div>
                </template>
                <a-button class="variable-picker-trigger">
                  {{ $t('ScimConfig.insertVariable') }}
                  <AIcon type="DownOutlined" />
                </a-button>
              </a-popover>
              <j-permission-button has-permission="system/ThirdPartyLogin:save" :loading="loading[section.target]"
                @click="inspect(section.target)">{{ $t('ScimConfig.inspect') }}</j-permission-button>
            </div>
            <div v-if="urlPreview(section.target, section.url)" class="url-preview">
              <span class="url-preview__label">{{ $t('ScimConfig.urlPreview') }}</span>
              <code class="url-preview__value">{{ urlPreview(section.target, section.url)?.resolved }}</code>
              <span v-if="urlPreview(section.target, section.url)?.missingText" class="url-preview__warning">
                {{ $t('ScimConfig.undefinedVariables', { variables: urlPreview(section.target, section.url)?.missingText }) }}
              </span>
            </div>
          </a-form-item>
        </div>
        <template v-if="!section.toggle || userSync[section.toggle]">
          <a-alert v-if="errors[section.target]" class="full-width" type="error" show-icon :message="errors[section.target]" />
          <div v-if="autoFillCount(section.target) > 0" class="smart-match-bar full-width">
            <span class="smart-match-bar__text">
              {{ $t('ScimConfig.autoFillMappings', { count: autoFillCount(section.target) }) }}
            </span>
            <a-button type="primary" size="small" @click="applyAutoFill(section.target)">
              {{ $t('ScimConfig.autoFillAction') }}
            </a-button>
          </div>
          <div class="endpoint-workspace full-width" :class="{ 'endpoint-workspace--split': Boolean(results[section.target]) }">
            <div class="endpoint-config">
              <div class="rule-summary">
                <div class="rule-summary__tags">
                  <template v-if="section.target === 'users'">
                    <span class="rule-summary__item">{{ $t('ScimConfig.externalIdField') }}{{ $t('ScimConfig.colonSeparator') }}<strong>{{ userSync.externalIdField || 'id' }}</strong></span>
                    <span class="rule-summary__dot">·</span>
                    <span class="rule-summary__item">{{ currentQueryModeLabel }}</span>
                  </template>
                  <template v-if="configuredMappingChips(section.target).length">
                    <span v-if="section.target === 'users'" class="rule-summary__dot">·</span>
                    <span v-for="chip in configuredMappingChips(section.target)" :key="chip.key" class="rule-summary__item">
                      {{ chip.label }}{{ $t('ScimConfig.colonSeparator') }}<strong>{{ chip.value }}</strong>
                    </span>
                  </template>
                  <span v-else-if="section.target !== 'users'" class="rule-summary__muted">{{ $t('ScimConfig.mappingSummaryDefault') }}</span>
                </div>
              </div>
              <div v-show="panels[section.target].length" class="mapping-strip">
                <div v-if="section.target === 'users'" class="user-sync-options">
                  <a-form-item :label="$t('ScimConfig.externalIdField')" :name="['userSync', 'externalIdField']">
                    <a-auto-complete v-model:value="userSync.externalIdField" :options="choices.users.fields.length ? choices.users.fields : idFields" placeholder="id">
                      <template #option="{ value, label }">
                        <span class="field-option-row">
                          <a-tag class="field-option-tag">{{ label || value || '$' }}</a-tag>
                          <span v-if="choices.users.example(value)" class="field-option-sample">{{ choices.users.example(value) }}</span>
                        </span>
                      </template>
                    </a-auto-complete>
                  </a-form-item>
                  <a-form-item :label="$t('ScimConfig.queryMode')" :name="['userSync', 'queryMode']">
                    <a-select v-model:value="userSync.queryMode" :options="queryModes" />
                  </a-form-item>
                </div>
                <div class="mapping-strip__body">
                  <div class="form-help mapping-hint">
                    {{ results[section.target] ? $t('ScimConfig.mappingHint') : $t('ScimConfig.inspectTip') }}
                  </div>
                  <div v-if="suggestedListPath(section.target)" class="detected-path-bar">
                    <a-button size="small" type="dashed" @click="applySuggestedListPath(section.target)">
                      {{ $t('ScimConfig.applyDetectedPath', { path: suggestedListPath(section.target) }) }}
                    </a-button>
                  </div>
                  <div class="user-sync-fields">
                    <a-form-item v-for="[key, placeholder, options] in section.fields" :key="key" :class="{ 'full-width': section.toggle && options === 'paths' }"
                      :label="$t(`ScimConfig.${key}`)" :name="['userSync', 'mapping', key]">
                      <a-auto-complete v-model:value="userSync.mapping[key]" :options="choices[section.target][options]" :placeholder="placeholder">
                        <template #option="{ value, label }">
                          <span class="field-option-row">
                            <a-tag class="field-option-tag">{{ label || value || '$' }}</a-tag>
                            <span v-if="options === 'fields' && choices[section.target].example(value)" class="field-option-sample">
                              {{ choices[section.target].example(value) }}
                            </span>
                          </span>
                        </template>
                      </a-auto-complete>
                    </a-form-item>
                  </div>
                </div>
              </div>
              <a-form-item v-if="section.exports" class="exports-block" :label="$t('ScimConfig.exports')"
                :name="['userSync', 'mapping', section.exports]" :rules="variableRules(section.exports)">
                <div v-if="quickExportCandidates(section.target, section.exports).length" class="quick-export-bar">
                  <span class="quick-export-bar__label">{{ $t('ScimConfig.quickExportLabel') }}</span>
                  <button
                    v-for="candidate in quickExportCandidates(section.target, section.exports)"
                    :key="candidate.path"
                    type="button"
                    class="quick-export-chip"
                    @click="quickExportField(section.exports, candidate.path)"
                  >
                    <span>+ {{ candidate.path }}</span>
                    <span v-if="candidate.sample" class="quick-export-chip__sample">{{ candidate.sample }}</span>
                  </button>
                </div>
                <div v-if="!rows[section.exports].length" class="exports-empty">
                  <span class="exports-empty__hint">{{ $t('ScimConfig.exportsEmptyHint') }}</span>
                  <a-button size="small" type="dashed" @click="rows[section.exports].push({ name: '', value: '' })">
                    <template #icon><AIcon type="PlusOutlined" /></template>
                    {{ $t('ScimConfig.addVariable') }}
                  </a-button>
                </div>
                <template v-else>
                  <div v-for="(row, index) in rows[section.exports]" :key="index" class="variable-row">
                    <a-input v-model:value="row.name" :placeholder="$t('ScimConfig.variableName')" />
                    <a-auto-complete v-model:value="row.value" :options="choices[section.target].fields" :placeholder="$t('ScimConfig.fieldPath')">
                      <template #option="{ value, label }">
                        <span class="field-option-row">
                          <a-tag class="field-option-tag">{{ label || value || '$' }}</a-tag>
                          <span v-if="choices[section.target].example(value)" class="field-option-sample">
                            {{ choices[section.target].example(value) }}
                          </span>
                        </span>
                      </template>
                    </a-auto-complete>
                    <a-button type="link" danger @click="rows[section.exports].splice(index, 1)">{{ $t('ScimConfig.removeVariable') }}</a-button>
                  </div>
                  <a-button type="dashed" size="small" @click="rows[section.exports].push({ name: '', value: '' })">{{ $t('ScimConfig.addVariable') }}</a-button>
                </template>
              </a-form-item>
            </div>
            <aside v-if="results[section.target]" class="endpoint-sample">
              <div class="endpoint-sample__header">{{ $t('ScimConfig.rawSample') }}</div>
              <pre class="sample-json">{{ JSON.stringify(results[section.target]?.rawSample, null, 2) }}</pre>
            </aside>
          </div>
        </template>
      </div>
    </section>

    <section v-show="activeSection === 'members'" class="panel-block panel-block--spaced" data-section="preview">
      <div class="preview-header">
        <div class="preview-header__title">{{ $t('ScimConfig.preview') }}</div>
        <j-permission-button has-permission="system/ThirdPartyLogin:save" :loading="testing" :disabled="!testConnection" @click="test">
          {{ $t('ScimConfig.test') }}
        </j-permission-button>
      </div>
      <a-alert
        v-if="preview" class="user-sync-preview" show-icon role="status"
        :type="previewType"
        :message="$t(preview.usersConnected ? 'ScimConfig.connected' : reuse ? 'ScimConfig.reuseFailed' : 'ScimConfig.failed')"
      >
        <template v-if="hasPreviewDescription" #description>
          <div v-if="preview.error" class="preview-error">{{ preview.error }}</div>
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
            {{ record.departmentNames?.length ? record.departmentNames.join($t('ScimConfig.listSeparator')) : $t('comm.table.empty') }}
          </template>
          <j-badge-status
            v-else-if="column.dataIndex === 'active'" :status="record.active ? 'success' : 'error'"
            :text="$t(record.active ? 'PreProvision.active' : 'PreProvision.inactive')"
          />
          <template v-else>{{ text || $t('comm.table.empty') }}</template>
        </template>
      </a-table>
    </section>
  </template>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import type { FormInstance } from 'ant-design-vue'
import type { UserSyncSsoCredentials, ThirdPartyUserSyncTestResult, ThirdPartyUserSyncConfig, testUserSyncConnection } from '@authentication-manager-ui/api/system/thirdPartyUserSync'
import type { InspectResult, InspectTarget, inspectUserSyncEndpoint } from '@authentication-manager-ui/api/system/thirdPartyUserSync'
import type { FieldError } from '../Save/sections'
import { canKeepUserSyncSecret, userSyncPayload, userSyncSamples, isUserSyncTokenName, isUserSyncUrl, listVariables, userVariables, missingUserSyncDimension, validVariableNames } from '../model'
import { inspectFields, suggestMappings, type SuggestedMappingKey } from './inspectFields'

const props = withDefaults(defineProps<{
  sso: UserSyncSsoCredentials
  userSync: ThirdPartyUserSyncConfig
  saved?: ThirdPartyUserSyncConfig
  appId: string
  showGoSync?: boolean
  form?: FormInstance
  activeSection?: 'connection' | 'groups' | 'members'
  testConnection?: typeof testUserSyncConnection
  inspectEndpoint: typeof inspectUserSyncEndpoint
}>(), {
  activeSection: 'connection',
})
const emit = defineEmits<{
  (event: 'go-sync'): void
  (event: 'step-change', section: 'connection' | 'groups' | 'members'): void
  (event: 'validation-error', payload: { errorFields: FieldError[]; outOfDate: boolean }): void
}>()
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
watch(() => props.userSync.fetchGroups, enabled => {
  if (!enabled && rows.groupVariables.length) rows.groupVariables.splice(0)
}, { flush: 'sync' })
watch(() => props.userSync.fetchRoles, enabled => {
  if (!enabled && rows.roleVariables.length) rows.roleVariables.splice(0)
}, { flush: 'sync' })
function variableRules(source: Source) {
  return [{ async validator() {
    const active = [
      ...rows.variables,
      ...(props.userSync.fetchGroups ? rows.groupVariables : []),
      ...(props.userSync.fetchRoles ? rows.roleVariables : []),
    ]
    const names = (source === 'variables' ? rows.variables : active).map(row => row.name)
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
const directoryPresets = [
  { id: 'scim', labelKey: 'ScimConfig.presetScim' },
  { id: 'gitee', labelKey: 'ScimConfig.presetGitee' },
  { id: 'rest', labelKey: 'ScimConfig.presetRest' },
  { id: 'custom', labelKey: 'ScimConfig.presetCustom' },
] as const
type DirectoryPresetId = typeof directoryPresets[number]['id']
const selectedPreset = ref<DirectoryPresetId>('custom')

function applyDirectoryPreset(id: DirectoryPresetId) {
  selectedPreset.value = id
  if (id === 'scim') {
    props.userSync.authType = reuseDisabled.value ? 'oauth2_client_credentials' : 'reuse_sso_credentials'
    if (!props.userSync.scope) props.userSync.scope = 'scim.read'
    if (!props.userSync.usersUrl) props.userSync.usersUrl = 'https://example.com/scim/v2/Users'
  } else if (id === 'gitee') {
    props.userSync.authType = 'query_token'
    props.userSync.tokenParamName = 'access_token'
    props.userSync.fetchGroups = true
    props.userSync.groupsUrl = 'https://gitee.com/api/v5/user/orgs'
    props.userSync.usersUrl = 'https://gitee.com/api/v5/orgs/{orgId}/members?page={page}&per_page={pageSize}'
    props.userSync.mapping.usernameField = 'login'
    props.userSync.mapping.displayNameField = 'name'
    props.userSync.mapping.groupIdField = 'login'
    props.userSync.mapping.groupNameField = 'name'
    rows.groupVariables.splice(0, rows.groupVariables.length, { name: 'orgId', value: 'login' })
  } else if (id === 'rest') {
    props.userSync.authType = 'bearer_token'
  }
}

function toggleMapping(target: InspectTarget) {
  panels[target] = panels[target].length ? [] : ['mapping']
}

const examples = computed(() => new Map(Object.entries({ ...props.userSync.variables, ...samples.value })))
const staticPanel = ref<string[]>(rows.variables.length ? ['variables'] : [])
const staticVariablesHeader = computed(() => rows.variables.length
  ? `${t('ScimConfig.staticVariables')} (${rows.variables.length})`
  : t('ScimConfig.staticVariables'))
const pickerOpen = reactive<Record<InspectTarget, boolean>>({ groups: false, roles: false, users: false })
const urlCursors = reactive<Partial<Record<typeof endpoints[number]['url'], [number, number]>>>({})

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

function variableDetail(name: string) {
  if (name === 'page') return t('ScimConfig.varDescPage')
  if (name === 'pageSize') return t('ScimConfig.varDescPageSize')
  if (name === 'keyword') return t('ScimConfig.varDescKeyword')
  return examples.value.get(name) || ''
}

function rememberCursor(url: typeof endpoints[number]['url'], event: Event) {
  const input = event.target as HTMLInputElement | null
  if (input && typeof input.selectionStart === 'number' && typeof input.selectionEnd === 'number') {
    urlCursors[url] = [input.selectionStart, input.selectionEnd]
  }
}

function insertUrlVariable(url: typeof endpoints[number]['url'], variable: string, target?: InspectTarget) {
  const current = props.userSync[url] || ''
  const token = `{${variable}}`
  const cursor = urlCursors[url]
  if (cursor && cursor[0] >= 0 && cursor[1] <= current.length) {
    props.userSync[url] = `${current.slice(0, cursor[0])}${token}${current.slice(cursor[1])}`
    const next = cursor[0] + token.length
    urlCursors[url] = [next, next]
  } else {
    props.userSync[url] = `${current}${token}`
  }
  if (target) pickerOpen[target] = false
}

function quickAddStaticVariable(target: InspectTarget) {
  pickerOpen[target] = false
  staticPanel.value = ['variables']
  rows.variables.push({ name: '', value: '' })
  emit('step-change', 'connection')
}

const systemPreviewValues: Record<string, string> = { page: '1', pageSize: '50', keyword: 'zhangsan' }
function urlPreview(target: InspectTarget, url: typeof endpoints[number]['url']) {
  const raw = (props.userSync[url] || '').trim()
  if (!raw.includes('{')) return null
  const allowed = new Set(variableSources(target).flatMap(source => source.names))
  const missing: string[] = []
  const resolved = raw.replace(/\{([^}]+)\}/g, (full, name: string) => {
    if (!allowed.has(name)) {
      if (!missing.includes(name)) missing.push(name)
      return full
    }
    const sample = examples.value.get(name)?.trim()
    if (sample) return sample
    if (Object.prototype.hasOwnProperty.call(systemPreviewValues, name)) return systemPreviewValues[name]
    return full
  })
  return { resolved, missingText: missing.map(name => `{${name}}`).join(t('ScimConfig.listSeparator')) }
}

const listPathKeys: Record<InspectTarget, 'groupsListPath' | 'rolesListPath' | 'usersListPath'> = {
  groups: 'groupsListPath',
  roles: 'rolesListPath',
  users: 'usersListPath',
}
function suggestedListPath(target: InspectTarget) {
  const key = listPathKeys[target]
  if (props.userSync.mapping[key]?.trim()) return ''
  return results[target]?.detectedListPaths?.[0] || ''
}
function applySuggestedListPath(target: InspectTarget) {
  const path = suggestedListPath(target)
  if (path) props.userSync.mapping[listPathKeys[target]] = path
}

function pendingAutoFill(target: InspectTarget): [SuggestedMappingKey, string][] {
  const suggestions = suggestMappings(target, results[target], props.userSync.mapping[listPathKeys[target]] || '')
  const pending: [SuggestedMappingKey, string][] = []
  for (const key of Object.keys(suggestions) as SuggestedMappingKey[]) {
    const value = suggestions[key]
    const current = key === 'externalIdField' ? props.userSync.externalIdField : props.userSync.mapping[key]
    if (!current?.trim() && value) pending.push([key, value])
  }
  return pending
}
function autoFillCount(target: InspectTarget) {
  return pendingAutoFill(target).length
}
function applyAutoFill(target: InspectTarget) {
  for (const [key, value] of pendingAutoFill(target)) {
    if (key === 'externalIdField') props.userSync.externalIdField = value
    else props.userSync.mapping[key] = value
  }
}

function configuredMappingChips(target: InspectTarget) {
  const section = endpoints.find(item => item.target === target)
  if (!section) return []
  return section.fields
    .map(([key]) => ({ key, label: t(`ScimConfig.${key}`), value: props.userSync.mapping[key]?.trim() || '' }))
    .filter(item => Boolean(item.value))
}

function quickExportCandidates(target: InspectTarget, exportsKey: 'groupVariables' | 'roleVariables') {
  const used = new Set(rows[exportsKey].map(row => row.value.trim()))
  return choices.value[target].fields
    .filter(option => option.value && !used.has(option.value))
    .slice(0, 6)
    .map(option => ({ path: option.value, sample: choices.value[target].example(option.value) }))
}

function quickExportField(exportsKey: 'groupVariables' | 'roleVariables', path: string) {
  const existing = new Set([
    ...rows.variables.map(row => row.name),
    ...rows.groupVariables.map(row => row.name),
    ...rows.roleVariables.map(row => row.name),
    ...userVariables,
  ])
  const baseRaw = path.split('.').pop()?.replace(/[^A-Za-z0-9_]/g, '') || 'field'
  const base = /^[A-Za-z]/.test(baseRaw) ? baseRaw : `v_${baseRaw}`
  let name = base
  let index = 2
  while (existing.has(name)) name = `${base}${index++}`
  rows[exportsKey].push({ name, value: path })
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
const currentQueryModeLabel = computed(() =>
  queryModes.value.find(item => item.value === props.userSync.queryMode)?.label || t('ScimConfig.listAndSearch'))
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
  'supportsGroups' | 'groups' | 'supportsRoles' | 'roles' | 'error'> & {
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
  return !!result.error || hasGroup || hasRole
})
const sampleColumns = computed(() => [
  { dataIndex: 'externalUserId', title: t('ScimConfig.bindingKey'), width: '24%', ellipsis: true },
  { dataIndex: 'displayName', title: t('ScimConfig.displayName'), width: 110, ellipsis: true },
  { dataIndex: 'username', title: t('ScimConfig.username'), ellipsis: true },
  { dataIndex: 'departmentNames', title: t('ScimConfig.groups'), width: 130, ellipsis: true },
  { dataIndex: 'email', title: t('ScimConfig.email'), width: '20%', ellipsis: true },
  { dataIndex: 'active', title: t('ThirdPartyLogin.status'), width: 80 },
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

function reportValidationError(error: unknown) {
  const payload = error as { errorFields?: { name?: (string | number)[]; errors?: string[] }[]; outOfDate?: boolean } | undefined
  const errorFields = (payload?.errorFields ?? [])
    .filter((field): field is FieldError => Array.isArray(field.name) && Array.isArray(field.errors))
  if (errorFields.length) emit('validation-error', { errorFields, outOfDate: Boolean(payload?.outOfDate) })
}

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
  } catch (error: unknown) {
    if (request === inspections[target]) {
      loading[target] = false
      reportValidationError(error)
    }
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
  } catch (error: unknown) {
    if (request === revision) {
      testing.value = false
      reportValidationError(error)
    }
    return
  }
  if (request !== revision) return
  try {
    const config = userSyncPayload(props.userSync, props.saved)
    const result = await props.testConnection(props.appId, config, reuse.value ? props.sso : undefined)
    if (request !== revision) return
    preview.value = {
      error: result.error,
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
.preview-error {
  overflow-wrap: anywhere;
  white-space: pre-wrap;
}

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

.sync-stack {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.panel-block {
  padding: 0;
}

.panel-block--spaced {
  margin-top: 20px;
  padding-top: 20px;
  border-top: 1px solid var(--border-color-split, #eef0f4);
}

.panel-block__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  margin-bottom: 14px;
}

.panel-block__title {
  color: var(--text-color);
  font-size: var(--fs-14);
  font-weight: 600;
}

.no-bottom {
  margin-bottom: 0;
}

.preview-header__desc {
  margin-top: 2px;
  color: var(--text-color-secondary);
  font-size: var(--fs-12);
}

.setting-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
}

.setting-row--hero {
  padding-bottom: var(--space-3);
  border-bottom: 1px solid var(--border-color-split);
}

.setting-row__copy {
  min-width: 0;
}

.setting-row__title {
  color: var(--text-color);
  font-size: var(--fs-14);
  font-weight: 600;
}

.setting-row__desc {
  margin-top: 2px;
  color: var(--text-color-secondary);
  font-size: var(--fs-12);
  line-height: 1.5;
}

.setting-row__actions {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
  flex-shrink: 0;
}

.setting-row__form-item {
  width: 100%;
  margin-bottom: 0;
}

.setting-row__control {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
}

.setting-row__state {
  color: var(--text-color-secondary);
  font-size: var(--fs-12);
}

.preset-strip {
  margin-top: var(--space-4);
  padding: 12px 14px;
  border: 1px solid var(--border-color-split, #eef0f4);
  border-radius: 8px;
  background: var(--bg, #fff);
}

.preset-strip__header {
  display: flex;
  flex-direction: column;
  gap: 2px;
  margin-bottom: var(--space-2);
}

.preset-strip__title {
  color: var(--text-color);
  font-size: var(--fs-13);
  font-weight: 600;
}

.preset-strip__hint {
  color: var(--text-color-secondary);
  font-size: var(--fs-12);
}

.preset-strip__options {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
}

.preset-strip__option--active {
  background: var(--shell-btn-primary-bg, var(--ink-1, #181a1f)) !important;
  border-color: var(--shell-btn-primary-bg, var(--ink-1, #181a1f)) !important;
  color: var(--shell-btn-primary-fg, #fff) !important;
}

.mapping-strip {
  margin-top: var(--space-2);
  padding-top: var(--space-2);
  border-top: 1px solid var(--border-color-split);
}

.mapping-strip__bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
}

.mapping-strip__toggle {
  flex-shrink: 0;
}

.mapping-strip__body {
  margin-top: var(--space-3);
}

.exports-block {
  margin-top: var(--space-3);
  margin-bottom: 0;
  padding-top: var(--space-3);
  border-top: 1px solid var(--border-color-split);
}

.preview-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  margin-bottom: var(--space-2);
}

.preview-header__title {
  color: var(--text-color);
  font-size: var(--fs-14);
  font-weight: 600;
}

.smart-match-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  padding: var(--space-2) var(--space-3);
  margin-bottom: var(--space-3);
  border-radius: var(--r-2);
  border: 1px solid var(--shell-border, var(--border-color-split));
  background: var(--shell-control-bg, var(--bg-hover));
}

.smart-match-bar__text {
  color: var(--text-color);
  font-size: var(--fs-13);
  font-weight: 500;
}

.mapping-summary {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-1);
  margin-bottom: var(--space-1);
}

.mapping-summary__chip {
  margin-inline-end: 0;
  font-size: var(--fs-12);
}

.mapping-summary__default {
  color: var(--text-color-secondary);
  font-size: var(--fs-12);
}

.field-option-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
}

.field-option-sample {
  color: var(--text-color-secondary);
  font-size: var(--fs-12);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.quick-export-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-1);
  margin-bottom: var(--space-2);
}

.quick-export-bar__label {
  color: var(--text-color-secondary);
  font-size: var(--fs-12);
}

.quick-export-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 2px 8px;
  border: 1px solid var(--border-color-split, #e5e7eb);
  border-radius: 999px;
  background: var(--bg, #fff);
  color: var(--text-color);
  font-size: var(--fs-12);
  cursor: pointer;
  transition: border-color 150ms ease, background-color 150ms ease;

  &:hover {
    border-color: var(--ink-1, var(--text-color));
    background: var(--shell-control-bg, var(--bg-hover));
  }
}

.quick-export-chip__sample {
  color: var(--text-color-secondary);
  max-width: 10rem;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.optional-collapsed {
  display: block;
  padding: var(--space-2) var(--space-3);
  border-radius: var(--r-2);
  background: var(--bg-subtle, var(--bg-hover));
}

.optional-collapsed__item {
  margin-bottom: 0;
}

.optional-collapsed__control {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
}

.optional-collapsed__tag {
  margin-inline-end: 0;
}

.variable-picker-trigger {
  flex-shrink: 0;
}

.variable-picker {
  width: 280px;
  max-width: 80vw;
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.variable-picker__group {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
}

.variable-picker__title {
  color: var(--text-color-secondary);
  font-size: var(--fs-12);
  font-weight: 500;
}

.variable-picker__items {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.variable-picker__item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
  width: 100%;
  padding: 6px 8px;
  border: 0;
  border-radius: var(--r-1, 6px);
  background: transparent;
  text-align: left;
  cursor: pointer;

  &:hover {
    background: var(--bg-hover);
  }
}

.variable-picker__token {
  color: var(--ink-1, var(--text-color));
  font-size: var(--fs-12);
  font-weight: 600;
}

.variable-picker__meta {
  color: var(--text-color-secondary);
  font-size: var(--fs-12);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.variable-picker__footer {
  padding-top: var(--space-2);
  border-top: 1px solid var(--border-color-split);
}

.rule-summary {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
  font-size: var(--fs-12);
  color: var(--text-color-secondary);
}

.rule-summary__tags {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

.rule-summary__item strong {
  font-weight: 500;
  color: var(--text-color);
}

.rule-summary__dot {
  color: var(--text-color-disabled, #bfbfbf);
}

.rule-summary__muted {
  color: var(--text-color-secondary);
}

.url-preview {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 6px;
  margin-top: 6px;
  padding: 0;
  font-size: var(--fs-12);
}

.url-preview__label {
  color: var(--text-color-secondary);
  flex-shrink: 0;
}

.url-preview__value {
  color: var(--text-color);
  overflow-wrap: anywhere;
}

.url-preview__warning {
  color: var(--danger, #cf1322);
}

.detected-path-bar {
  margin-bottom: var(--space-3);
}

.exports-empty {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: var(--space-2);
  padding: 10px 12px;
  border-radius: 8px;
  border: 1px dashed var(--border-color-split, #e5e7eb);
  background: var(--bg, #fff);
}

.exports-empty__hint {
  flex: 1;
  min-width: 12rem;
  color: var(--text-color-secondary);
  font-size: var(--fs-12);
  line-height: 1.5;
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
  color: var(--ink-1, var(--text-color));
  overflow-wrap: anywhere;
}
</style>
