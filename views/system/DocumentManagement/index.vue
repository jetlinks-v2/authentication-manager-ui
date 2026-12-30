<template>
  <FullPage flex transparentBackground>
    <ResponsiveSplitter :min="220" :end-min="540" :default-size="248" :max="400" :panel-title="t('DocumentManagement.groups')">
      <template #start="{ compact, close: closePanel }">
        <aside class="document-scope">
          <a-skeleton v-if="!loaded && loading" active :paragraph="{ rows: 8 }" />
          <template v-else-if="loaded && !failed">
            <strong v-if="!compact">{{ t('DocumentManagement.groups') }}</strong>
            <a-input v-model:value="routeKeyword" :placeholder="t('DocumentManagement.routeSearch')" :aria-label="t('DocumentManagement.routeSearch')" allow-clear>
              <template #prefix><AIcon type="SearchOutlined" aria-hidden="true" /></template>
            </a-input>
            <AutoTree
              block-node
              :show-line="{ showLeafIcon: false }"
              :tree-data="treeData"
              :selected-keys="[scope]"
              :expanded-keys="expandedKeys"
              @expand="onExpand"
              @select="selectScope($event); if (compact) closePanel()"
            />
          </template>
        </aside>
      </template>
      <template #end="{ collapsed, toggle, startId }">
        <section class="document-list">
          <a-skeleton v-if="!loaded && loading" active :paragraph="{ rows: 8 }" />
          <a-alert v-else-if="failed || tableError" type="error" show-icon :message="t('DocumentManagement.loadFailed')">
            <template #action>
              <a-button size="small" @click="retry">{{ t('DocumentManagement.retry') }}</a-button>
            </template>
          </a-alert>
          <template v-else-if="loaded">
            <div class="document-list__heading">
              <PanelCollapseButton :collapsed="collapsed" :aria-controls="startId" @toggle="toggle" />
              <a-flex vertical :gap="4" class="document-list__title">
                <strong>{{ title }}</strong>
                <a-typography-text v-if="routePath" type="secondary">{{ routePath }}</a-typography-text>
              </a-flex>
              <a-typography-text type="secondary">{{ t('DocumentManagement.count', { count: filteredRows.length }) }}</a-typography-text>
            </div>
            <a-alert v-if="scope === 'all'" type="info" show-icon :message="t('DocumentManagement.usageHint')" />
            <ResponsiveToolbar>
              <template #search>
                <ConditionFilter v-model="terms" :fields="fields" :placeholder="t('DocumentManagement.search')" />
              </template>
              <template #actions>
                <BatchDropdown v-model:isCheck="isCheck" :actions="batchActions" />
              </template>
            </ResponsiveToolbar>
            <JProTable
              class="document-list__body"
              mode="TABLE"
              :columns="columns"
              :request="queryRows"
              :params="tableParams"
              row-key="id"
              :row-selection="rowSelection"
              :scroll="{ x: 820 }"
              :alert-show="false"
              :body-style="{ padding: 0, background: 'transparent' }"
              @request-error="tableError = true"
            >
              <template #name="row"><j-ellipsis>{{ row.name }}</j-ellipsis></template>
              <template #configured="row">
                <StatusTag
                  :bordered="false"
                  :status="row.configured && row.enabled ? 'success' : 'default'"
                  :text="t(!row.configured ? 'DocumentManagement.missing' : row.enabled ? 'DocumentManagement.enabled' : 'DocumentManagement.disabled')"
                />
              </template>
              <template #action="row">
                <TableActions>
                  <TableActionsItem common>
                    <j-permission-button
                      type="link"
                      :disabled="Boolean(updating)"
                      has-permission="system/DocumentManagement:save"
                      :tooltip="{ title: t(row.configured ? 'DocumentManagement.edit' : 'DocumentManagement.configure') }"
                      @click="edit(row)"
                    >
                      <AIcon type="EditOutlined" />
                    </j-permission-button>
                  </TableActionsItem>
                  <TableActionsItem v-if="row.configured">
                    <j-permission-button
                      type="text"
                      :loading="updating === row.id"
                      :disabled="Boolean(updating)"
                      has-permission="system/DocumentManagement:save"
                      @click="toggleEnabled(row)"
                    >
                      <template #icon><AIcon :type="row.enabled ? 'StopOutlined' : 'PlayCircleOutlined'" /></template>
                      {{ t(row.enabled ? 'DocumentManagement.disable' : 'DocumentManagement.enable') }}
                    </j-permission-button>
                  </TableActionsItem>
                  <TableActionsItem v-if="row.configured" :close-on-click="false">
                    <DocumentHelp placement="left" :width="420">
                      <span>{{ t('DocumentManagement.preview') }}</span>
                      <template #content>
                        <MarkdownPreview v-if="previewContent(row).trim()" :content="previewContent(row)" />
                        <a-typography-text v-else type="secondary">{{ t('DocumentManagement.emptyDescription') }}</a-typography-text>
                      </template>
                    </DocumentHelp>
                  </TableActionsItem>
                </TableActions>
              </template>
              <template #emptyText>
                <div>
                  <CloudEmpty v-if="loaded && !loading && !failed" :search="terms" :description="terms.length ? undefined : t('DocumentManagement.emptyPoints')" />
                </div>
              </template>
            </JProTable>
          </template>
        </section>
      </template>
    </ResponsiveSplitter>
  </FullPage>
  <JlDrawerShell
    :open="Boolean(current)"
    :title="t('DocumentManagement.configureTitle')"
    :width="800"
    :content-wrapper-style="{ maxWidth: 'min(800px, calc(100vw - 48px))' }"
    :closable="!saving"
    :mask-closable="false"
    destroy-on-close
    @update:open="onDrawerOpenChange"
  >
    <template v-if="current">
      <a-typography-title :level="5">{{ current.name }}</a-typography-title>
      <a-descriptions :column="1" size="small">
        <a-descriptions-item :label="t('DocumentManagement.page')">{{ current.page }}</a-descriptions-item>
        <a-descriptions-item :label="t('DocumentManagement.code')">{{ current.code }}</a-descriptions-item>
        <a-descriptions-item :label="t('DocumentManagement.key')">{{ current.key }}</a-descriptions-item>
      </a-descriptions>
      <a-divider />
      <a-form layout="vertical">
        <a-form-item :label="t('DocumentManagement.enableStatus')" :help="t('DocumentManagement.enableHint')">
          <a-switch v-model:checked="draftEnabled" :disabled="saving" :checked-children="t('DocumentManagement.enabled')" :un-checked-children="t('DocumentManagement.disabled')" />
        </a-form-item>
        <a-form-item :label="t('DocumentManagement.description')" :help="t('DocumentManagement.markdownHint')">
          <a-tabs v-model:active-key="activeLanguage" size="small">
            <a-tab-pane v-for="language in languages" :key="language.value" :tab="language.label" :disabled="saving">
              <MarkdownEditor :model-value="draftContent(language.value)" :sanitize="sanitizeHelpMarkdown" :disabled="saving" :show-upload-file-toolbar="false" :rows="8" :toolbars="toolbars" @update:model-value="updateDraft(language.value, $event)" />
            </a-tab-pane>
          </a-tabs>
        </a-form-item>
      </a-form>
      <div class="help-preview">
        <a-typography-text strong>{{ t('DocumentManagement.helperPreview') }}</a-typography-text>
        <div class="help-preview__sample">
          <span>{{ current.name }}</span>
          <DocumentHelp placement="topLeft" :width="420">
            <template #content>
              <MarkdownPreview v-if="draft.trim()" :content="draft" />
              <a-typography-text v-else type="secondary">{{ t('DocumentManagement.emptyDescription') }}</a-typography-text>
            </template>
          </DocumentHelp>
        </div>
      </div>
      <a-alert v-if="saveFailed" type="error" show-icon :message="t('DocumentManagement.saveFailed')" />
    </template>
    <template #foot>
      <a-button :disabled="saving" @click="close">{{ t('DocumentManagement.cancel') }}</a-button>
      <j-permission-button type="primary" :loading="saving" has-permission="system/DocumentManagement:save" @click="save">
        {{ t('DocumentManagement.save') }}
      </j-permission-button>
    </template>
  </JlDrawerShell>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import FullPage from '@jetlinks-web-core/layout/FullPage.vue'
