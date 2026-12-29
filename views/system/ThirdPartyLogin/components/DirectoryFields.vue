<template>
  <div class="directory-fields">
    <h3 class="full-width">{{ $t('ScimConfig.connection') }}</h3>
    <a-form-item class="full-width" :label="$t('ScimConfig.baseUrl')" :name="['directory', 'scim2', 'baseUrl']" :rules="urlRules" :extra="$t('ScimConfig.usersHint')">
      <a-input v-model:value="scim2.baseUrl" :placeholder="$t('ScimConfig.baseUrlExample')" />
    </a-form-item>
    <a-form-item
      :label="$t('ScimConfig.authType')" :name="['directory', 'scim2', 'authType']"
      :extra="reuseDisabled ? $t('ScimConfig.reuseDisabled') : undefined"
    >
      <a-select v-model:value="scim2.authType" :options="authTypes" />
    </a-form-item>
    <a-form-item v-if="reuse || oauth" :label="$t('ScimConfig.scope')" :name="['directory', 'scim2', 'scope']">
      <a-input v-model:value="scim2.scope" :placeholder="$t('ScimConfig.scopeExample')" />
    </a-form-item>
    <template v-if="oauth">
      <a-form-item class="full-width" :label="$t('ThirdPartyLogin.tokenUrl')" :name="['directory', 'scim2', 'tokenUrl']" :rules="urlRules">
        <a-input v-model:value="scim2.tokenUrl" :placeholder="$t('ScimConfig.tokenUrlExample')" />
      </a-form-item>
      <a-form-item :label="$t('ThirdPartyLogin.clientId')" :name="['directory', 'scim2', 'clientId']" :rules="requiredRules">
        <a-input v-model:value="scim2.clientId" />
      </a-form-item>
    </template>
    <a-form-item
      v-if="!reuse" :key="scim2.authType"
      :label="$t(oauth ? 'ThirdPartyLogin.clientSecret' : 'ScimConfig.bearerToken')"
      :name="['directory', 'scim2', 'clientSecret']" :rules="keepSecret ? keepSecretRules : requiredRules"
    >
      <a-input-password
        v-model:value="scim2.clientSecret" autocomplete="new-password"
        :placeholder="$t(keepSecret ? 'ThirdPartyLogin.keepSecretPlaceholder' : 'ThirdPartyLogin.secretPlaceholder')"
      />
    </a-form-item>
    <h3 class="full-width">{{ $t('ScimConfig.identification') }}</h3>
    <div class="directory-options full-width">
      <a-form-item
        :label="$t('ScimConfig.externalIdField')" :name="['directory', 'externalIdField']"
        :extra="$t('ScimConfig.externalIdHint')"
      >
        <a-select v-model:value="directory.externalIdField" :options="idFields" />
      </a-form-item>
      <a-form-item :label="$t('ScimConfig.queryMode')" :name="['directory', 'scim2', 'queryMode']">
        <a-select v-model:value="scim2.queryMode" :options="queryModes" />
      </a-form-item>
    </div>
    <h3 class="full-width">{{ $t('ScimConfig.groupsSection') }}</h3>
    <div class="sync-row full-width">
      <a-form-item :label="$t('ScimConfig.fetchGroups')" :name="['directory', 'fetchGroups']" :extra="$t('ScimConfig.groupsHint')">
        <a-switch v-model:checked="directory.fetchGroups" :aria-label="$t('ScimConfig.fetchGroups')" />
      </a-form-item>
      <a-form-item v-if="directory.fetchGroups" :label="$t('ScimConfig.groupsUrl')"
        :name="['directory', 'scim2', 'groupsUrl']" :rules="groupsRules" :extra="$t('ScimConfig.groupsUrlHint')">
        <a-input v-model:value="scim2.groupsUrl" :placeholder="$t('ScimConfig.groupsDefault')" />
      </a-form-item>
    </div>
    <div class="sync-row full-width">
      <a-form-item :label="$t('ScimConfig.fetchRoles')" :name="['directory', 'fetchRoles']" :extra="$t('ScimConfig.rolesHint')">
        <a-switch v-model:checked="directory.fetchRoles" :aria-label="$t('ScimConfig.fetchRoles')" />
      </a-form-item>
      <a-form-item v-if="directory.fetchRoles" :label="$t('ScimConfig.rolesUrl')"
        :name="['directory', 'scim2', 'rolesUrl']" :rules="rolesRules" :extra="$t('ScimConfig.rolesUrlHint')">
        <a-input v-model:value="scim2.rolesUrl" :placeholder="$t('ScimConfig.rolesDefault')" />
      </a-form-item>
    </div>
    <h3 class="full-width">{{ $t('ScimConfig.preview') }}</h3>
  </div>
  <j-permission-button has-permission="system/ThirdPartyLogin:save" :loading="testing" :disabled="!testConnection" @click="test">
    {{ $t('ScimConfig.test') }}
  </j-permission-button>
  <a-alert
    v-if="preview" class="directory-preview" show-icon role="status"
    :type="previewType"
    :message="$t(preview.usersConnected ? 'ScimConfig.connected' : reuse ? 'ScimConfig.reuseFailed' : 'ScimConfig.failed')"
  >
    <template #description>
      <div v-if="directory.fetchGroups">
        {{ $t(preview.supportsGroups ? 'ScimConfig.groupsSupported' : 'ScimConfig.groupsUnsupported') }}
        <div v-if="preview.resolvedGroupsUrl">
          {{ $t('ScimConfig.resolvedGroupsUrl') }}: {{ preview.resolvedGroupsUrl }}
        </div>
        <div v-if="preview.supportsGroups && preview.groups?.length">
          {{ $t('ScimConfig.groupSamples') }}:
          <a-tag v-for="group in preview.groups" :key="group.id">{{ group.displayName }} ({{ group.memberCount }})</a-tag>
        </div>
      </div>
      <div v-else>{{ $t('ScimConfig.fetchGroups') }}: {{ $t('ThirdPartyLogin.disabled') }}</div>
      <div class="role-preview">
        <template v-if="directory.fetchRoles">
          {{ $t(preview.supportsRoles ? 'ScimConfig.rolesSupported' : 'ScimConfig.rolesUnsupported') }}
          <div v-if="preview.resolvedRolesUrl">
            {{ $t('ScimConfig.resolvedRolesUrl') }}: {{ preview.resolvedRolesUrl }}
          </div>
          <div v-else-if="preview.supportsRoles && !scim2.rolesUrl.trim()">{{ $t('ScimConfig.rolesDefault') }}</div>
          <div v-if="preview.supportsRoles && preview.roles?.length">
            {{ $t('ScimConfig.roleSamples') }}:
            <a-tag v-for="role in preview.roles" :key="role.id">{{ role.displayName }}{{ role.memberCount == null ? '' : ` (${role.memberCount})` }}</a-tag>
          </div>
        </template>
        <template v-else>{{ $t('ScimConfig.fetchRoles') }}: {{ $t('ThirdPartyLogin.disabled') }}</template>
      </div>
    </template>
  </a-alert>
  <a-table
    v-if="preview?.usersConnected && preview.samples.length" class="directory-samples"
    :columns="sampleColumns" :data-source="sampleRows" :pagination="false" size="small"
    table-layout="fixed" :scroll="{ x: 640 }"
  >
    <template #bodyCell="{ column, record, text }">
      <strong v-if="column.dataIndex === 'externalUserId'">{{ text }}</strong>
      <j-badge-status
        v-else-if="column.dataIndex === 'active'" :status="record.active ? 'success' : 'error'"
        :text="$t(record.active ? 'PreProvision.active' : 'PreProvision.inactive')"
      />
      <template v-else>{{ text || $t('comm.table.empty') }}</template>
    </template>
  </a-table>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import type { FormInstance } from 'ant-design-vue'
