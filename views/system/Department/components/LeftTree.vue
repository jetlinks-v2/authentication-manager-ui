<template>
  <SplitterPane
    class="department-org-sidebar"
    :scroll="false"
    :padding="0"
    :aria-label="$t('Department.organization.title')"
    :aria-busy="loading || countsLoading || undefined"
  >
    <template #header>
      <div class="department-org-sidebar__header">
        <div class="department-org-sidebar__heading">
          <h2 class="department-org-sidebar__title">{{ $t('Department.organization.title') }}</h2>
          <span v-if="treeLoaded" class="department-org-sidebar__total">{{ organizationCount }}</span>
        </div>
        <div class="department-org-sidebar__header-actions">
          <a-dropdown :trigger="['click']" placement="bottomRight">
            <a-tooltip :title="$t('Department.organization.more')">
              <a-button
                class="department-org-sidebar__icon-btn"
                type="text"
                size="small"
                :loading="exporting"
                :aria-label="$t('Department.organization.more')"
              >
                <template #icon><AIcon type="EllipsisOutlined" aria-hidden="true" /></template>
              </a-button>
            </a-tooltip>
            <template #overlay>
              <a-menu @click="handleHeaderMenuClick">
                <a-menu-item key="import" :disabled="!canAddOrganization">
                  <AIcon type="ImportOutlined" /> {{ $t('Department.organization.importOrganizations') }}
                </a-menu-item>
                <a-menu-divider />
                <a-menu-item key="export-xlsx" :disabled="!sourceTree.length || exporting">
                  <AIcon type="ExportOutlined" /> {{ $t('Department.organization.exportOrganizations') }} (XLSX)
                </a-menu-item>
                <a-menu-item key="export-csv" :disabled="!sourceTree.length || exporting">
                  <AIcon type="ExportOutlined" /> {{ $t('Department.organization.exportOrganizations') }} (CSV)
                </a-menu-item>
              </a-menu>
            </template>
          </a-dropdown>
          <slot name="header-action" />
        </div>
      </div>
    </template>

    <div class="department-org-sidebar__body">
      <nav class="department-org-sidebar__shortcuts" :aria-label="$t('Department.organization.all')">
        <a-button
          class="department-org-sidebar__shortcut"
          type="text"
          block
          :class="{ 'is-selected': selectedKeys[0] === ALL }"
          :aria-pressed="selectedKeys[0] === ALL"
          @click="onSelect([ALL])"
        >
          <span class="department-org-sidebar__shortcut-row">
            <ObjectTypeIcon type-id="org" class="department-org-sidebar__shortcut-icon" />
            <span class="department-org-sidebar__shortcut-label">{{ $t('Department.organization.all') }}</span>
            <span
              v-if="totalPeople !== undefined"
              class="department-org-sidebar__count"
              :class="{ 'is-zero': totalPeople === 0 }"
            >
              {{ totalPeople }}
            </span>
            <SkeletonText v-else-if="countsLoading" :width="24" />
          </span>
        </a-button>
      </nav>

      <a-skeleton
        v-if="loading && !treeLoaded"
        class="department-org-sidebar__skeleton"
        active
        :title="false"
        :paragraph="{ rows: 8 }"
      />
      <a-alert
        v-else-if="loadError"
        class="department-org-sidebar__alert"
        type="error"
        show-icon
        :message="$t('projectWorkbench.common.loadFailed')"
      >
        <template #action>
          <a-button size="small" :loading="loading" @click="getTree()">
            {{ $t('ProjectApplication.list.retry') }}
          </a-button>
        </template>
      </a-alert>
      <NavigationTree
        v-else
        class="department-org-sidebar__tree"
        searchable
        :tree-data="displayTree"
        :field-names="{ key: 'id', title: 'name', children: 'children' }"
        :search-placeholder="$t('components.LeftTree.755653-0')"
        :search-label="$t('components.LeftTree.755653-0')"
        :get-search-text="getOrganizationSearchText"
        :selected-keys="treeSelectedKeys"
        v-model:expanded-keys="expandedKeys"
        :default-expand-depth="2"
        @select="onSelect"
      >
        <template #title="node">
          <span class="department-org-sidebar__node-title">
            <AIcon v-if="node.isUnassigned" type="UserOutlined" class="department-org-sidebar__node-icon" />
            <ObjectTypeIcon v-else type-id="org" class="department-org-sidebar__node-icon" />
            <span class="department-org-sidebar__node-name">{{ node.name }}</span>
          </span>
        </template>
        <template #node-meta="node">
          <template v-if="node.isUnassigned">
            <span
              v-if="unassignedPeople !== undefined"
              class="department-org-sidebar__count"
              :class="{ 'is-zero': unassignedPeople === 0 }"
            >
              {{ unassignedPeople }}
            </span>
            <SkeletonText v-else-if="countsLoading" :width="20" />
          </template>
          <template v-else>
            <span
              v-if="counts[String(node.id)] !== undefined"
              class="department-org-sidebar__count"
              :class="{ 'is-zero': counts[String(node.id)] === 0 }"
            >
              {{ counts[String(node.id)] }}
            </span>
            <SkeletonText v-else-if="countsLoading" :width="20" />
          </template>
        </template>
        <template #node-suffix="node">
          <OrganizationRowActions
            v-if="!node.isUnassigned"
            :name="String(node.name ?? '')"
            :can-add-child="Number(node.level ?? 0) < 8"
            @action="runRowAction($event, node)"
          />
        </template>
        <template #node-menu="node">
          <OrganizationNodeMenu
            v-if="!node.isUnassigned"
            :can-add-child="Number(node.level ?? 0) < 8"
            @action="runRowAction($event, node)"
          />
        </template>
        <template #empty>
          <CloudEmpty :description="$t('NavigationTree.noMatches')" />
        </template>
      </NavigationTree>
    </div>

    <template #footer>
      <j-permission-button
        class="department-org-sidebar__create"
        :has-permission="`${permission}:add`"
        block
        @click="openDialog()"
      >
        <template #icon><AIcon type="PlusOutlined" /></template>
        {{ $t('Department.organization.newOrganization') }}
      </j-permission-button>
    </template>

    <!-- 编辑弹窗 -->
    <Save
      v-if="visible"
      :tree-data="sourceTree"
      :data="current"
      @save="onSave"
      @close="visible = false"
    />
    <DirectoryImportDialog
      v-if="batchImportVisible"
      kind="organization"
      @close="batchImportVisible = false"
      @saved="getTree()"
    />
  </SplitterPane>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { NavigationTree, SplitterPane } from '@jetlinks-web-core/components'
