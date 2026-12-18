<template>
  <j-page-container>
    <FullPage transparentBackground>
      <div class="department-container">
        <aside class="department-tree">
          <LeftTree ref="treeRef" @change="scope = $event" @tree="organizations = $event"
            @view="informationTarget = $event" @selected="rememberOrganization" />
        </aside>
        <section class="department-content">
          <header class="department-summary">
            <ObjectTypeIcon type-id="org" class="department-summary__icon" />
            <div>
              <h2>{{ scope.title || $t('Department.organization.all') }}</h2>
              <span v-if="!scope.unassigned">{{ $t('Department.organization.unitCount', { count: scope.size }) }}</span>
            </div>
          </header>
          <a-tabs v-model:active-key="activeKey" class="department-tabs" :tab-bar-gutter="0" destroyInactiveTabPane>
            <a-tab-pane v-for="tab in visibleTabs" :key="tab.key">
              <template #tab>
                {{ $t(tab.label) }} <span v-if="tabCounts[tab.key] !== undefined" class="department-tabs__count">{{ tabCounts[tab.key] }}</span>
              </template>
              <Position v-if="tab.key === 'position'" :parent-id="scope.id" :organizations="organizations" @changed="refreshPositions" />
              <Person v-else-if="tab.key === 'person'" :key="scope.unassigned ? 'unassigned' : scope.id" :org-id="scope.id"
                :organization-ids="scope.ids" :unassigned="scope.unassigned" :employment-counts="employmentCounts"
                @changed="onPeopleChanged" @position-created="refreshPositions" />
              <Property v-else-if="tab.key === 'property'" :department-id="scope.id" :organizations="organizations"
                :ownership-counts="ownershipCounts" :ownership-kinds="ownershipKinds" :space-directory="spaceDirectory"
                @refresh="refreshAssets" @refresh-spaces="refreshSpaces" />
              <component v-else-if="tab.component" :is="tab.component" :organization-id="scope.id"
                :organization-name="scope.id ? scope.title : ''" v-bind="tab.props" />
            </a-tab-pane>
          </a-tabs>
        </section>
      </div>
    </FullPage>
    <a-modal v-if="informationTarget" open :title="`${$t('Department.information')} · ${informationTarget.name}`"
      :width="760" :footer="null" @cancel="closeInformation">
      <Information ref="information" :id="informationTarget.id" :writable="canUpdate" />
    </a-modal>
  </j-page-container>
</template>

<script setup lang="ts">
import { useRegistryOptions } from '@jetlinks-web-core/hooks'
import type { Component } from 'vue'
import { isNoCommunity } from '@jetlinks-web-core/utils'
import ObjectTypeIcon from '@jetlinks-web-core/components/IconValue/ObjectTypeIcon.vue'
import type { PersonOrganization } from '@authentication-manager-ui/api/system/person'
import { usePermission } from '@jetlinks-web/hooks'
import { onBeforeRouteLeave, useRoute, useRouter } from 'vue-router'
import LeftTree from './components/LeftTree.vue'
import { useDepartmentOverview, type DepartmentScope } from './useDepartmentOverview'

defineOptions({ name: 'Department' })

interface DepartmentTabOption {
  key: string
  label: string
  component?: Component
  props?: Record<string, unknown>
}

const Position = defineAsyncComponent(() => import('./positions/index.vue'))
const Person = defineAsyncComponent(() => import('./person/index.vue'))
const Property = defineAsyncComponent(() => import('./property/index.vue'))
const Information = defineAsyncComponent(() => import('./information/index.vue'))
const information = ref<{ beforeLeave(): Promise<boolean> }>()
const informationTarget = ref<{ id: string; name: string }>()
const { hasPerm: canUpdate } = usePermission('system/Department:update')
const baseTabs = shallowRef<DepartmentTabOption[]>([
  {
    key: 'person',
    label: 'Department.organization.members',
  },
  {
    key: 'position',
    label: 'Department.organization.positions',
  },
  {
    key: 'property',
    label: 'Department.organization.ownership',
  },
])
const { mergedOptions } = useRegistryOptions<DepartmentTabOption>({
  baseOptions: baseTabs,
  code: 'department-tabs',
})
const departmentTabs = computed(() => mergedOptions.value.filter(tab =>
  tab.key === 'person' || (isNoCommunity && (tab.key === 'position' || tab.key === 'property' || tab.component))))

