<template>
  <DefineCreateAction>
    <j-permission-button :hasPermission="permission + ':save'" type="primary" @click="openCreate">
      <template #icon><AIcon type="PlusOutlined" /></template>
      {{ $t('ThirdPartyLogin.add') }}
    </j-permission-button>
  </DefineCreateAction>

  <DefineStatuses>
    <div class="login-list__status-scroll">
      <a-segmented
        class="login-list__statuses"
        :value="selectedStatus"
        :options="statusOptions"
        :aria-label="$t('ThirdPartyLogin.status')"
        @change="onSelectStatus"
      >
        <template #label="{ payload }">
          <span class="login-list__status">
            <a-badge :status="payload.tone" />
            <span>{{ payload.label }}</span>
            <SkeletonText v-if="loading && !loaded" :width="14" :height="12" />
            <span v-else class="login-list__status-count" :class="{ 'is-zero': loaded && payload.count === 0 }">
              {{ loaded ? payload.count : '—' }}
            </span>
          </span>
        </template>
      </a-segmented>
    </div>
  </DefineStatuses>

  <DefineIdentity v-slot="{ record }">
    <div class="login-results__identity">
      <div class="login-results__avatar">
        <img :src="getFileReadUrl(record.logoUrl) || methodIcons[record.method as LoginMethod]" alt="" />
      </div>
      <div class="login-results__identity-body">
        <div class="login-results__name-row">
          <EntityNameLink
            class="login-results__name"
            :text="record.name"
            :clickable="canSave"
            :tooltip="record.name"
            @click="openEdit(record)"
          />
          <a-tag v-if="compact" class="login-results__method-tag" :bordered="false">
            {{ $t(`ThirdPartyLogin.${record.method}`) }}
          </a-tag>
        </div>
        <small v-if="identifierOf(record)" class="login-results__identifier">
          <a-tooltip :title="identifierOf(record)">
            <span>{{ identifierOf(record) }}</span>
          </a-tooltip>
          <a-typography-text :copyable="{ text: identifierOf(record) }" />
        </small>
        <small v-else class="login-results__identifier is-empty">—</small>
      </div>
    </div>
  </DefineIdentity>

  <DefineUserSync v-slot="{ record }">
    <div v-if="record.userSync.enabled" class="login-results__sync">
      <a-tooltip v-if="canSave" :title="$t('ThirdPartyLogin.configureUserSync')">
        <span
          class="login-results__sync-trigger"
          role="button"
          tabindex="0"
          @click="openEdit(record, 'userSync')"
          @keydown.enter.prevent="openEdit(record, 'userSync')"
          @keydown.space.prevent="openEdit(record, 'userSync')"
        >
          <StatusTag :bordered="false" status="success" :text="$t('ScimConfig.tag')" />
        </span>
      </a-tooltip>
      <StatusTag v-else :bordered="false" status="success" :text="$t('ScimConfig.tag')" />
      <a-tooltip v-if="health.get(record.id)?.status === CHANNEL_HEALTH_STATUS.failed">
        <template #title>
          <strong>{{ $t('ThirdPartyLogin.directoryUnavailable') }}</strong>
          <div class="login-results__sync-detail">{{ health.get(record.id)?.error }}</div>
        </template>
        <span
          class="login-results__sync-error"
          :class="{ 'login-results__sync-trigger': canSave }"
          :role="canSave ? 'button' : 'img'"
          :tabindex="canSave ? 0 : undefined"
          :aria-label="$t('ThirdPartyLogin.directoryUnavailable')"
          @click="openEdit(record, 'userSync')"
          @keydown.enter.prevent="openEdit(record, 'userSync')"
          @keydown.space.prevent="openEdit(record, 'userSync')"
        >
          <AIcon type="ExclamationCircleFilled" />
        </span>
      </a-tooltip>
    </div>
    <span v-else class="login-results__muted">—</span>
  </DefineUserSync>

  <DefineState v-slot="{ record }">
    <div class="login-results__state">
      <j-permission-button
        :hasPermission="permission + ':save'"
        type="text"
        class="login-results__state-trigger"
        :disabled="!canSave"
        :tooltip="canSave ? { title: $t(record.enabled ? 'ThirdPartyLogin.clickToDisable' : 'ThirdPartyLogin.clickToEnable') } : undefined"
        :aria-label="`${record.name} · ${$t(record.enabled ? 'ThirdPartyLogin.enabled' : 'ThirdPartyLogin.disabled')}`"
        :pop-confirm="{ title: $t('ThirdPartyLogin.toggleConfirm'), onConfirm: () => changeEnabled(record.id, !record.enabled) }"
      >
        <StatusTag
          class="login-results__state-tag"
          :bordered="false"
          :status="record.enabled ? 'success' : 'disabled'"
        >
          <span>{{ $t(record.enabled ? 'ThirdPartyLogin.enabled' : 'ThirdPartyLogin.disabled') }}</span>
        </StatusTag>
      </j-permission-button>
    </div>
  </DefineState>

  <DefineRowActions v-slot="{ record }">
    <TableActions>
      <template #trigger="{ open }">
        <a-tooltip :title="open ? undefined : $t('components.TableActions.more')">
          <a-button type="text" :aria-label="$t('components.TableActions.more')" :aria-expanded="open">
            <AIcon type="EllipsisOutlined" />
          </a-button>
        </a-tooltip>
      </template>
      <TableActionsItem common>
        <j-permission-button
          :hasPermission="permission + ':save'"
          type="link"
          :aria-label="$t('ThirdPartyLogin.edit')"
          :tooltip="{ title: $t('ThirdPartyLogin.edit') }"
          @click="openEdit(record)"
        >
          <AIcon type="EditOutlined" />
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
          :pop-confirm="{ title: $t('ThirdPartyLogin.deleteConfirm'), onConfirm: () => deleteRecord(record) }"
        >
          <template #icon><AIcon type="DeleteOutlined" /></template>
          {{ $t('ThirdPartyLogin.delete') }}
        </j-permission-button>
      </TableActionsItem>
    </TableActions>
  </DefineRowActions>

  <DefineEmpty>
    <div class="login-results__empty">
      <a-result
        v-if="error"
        status="error"
        :title="$t('ThirdPartyLogin.loadFailed')"
      >
        <template #extra>
          <a-button @click="retryLoad">{{ $t('ThirdPartyLogin.retry') }}</a-button>
        </template>
      </a-result>
      <CloudEmpty
        v-else-if="loaded && !loading"
        :search="hasFilters"
        :description="$t('ThirdPartyLogin.empty')"
        :search-name="$t('ApplicationTemplate.detail.config')"
      >
        <CreateAction />
        <template #search-action>
          <a-button @click="clearFilters">{{ $t('ThirdPartyLogin.clearSearch') }}</a-button>
        </template>
      </CloudEmpty>
    </div>
  </DefineEmpty>

  <div class="third-party-login-container">
    <div class="third-party-login-page">
          <ResponsiveToolbar
            :dock-target="toolbarTarget"
            :reference-element="toolbarTarget?.parentElement || undefined"
            @docked-change="toolbarDocked = $event"
          >
            <template v-if="scopePanel?.collapsed" #context>
              <PanelCollapseButton
                :collapsed="true"
                :aria-controls="scopePanel?.startId"
                @toggle="scopePanel?.toggle()"
              />
            </template>
            <template #leading>
              <Statuses />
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
              <CreateAction />
            </template>
            <template #utilities>
              <a-tooltip :title="$t('ProjectApplication.list.refresh')">
                <a-button
                  type="text"
                  :loading="loading"
                  :aria-label="$t('ProjectApplication.list.refresh')"
                  @click="retryLoad"
                >
                  <template #icon><AIcon type="ReloadOutlined" /></template>
                </a-button>
              </a-tooltip>
            </template>
          </ResponsiveToolbar>

          <ResponsiveSplitter
            ref="scopePanel"
            class="login-list__layout"
            :default-size="248"
            :min="228"
            :max="360"
            :end-min="480"
            :panel-title="$t('ThirdPartyLogin.loginTypes')"
            collapse-on-drag
          >
            <template #start="{ compact: scopeCompact, close }">
              <div class="login-list__scope" :class="{ 'is-compact': scopeCompact }">
                <SplitterPane
                  class="login-scope"
                  :scroll="false"
                  :padding="0"
                  :aria-label="$t('ThirdPartyLogin.loginTypes')"
                  :aria-busy="(loading && !loaded) || undefined"
                >
                  <template #header>
                    <span class="login-scope__title">{{ $t('ThirdPartyLogin.loginTypes') }}</span>
                    <PanelCollapseButton
                      v-if="!scopeCompact"
                      :collapsed="false"
                      :aria-controls="scopePanel?.startId"
                      @toggle="scopePanel?.toggle()"
                    />
                  </template>
                  <div class="login-scope__body">
                    <nav
                      class="login-scope__shortcuts method-segmented"
                      :aria-label="$t('ThirdPartyLogin.loginTypes')"
                    >
                      <a-button
                        v-for="item in methodOptions"
                        :key="item.value"
                        type="text"
                        block
                        class="login-scope__shortcut"
                        :class="{
                          'is-selected': selectedMethod === item.value,
                          'is-zero': loaded && item.count === 0,
                        }"
                        :aria-pressed="selectedMethod === item.value"
                        @click="onSelectMethod(item.value); if (scopeCompact) close()"
                      >
                        <span class="login-scope__row">
                          <span class="login-scope__icon">
                            <img v-if="item.icon" :src="item.icon" alt="" />
                            <AIcon v-else type="AppstoreOutlined" />
                          </span>
                          <span class="login-scope__label method-segmented__item">
                            <span>{{ item.label }}</span>
                          </span>
                          <SkeletonText v-if="loading && !loaded" :width="18" :height="12" />
                          <span
                            v-else
                            class="login-scope__count"
                            :class="{ 'is-zero': loaded && item.count === 0 }"
                          >
                            {{ loaded ? item.count : '—' }}
                          </span>
                        </span>
                      </a-button>
                    </nav>
                  </div>
                </SplitterPane>
              </div>
            </template>

            <template #end="{ collapsed, compact: splitCompact, toggle: toggleScope, startId }">
              <div
                ref="resultRegionRef"
                class="login-list__result-region"
                :class="{ 'is-split': !collapsed && !splitCompact }"
              >
                <SplitterPane class="login-results" :scroll="false" :padding="0">
                  <template #header>
                    <div
                      v-show="toolbarDocked"
                      ref="toolbarTarget"
                      class="login-list__toolbar-target"
                    />
                    <template v-if="!toolbarDocked">
                      <PanelCollapseButton
                        v-if="collapsed"
                        :collapsed="true"
                        :aria-controls="startId"
                        @toggle="toggleScope"
                      />
                      <span class="login-list__result-total">
                        <SkeletonText v-if="loading && !loaded" :width="60" :height="12" />
                        <template v-else>
                          {{ $t('ThirdPartyLogin.totalCount', { count: filteredRecords.length }) }}
                        </template>
                      </span>
                      <a-tooltip :title="$t('ProjectApplication.list.refresh')">
                        <a-button
                          class="login-list__refresh"
                          type="text"
                          :loading="loading"
                          :aria-label="$t('ProjectApplication.list.refresh')"
                          @click="retryLoad"
                        >
                          <template #icon><AIcon type="ReloadOutlined" /></template>
                        </a-button>
                      </a-tooltip>
                    </template>
                  </template>

                  <a-alert
                    v-if="error && filteredRecords.length"
                    class="login-results__alert"
                    type="error"
                    show-icon
                    :message="$t('ThirdPartyLogin.loadFailed')"
                  >
                    <template #action>
                      <a-button type="link" size="small" @click="retryLoad">{{ $t('ThirdPartyLogin.retry') }}</a-button>
                    </template>
                  </a-alert>

                  <div class="login-results__viewport">
                    <div v-if="!loaded && loading" class="login-results__skeleton" aria-busy="true">
                      <div v-if="!compact" class="login-results__skeleton-head">
                        <SkeletonText :width="72" :height="13" />
                        <SkeletonText :width="56" :height="13" />
                        <SkeletonText :width="68" :height="13" />
                        <SkeletonText :width="44" :height="13" />
                        <SkeletonText :width="36" :height="13" />
                      </div>
                      <div
                        v-for="row in 6"
                        :key="row"
                        class="login-results__skeleton-row"
                        :class="{ 'is-compact': compact }"
                      >
                        <div class="login-results__skeleton-identity">
                          <SkeletonText :width="32" :height="32" />
                          <div class="login-results__skeleton-copy">
                            <SkeletonText :width="148" :height="14" />
                            <SkeletonText :width="112" :height="12" />
                          </div>
                        </div>
                        <SkeletonText v-if="!compact" :width="56" :height="14" />
                        <SkeletonText :width="68" :height="22" />
                        <SkeletonText :width="58" :height="22" />
                        <SkeletonText :width="52" :height="24" />
                      </div>
                    </div>

                    <template v-else-if="compact">
                      <div v-if="pageRecords.length" class="login-results__cards">
                        <article
                          v-for="record in pageRecords"
                          :key="record.id"
                          class="login-results__card"
                        >
                          <div class="login-results__card-heading">
                            <Identity :record="record" />
                            <State :record="record" />
                          </div>
                          <div class="login-results__card-meta">
                            <span class="login-results__card-label">{{ $t('ThirdPartyLogin.userSync') }}</span>
                            <UserSync :record="record" />
                          </div>
                          <footer class="login-results__card-actions">
                            <RowActions :record="record" />
                          </footer>
                        </article>
                      </div>
                      <Empty v-else />
                    </template>

                    <a-config-provider v-else :theme="tableTheme">
                      <a-table
                        :columns="columns"
                        :data-source="pageRecords"
                        :loading="loading"
                        :pagination="false"
                        :scroll="{ x: 700 }"
                        size="middle"
                        row-key="id"
                        class="login-results__table"
                      >
                        <template #emptyText>
                          <Empty />
                        </template>
                        <template #bodyCell="{ column, record }">
                          <Identity v-if="column.key === 'name'" :record="record as LoginConfig" />
                          <span v-else-if="column.key === 'method'" class="login-results__method">
                            {{ $t(`ThirdPartyLogin.${record.method}`) }}
                          </span>
                          <UserSync v-else-if="column.key === 'userSync'" :record="record as LoginConfig" />
                          <State v-else-if="column.key === 'status'" :record="record as LoginConfig" />
                          <RowActions v-else-if="column.key === 'actions'" :record="record as LoginConfig" />
                        </template>
                      </a-table>
                    </a-config-provider>
                  </div>

                  <template #footer>
                    <div class="login-results__footer" aria-live="polite">
                      <span class="login-results__footer-summary">
                        <SkeletonText v-if="loading && !loaded" :width="84" :height="12" />
                        <template v-else>
                          {{ $t('ThirdPartyLogin.totalCount', { count: filteredRecords.length }) }}
                        </template>
                      </span>
                      <CorePagination
                        v-if="filteredRecords.length"
                        v-model:current="currentPage"
                        v-model:page-size="pageSize"
                        :total="filteredRecords.length"
                      />
                    </div>
                  </template>
                </SplitterPane>
              </div>
            </template>
          </ResponsiveSplitter>
    </div>
  </div>