import SkeletonText from '@jetlinks-web-core/components/SkeletonText'
import ObjectTypeIcon from '@jetlinks-web-core/components/IconValue/ObjectTypeIcon.vue'
import { getTreeData_api, delDepartment_api } from '@authentication-manager-ui/api/system/department'
import { onlyMessage } from '@jetlinks-web-core/utils'
import { Modal } from 'ant-design-vue'
import { cloneDeep, omit } from 'lodash-es'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { usePermission, useTabSaveSuccessBack } from '@jetlinks-web-core/hooks'
import { queryOrgPersonCounts, queryPersons, type PersonOrganization } from '@authentication-manager-ui/api/system/person'
import type { SheetFormat } from '@authentication-manager-ui/api/system/directoryImport'
import Save from './Save.vue'
import OrganizationRowActions from './OrganizationRowActions.vue'
import OrganizationNodeMenu, { type OrganizationNodeAction } from './OrganizationNodeMenu.vue'
import DirectoryImportDialog from './DirectoryImportDialog.vue'
import { personPermissions } from '../person/permissions'
import { downloadSheet } from '../directoryFiles'
import { ALL_ORGANIZATIONS_KEY as ALL, UNASSIGNED_ORGANIZATION_KEY as UNASSIGNED } from '../person/personDetailNavigation'

defineOptions({ name: 'LeftTree' })

const { t: $t } = useI18n()
const permission = 'system/Department'
const { hasPerm: canViewPeople } = usePermission(personPermissions.view)
const { hasPerm: canAddOrganization } = usePermission(`${permission}:add`)
const route = useRoute()
const listRouteName = route.name
const save = route.query.save

