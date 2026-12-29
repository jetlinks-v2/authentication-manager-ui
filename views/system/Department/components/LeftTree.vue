<template>
  <div class="left-tree-contain">
    <div class="organization-tree-toolbar">
      <a-input v-model:value="searchValue" @change="onSearch" :placeholder="$t('components.LeftTree.755653-0')" allow-clear>
        <template #suffix><AIcon type="SearchOutlined" /></template>
      </a-input>
      <j-permission-button class="organization-tree-action" type="text" shape="circle" :has-permission="`${permission}:add`"
        :tooltip="{ title: $t('Department.organization.importOrganizations'), trigger: ['hover', 'focus'] }"
        :aria-label="$t('Department.organization.importOrganizations')" @click="batchImportVisible = true">
        <template #icon><AIcon type="ImportOutlined" /></template>
      </j-permission-button>
      <a-dropdown :trigger="['click']" :disabled="!sourceTree.length || exporting">
        <a-tooltip :title="$t('Department.organization.exportOrganizations')" :trigger="['hover', 'focus']">
          <a-button class="organization-tree-action" type="text" shape="circle" :disabled="!sourceTree.length"
            :loading="exporting" :aria-label="$t('Department.organization.exportOrganizations')">
            <template #icon><AIcon type="ExportOutlined" /></template>
          </a-button>
        </a-tooltip>
        <template #overlay>
          <a-menu>
            <a-menu-item key="xlsx" @click="exportOrganizations('xlsx')">XLSX</a-menu-item>
            <a-menu-item key="csv" @click="exportOrganizations('csv')">CSV</a-menu-item>
          </a-menu>
        </template>
      </a-dropdown>
    </div>
    <a-button class="organization-scope" type="text" :class="{ 'organization-scope--active': selectedKeys[0] === ALL }"
      @click="onSelect([ALL])">
      <template #icon><ObjectTypeIcon type-id="org" /></template>
      {{ $t('Department.organization.all') }}
      <span v-if="totalPeople !== undefined" class="organization-count">{{ totalPeople }}</span>
      <SkeletonText v-else-if="countsLoading" :width="24" />
    </a-button>
    <div class="tree" ref="treeContainer">
      <a-skeleton v-if="loading && !treeLoaded" active :paragraph="{ rows: 8 }" />
      <a-alert v-else-if="loadError" type="error" show-icon :message="$t('projectWorkbench.common.loadFailed')">
        <template #action>
          <a-button size="small" :loading="loading" @click="getTree()">{{ $t('ProjectApplication.list.retry') }}</a-button>
        </template>
      </a-alert>
      <template v-else>
        <a-tree
          :tree-data="displayTree"
          :selected-keys="selectedKeys"
          v-model:expandedKeys="expandedKeys"
          :fieldNames="{ key: 'id' }"
          :virtual="true"
          :height="treeHeight"
          @select="onSelect"
          block-node
        >
          <template #switcherIcon="{ expanded, isLeaf }">
            <AIcon v-if="!isLeaf" :type="expanded ? 'DownOutlined' : 'RightOutlined'" class="organization-switcher" />
          </template>
          <template #title="{ name, data }">
            <div v-if="data.id === UNASSIGNED" class="department-tree-item-content">
              <div class="title">
                <AIcon type="UserOutlined" class="title-icon" />
                <span>{{ $t('Department.organization.unassigned') }}</span>
              </div>
              <span v-if="unassignedPeople !== undefined" class="organization-count">{{ unassignedPeople }}</span>
              <SkeletonText v-else-if="countsLoading" :width="24" />
              <span class="organization-count-spacer" aria-hidden="true" />
            </div>
            <div v-else class="department-tree-item-content">
              <div class="title">
                <ObjectTypeIcon class="title-icon" type-id="org" />
                <j-ellipsis class="title-text">
                  {{ name }}
                </j-ellipsis>
              </div>
              <span v-if="counts[data.id] !== undefined" class="organization-count">{{ counts[data.id] }}</span>
              <SkeletonText v-else-if="countsLoading" :width="24" />
              <OrganizationRowActions :name="name" :can-add-child="data.level < 8" @action="runRowAction($event, data)" />
            </div>
          </template>
        </a-tree>
      </template>
    </div>
    <div class="left-tree-contain__footer">
      <j-permission-button :has-permission="`${permission}:add`" type="dashed" block @click="openDialog()">
        <AIcon type="PlusOutlined" /> {{ $t('Department.organization.newOrganization') }}
      </j-permission-button>
    </div>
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
  </div>