</template>

<script setup lang="ts">
import { getFileReadUrl } from '@jetlinks-web-core/api/comm'
import { computed, ref } from 'vue'
import type { ThemeConfig } from 'ant-design-vue/es/config-provider/context'
import { createReusableTemplate, useElementSize } from '@vueuse/core'
import ResponsiveToolbar from '@jetlinks-web-core/components/ResponsiveToolbar'
import SkeletonText from '@jetlinks-web-core/components/SkeletonText/index.vue'
import {
  CorePagination,
  EntityNameLink,
  PanelCollapseButton,
  ResponsiveSplitter,
  SplitterPane,
  StatusTag,
  TableActions,
  TableActionsItem,
} from '@jetlinks-web-core/components'
import { onlyMessage } from '@jetlinks-web-core/utils'
import { useI18n } from 'vue-i18n'
import ConditionFilter, { type ConditionFilterField } from '@jetlinks-web-core/components/ConditionFilter'
import { createAuthorizationUrl } from './authLink'
import { copyText } from './clipboard'
import { CHANNEL_HEALTH_STATUS, DEFAULT_LIST_PAGE_SIZE } from './constants'
import { methodIcons } from './methodIcons'
import { identifierOf, loginMethods, type LoginConfig, type LoginMethod, type MethodFilter } from './model'
import { useThirdPartyLogin } from './useThirdPartyLogin'