import type { DirectorySsoCredentials, DirectoryTestResult, ThirdPartyDirectoryConfig, testDirectoryConnection } from '@authentication-manager-ui/api/system/thirdPartyDirectory'
import { canKeepDirectorySecret, directoryPayload, directorySamples, isDirectoryGroupsUrl, isDirectoryRolesUrl, isDirectoryUrl } from '../model'

const props = defineProps<{
  sso: DirectorySsoCredentials
  directory: ThirdPartyDirectoryConfig
  saved?: ThirdPartyDirectoryConfig
  appId: string
  form?: FormInstance
  testConnection?: typeof testDirectoryConnection
}>()
const { t } = useI18n()
const scim2 = computed(() => props.directory.scim2)
const reuse = computed(() => scim2.value.authType === 'reuse_sso_credentials')
const reuseDisabled = computed(() => props.sso.method === 'oidc' && props.sso.authenticationMethod === 'none')
const oauth = computed(() => scim2.value.authType === 'oauth2_client_credentials')
const keepSecret = computed(() => canKeepDirectorySecret(props.directory, props.saved))
const authTypes = computed(() => [
  { value: 'reuse_sso_credentials', label: t('ScimConfig.reuseSso'), disabled: reuseDisabled.value },
  { value: 'oauth2_client_credentials', label: t('ScimConfig.clientCredentials') },
  { value: 'bearer_token', label: t('ScimConfig.bearerToken') },
])
const idFields = ['id', 'externalId', 'userName'].map(value => ({ value, label: value }))
const queryModes = computed(() => [
  { value: 'list_and_search', label: t('ScimConfig.listAndSearch') },
  { value: 'exact_lookup', label: t('ScimConfig.exactLookup') },
])
const requiredRules = computed(() => [{ required: true, whitespace: true, message: t('ThirdPartyLogin.required') }])
const urlRules = computed(() => [...requiredRules.value, {
  async validator(_rule: unknown, value: string) {
    if (value?.trim() && !isDirectoryUrl(value)) throw new Error(t('ScimConfig.invalidUrl'))
  },
}])
const endpointRules = (valid: (value: string) => boolean) => [{
  async validator(_rule: unknown, value: string) {
    if (!valid(value)) throw new Error(t('ScimConfig.invalidGroupsUrl'))
  },
}]
const groupsRules = endpointRules(isDirectoryGroupsUrl)
const rolesRules = endpointRules(isDirectoryRolesUrl)
const keepSecretRules = [{
  async validator(_rule: unknown, value: string) {
    if (value && !value.trim()) throw new Error(t('ThirdPartyLogin.secretBlankInvalid'))
  },
}]