</template>

<script setup lang="ts">
import SkeletonText from '@jetlinks-web-core/components/SkeletonText'
import ObjectTypeIcon from '@jetlinks-web-core/components/IconValue/ObjectTypeIcon.vue'
import { getTreeData_api, delDepartment_api } from '@authentication-manager-ui/api/system/department'
import { onlyMessage } from '@jetlinks-web-core/utils'
import { Modal } from 'ant-design-vue'
import { debounce, cloneDeep, omit } from 'lodash-es'
import Save from './Save.vue'
import OrganizationRowActions from './OrganizationRowActions.vue'
import { useRoute } from 'vue-router'
import { ArrayToTree } from '../util'
import { useI18n } from 'vue-i18n';
import { useTabSaveSuccessBack } from '@jetlinks-web-core/hooks'
import { usePermission } from '@jetlinks-web-core/hooks'
import { queryOrgPersonCounts, queryPersons, type PersonOrganization } from '@authentication-manager-ui/api/system/person'
import { personPermissions } from '../person/permissions'
import DirectoryImportDialog from './DirectoryImportDialog.vue'
import { downloadSheet } from '../directoryFiles'
import type { SheetFormat } from '@authentication-manager-ui/api/system/directoryImport'
import { ALL_ORGANIZATIONS_KEY as ALL, UNASSIGNED_ORGANIZATION_KEY as UNASSIGNED } from '../person/personDetailNavigation'

defineOptions({ name: 'LeftTree' })

const { t: $t } = useI18n();
const permission = 'system/Department'
const { hasPerm: canViewPeople } = usePermission(personPermissions.view)
const route = useRoute();
const listRouteName = route.name

const save = route.query.save

const emits = defineEmits<{
  change: [scope: { id: string; title: string; unassigned: boolean; ids: string[]; size: number }]
  tree: [nodes: PersonOrganization[]]
  view: [org: { id: string; name: string }]
  selected: [key: string | undefined]
}>()
const searchValue = ref('') // 搜索内容
const loading = ref(true) // 数据加载状态
const loadError = ref(false)
const sourceTree = ref<any[]>([]) // 源数据
const treeMap = new Map() // 数据的map版本
const treeData = ref<any[]>([]) // 展示的数据
const displayTree = computed(() => [...treeData.value, { id: UNASSIGNED, isLeaf: true }])
const selectedKeys = ref<(string | number)[]>([typeof route.query.id === 'string' ? route.query.id : ALL])
let treeLoaded = false
const expandedKeys = ref<(string | number)[]>([])
let branchKeys = new Set<string>()
let expandedBeforeSearch: (string | number)[] | undefined
const countsLoading = ref(false)
const counts = ref<Record<string, number>>({})
const totalPeople = ref<number>()
const unassignedPeople = ref<number>()

// 弹窗
const visible = ref<boolean>(false)
//批量导入弹窗
const batchImportVisible = ref(false)
const current = ref<any>({})

const treeContainer = ref<HTMLElement>()
const treeHeight = ref<number>(400)

const { onBack } = useTabSaveSuccessBack()

// 计算树的高度
const calculateTreeHeight = () => {
  if (treeContainer.value) {
    const containerHeight = treeContainer.value.clientHeight
    treeHeight.value = containerHeight
  }
}

// 监听窗口大小变化
const resizeObserver = new ResizeObserver(() => {
  calculateTreeHeight()
})