const emits = defineEmits<{
  change: [scope: { id: string; title: string; unassigned: boolean; ids: string[]; size: number }]
  tree: [nodes: PersonOrganization[]]
  view: [org: { id: string; name: string }]
  selected: [key: string | undefined]
}>()

const loading = ref(true)
const loadError = ref(false)
const treeLoaded = ref(false)
const sourceTree = ref<any[]>([])
const treeMap = new Map<string, any>()
const organizationCount = ref(0)

// 「未分配组织」始终位于树节点最末尾，供管理员在组织树末位直接定位未分配成员。
const displayTree = computed(() => [
  ...sourceTree.value,
  {
    id: UNASSIGNED,
    name: $t('Department.organization.unassigned'),
    isLeaf: true,
    isUnassigned: true,
  },
])

const selectedKeys = ref<(string | number)[]>([typeof route.query.id === 'string' ? route.query.id : ALL])
const treeSelectedKeys = computed(() => (selectedKeys.value[0] === ALL ? [] : selectedKeys.value))
const expandedKeys = ref<(string | number)[]>([])
let branchKeys = new Set<string>()
const countsLoading = ref(false)
const counts = ref<Record<string, number>>({})
const totalPeople = ref<number>()
const unassignedPeople = ref<number>()

const visible = ref(false)
const batchImportVisible = ref(false)
const current = ref<any>({})
const exporting = ref(false)
const { onBack } = useTabSaveSuccessBack()

function getOrganizationSearchText(node: Record<string, any>) {
  return [node.name, node.code].filter(Boolean).join(' ')
}

function handleTreeMap(nodes: any[]) {
  if (!Array.isArray(nodes)) return
  for (const item of nodes) {
    treeMap.set(item.id, omit(cloneDeep(item), ['children']))
    if (Array.isArray(item.children) && item.children.length) {
      handleTreeMap(item.children)
    }
  }
}

const expandParentNodes = (targetId: string) => {
  if (!targetId || !treeMap.has(targetId)) return []
  const expandKeys: string[] = []
  let currentNode = treeMap.get(targetId)
  while (currentNode && currentNode.parentId) {
    expandKeys.push(currentNode.parentId)
    currentNode = treeMap.get(currentNode.parentId)
  }
  return expandKeys
}

let treeRevision = 0
const getTree = (cb?: () => void) => {
  const currentRequest = ++treeRevision
  loading.value = true
  loadError.value = false
  const params = {
    paging: false,
    sorts: [{ name: 'sortIndex', order: 'asc' }, { name: 'createTime', order: 'asc' }],
  } as any
  getTreeData_api(params)
    .then((resp: any) => {
      if (currentRequest !== treeRevision) return
      if (!resp.success || !Array.isArray(resp.result)) {
        loadError.value = true
        return
      }
      sourceTree.value = resp.result
      treeMap.clear()
      handleTreeMap(resp.result)
      organizationCount.value = treeMap.size
      treeLoaded.value = true

      const nextBranches = new Set<string>()
      for (const node of treeMap.values()) {
        if (treeMap.has(node.parentId)) nextBranches.add(node.parentId)
      }
      const retained = expandedKeys.value.filter((key) => nextBranches.has(String(key)))
      const newlyAdded = [...nextBranches].filter((key) => !branchKeys.has(key))
      if (!branchKeys.size && !retained.length) {
        expandedKeys.value = resp.result.filter((item: any) => item.children?.length).map((item: any) => item.id)
      } else {
        expandedKeys.value = [...retained, ...newlyAdded]
      }
      branchKeys = nextBranches

      applyRouteSelection()
      emits('tree', sourceTree.value)
      emitScope()
      void refreshCounts()
      cb?.()
    })
    .catch(() => {
      if (currentRequest === treeRevision) loadError.value = true
    })
    .finally(() => {
      if (currentRequest === treeRevision) loading.value = false
    })
}