defineOptions({ name: 'ThirdPartyLogin' })

type StatusFilter = 'all' | 'enabled' | 'disabled'

const { t } = useI18n()
const {
  permission, canSave, canDelete,
  selectedMethod, filterTerms, visibleRecords, loading, loaded, error, health,
  countFor, loadRecords, openCreate, openEdit, remove, updateEnabled,
} = useThirdPartyLogin()

const [DefineCreateAction, CreateAction] = createReusableTemplate()
const [DefineStatuses, Statuses] = createReusableTemplate()
const [DefineIdentity, Identity] = createReusableTemplate<{ record: LoginConfig }>()
const [DefineUserSync, UserSync] = createReusableTemplate<{ record: LoginConfig }>()
const [DefineState, State] = createReusableTemplate<{ record: LoginConfig }>()
const [DefineRowActions, RowActions] = createReusableTemplate<{ record: LoginConfig }>()
const [DefineEmpty, Empty] = createReusableTemplate()

const scopePanel = ref<{ collapsed: boolean; startId: string; toggle: () => void }>()
const toolbarTarget = ref<HTMLElement>()
const toolbarDocked = ref(false)
const resultRegionRef = ref<HTMLElement>()
const { width: resultRegionWidth } = useElementSize(resultRegionRef)
const compact = computed(() => resultRegionWidth.value > 0 && resultRegionWidth.value < 560)