// 获取数据
let treeRevision = 0
const getTree = (cb?: Function) => {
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
      treeLoaded = true
      const nextBranches = new Set<string>()
      for (const node of treeMap.values()) if (treeMap.has(node.parentId)) nextBranches.add(node.parentId)
      const nextExpanded = [...(expandedBeforeSearch ?? expandedKeys.value).filter(key => nextBranches.has(String(key))),
        ...[...nextBranches].filter(key => !branchKeys.has(key))]
      branchKeys = nextBranches
      expandedKeys.value = nextExpanded
      expandedBeforeSearch = undefined
      treeData.value = resp.result
      applyRouteSelection()
      applySearch()
      emits('tree', sourceTree.value)
      emitScope()
      void refreshCounts()
      cb && cb()
    })
    .catch(() => { if (currentRequest === treeRevision) loadError.value = true })
    .finally(() => {
      if (currentRequest === treeRevision) loading.value = false
    })
}
// 按名称筛选组织，并保留和展开命中节点的完整父级路径。
const onSearch = debounce(applySearch, 300)
function applySearch() {
  const key = searchValue.value.trim().toLowerCase()
  const treeArray = new Map()
  if (key) {
    expandedBeforeSearch ??= [...expandedKeys.value]
    const parentKeys = new Set<string>()
    treeMap.forEach((item) => {
      if (item.name.toLowerCase().includes(key) || item.code?.toLowerCase().includes(key)) {
        treeArray.set(item.id, item)
        expandParentNodes(item.id).forEach((parentId) => {
          const parent = treeMap.get(parentId)
          if (parent) {
            treeArray.set(parentId, parent)
            parentKeys.add(parentId)
          }
        })
      }
    })
    treeData.value = ArrayToTree(cloneDeep([...treeArray.values()]))
    expandedKeys.value = [...parentKeys]
  } else {
    treeData.value = sourceTree.value
    if (expandedBeforeSearch) expandedKeys.value = expandedBeforeSearch
    expandedBeforeSearch = undefined
  }
}

// 将树形数组转化为map形式，以便筛选时操作
function handleTreeMap(_data: any[]) {
  if (_data) {
    _data.map((item) => {
      treeMap.set(item.id, omit(cloneDeep(item), ['children']))
      if (item.children) {
        handleTreeMap(item.children)
      }
    })
  }
}

// 根据目标节点ID展开其所有父级节点
const expandParentNodes = (targetId: string) => {
  if (!targetId || !treeMap.has(targetId)) {
    return []
  }

  const expandKeys: string[] = []
  let currentNode = treeMap.get(targetId)

  // 向上查找所有父级节点
  while (currentNode && currentNode.parentId) {
    expandKeys.push(currentNode.parentId)
    currentNode = treeMap.get(currentNode.parentId)
  }

  return expandKeys
}
// 删除部门
const delDepartment = (id: string) =>
  delDepartment_api(id).then((resp: { success: boolean }) => {
    if (resp.success) {
      onlyMessage($t('components.LeftTree.755653-6'))
      getTree(() => {
        if(selectedKeys.value.includes(id)){
          selectedKeys.value = selectedKeys.value.filter(i => i !== id)
        }
      })
    }
  })

function runRowAction(action: 'view' | 'edit' | 'add' | 'delete', data: any) {
  if (action === 'view') emits('view', { id: data.id, name: data.name })
  else if (action === 'edit') openDialog(data)
  else if (action === 'add') openDialog({ ...data, id: '', parentId: data.id })
  else Modal.confirm({ title: $t('components.LeftTree.755653-5'), okType: 'danger', onOk: () => delDepartment(data.id) })
}

// 刷新
const onSave = async (id: string) => {
  visible.value = false
  current.value = {}

  const isTabBack = await onBack(id)
  if (!isTabBack) {
    getTree()
  }
}

