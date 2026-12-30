<template>
  <PersonSelectionField :value="value" :labels="labels" :locked-ids="lockedIds"
    :add-label="t(multiple ? 'Department.position.addRole' : 'Department.organization.addOrganization')"
    :icon="multiple ? 'SafetyCertificateOutlined' : 'TeamOutlined'" :disabled="disabled" :loading="loading"
    @update:value="emit('update:value', $event)">
    <template #picker="{ setValue, close }">
      <a-input v-model:value="search" allow-clear size="small" class="picker-search"
        :placeholder="t(multiple ? 'components.AddDialog.956922-5' : 'components.LeftTree.755653-0')" />
      <AutoTree v-if="tree.length" :key="keyword" :tree-data="tree" default-expand-all block-node
        :selectable="!multiple" :selected-keys="value" :checkable="multiple" check-strictly
        :checked-keys="value" @check="(_, info) => setValue(toggle(String(info.node.key)))"
        @select="(_, info) => { setValue([String(info.node.key)]); search = ''; close() }" />
      <a-empty v-else :image="Empty.PRESENTED_IMAGE_SIMPLE" />
      <slot :close="close" />
    </template>
  </PersonSelectionField>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { Empty, type TreeProps } from 'ant-design-vue'
import { useI18n } from 'vue-i18n'
import PersonSelectionField from '../person/PersonSelectionField.vue'
import { flattenTree } from '../property/components/spaceDirectory'

interface PickerNode {
  id: string
  name: string
  children?: PickerNode[]
  disabled?: boolean
  selectable?: boolean
}

const props = defineProps<{
  value: string[]
  nodes: PickerNode[]
  multiple?: boolean
  disabled?: boolean
  loading?: boolean
  lockedIds?: ReadonlySet<string>
}>()
const emit = defineEmits<{ 'update:value': [ids: string[]] }>()
const { t } = useI18n()
const search = ref('')
const keyword = computed(() => search.value.trim().toLowerCase())
const labels = computed(() => new Map(flattenTree(props.nodes).map(node => [node.id, node.name])))
const tree = computed(() => filterNodes(props.nodes, keyword.value))

function filterNodes(nodes: PickerNode[], query: string): NonNullable<TreeProps['treeData']> {
  return nodes.flatMap(node => {
    const match = !query || node.name.toLowerCase().includes(query)
    const children = node.children?.length ? filterNodes(node.children, match ? '' : query) : undefined
    if (!match && !children?.length) return []
    return [{
      key: node.id, title: node.name, children, disabled: node.disabled,
      checkable: props.multiple && node.selectable !== false,
    }]
  })
}

// 搜索只改变候选树，保留搜索范围外和不可编辑的已绑定角色。
function toggle(id: string) {
  if (props.lockedIds?.has(id)) return props.value
  return props.value.includes(id) ? props.value.filter(item => item !== id) : [...props.value, id]
}
</script>

<style lang="less" scoped>
.picker-search { margin-bottom: .5rem; }
</style>
