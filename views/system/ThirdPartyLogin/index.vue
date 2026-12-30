<template>
  <createAction.define>
    <j-permission-button :hasPermission="permission + ':save'" type="primary" @click="openCreate">
      <template #icon><AIcon type="PlusOutlined" /></template>
      {{ $t('ThirdPartyLogin.add') }}
    </j-permission-button>
  </createAction.define>
  <j-page-container>
    <FullPage flex transparentBackground>
      <div class="third-party-login-page">
        <ResponsiveToolbar class="config-toolbar" :stack-below="0">
          <template #leading>
            <a-segmented
              :value="selectedMethod"
              :options="methodOptions"
              class="method-segmented"
              @change="onSelectMethod"
            >
              <template #label="{ payload }">
                <span class="method-segmented__item">
                  <span>{{ payload.label }}</span>
                  <SkeletonText v-if="loading && !loaded" :width="16" :height="12" />
                  <span v-else class="method-segmented__count" :class="{ 'is-zero': loaded && payload.count === 0 }">
                    {{ loaded ? payload.count : '—' }}
                  </span>
                </span>
              </template>
            </a-segmented>
          </template>
          <template #search>
            <ConditionFilter
              v-model="filterTerms"
              :fields="filterFields"
              :common-fields="['keyword']"
              :placeholder="$t('ThirdPartyLogin.searchPlaceholder')"
              @update:model-value="page = 1"
            />
          </template>
          <template #actions>
            <createAction.reuse />
            <a-tooltip :title="$t('ProjectApplication.list.refresh')">
              <a-button :loading="loading" :aria-label="$t('ProjectApplication.list.refresh')" @click="retryLoad">
                <template #icon><AIcon type="ReloadOutlined" /></template>
              </a-button>
            </a-tooltip>
          </template>
        </ResponsiveToolbar>

        <div class="config-results">
          <a-skeleton v-if="!loaded && loading" active :paragraph="{ rows: 7 }" />
          <a-alert v-else-if="error" type="error" show-icon :message="$t('ThirdPartyLogin.loadFailed')">
            <template #action>
              <a-button size="small" @click="retryLoad">{{ $t('ThirdPartyLogin.retry') }}</a-button>
            </template>
          </a-alert>
          <template v-else-if="visibleRecords.length">
            <a-table
              :columns="columns"
              :data-source="pageRecords"
              :loading="loading"
              :pagination="false"
              :scroll="{ x: 920 }"
              row-key="id"
              class="config-table"
            >
              <template #bodyCell="{ column, record }">
                <template v-if="column.key === 'name'">
                  <div class="entry-name">
                    <div class="entry-avatar">
                      <img :src="getFileReadUrl(record.logoUrl) || methodIcons[record.method as LoginMethod]" alt="" />
                    </div>
                    <div class="entry-copy">
                      <a-tooltip :title="record.name">
                        <strong>{{ record.name }}</strong>
                      </a-tooltip>
                      <a-tooltip :title="identifierOf(record as LoginConfig)">
                        <span class="entry-identifier">{{ identifierOf(record as LoginConfig) || '—' }}</span>
                      </a-tooltip>
                    </div>
                  </div>
                </template>
                <template v-else-if="column.key === 'method'">
                  <span>{{ $t(`ThirdPartyLogin.${record.method}`) }}</span>
                </template>
                <template v-else-if="column.key === 'userSync'">
                  <div v-if="record.userSync.enabled" class="entry-sync">
                    <a-tooltip v-if="canSave" :title="$t('ThirdPartyLogin.configureUserSync')">
                      <span
                        class="entry-sync-trigger"
                        role="button"
                        tabindex="0"
                        @click="openEdit(record as LoginConfig, 'userSync')"
                        @keydown.enter.prevent="openEdit(record as LoginConfig, 'userSync')"
                        @keydown.space.prevent="openEdit(record as LoginConfig, 'userSync')"
                      >
                        <StatusTag :bordered="false" status="success" :text="$t('ScimConfig.tag')" />
                      </span>
                    </a-tooltip>
                    <StatusTag v-else :bordered="false" status="success" :text="$t('ScimConfig.tag')" />
                    <a-tooltip v-if="health.get(record.id)?.status === 'failed'">
                      <template #title>
                        <strong>{{ $t('ThirdPartyLogin.directoryUnavailable') }}</strong>
                        <div class="entry-sync-detail">{{ health.get(record.id)?.error }}</div>
                      </template>
                      <span
                        class="entry-sync-error-icon"
                        :class="{ 'entry-sync-trigger': canSave }"
                        :role="canSave ? 'button' : 'img'"
                        :tabindex="canSave ? 0 : undefined"
                        :aria-label="$t('ThirdPartyLogin.directoryUnavailable')"
                        @click="openEdit(record as LoginConfig, 'userSync')"
                        @keydown.enter.prevent="openEdit(record as LoginConfig, 'userSync')"
                        @keydown.space.prevent="openEdit(record as LoginConfig, 'userSync')"
                      >
                        <AIcon type="ExclamationCircleFilled" />
                      </span>
                    </a-tooltip>
                  </div>
                  <span v-else class="entry-muted">—</span>
                </template>
                <template v-else-if="column.key === 'status'">
                  <j-permission-button
                    :hasPermission="permission + ':save'"
                    type="text"
                    class="status-toggle-btn"
                    :disabled="!canSave"
                    :tooltip="canSave ? { title: $t(record.enabled ? 'ThirdPartyLogin.clickToDisable' : 'ThirdPartyLogin.clickToEnable') } : undefined"
                    :pop-confirm="{ title: $t('ThirdPartyLogin.toggleConfirm'), onConfirm: () => changeEnabled(record.id, !record.enabled) }"
                  >
                    <span class="status-toggle">
                      <a-switch
                        size="small"
                        class="status-toggle__switch"
                        :checked="record.enabled"
                        :disabled="!canSave"
                        :aria-label="$t(record.enabled ? 'ThirdPartyLogin.enabled' : 'ThirdPartyLogin.disabled')"
                      />
                      <span class="status-toggle__text" :class="{ 'is-enabled': record.enabled }">
                        {{ $t(record.enabled ? 'ThirdPartyLogin.enabled' : 'ThirdPartyLogin.disabled') }}
                      </span>
                    </span>
                  </j-permission-button>
                </template>
                <template v-else-if="column.key === 'createdAt'">
                  <span class="entry-time">{{ record.createdAt }}</span>
                </template>
                <template v-else-if="column.key === 'actions'">
                  <TableActions>
                    <TableActionsItem common>
                      <j-permission-button
                        :hasPermission="permission + ':save'"
                        type="text"
                        :aria-label="$t('ThirdPartyLogin.edit')"
                        :tooltip="{ title: $t('ThirdPartyLogin.edit') }"
                        @click="openEdit(record as LoginConfig)"
                      >
                        <template #icon><AIcon type="EditOutlined" /></template>
                      </j-permission-button>
                    </TableActionsItem>
                    <TableActionsItem>
                      <a-tooltip :title="$t(record.enabled === true ? 'ThirdPartyLogin.copyAuthLink' : 'ThirdPartyLogin.copyAuthLinkDisabled')">
                        <a-button
                          type="text"
                          :disabled="record.enabled !== true"
                          @click="copyAuthLink(record as LoginConfig)"
                        >
                          <template #icon><AIcon type="LinkOutlined" /></template>
                          {{ $t('ThirdPartyLogin.copyAuthLink') }}
                        </a-button>
                      </a-tooltip>
                    </TableActionsItem>
                    <TableActionsItem separated :close-on-click="false">
                      <j-permission-button
                        :hasPermission="permission + ':delete'"
                        type="text"
                        danger
                        :disabled="!canDelete || record.enabled"
                        :pop-confirm="{ title: $t('ThirdPartyLogin.deleteConfirm'), onConfirm: () => deleteRecord(record as LoginConfig) }"
                      >
                        <template #icon><AIcon type="DeleteOutlined" /></template>
                        {{ $t('ThirdPartyLogin.delete') }}
                      </j-permission-button>
                    </TableActionsItem>
                  </TableActions>
                </template>
              </template>
            </a-table>
            <CorePagination v-model:current="currentPage" v-model:page-size="pageSize" :total="visibleRecords.length" />
          </template>
          <CloudEmpty v-else-if="loaded && !loading" type="page" :search="filterTerms.length > 0 || selectedMethod !== 'all'"
            :description="$t('ThirdPartyLogin.empty')" :search-name="$t('ApplicationTemplate.detail.config')">
            <createAction.reuse />
            <template #search-action>
              <a-button @click="clearFilters">{{ $t('ThirdPartyLogin.clearSearch') }}</a-button>
            </template>
          </CloudEmpty>
        </div>
      </div>
    </FullPage>
  </j-page-container>
