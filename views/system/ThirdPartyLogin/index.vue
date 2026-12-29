<template>
  <createAction.define>
    <j-permission-button :hasPermission="permission + ':save'" type="primary" @click="openCreate">
      <template #icon><AIcon type="PlusOutlined" /></template>
      {{ $t('ThirdPartyLogin.add') }}
    </j-permission-button>
  </createAction.define>
  <j-page-container>
    <FullPage transparentBackground>
      <div class="third-party-login-page">
        <ResponsiveSplitter class="config-layout" :panel-title="$t('ThirdPartyLogin.loginTypes')" :default-size="240" :min="208" :max="320" :end-min="620">
          <template #start>
            <QuickFilterSidebar
              class="method-sidebar"
              :title="$t('ThirdPartyLogin.loginTypes')"
              :sections="methodSections"
              @select="onSelectMethod"
            >
              <template #item="{ item }">
                <span class="method-option">
                  <AIcon v-if="item.value === 'all'" type="AppstoreOutlined" />
                  <img v-else :src="methodIcons[item.value as LoginMethod]" alt="" />
                  <span>{{ item.label }}</span>
                </span>
                <SkeletonText v-if="loading && !loaded" :width="18" :height="12" />
                <span v-else class="method-count">{{ loaded ? item.meta : '—' }}</span>
              </template>
            </QuickFilterSidebar>
          </template>
          <template #end>
            <section class="config-panel">
              <ResponsiveToolbar class="config-toolbar" :stack-below="0">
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
                  <a-button :loading="loading" :aria-label="$t('ProjectApplication.list.refresh')" @click="retryLoad">
                    <template #icon><AIcon type="ReloadOutlined" /></template>
                  </a-button>
                </template>
              </ResponsiveToolbar>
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
                  :scroll="{ x: 860 }"
                  row-key="id"
                  class="config-table"
                >
                  <template #bodyCell="{ column, record }">
                    <template v-if="column.key === 'name'">
                      <div class="entry-name">
                        <a-avatar shape="square" :size="36" :src="getFileReadUrl(record.logoUrl) || methodIcons[record.method as LoginMethod]" />
                        <div class="entry-copy">
                          <strong>{{ record.name }}</strong>
                        </div>
                      </div>
                    </template>
                    <template v-else-if="column.key === 'method'">
                      {{ $t(`ThirdPartyLogin.${record.method}`) }}
                    </template>
                    <template v-else-if="column.key === 'identifier'">
                      <a-tooltip :title="identifierOf(record as LoginConfig)">
                        <span class="identifier">{{ identifierOf(record as LoginConfig) }}</span>
                      </a-tooltip>
                    </template>
                    <template v-else-if="column.key === 'status'">
                      <j-permission-button
                        :hasPermission="permission + ':save'"
                        type="text"
                        :disabled="!canSave"
                        :pop-confirm="{ title: $t('ThirdPartyLogin.toggleConfirm'), onConfirm: () => changeEnabled(record.id, !record.enabled) }"
                      >
                        <StatusTag :bordered="false" :status="record.enabled ? 'success' : 'disabled'"
                          :text="$t(record.enabled ? 'ThirdPartyLogin.enabled' : 'ThirdPartyLogin.disabled')" />
                      </j-permission-button>
                    </template>
                    <template v-else-if="column.key === 'actions'">
                      <TableActions>
                        <TableActionsItem common>
                          <j-permission-button
                            :hasPermission="permission + ':save'"
                            type="link"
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
            </section>
          </template>
        </ResponsiveSplitter>
      </div>
    </FullPage>
    <ConfigDrawer
      :open="drawerOpen"
      :method="creatingMethod"
      :editing="editing"
      :saving="saving"
      :callback-base-path="callbackBasePath"
      :detail-loading="detailLoading"
      :detail-error="detailError"
      :detail-session-id="detailSessionId"
      @update:open="!$event && closeDrawer()"
      @save="onSave"
      @retry-detail="retryEdit"
    />
  </j-page-container>
</template>

<script setup lang="ts">
import { getFileReadUrl } from '@jetlinks-web-core/api/comm'
import { computed, ref } from 'vue'
import { createReusableTemplate } from '@vueuse/core'
import ResponsiveToolbar from '@jetlinks-web-core/components/ResponsiveToolbar'
import SkeletonText from '@jetlinks-web-core/components/SkeletonText/index.vue'
import { CorePagination, ResponsiveSplitter, TableActions, TableActionsItem, StatusTag } from '@jetlinks-web-core/components'
import { message } from 'ant-design-vue'
import { useI18n } from 'vue-i18n'
import ConditionFilter, { type ConditionFilterField } from '@jetlinks-web-core/components/ConditionFilter'
import { createAuthorizationUrl } from './authLink'
import { copyText } from './clipboard'
import ConfigDrawer from './components/ConfigDrawer.vue'
import { methodIcons } from './methodIcons'
import { identifierOf, loginMethods, type LoginConfig, type LoginConfigDraft, type LoginMethod, type MethodFilter } from './model'
import { useThirdPartyLogin } from './useThirdPartyLogin'

defineOptions({ name: 'ThirdPartyLogin' })

const { t } = useI18n()
const {
  permission, canSave, canDelete,
  records, selectedMethod, filterTerms, visibleRecords, drawerOpen, editing, creatingMethod,
  loading, saving, error, callbackBasePath, detailLoading, detailError, detailSessionId, loaded, retryEdit, closeDrawer,
  countFor, loadRecords, openCreate, openEdit, save, remove, updateEnabled,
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

const methodSections = computed(() => [{
  key: 'methods',
  title: '',
  collapsible: false,
  activeValue: selectedMethod.value,
  items: (['all', ...loginMethods] as MethodFilter[]).map(method => ({
    key: method,
    value: method,
    label: t(`ThirdPartyLogin.${method}`),
    meta: String(countFor(method)),
  })),
}])

const filterFields = computed<ConditionFilterField[]>(() => [{
  dataIndex: 'keyword',
  title: t('ThirdPartyLogin.keyword'),
  search: { type: 'string', defaultTermType: 'like', termTypeOptions: ['like'] },
}])

const columns = computed(() => [
  { title: t('ThirdPartyLogin.name'), key: 'name', width: 195 },
  { title: t('ThirdPartyLogin.status'), key: 'status', width: 130 },
  { title: t('ThirdPartyLogin.type'), key: 'method', width: 110 },
  { title: t('ThirdPartyLogin.identifier'), key: 'identifier', width: 150 },
  { title: t('ThirdPartyLogin.createdAt'), dataIndex: 'createdAt', width: 145 },
  { title: t('ThirdPartyLogin.actions'), key: 'actions', width: 104, fixed: 'right' as const, align: 'right' as const },
])

function onSelectMethod(_section: string, item: { value?: string | number | boolean | null }) {
  page.value = 1
  selectedMethod.value = (item.value || 'all') as MethodFilter
}

async function onSave(draft: LoginConfigDraft) {
  try {
    if (await save(draft)) message.success(t('ThirdPartyLogin.saved'))
  } catch {
    message.error(t('ThirdPartyLogin.saveFailed'))
  }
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