const delDepartment = (id: string) =>
  delDepartment_api(id)
    .then((resp: { success?: boolean }) => {
      if (!resp?.success) {
        onlyMessage($t('Department.organization.deleteFailed'), 'error')
        return
      }
      onlyMessage($t('components.LeftTree.755653-6'))
      getTree(() => {
        if (selectedKeys.value.includes(id)) {
          selectedKeys.value = [ALL]
          emits('selected', undefined)
        }
      })
    })
    .catch(() => {
      onlyMessage($t('Department.organization.deleteFailed'), 'error')
    })

function resolveOrganizationNode(node: Record<string, any>) {
  const id = String(node.id ?? node.key ?? '')
  return node.dataRef ?? treeMap.get(id) ?? node
}

function runRowAction(action: OrganizationNodeAction, node: Record<string, any>) {
  const data = resolveOrganizationNode(node)
  if (!data?.id || data.isUnassigned) return
  if (action === 'view') {
    emits('view', { id: data.id, name: data.name })
  } else if (action === 'edit') {
    openDialog(data)
  } else if (action === 'add') {
    openDialog({ ...data, id: '', parentId: data.id })
  } else {
    Modal.confirm({
      title: $t('components.LeftTree.755653-5'),
      okType: 'danger',
      onOk: () => delDepartment(data.id),
    })
  }
}

const onSave = async (id: string) => {
  visible.value = false
  current.value = {}
  const isTabBack = await onBack(id)
  if (!isTabBack) {
    getTree()
  }
}

const openDialog = (row: any = {}) => {
  let sortIndex = row.sortIndex || 1
  if (!row.id) {
    const children: any[] = row.parentId ? row.children : sourceTree.value
    const indices = children?.length > 0 ? children.map((item) => item.sortIndex || 0) : [0]
    sortIndex = Math.max(...indices) + 1
  }
  current.value = { ...row, sortIndex }
  visible.value = true
}

const onSelect = (val: (string | number)[]) => {
  if (!val.length || val[0] === selectedKeys.value[0]) return
  selectedKeys.value = val
  emits('selected', val[0] === ALL ? undefined : String(val[0]))
}

function applyRouteSelection() {
  if (route.name !== listRouteName) return
  const key = typeof route.query.id === 'string' ? route.query.id : ALL
  const next = key === UNASSIGNED || !treeLoaded.value || treeMap.has(key) ? key : ALL
  if (selectedKeys.value[0] === next) return
  selectedKeys.value = [next]
  if (treeMap.has(next)) {
    expandedKeys.value = [...new Set([...expandedKeys.value, ...expandParentNodes(next)])]
  }
}

function emitScope() {
  const key = String(selectedKeys.value[0] ?? ALL)
  const unassigned = key === UNASSIGNED
  const id = treeMap.has(key) ? key : ''
  const ids = id ? [id, ...[...treeMap.keys()].filter((other) => expandParentNodes(other).includes(id))] : []
  emits('change', {
    id,
    unassigned,
    ids,
    size: id ? ids.length : treeMap.size,
    title: id
      ? treeMap.get(id).name
      : $t(unassigned ? 'Department.organization.unassigned' : 'Department.organization.all'),
  })
}

let countRevision = 0
async function refreshCounts() {
  const revision = ++countRevision
  const ids = [...treeMap.keys()]
  countsLoading.value = canViewPeople.value
  if (!canViewPeople.value) {
    counts.value = {}
    totalPeople.value = unassignedPeople.value = undefined
    return
  }
  const batches = Array.from(
    { length: Math.ceil(ids.length / 200) },
    (_, index) => ids.slice(index * 200, index * 200 + 200),
  )
  const [all, unassigned, ...organizations] = await Promise.all([
    queryPersons({ departed: false }, { pageSize: 1 }).then((result) => result.result.total).catch(() => undefined),
    queryPersons({ departed: false, unassigned: true }, { pageSize: 1 }).then((result) => result.result.total).catch(() => undefined),
    ...batches.map((batch) => queryOrgPersonCounts(batch).then((result) => (result.success ? result.result : {})).catch(() => ({}))),
  ])
  if (revision !== countRevision) return
  countsLoading.value = false
  totalPeople.value = all
  unassignedPeople.value = unassigned
  counts.value = Object.assign({}, ...organizations)
}