const openDialog = (row: any = {}) => {
  // 计算默认排序值，为子列表中最大的排序值+1
  let sortIndex = row.sortIndex || 1
  if (!row.id) {
    let children = [] as any[]
    if (row.parentId) {
      children = row.children
    } else children = treeData.value
    const _index =
      children?.length > 0 ? children?.map((item) => item.sortIndex) : [0]
    sortIndex = Math.max(..._index) + 1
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
  const next = key === UNASSIGNED || !treeLoaded || treeMap.has(key) ? key : ALL
  if (selectedKeys.value[0] === next) return
  selectedKeys.value = [next]
  if (treeMap.has(next)) expandedKeys.value = [...new Set([...expandedKeys.value, ...expandParentNodes(next)])]
}

function emitScope() {
  const key = String(selectedKeys.value[0] ?? ALL)
  const unassigned = key === UNASSIGNED
  const id = treeMap.has(key) ? key : ''
  const ids = id ? [id, ...[...treeMap.keys()].filter(other => expandParentNodes(other).includes(id))] : []
  emits('change', { id, unassigned, ids, size: id ? ids.length : treeMap.size,
    title: id ? treeMap.get(id).name : $t(unassigned ? 'Department.organization.unassigned' : 'Department.organization.all') })
}

let countRevision = 0
async function refreshCounts() {
  const revision = ++countRevision
  const ids = [...treeMap.keys()] as string[]
  countsLoading.value = canViewPeople.value
  if (!canViewPeople.value) {
    counts.value = {}
    totalPeople.value = unassignedPeople.value = undefined
    return
  }
  const batches = Array.from({ length: Math.ceil(ids.length / 200) }, (_, index) => ids.slice(index * 200, index * 200 + 200))
  const [all, unassigned, ...organizations] = await Promise.all([
    queryPersons({ departed: false }, { pageSize: 1 }).then(result => result.result.total).catch(() => undefined),
    queryPersons({ departed: false, unassigned: true }, { pageSize: 1 }).then(result => result.result.total).catch(() => undefined),
    ...batches.map(batch => queryOrgPersonCounts(batch).then(result => result.success ? result.result : {}).catch(() => ({}))),
  ])
  if (revision !== countRevision) return
  countsLoading.value = false
  totalPeople.value = all
  unassignedPeople.value = unassigned
  counts.value = Object.assign({}, ...organizations)
}

const exporting = ref(false)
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

watch(selectedKeys, emitScope, { immediate: true })
watch(() => [route.name, route.query.id], applyRouteSelection)
watch(canViewPeople, () => void refreshCounts())
defineExpose({ refreshCounts })

onMounted(() => {
  getTree(save ? openDialog : undefined)

  // 初始化高度计算
  nextTick(() => {
    calculateTreeHeight()
    if (treeContainer.value) {
      resizeObserver.observe(treeContainer.value)
    }
  })
})

onUnmounted(() => {
  treeRevision++
  onSearch.cancel()
  countRevision++
  if (treeContainer.value) {
    resizeObserver.unobserve(treeContainer.value)
  }
})
</script>

<style lang="less" scoped>
.left-tree-contain {
  height: 100%;
  display: flex;
  flex-direction: column;
  gap: .5rem;
  padding: .75rem;

  &__footer {
    flex: 0 0 auto;
  }

  .tree {
    flex: 1;
    position: relative;
    min-height: 0;
    overflow: hidden;

    overscroll-behavior: contain;
  }
}
.organization-tree-toolbar {
  --organization-action-size: 2rem;
  display: grid;
  grid-template-columns: minmax(0, 1fr) repeat(2, var(--organization-action-size));
  align-items: center;
  gap: .25rem;

  :deep(.organization-tree-action.ant-btn) {
    width: var(--organization-action-size);
    min-width: 0;
    height: var(--organization-action-size);
    padding: 0;
    border-radius: 50%;
    background: var(--shell-control-bg);
    color: var(--shell-btn-icon-ink);

    .anticon { font-size: 1rem; }
    &:not(:disabled):is(:hover, :focus-visible) {
      background: var(--shell-control-hover);
      color: var(--shell-btn-default-ink);
    }
    &:focus-visible {
      outline: 2px solid var(--primary-color);
      outline-offset: 2px;
    }
    &:disabled {
      background: var(--shell-btn-disabled-bg);
      color: var(--shell-btn-disabled-ink);
    }
  }
}
.left-tree-contain__footer :deep(.ant-btn-dashed) { background: transparent; box-shadow: none; }
.organization-switcher { font-size: var(--fs-12); color: var(--text-color-secondary); }
.organization-scope {
  display: flex;
  align-items: center;
  width: 100%;
  justify-content: flex-start;
}
.organization-scope--active { background: var(--shell-tree-selected-bg); color: var(--text-color); }
.organization-count { margin-left: auto; color: var(--text-color-secondary); font-variant-numeric: tabular-nums; }
.organization-count-spacer { width: 24px; flex: none; }
.department-tree-item-content {
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: 1.875rem;
  gap: .375rem;

  .title {
    display: flex;
    align-items: center;
    flex: 1;
    min-width: 0;
    gap: var(--space-1);

    .title-icon {
      flex: none;
      color: var(--text-color-secondary);
    }

    .title-text {
      flex: 1;
      min-width: 0;
    }
  }
}

:deep(.ant-tree-treenode) {
  width: 100%;
  .ant-tree-node-content-wrapper {
    flex: 1 1 auto;
    min-width: 0;
  }
}
</style>