import ResponsiveToolbar from '@jetlinks-web-core/components/ResponsiveToolbar'
import { onlyMessage } from '@jetlinks-web-core/utils'
import { PanelCollapseButton, ResponsiveSplitter } from '@jetlinks-web-core/components'
import AutoTree from '@jetlinks-web-core/components/AutoTree/index.vue'
import BatchDropdown from '@jetlinks-web-core/components/BatchDropdown/index.vue'
import ConditionFilter, { type ConditionFieldSchema } from '@jetlinks-web-core/components/ConditionFilter'
import JlDrawerShell from '@jetlinks-web-core/components/JlDrawerShell/index.vue'
import DocumentHelp from '@jetlinks-web-core/components/DocumentHelp'
import MarkdownPreview from '@jetlinks-web-core/components/DocumentHelp/MarkdownPreview.vue'
import MarkdownEditor from '@jetlinks-web-core/components/MarkdownEditor/index.vue'
import { sanitizeHelpMarkdown } from '@jetlinks-web-core/utils/documentHelpMarkdown'

import { useDocumentManagement } from './useDocumentManagement'

defineOptions({ name: 'DocumentManagement' })

const { t } = useI18n()
const tableError = ref(false)
function retry() {
  if (tableError.value) tableError.value = false
  else void load()
}
const { rows, filteredRows, scope, routeKeyword, terms, nodes, title, routePath, loading, failed, loaded,
  current, draft, activeLanguage, languages, draftContent, updateDraft, previewContent, draftEnabled, saving, updating,
  selectedKeys, saveFailed, load, edit, close, save, toggleEnabled, batchToggle } = useDocumentManagement(onlyMessage)