const activeKey = ref<string | undefined>('person')
const treeRef = ref<InstanceType<typeof LeftTree>>()
const route = useRoute()
const router = useRouter()
const organizations = ref<PersonOrganization[]>([])
const scope = ref<DepartmentScope>({ id: '', title: '', unassigned: false, ids: [], size: 0 })
const visibleTabs = computed(() => scope.value.unassigned ? departmentTabs.value.filter(tab => tab.key === 'person') : departmentTabs.value)
const { tabCounts, employmentCounts, ownershipCounts, ownershipKinds, spaceDirectory,
  refreshPeople, refreshPositions, refreshAssets, refreshSpaces } = useDepartmentOverview(scope, organizations, departmentTabs)

const beforeLeave = () => information.value?.beforeLeave() ?? Promise.resolve(true)
onBeforeRouteLeave(beforeLeave)
async function closeInformation() {
  if (await beforeLeave()) informationTarget.value = undefined
}
function onPeopleChanged() {
  refreshPeople()
  void treeRef.value?.refreshCounts()
}
function rememberOrganization(id?: string) {
  if (route.query.id !== id) void router.replace({ query: { ...route.query, id } })
}

watch(visibleTabs, (tabs) => {
  if (tabs.some(tab => tab.key === activeKey.value)) return

  // 外部模块隐藏当前页签时切到首个可见项，避免内容区停留在无效 key。
  activeKey.value = tabs[0]?.key
}, { immediate: true })
</script>

<style lang="less" scoped>
.department-container {
  display: grid;
  grid-template-columns: minmax(14rem, 18rem) minmax(0, 1fr);
  gap: .75rem;
  height: 100%;
  min-height: 24rem;
  grid-template-rows: minmax(0, 1fr);
}
.department-tree,
.department-content {
  min-width: 0;
  background: var(--ant-component-background, #fff);
  border: 1px solid var(--ant-border-color-split, #e8eaed);
  border-radius: 8px;
}
.department-content {
  padding: 1rem;
  overflow: auto;
}
.department-summary {
  display: flex;
  align-items: center;
  gap: .75rem;
  padding-bottom: .875rem;
}
.department-summary h2 {
  margin: 0;
  font-size: 1.25rem;
  overflow-wrap: anywhere;
}
.department-summary__icon {
  color: var(--ant-primary-color);
  font-size: 1.5rem;
  display: grid;
  place-items: center;
  flex: 0 0 2.75rem;
  height: 2.75rem;
  border-radius: 8px;
  background: var(--ant-primary-1, #e6f4ff);
}
.department-summary span, .department-tabs__count { color: var(--ant-text-color-secondary); }
.department-tabs__count { margin-inline-start: .25rem; font-weight: 400; font-variant-numeric: tabular-nums; }
.department-tabs {
  :deep(> .ant-tabs-nav) { margin-bottom: .75rem; }
  :deep(> .ant-tabs-nav::before), :deep(> .ant-tabs-nav .ant-tabs-ink-bar) { display: none; }
  :deep(> .ant-tabs-nav .ant-tabs-nav-list) {
    align-items: center;
    padding: 3px;
    border-radius: 1.25rem;
    background: var(--ant-fill-color-quaternary, #f0f1f3);
  }
  :deep(> .ant-tabs-nav .ant-tabs-tab) { padding: .25rem .625rem; border-radius: 1rem; }
  :deep(> .ant-tabs-nav .ant-tabs-tab-active) {
    background: var(--ant-component-background, #fff);
    box-shadow: 0 1px 3px rgb(0 0 0 / 12%);
  }
  :deep(> .ant-tabs-nav .ant-tabs-tab-active .ant-tabs-tab-btn) { color: var(--ant-text-color, #17212b); font-weight: 600; }
}
.department-content :deep(.ant-table-thead > tr > th) {
  background: var(--ant-component-background, #fff);
  color: var(--ant-text-color-secondary);
  font-weight: 500;
  border-bottom: 1px solid var(--ant-border-color-split, #e8eaed);
}
.department-content :deep(.ant-table-thead > tr > th::before) { display: none; }
@media (max-width: 820px) {
  .department-container { grid-template-columns: minmax(0, 1fr); grid-template-rows: auto auto; height: auto; }
  .department-tree { height: clamp(15rem, 48dvh, 25rem); }
}
</style>
