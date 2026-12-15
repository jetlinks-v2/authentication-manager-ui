<template>
  <j-page-container>
    <FullPage transparentBackground>
      
	      <EqualHeightColumns
		      class="department-container"
		      left-width="15rem"
		      right-width="1fr"
	      >
		      <template #left>
			      <LeftTree :before-select="beforeSelection" @change="onChange" />
		      </template>
		      <template #right>
			      <a-tabs
				      :activeKey="activeKey"
				      @change="changeTab"
				      destroyInactiveTabPane
			      >
				      <a-tab-pane
					      v-for="tab in departmentTabs"
					      :key="tab.key"
					      :tab="$t(tab.label)"
				      >
					      <Position
						      v-if="tab.key === 'position'"
						      :parentId="departmentId"
					      />
					      <Information v-else-if="tab.key === 'information'" ref="information" :id="departmentId" :writable="canUpdate" />
					      <Person v-else-if="tab.key === 'person'" :key="departmentId" :org-id="departmentId" />
					      <Property
						      v-else-if="tab.key === 'property'"
						      :department-id="departmentId"
					      />
				      </a-tab-pane>
			      </a-tabs>
		      </template>
	      </EqualHeightColumns>
      
    </FullPage>
  </j-page-container>
</template>

<script setup lang="ts">
import { useRegistryOptions } from '@jetlinks-web-core/hooks'
import { isNoCommunity } from '@jetlinks-web-core/utils'
import LeftTree from './components/LeftTree.vue'
import { usePermission } from '@jetlinks-web/hooks'
import { onBeforeRouteLeave } from 'vue-router'

defineOptions({ name: 'Department' })

type DepartmentTabKey = 'information' | 'position' | 'person' | 'property'

interface DepartmentTabOption {
  key: DepartmentTabKey
  label: string
}

const Position = defineAsyncComponent(() => import('./positions/index.vue'))
const Person = defineAsyncComponent(() => import('./person/index.vue'))
const Property = defineAsyncComponent(() => import('./property/index.vue'))
const Information = defineAsyncComponent(() => import('./information/index.vue'))
const information = ref<Array<{ beforeLeave(): Promise<boolean> }>>()
const { hasPerm: canUpdate } = usePermission('system/Department:update')
const baseTabs = shallowRef<DepartmentTabOption[]>([
  { key: 'information', label: 'Department.information' },
  {
    key: 'position',
    label: 'Department.index.945805-3',
  },
  {
    key: 'person',
    label: 'Department.person.tab',
  },
  {
    key: 'property',
    label: 'Department.index.945805-4',
  },
])
const { mergedOptions } = useRegistryOptions<DepartmentTabOption>({
  baseOptions: baseTabs,
  code: 'department-tabs',
})
const departmentTabs = computed(() => isNoCommunity
  ? mergedOptions.value
  : mergedOptions.value.filter(tab => tab.key === 'information' || tab.key === 'person'))

const activeKey = ref<DepartmentTabKey | undefined>('person')
const departmentId = ref('')
const beforeSelection = () => information.value?.[0]?.beforeLeave() ?? Promise.resolve(true)
onBeforeRouteLeave(() => beforeSelection())
async function changeTab(key: string | number) {
  if (activeKey.value === 'information' && !(await beforeSelection())) return
  activeKey.value = key as DepartmentTabKey
}

const onChange = (id: string) => {
  departmentId.value = id
}

watch(departmentTabs, (tabs) => {
  if (tabs.some(tab => tab.key === activeKey.value)) return

  // 外部模块隐藏当前页签时切到首个可见项，避免内容区停留在无效 key。
  activeKey.value = tabs[0]?.key
}, { immediate: true })
</script>

<style lang="less" scoped>
.department-container {
}
</style>
