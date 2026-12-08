<template>
  <j-page-container>
    <FullPage transparentBackground>
      
	      <EqualHeightColumns
		      class="department-container"
		      left-width="18.75rem"
		      right-width="1fr"
	      >
		      <template #left>
			      <LeftTree @change="onChange" />
		      </template>
		      <template #right>
			      <a-tabs
				      v-if="isNoCommunity"
				      v-model:activeKey="activeKey"
				      destroyInactiveTabPane
			      >
				      <a-tab-pane
					      v-for="tab in departmentTabs"
					      :key="tab.key"
					      :tab="$t(tab.label)"
				      >
					      <!-- 职位页签已屏蔽，保留原组件与交互。 -->
					      <Position
						      v-if="false && tab.key === 'position'"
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
					      <component
						      :is="tab.component"
						      v-else-if="tab.component"
						      :organization-id="departmentId || ''"
						      :organization-name="departmentName"
						      v-bind="tab.props"
					      />
				      </a-tab-pane>
			      </a-tabs>
			      <User v-else :parentId="departmentId" />
		      </template>
	      </EqualHeightColumns>
      
    </FullPage>
  </j-page-container>
</template>

<script setup lang="ts">
import { useRegistryOptions } from '@jetlinks-web-core/hooks'
import type { Component } from 'vue'
import { isNoCommunity } from '@jetlinks-web-core/utils'
import LeftTree from './components/LeftTree.vue'

defineOptions({ name: 'Department' })

interface DepartmentTabOption {
  key: string
  label: string
  component?: Component
  props?: Record<string, unknown>
}

const Position = defineAsyncComponent(() => import('./positions/index.vue'))
const User = defineAsyncComponent(() => import('./user/index.vue'))
const Property = defineAsyncComponent(() => import('./property/index.vue'))
const baseTabs = shallowRef<DepartmentTabOption[]>([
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
const departmentTabs = computed(() => mergedOptions.value.filter(tab => tab.key !== 'position'))

const activeKey = ref<string | undefined>('user')
const departmentId = ref('')
const departmentName = ref('')
const positionId = ref<string>()

const onChange = (id: string, name = '') => {
  departmentId.value = id
  departmentName.value = name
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