</template>

<script setup lang="ts">
import { getFileReadUrl } from '@jetlinks-web-core/api/comm'
import { computed, ref } from 'vue'
import { createReusableTemplate } from '@vueuse/core'
import ResponsiveToolbar from '@jetlinks-web-core/components/ResponsiveToolbar'
import SkeletonText from '@jetlinks-web-core/components/SkeletonText/index.vue'
import { CorePagination, TableActions, TableActionsItem, StatusTag } from '@jetlinks-web-core/components'
import { message } from 'ant-design-vue'
import { useI18n } from 'vue-i18n'
import ConditionFilter, { type ConditionFilterField } from '@jetlinks-web-core/components/ConditionFilter'
import { createAuthorizationUrl } from './authLink'
import { copyText } from './clipboard'
import { methodIcons } from './methodIcons'
import { identifierOf, loginMethods, type LoginConfig, type LoginMethod, type MethodFilter } from './model'
import { useThirdPartyLogin } from './useThirdPartyLogin'

defineOptions({ name: 'ThirdPartyLogin' })

const { t } = useI18n()
const {
  permission, canSave, canDelete,
  selectedMethod, filterTerms, visibleRecords, loading, loaded, error, health,
  countFor, loadRecords, openCreate, openEdit, remove, updateEnabled,
} = useThirdPartyLogin()

