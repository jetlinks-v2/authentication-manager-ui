<template>
  <DefineEmptyCreate>
    <j-permission-button
      :hasPermission="`${permission}:add`"
      type="primary"
      @click="table.openCreateDialog()"
    >
      <AIcon type="PlusOutlined" />
      {{ $t('ApplicationTemplate.list.add') }}
    </j-permission-button>
  </DefineEmptyCreate>

  <j-page-container v-bind="$attrs">
    <FullPage flex transparentBackground>
      <div class="application-template-page__toolbar">
        <ResponsiveToolbar>
          <template #search>
            <ConditionFilter
              v-model="filterDraft"
              :fields="filterFields"
              @change="table.handleSearch"
            />
          </template>
          <template #actions>
            <EmptyCreateButton />
            <a-tooltip :title="$t('ProjectApplication.list.refresh')">
              <a-button
                type="text"
                shape="circle"
                :aria-label="$t('ProjectApplication.list.refresh')"
                @click="table.refresh"
              >
                <template #icon><AIcon type="ReloadOutlined" /></template>
              </a-button>
            </a-tooltip>
          </template>
        </ResponsiveToolbar>
      </div>

      <a-alert
        v-if="loadError"
        class="application-template-page__alert"
        type="error"
        show-icon
        :message="$t('ApplicationTemplate.message.loadFailed')"
      >
        <template #action>
          <a-button size="small" @click="table.retry">{{ $t('Department.person.retry') }}</a-button>
        </template>
      </a-alert>

      <div class="application-template-page__results">
        <j-pro-table
          ref="tableRef"
          mode="TABLE"
          row-key="id"
          class="pro-table__no-padding"
          :columns="columns"
          :request="requestTable"
          :params="queryParams"
          :defaultParams="defaultParams"
          :body-style="{ padding: 0, background: 'transparent' }"
          :scroll="{ x: '60rem' }"
          @request-error="table.handleRequestError"
        >
          <template #emptyText>
            <div>
              <CloudEmpty
                v-if="loadedSuccessfully && !loadError"
                :search="queryParams?.terms"
                :search-name="$t('EmptyCreate.names.application_templates')"
              >
                <EmptyCreateButton />
              </CloudEmpty>
            </div>
          </template>

          <template #name="slotProps">
            <div class="application-template-page__identity">
              <IconValueView
                :value="slotProps.icon"
                :size="36"
                :border-radius="10"
                :fallback-text="getDisplayName(slotProps)"
              />
              <div class="application-template-page__identity-main">
                <EntityNameLink
                  :text="getDisplayName(slotProps)"
                  :clickable="canEdit"
                  @click="table.viewDetail(slotProps)"
                />
                <div v-if="slotProps.code" class="application-template-page__code-row">
                  <span class="application-template-page__code" :title="slotProps.code">
                    {{ slotProps.code }}
                  </span>
                  <a-tooltip :title="$t('runtimeDiagnostics.copy')">
                    <button
                      type="button"
                      class="application-template-page__copy"
                      :aria-label="`${$t('runtimeDiagnostics.copy')} ${slotProps.code}`"
                      @click.stop="table.copyCode(slotProps.code)"
                    >
                      <AIcon type="CopyOutlined" />
                    </button>
                  </a-tooltip>
                </div>
              </div>
            </div>
          </template>

          <template #provider="slotProps">
            <span class="application-template-page__kind" :title="getProviderLabel(slotProps.provider)">
              {{ getProviderLabel(slotProps.provider) }}
            </span>
          </template>

          <template #description="slotProps">
            <span
              class="application-template-page__desc"
              :class="{ 'application-template-page__desc--empty': !(slotProps.i18nDescription || slotProps.description) }"
              :title="slotProps.i18nDescription || slotProps.description || undefined"
            >
              {{ slotProps.i18nDescription || slotProps.description || $t('comm.table.empty') }}
            </span>
          </template>

          <template #state="slotProps">
            <StatusTag
              :bordered="false"
              :status="getStateStatus(slotProps.state)"
              :text="getStateText(slotProps.state)"
            />
          </template>

          <template #action="slotProps">
            <TableActions>
              <TableActionsItem common>
                <j-permission-button
                  :hasPermission="`${permission}:update`"
                  type="link"
                  size="small"
                  :tooltip="{ title: $t('ApplicationTemplate.common.edit') }"
                  :aria-label="$t('ApplicationTemplate.common.edit')"
                  @click="table.viewDetail(slotProps)"
                >
                  <AIcon type="EditOutlined" />
                </j-permission-button>
              </TableActionsItem>
              <TableActionsItem>
                <j-permission-button
                  :hasPermission="`${permission}:action`"
                  type="link"
                  :loading="slotProps._statusLoading"
                  @click="table.changeStatus(slotProps, normalizeState(slotProps.state) !== 'enabled')"
                >
                  <AIcon :type="normalizeState(slotProps.state) === 'enabled' ? 'StopOutlined' : 'PlayCircleOutlined'" />
                  {{ $t(normalizeState(slotProps.state) === 'enabled' ? 'ApplicationTemplate.common.disable' : 'ApplicationTemplate.common.enable') }}
                </j-permission-button>
              </TableActionsItem>
              <TableActionsItem separated>
                <j-permission-button
                  :hasPermission="`${permission}:delete`"
                  type="link"
                  danger
                  @click="table.clickDel(slotProps)"
                >
                  <AIcon type="DeleteOutlined" />
                  {{ $t('ApplicationTemplate.common.delete') }}
                </j-permission-button>
              </TableActionsItem>
            </TableActions>
          </template>
        </j-pro-table>
      </div>
    </FullPage>

    <ApplicationTemplateCreateDialog
      v-model:open="createDialogOpen"
      @created="table.handleCreated"
    />

    <JlConfirmDialog
      :open="confirmDialog.open"
      :tone="confirmDialog.tone"
      :title="confirmDialog.title"
      :message="confirmDialog.message"
      :confirm-text="confirmDialog.confirmText"
      :cancel-text="$t('ApplicationTemplate.common.cancel')"
      @confirm="table.submitConfirm"
      @cancel="table.closeConfirm"
    />
  </j-page-container>
</template>

<script setup lang="ts">
import { createReusableTemplate } from '@vueuse/core'
import {
  CloudEmpty,
  EntityNameLink,
  FullPage,
  JlConfirmDialog,
  StatusTag,
  TableActions,
  TableActionsItem,
} from '@jetlinks-web-core/components'
import ConditionFilter from '@jetlinks-web-core/components/ConditionFilter'
import { IconValueView } from '@jetlinks-web-core/components/IconValue'
import ResponsiveToolbar from '@jetlinks-web-core/components/ResponsiveToolbar'
import ApplicationTemplateCreateDialog from './components/ApplicationTemplateCreateDialog.vue'
import { useApplicationTemplateList } from './useApplicationTemplateList'

defineOptions({ name: 'ApplicationTemplateManage' })

const {
  permission,
  canEdit,
  tableRef,
  createDialogOpen,
  loadedSuccessfully,
  loadError,
  filterDraft,
  queryParams,
  columns,
  filterFields,
  defaultParams,
  confirmDialog,
  requestTable,
  getDisplayName,
  getProviderLabel,
  getStateStatus,
  getStateText,
  normalizeState,
  table,
} = useApplicationTemplateList()

const [DefineEmptyCreate, EmptyCreateButton] = createReusableTemplate()
</script>

<style lang="less" scoped src="./template-list.less" />
