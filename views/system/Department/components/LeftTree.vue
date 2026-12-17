<template>
  <div class="left-tree-contain">
    <header class="left-tree-contain__header">
      <strong>{{ $t('components.LeftTree.755653-7') }}</strong>
    </header>
    <a-input
      v-model:value="searchValue"
      class="left-tree-contain__search"
      @change="onSearch"
      :placeholder="$t('components.LeftTree.755653-0')"
      allowClear
    >
      <template #suffix>
        <AIcon type="SearchOutlined" />
      </template>
    </a-input>
    <div class="tree" ref="treeContainer">
      <a-spin :spinning="loading">
        <a-tree
          v-if="treeData.length > 0"
          :tree-data="treeData"
          :selected-keys="selectedKeys"
          v-model:expandedKeys="expandedKeys"
          :show-line="{showLeafIcon: false}"
          :fieldNames="{ key: 'id' }"
          :virtual="true"
          :height="treeHeight"
          @select="onSelect"
          block-node
        >
          <template #title="{ name, data }">
            <div class="department-tree-item-content">
              <div class="title">
                <ObjectTypeIcon class="title-icon" type-id="org" />
                <j-ellipsis class="title-text">
                  {{ name }}
                </j-ellipsis>
              </div>
              <a-space>
                <j-permission-button
                  :hasPermission="`${permission}:update`"
                  type="link"
                  :tooltip="{
                    title: $t('components.LeftTree.755653-2'),
                  }"
                  style="padding: 0"
                  @click="openDialog(data)"
                >
                  <AIcon type="EditOutlined" />
                </j-permission-button>
                <j-permission-button
                  :hasPermission="`${permission}:add`"
                  v-if="data.level < 8"
                  type="link"
                  :tooltip="{
                    title: $t('components.LeftTree.755653-3'),
                  }"
                  style="padding: 0"
                  @click="
                    openDialog({
                      ...data,
                      id: '',
                      parentId: data.id,
                    })
                  "
                >
                  <AIcon type="PlusCircleOutlined" />
                </j-permission-button>
                <j-permission-button
                  type="link"
                  :hasPermission="`${permission}:delete`"
                  :tooltip="{ title: $t('components.LeftTree.755653-4') }"
                  style="padding: 0"
                  danger
                  :popConfirm="{
                    title: $t('components.LeftTree.755653-5'),
                    onConfirm: () => delDepartment(data.id),
                  }"
                >
                  <AIcon type="DeleteOutlined" />
                </j-permission-button>
              </a-space>
            </div>
          </template>
        </a-tree>
        <CloudEmpty v-else />
      </a-spin>
    </div>
    <div class="left-tree-contain__footer">
      <a-dropdown :trigger="['click']" placement="top" :disabled="!canAdd">
        <j-permission-button :hasPermission="`${permission}:add`" block>
          <AIcon type="PlusOutlined" />
          {{ $t('components.LeftTree.755653-1') }}
        </j-permission-button>
        <template #overlay>
          <a-menu>
            <a-menu-item key="import" @click="batchImportVisible = true">
              <AIcon type="ImportOutlined" />
              {{ $t('components.LeftTree.755653-8') }}
            </a-menu-item>
            <a-menu-item key="add" @click="openDialog()">
              <AIcon type="PlusOutlined" />
              {{ $t('components.LeftTree.755653-1') }}
            </a-menu-item>
          </a-menu>
        </template>
      </a-dropdown>
    </div>
    <!-- 编辑弹窗 -->
    <Save
      v-if="visible"
      :tree-data="sourceTree"
      :data="current"
      @save="onSave"
      @close="visible = false"
    />
    <BatchImport
      v-if="batchImportVisible"
      :downloadUrlBuilder="downloadImportTemplate_api"
      :request="batchImport_api"
      @close="batchImportVisible = false"
      @save="getTree"
    />
  </div>
</template>

<script setup lang="ts">
import ObjectTypeIcon from '@jetlinks-web-core/components/IconValue/ObjectTypeIcon.vue'
import { getTreeData_api, delDepartment_api, downloadImportTemplate_api, batchImport_api } from '@authentication-manager-ui/api/system/department'
import { onlyMessage } from '@jetlinks-web/utils'
import { debounce, cloneDeep, omit } from 'lodash-es'
import Save from './Save.vue'
import { useRoute } from 'vue-router'
import { ArrayToTree } from '../util'
import { useI18n } from 'vue-i18n';
import { useTabSaveSuccessBack } from '@jetlinks-web-core/hooks'
import { usePermission } from '@jetlinks-web/hooks'