async function exportOrganizations(format: SheetFormat) {
  if (exporting.value || !sourceTree.value.length) return
  exporting.value = true
  try {
    await downloadSheet('organization', format, false)
  } catch {
    onlyMessage($t('Department.sheet.downloadFailed'), 'error')
  } finally {
    exporting.value = false
  }
}

function handleHeaderMenuClick({ key }: { key: string | number }) {
  if (key === 'import' && canAddOrganization.value) {
    batchImportVisible.value = true
  } else if (key === 'export-xlsx') {
    void exportOrganizations('xlsx')
  } else if (key === 'export-csv') {
    void exportOrganizations('csv')
  }
}

watch(selectedKeys, emitScope, { immediate: true })
watch(() => [route.name, route.query.id], applyRouteSelection)
watch(canViewPeople, () => void refreshCounts())
defineExpose({ refreshCounts })

onMounted(() => {
  getTree(save ? openDialog : undefined)
})

onUnmounted(() => {
  treeRevision++
  countRevision++
})
</script>

<style lang="less" scoped>
.department-org-sidebar {
  --department-sidebar-pad-x: var(--space-3);
  --splitter-pane-header-padding: var(--space-3) var(--department-sidebar-pad-x) var(--space-2) var(--space-4);
  --splitter-pane-footer-padding: var(--space-3) var(--department-sidebar-pad-x);
  height: 100%;
  min-height: 0;
  overflow: hidden;
}

.department-org-sidebar__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
  width: 100%;
  min-width: 0;
}

.department-org-sidebar__heading {
  display: flex;
  align-items: baseline;
  gap: var(--space-2);
  min-width: 0;
}

.department-org-sidebar__title {
  margin: 0;
  font-size: var(--fs-15);
  font-weight: 600;
  color: var(--shell-ink-1);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.department-org-sidebar__total {
  flex: none;
  font-size: var(--fs-12);
  color: var(--shell-ink-muted);
  font-variant-numeric: tabular-nums;
}

.department-org-sidebar__header-actions {
  display: inline-flex;
  align-items: center;
  gap: var(--space-1);
  flex: none;
}

.department-org-sidebar__icon-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  padding: 0;
  color: var(--shell-ink-2);
}

.department-org-sidebar__body {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  flex: 1 1 0;
  min-height: 0;
  overflow: hidden;
}

.department-org-sidebar__shortcuts {
  flex: none;
  padding: 0 var(--department-sidebar-pad-x);
}

.department-org-sidebar__shortcut.ant-btn.ant-btn-text.ant-btn-block {
  display: block;
  height: 36px;
  padding-inline: var(--space-3);
  border-radius: var(--r-4);
  color: var(--shell-ink-2);
  text-align: start;
}

.department-org-sidebar__shortcut.is-selected,
.department-org-sidebar__shortcut.is-selected:is(:hover, :active) {
  color: var(--shell-ink-1);
  font-weight: 600;
  background: var(--shell-tree-selected-bg);
}

.department-org-sidebar__shortcut-row {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  width: 100%;
  min-width: 0;
}

.department-org-sidebar__shortcut-icon,
.department-org-sidebar__node-icon {
  flex: none;
  color: var(--shell-ink-muted);
}

.department-org-sidebar__shortcut.is-selected .department-org-sidebar__shortcut-icon {
  color: var(--shell-ink-2);
}

.department-org-sidebar__shortcut-label {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.department-org-sidebar__skeleton,
.department-org-sidebar__alert {
  margin-inline: var(--department-sidebar-pad-x);
}

.department-org-sidebar__tree {
  flex: 1 1 0;
  min-height: 0;
  margin-inline: var(--department-sidebar-pad-x);
}

.department-org-sidebar__node-title {
  display: inline-flex;
  align-items: center;
  gap: var(--space-1);
  min-width: 0;
  max-width: 100%;
}

.department-org-sidebar__node-name {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.department-org-sidebar__count {
  flex: none;
  min-width: 24px;
  text-align: end;
  font-size: var(--fs-12);
  color: var(--shell-ink-muted);
  font-variant-numeric: tabular-nums;
}

.department-org-sidebar__count.is-zero {
  color: var(--shell-btn-disabled-ink);
}

.department-org-sidebar__create {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
}
</style>