const createAction = computed(() => createReusableTemplate())
const page = ref(1)
const pageSize = ref(12)
const currentPage = computed({
  get: () => Math.min(page.value, Math.max(1, Math.ceil(visibleRecords.value.length / pageSize.value))),
  set: value => { page.value = value },
})
const pageRecords = computed(() => {
  const offset = (currentPage.value - 1) * pageSize.value
  return visibleRecords.value.slice(offset, offset + pageSize.value)
})

const methodOptions = computed(() => (['all', ...loginMethods] as MethodFilter[]).map(method => ({
  value: method,
  payload: {
    label: t(`ThirdPartyLogin.${method}`),
    count: countFor(method),
  },
})))

const filterFields = computed<ConditionFilterField[]>(() => [{
  dataIndex: 'keyword',
  title: t('ThirdPartyLogin.keyword'),
  search: { type: 'string', defaultTermType: 'like', termTypeOptions: ['like'] },
}])

const columns = computed(() => [
  { title: t('ThirdPartyLogin.name'), key: 'name' },
  { title: t('ThirdPartyLogin.type'), key: 'method', width: 100 },
  { title: t('ThirdPartyLogin.userSync'), key: 'userSync', width: 110 },
  { title: t('ThirdPartyLogin.status'), key: 'status', width: 96 },
  { title: t('ThirdPartyLogin.createdAt'), key: 'createdAt', dataIndex: 'createdAt', width: 165 },
  { title: t('ThirdPartyLogin.actions'), key: 'actions', width: 92, fixed: 'right' as const, align: 'right' as const },
])

function onSelectMethod(value: string | number) {
  page.value = 1
  selectedMethod.value = (value || 'all') as MethodFilter
}

async function copyAuthLink(record: LoginConfig) {
  if (record.enabled !== true || !record.id) return
  try {
    await copyText(createAuthorizationUrl(record.id))
    message.success(t('ThirdPartyLogin.copyAuthLinkSuccess'))
  } catch {
    message.error(t('ThirdPartyLogin.copyAuthLinkFailed'))
  }
}

async function deleteRecord(record: LoginConfig) {
  try {
    if (await remove(record)) message.success(t('ThirdPartyLogin.deleted'))
  } catch {
    message.error(t('ThirdPartyLogin.deleteFailed'))
  }
}

async function changeEnabled(id: string, enabled: boolean) {
  try {
    if (await updateEnabled(id, enabled)) message.success(t('ThirdPartyLogin.statusChanged'))
  } catch {
    message.error(t('ThirdPartyLogin.statusChangeFailed'))
  }
}

async function retryLoad() {
  try {
    await loadRecords()
  } catch {
    message.error(t('ThirdPartyLogin.loadFailed'))
  }
}

function clearFilters() {
  page.value = 1
  filterTerms.value = []
  selectedMethod.value = 'all'
}
</script>

<style scoped src="./index.less" lang="less"></style>
