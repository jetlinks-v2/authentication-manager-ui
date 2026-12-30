<template>
  <j-page-container>
    <FullPage flex transparent-background :padding="0">
      <ResponsiveSplitter :min="230" :end-min="500" :default-size="300" :max="460"
        :panel-title="$t('Department.organization.organization')">
        <template #start="{ close, compact }">
          <LeftTree ref="treeRef" @change="scope = $event" @tree="organizations = $event"
            @view="informationTarget = $event" @selected="rememberOrganization($event); compact && close()" />
        </template>
        <template #end>
          <SplitterPane :scroll="false">
            <template #header>
              <header class="department-summary">
                <ObjectTypeIcon type-id="org" class="department-summary__icon" />
                <div>
                  <h2>{{ scope.title || $t('Department.organization.all') }}</h2>
                  <span v-if="!scope.unassigned">{{ $t('Department.organization.unitCount', { count: scope.size }) }}</span>
                </div>
              </header>
            </template>
            <template #toolbar>
              <SlantedTabs size="auto" flush :active-key="activeKey" :options="tabOptions" @change="activeKey = String($event)" />
            </template>
            <template v-for="tab in activeTabs" :key="tab.key">
              <Position v-if="tab.key === 'position'" :parent-id="scope.id" :key="scope.id" :organizations="organizations" @changed="refreshPositions" />
              <Person v-else-if="tab.key === 'person'" :key="scope.unassigned ? 'unassigned' : scope.id" :org-id="scope.id"
                :organization-ids="scope.ids" :unassigned="scope.unassigned" :employment-counts="employmentCounts"
                @changed="onPeopleChanged" @position-created="refreshPositions" />
              <Property v-else-if="tab.key === 'property'" :department-id="scope.id" :organizations="organizations"
                :ownership-counts="ownershipCounts" :ownership-kinds="ownershipKinds" :space-directory="spaceDirectory"
                @refresh="refreshAssets" @refresh-spaces="refreshSpaces" />
              <component v-else-if="tab.component" :is="tab.component" :organization-id="scope.id"
                :organization-name="scope.id ? scope.title : ''" v-bind="tab.props" />
            </template>
          </SplitterPane>
        </template>
      </ResponsiveSplitter>
    </FullPage>
    <a-modal :maskClosable="false" v-if="informationTarget" open :title="`${$t('Department.information')} · ${informationTarget.name}`"
      :width="760" :footer="null" @cancel="closeInformation">
      <Information ref="information" :id="informationTarget.id" :writable="canUpdate" />
    </a-modal>
  </j-page-container>
</template>

<script setup lang="ts">
import { ResponsiveSplitter, SplitterPane, SlantedTabs } from '@jetlinks-web-core/components'
import { useI18n } from 'vue-i18n'
import { useRegistryOptions } from '@jetlinks-web-core/hooks'
import type { Component } from 'vue'
import { isNoCommunity } from '@jetlinks-web-core/utils'
import ObjectTypeIcon from '@jetlinks-web-core/components/IconValue/ObjectTypeIcon.vue'
import type { PersonOrganization } from '@authentication-manager-ui/api/system/person'
import { usePermission } from '@jetlinks-web-core/hooks'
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

const { t } = useI18n()
const tabOptions = computed(() => visibleTabs.value.map(tab => ({
  key: tab.key, label: t(tab.label), count: tabCounts.value[tab.key],
})))
const activeTabs = computed(() => visibleTabs.value.filter(tab => tab.key === activeKey.value))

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

<style scoped lang="less">
.department-summary {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  min-width: 0;

  h2 {
    margin: 0;
    font-size: var(--fs-16);
    overflow-wrap: anywhere;
  }
  span {
    color: var(--text-color-secondary);
  }
}
.department-summary__icon {
  flex: none;
  font-size: var(--fs-20);
  color: var(--shell-status-info-text);
}
</style>