const tableTheme: ThemeConfig = {
  components: {
    Table: {
      borderRadiusLG: 0,
      colorBorderSecondary: 'var(--line)',
    },
  },
}

const selectedStatus = ref<StatusFilter>('all')
const page = ref(1)
const pageSize = ref<number>(DEFAULT_LIST_PAGE_SIZE)

const statusCounts = computed(() => {
  let enabled = 0
  let disabled = 0
  for (const item of visibleRecords.value) {
    if (item.enabled) enabled++
    else disabled++
  }
  return {
    all: visibleRecords.value.length,
    enabled,
    disabled,
  }
})

const statusOptions = computed(() => [
  { value: 'all', payload: { label: t('ThirdPartyLogin.statusAll'), tone: 'default' as const, count: statusCounts.value.all } },
  { value: 'enabled', payload: { label: t('ThirdPartyLogin.enabled'), tone: 'success' as const, count: statusCounts.value.enabled } },
  { value: 'disabled', payload: { label: t('ThirdPartyLogin.disabled'), tone: 'error' as const, count: statusCounts.value.disabled } },
])

const filteredRecords = computed(() => {
  if (selectedStatus.value === 'all') return visibleRecords.value
  const targetEnabled = selectedStatus.value === 'enabled'
  return visibleRecords.value.filter(item => item.enabled === targetEnabled)
})

