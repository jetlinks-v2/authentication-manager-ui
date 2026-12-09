<template>
  <j-page-container>
    <FullPage transparentBackground>
      
	      <EqualHeightColumns
		      class="department-container"
		      left-width="18.75rem"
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
				      <Information v-if="tab.key === 'information'" ref="information" :id="departmentId" :writable="canUpdate" />
				      <!-- 职位页签已屏蔽，保留原组件与交互。 -->
					      <Position
					      v-else-if="false && tab.key === 'position'"
						      :parentId="departmentId"
						      @changeTabs="onChangeTabs"
					      />
					      <User
						      v-else-if="tab.key === 'user'"
						      :parentId="departmentId"
						      :positionId="positionId"
					      />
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

type DepartmentTabKey = 'information' | 'position' | 'user' | 'property'

interface DepartmentTabOption {
  key: DepartmentTabKey
  label: string
}

const Position = defineAsyncComponent(() => import('./positions/index.vue'))
const User = defineAsyncComponent(() => import('./user/index.vue'))
const Property = defineAsyncComponent(() => import('./property/index.vue'))
const Information = defineAsyncComponent(() => import('./information/index.vue'))
const information = ref<Array<{ beforeLeave(): Promise<boolean> }>>()
const { hasPerm: canUpdate } = usePermission('system/Department:update')
const baseTabs = shallowRef<DepartmentTabOption[]>([
  { key: 'information', label: 'Department.information' },
  // {
  //   key: 'position',
  //   label: 'Department.index.945805-3',
  // },
  {
    key: 'user',
    label: 'Department.index.945805-2',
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
const departmentTabs = computed(() => mergedOptions.value.filter(tab => tab.key !== 'position' && (isNoCommunity || tab.key === 'information' || tab.key === 'user')))

const activeKey = ref<DepartmentTabKey | undefined>('user')
const departmentId = ref('')
const positionId = ref<string>()
const beforeSelection = () => information.value?.[0]?.beforeLeave() ?? Promise.resolve(true)
onBeforeRouteLeave(() => beforeSelection())
async function changeTab(key: string | number) {
  if (activeKey.value === 'information' && !(await beforeSelection())) return
  activeKey.value = key as DepartmentTabKey
}

const onChange = (id: string) => {
  departmentId.value = id
}

const onChangeTabs = (id: string) => {
  positionId.value = id
  activeKey.value = 'user'
  setTimeout(() => {
    positionId.value = undefined
  }, 100)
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