const tableParams = computed(() => ({
  scope: scope.value,
  terms: terms.value,
  rows: filteredRows.value,
}))

type ScopeNode = { key: string; title: string; count: number; children?: ScopeNode[] }
type DisplayNode = { key: string; title: string; children?: DisplayNode[] }
function displayNodes(items: ScopeNode[]): DisplayNode[] {
  return items.filter(node => !node.key.startsWith('point:')).map(node => {
    const children = displayNodes(node.children || [])
    return { key: node.key,
      title: loaded.value && !failed.value ? `${node.title} (${node.count})` : node.title,
      children: children.length ? children : undefined,
    }
  })
}
const treeData = computed(() => displayNodes(nodes.value))
const expandedKeys = ref<string[]>([])
function onExpand(keys: (string | number)[]) { expandedKeys.value = keys.map(String) }
function branchKeys(items: DisplayNode[]): string[] {
  return items.flatMap(node => node.children?.length ? [node.key, ...branchKeys(node.children)] : [])
}
watch(routeKeyword, value => { if (value.trim()) expandedKeys.value = branchKeys(treeData.value) })
const configuredCount = computed(() => rows.value.filter(row => row.configured).length)
const selectedConfiguredCount = computed(() => rows.value.filter(row => row.configured && selectedKeys.value.includes(row.id)).length)
const isCheck = ref(false)
const batchActions = computed(() => [
  { key: 'enableConfigured', text: t('DocumentManagement.enableConfigured'), icon: 'CheckCircleOutlined',
    permission: 'system/DocumentManagement:save', disabled: Boolean(updating.value) || !configuredCount.value,
    onClick: () => batchToggle(true, true) },
  { key: 'enable', text: t('DocumentManagement.batchEnable'), icon: 'CheckOutlined',
    permission: 'system/DocumentManagement:save', disabled: Boolean(updating.value),
    selected: {
      get disabled() { return Boolean(updating.value) || !selectedConfiguredCount.value },
      onClick: () => batchToggle(true),
    } },
  { key: 'disable', text: t('DocumentManagement.batchDisable'), icon: 'StopOutlined',
    permission: 'system/DocumentManagement:save', disabled: Boolean(updating.value),
    selected: {
      get disabled() { return Boolean(updating.value) || !selectedConfiguredCount.value },
      onClick: () => batchToggle(false),
    } },
])
const rowSelection = computed(() => isCheck.value ? {
  selectedRowKeys: selectedKeys.value,
  onChange: (keys: (string | number)[]) => { selectedKeys.value = keys.map(String) },
  getCheckboxProps: (row: { configured: boolean }) => ({ disabled: !row.configured || Boolean(updating.value) }),
} : undefined)
watch(isCheck, value => { if (!value) selectedKeys.value = [] })
watch([scope, terms], () => { selectedKeys.value = [] }, { deep: true })
const toolbars: NonNullable<InstanceType<typeof MarkdownEditor>['$props']['toolbars']> = ['bold', 'italic', 'title', 'unorderedList', 'orderedList', 'quote', 'link', 'table', 'revoke', 'next', '=', 'preview']
const columns = computed(() => [
  { title: t('DocumentManagement.position'), dataIndex: 'name', key: 'name', scopedSlots: true, width: 160 },
  { title: t('DocumentManagement.key'), dataIndex: 'key', key: 'key', width: 220 },
  { title: t('DocumentManagement.page'), dataIndex: 'page', key: 'page', width: 140 },
  { title: t('DocumentManagement.status'), dataIndex: 'configured', key: 'configured', scopedSlots: true, width: 100 },
  { title: t('DocumentManagement.actions'), dataIndex: 'action', key: 'action', scopedSlots: true, fixed: 'right', width: 112 },
])
const fields = computed<ConditionFieldSchema[]>(() => ['name', 'page', 'key'].map(dataIndex => ({
  title: t(`DocumentManagement.${dataIndex === 'name' ? 'position' : dataIndex}`), dataIndex,
  search: { type: 'string', termTypeOptions: ['like', 'eq'] },
})))
function onDrawerOpenChange(open: boolean) { if (!open) close() }
function selectScope(keys: (string | number)[]) { if (keys.length) scope.value = String(keys[0]) }
async function queryRows(params: { pageIndex?: number; pageSize?: number }) {
  const pageIndex = params.pageIndex || 0, pageSize = params.pageSize || 12
  return { success: true, result: { data: filteredRows.value.slice(pageIndex * pageSize, (pageIndex + 1) * pageSize), total: filteredRows.value.length, pageIndex, pageSize } }
}
</script>

<style scoped lang="less">
.document-scope,
.document-list {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  height: 100%;
  min-height: 0;
  min-width: 0;
  overflow: hidden;
  overscroll-behavior: contain;
}

.document-scope {
  padding-inline-end: var(--space-4);

  > strong {
    font-size: var(--fs-16);
    line-height: var(--lh-snug);
  }
}

.document-list {
  padding-inline-start: var(--space-4);

  &__heading {
    display: flex;
    align-items: center;
    gap: var(--space-3);
    font-variant-numeric: tabular-nums;
  }

  &__title {
    flex: 1;
    min-width: 0;
    overflow-wrap: anywhere;
  }

  &__body {
    flex: 1 1 0;
    min-height: 0;
    min-width: 0;
    overflow: hidden;
    overscroll-behavior: contain;
  }
}

.help-preview {
  margin-block: var(--space-6);

  &__sample {
    display: flex;
    align-items: center;
    gap: var(--space-1);
    margin-top: var(--space-3);
    padding: var(--space-4);
    background: var(--canvas);
    border-radius: var(--r-2);
  }
}
</style>