watch(() => scim2.value.authType, () => {
  delete scim2.value.clientSecret
}, { flush: 'sync' })
watch(reuseDisabled, disabled => {
  if (disabled && reuse.value) scim2.value.authType = 'oauth2_client_credentials'
}, { immediate: true })

const testing = ref(false)
const preview = ref<Pick<DirectoryTestResult,
  'supportsGroups' | 'resolvedGroupsUrl' | 'groups' | 'supportsRoles' | 'resolvedRolesUrl' | 'roles'> & {
  usersConnected: boolean
  samples: ReturnType<typeof directorySamples>
}>()
const previewType = computed(() => {
  const result = preview.value
  if (!result?.usersConnected) return 'error'
  if (props.directory.fetchGroups && !result.supportsGroups) return 'warning'
  if (props.directory.fetchRoles && !result.supportsRoles) return 'warning'
  return 'success'
})
const sampleColumns = computed(() => [
  { dataIndex: 'externalUserId', title: t('ScimConfig.bindingKey'), width: '26%' },
  { dataIndex: 'displayName', title: t('ScimConfig.displayName') },
  { dataIndex: 'username', title: t('ScimConfig.username') },
  { dataIndex: 'email', title: t('ScimConfig.email'), width: '24%' },
  { dataIndex: 'active', title: t('ThirdPartyLogin.status'), width: '16%' },
])
const sampleRows = computed(() => preview.value?.samples.map((sample, key) => ({ ...sample, key })))
let revision = 0
function resetPreview() {
  revision++
  preview.value = undefined
  testing.value = false
}
watch(() => [props.directory, props.appId, props.testConnection, reuse.value && props.sso], resetPreview, { deep: true })
onBeforeUnmount(resetPreview)

async function test() {
  if (!props.form || !props.testConnection || testing.value) return
  resetPreview()
  const request = revision
  testing.value = true
  const fields = ['baseUrl']
  if (props.directory.fetchGroups) fields.push('groupsUrl')
  if (props.directory.fetchRoles) fields.push('rolesUrl')
  if (!reuse.value) fields.push('clientSecret')
  if (oauth.value) fields.push('tokenUrl', 'clientId')
  try {
    await props.form.validateFields(fields.map(field => ['directory', 'scim2', field]))
  } catch {
    if (request === revision) testing.value = false
    return
  }
  if (request !== revision) return
  try {
    const config = directoryPayload(props.directory, props.saved)
    const result = await props.testConnection(props.appId, config, reuse.value ? props.sso : undefined)
    if (request !== revision) return
    preview.value = {
      usersConnected: result.usersConnected ?? result.connected,
      supportsGroups: result.supportsGroups, resolvedGroupsUrl: result.resolvedGroupsUrl, groups: result.groups,
      supportsRoles: result.supportsRoles, resolvedRolesUrl: result.resolvedRolesUrl, roles: result.roles,
      samples: directorySamples(result.samples, config.externalIdField),
    }
  } catch {
    if (request === revision) preview.value = { usersConnected: false, supportsGroups: false, samples: [] }
  } finally {
    if (request === revision) testing.value = false
  }
}
</script>

<style scoped lang="less">
.directory-fields {
  container-type: inline-size;
}

.full-width {
  grid-column: 1 / -1;
}

.directory-fields,
.directory-options,
.sync-row {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  column-gap: var(--space-4);
}

.directory-fields > *, .directory-options > *, .sync-row > * {
  min-width: 0;
}

@container (max-width: 32rem) {
  .sync-row {
    grid-template-columns: 1fr;
  }
}

.directory-fields h3 {
  margin: 0 0 var(--space-3);
  font-size: 1rem;
  font-weight: 600;
}

.directory-preview,
.directory-samples {
  margin-top: var(--space-3);
  min-width: 0;
}

.directory-preview,
.directory-preview .ant-tag {
  white-space: normal;
  overflow-wrap: anywhere;
}

.directory-samples strong {
  color: var(--primary-color);
  overflow-wrap: anywhere;
}
</style>