defineOptions({ name: 'LeftTree' })
const props = defineProps<{ beforeSelect?: (id: string) => boolean | Promise<boolean> }>()

const { t: $t } = useI18n();
const permission = 'system/Department'
const { hasPerm: canAdd } = usePermission(`${permission}:add`)
const route = useRoute();

const save = useRoute().query.save

const emits = defineEmits(['change'])
const searchValue = ref('') // 搜索内容
const loading = ref<boolean>(false) // 数据加载状态
const sourceTree = ref<any[]>([]) // 源数据
const treeMap = new Map() // 数据的map版本
const treeData = ref<any[]>([]) // 展示的数据
const selectedKeys = ref<(string | number)[]>([<string>route.query.id]) // 当前选中的项
const expandedKeys = ref<(string | number)[]>([])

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
    treeHeight.value = Math.max(200, containerHeight - 10)
  }
}

// 监听窗口大小变化
const resizeObserver = new ResizeObserver(() => {
  calculateTreeHeight()
})

// 获取数据
const getTree = (cb?: Function) => {
  loading.value = true
  const params = {
    paging: false,
    sorts: [{ name: 'sortIndex', order: 'asc' }, { name: 'createTime', order: 'asc' }],
  } as any
  if (searchValue.value) {
    params.terms = [{ column: 'name$LIKE', value: `%${searchValue.value}%` }]
  }

  getTreeData_api(params)
    .then((resp: any) => {
      selectedKeys.value = selectedKeys.value.length ? selectedKeys.value : resp.result[0] ? [resp.result[0].id] : []
      sourceTree.value = resp.result
      // sourceTree.value = resp.result.sort((a: any, b: any) =>
      //   a.sortIndex === b.sortIndex
      //     ? b.createTime - a.createTime
      //     : a.sortIndex - b.sortIndex,
      // ) // 报存源数据
      handleTreeMap(resp.result) // 将树形结构转换为map结构
      treeData.value = resp.result // 第一次不用进行过滤
      selectedKeys.value = route.query.id ? [route.query.id as string] : treeData.value.map(i => i.id).slice(0, 1)
      // 根据路由query参数展开父级节点
      const targetId = route.query.id as string
      if (targetId && treeMap.has(targetId)) {
        const parentKeys = expandParentNodes(targetId)
        expandedKeys.value = [...new Set([...expandedKeys.value, ...parentKeys])]
      }

      cb && cb()
    })
    .finally(() => {
      loading.value = false
    })
}
// 按名称筛选组织，并保留和展开命中节点的完整父级路径。
const onSearch = debounce(() => {
  const key = searchValue.value
  const treeArray = new Map()
  if (key) {
    const parentKeys = new Set<string>()
    treeMap.forEach((item) => {
      if (item.name.includes(key)) {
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
    getTree()
    treeData.value = ArrayToTree(cloneDeep([...treeMap.values()]))
    expandedKeys.value = []
  }
  selectedKeys.value = treeData.value.map(i => i.id).slice(0, 1)
}, 500)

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
const delDepartment = (id: string) => {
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

let selecting = false
const onSelect = async (val: (string | number)[]) => {
  if (!val.length || selecting || val[0] === selectedKeys.value[0]) return
  selecting = true
  try {
    if (props.beforeSelect && !(await props.beforeSelect(String(val[0])))) return
    selectedKeys.value = val
  } finally {
    selecting = false
  }
}

watch(
  () => selectedKeys.value,
  (n) => {
    const id = n?.[0]
    emits('change', id, treeMap.get(id)?.name)
  },
  {
    immediate: true,
  },
)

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
  gap: var(--space-4);

  &__header {
    display: flex;
    flex: 0 0 auto;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-2);
    min-height: 0;

    strong {
      color: var(--jet-theme-text-title);
      font-size: var(--fs-18);
      font-weight: 600;
      line-height: var(--lh-24);
    }
  }

  &__search,
  &__footer {
    flex: 0 0 auto;
  }

  .tree {
    flex: 1;
    min-height: 0;
    overflow: auto;
  }

  .tree:has(.cloud-empty) {
    display: flex;
    flex-direction: column;

    :deep(.ant-spin-nested-loading),
    :deep(.ant-spin-container) {
      display: flex;
      flex: 1;
      min-height: 0;
      flex-direction: column;
      justify-content: safe center;
    }
  }
}
.department-tree-item-content {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 1.5625rem;
  gap: 0.75rem;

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
  .func-btn {
    font-size: var(--fs-14);
    //width: 5rem;
  }
}

:deep(.ant-tree-treenode) {
  width: 100%;
  .ant-tree-node-content-wrapper {
    flex: 1 1 auto;
  }
}
</style>