const currentPage = computed({
  get: () => Math.min(page.value, Math.max(1, Math.ceil(filteredRecords.value.length / pageSize.value))),
  set: value => { page.value = value },
})

const pageRecords = computed(() => {
  const offset = (currentPage.value - 1) * pageSize.value
  return filteredRecords.value.slice(offset, offset + pageSize.value)
})

const hasFilters = computed(() =>
  filterTerms.value.length > 0 || selectedMethod.value !== 'all' || selectedStatus.value !== 'all',
)

const methodOptions = computed(() => (['all', ...loginMethods] as MethodFilter[]).map(method => ({
  value: method,
  label: t(`ThirdPartyLogin.${method}`),
  count: countFor(method),
  icon: method === 'all' ? undefined : methodIcons[method],
})))

const filterFields = computed<ConditionFilterField[]>(() => [{
  dataIndex: 'keyword',
  title: t('ThirdPartyLogin.keyword'),
  search: { type: 'string', defaultTermType: 'like', termTypeOptions: ['like'] },
}])

const columns = computed(() => [
  { title: t('ThirdPartyLogin.name'), key: 'name' },
  { title: t('ThirdPartyLogin.type'), key: 'method', width: 112 },
  { title: t('ThirdPartyLogin.userSync'), key: 'userSync', width: 156 },
  { title: t('ThirdPartyLogin.status'), key: 'status', width: 116 },
  { title: t('ThirdPartyLogin.actions'), key: 'actions', width: 92, fixed: 'right' as const, align: 'right' as const },
])

function onSelectMethod(value: MethodFilter) {
  page.value = 1
  selectedMethod.value = value || 'all'
}

function onSelectStatus(value: string | number) {
  page.value = 1
  selectedStatus.value = (value || 'all') as StatusFilter
}

async function copyAuthLink(record: LoginConfig) {
  if (record.enabled !== true || !record.id) return
  try {
    await copyText(createAuthorizationUrl(record.id))
    onlyMessage(t('ThirdPartyLogin.copyAuthLinkSuccess'))
  } catch {
    onlyMessage(t('ThirdPartyLogin.copyAuthLinkFailed'), 'error')
  }
}

async function deleteRecord(record: LoginConfig) {
  try {
    if (await remove(record)) onlyMessage(t('ThirdPartyLogin.deleted'))
  } catch {
    onlyMessage(t('ThirdPartyLogin.deleteFailed'), 'error')
  }
}

async function changeEnabled(id: string, enabled: boolean) {
  try {
    if (await updateEnabled(id, enabled)) onlyMessage(t('ThirdPartyLogin.statusChanged'))
  } catch {
    onlyMessage(t('ThirdPartyLogin.statusChangeFailed'), 'error')
  }
}

async function retryLoad() {
  try {
    await loadRecords()
  } catch {
    onlyMessage(t('ThirdPartyLogin.loadFailed'), 'error')
  }
}

function clearFilters() {
  page.value = 1
  filterTerms.value = []
  selectedMethod.value = 'all'
  selectedStatus.value = 'all'
}
</script>

<style scoped src="./index.less" lang="less"></style>
