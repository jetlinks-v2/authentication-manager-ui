<template>
  <div class="department-workspace">
    <ResponsiveSplitter
      ref="splitterRef"
      class="department-workspace__splitter"
      :default-size="248"
      :min="228"
      :max="360"
      :end-min="480"
      collapse-on-drag
      :panel-title="$t('Department.organization.title')"
    >
      <template #start="{ close, compact }">
        <LeftTree
          ref="treeRef"
          @change="scope = $event"
          @tree="organizations = $event"
          @view="informationTarget = $event"
          @selected="rememberOrganization($event); compact && close()"
        >
          <template v-if="!compact" #header-action>
            <PanelCollapseButton
              :collapsed="false"
              :aria-controls="splitterRef?.startId"
              @toggle="splitterRef?.toggle()"
            />
          </template>
        </LeftTree>
      </template>

      <template #end="{ collapsed, toggle, startId }">
        <SplitterPane class="department-main-pane" :scroll="false" :padding="0">
          <template #header>
            <div class="department-main-header">
              <div class="department-main-header__tabs">
                <PanelCollapseButton
                  v-if="collapsed"
                  :collapsed="true"
                  :aria-controls="startId"
                  @toggle="toggle()"
                />
                <SlantedTabs
                  class="department-main-tabs"
                  size="auto"
                  flush
                  :active-key="activeKey"
                  :options="tabOptions"
                  @change="activeKey = String($event)"
                />
              </div>
              <div class="department-scope-pill">
                <span class="department-scope-pill__name" :title="scopeTitle">
                  {{ scopeTitle }}
                </span>
                <span v-if="!scope.unassigned && scope.size > 0" class="department-scope-pill__meta">
                  · {{ $t('Department.organization.unitCount', { count: scope.size }) }}
                </span>
                <a-button
                  v-if="scope.id"
                  type="link"
                  size="small"
                  class="department-scope-pill__info"
                  @click="informationTarget = { id: scope.id, name: scope.title }"
                >
                  {{ $t('Department.organization.viewInformation') }}
                </a-button>
              </div>
            </div>
          </template>

          <div class="department-main-body">
            <template v-for="tab in activeTabs" :key="tab.key">
              <Position v-if="tab.key === 'position'" :parent-id="scope.id" :key="scope.id" :organizations="organizations" @changed="refreshPositions" />
              <Person v-else-if="tab.key === 'person'" :key="scope.unassigned ? 'unassigned' : scope.id" :org-id="scope.id" :organization-ids="scope.ids" :unassigned="scope.unassigned" :employment-counts="employmentCounts" @changed="onPeopleChanged" @position-created="refreshPositions" />
              <Property v-else-if="tab.key === 'property'" :department-id="scope.id" :organizations="organizations" :ownership-counts="ownershipCounts" :ownership-kinds="ownershipKinds" :space-directory="spaceDirectory" @refresh="refreshAssets" @refresh-spaces="refreshSpaces" />
              <component v-else-if="tab.component" :is="tab.component" :organization-id="scope.id" :organization-name="scope.id ? scope.title : ''" v-bind="tab.props" />
            </template>
          </div>
        </SplitterPane>
      </template>
    </ResponsiveSplitter>

    <a-modal
      v-if="informationTarget"
      open
      :mask-closable="false"
      :title="`${$t('Department.information')} · ${informationTarget.name}`"
      width="min(760px, calc(100vw - 48px))"
      :footer="null"
      @cancel="closeInformation"
    >
      <div class="department-information-modal-body">
        <a-descriptions :column="1" size="small">
          <a-descriptions-item :label="$t('Department.sheet.organizations')">
            <a-typography-text :content="informationPath" copyable>{{ informationPath }}</a-typography-text>
          </a-descriptions-item>
          <a-descriptions-item :label="$t('Department.sheet.orgId')">
            <a-typography-text :content="informationTarget.id" copyable>{{ informationTarget.id }}</a-typography-text>
          </a-descriptions-item>
        </a-descriptions>
        <Information ref="information" :id="informationTarget.id" :writable="canUpdate" />
      </div>
    </a-modal>
  </div>
</template>

<script setup lang="ts">
import { computed, defineAsyncComponent, ref, shallowRef, watch, type Component } from 'vue'
import { PanelCollapseButton, ResponsiveSplitter, SplitterPane, SlantedTabs } from '@jetlinks-web-core/components'
import { useI18n } from 'vue-i18n'
import { usePermission, useRegistryOptions } from '@jetlinks-web-core/hooks'
import { isNoCommunity } from '@jetlinks-web-core/utils'
import type { PersonOrganization } from '@authentication-manager-ui/api/system/person'
import { onBeforeRouteLeave, useRoute, useRouter } from 'vue-router'
import LeftTree from './components/LeftTree.vue'
import { organizationDisplayPath } from './positions/useAncestorPositions'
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

const splitterRef = ref<InstanceType<typeof ResponsiveSplitter>>()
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
const departmentTabs = computed(() =>
  mergedOptions.value.filter(
    (tab) => tab.key === 'person' || (isNoCommunity && (tab.key === 'position' || tab.key === 'property' || tab.component)),
  ),
)

const activeKey = ref<string | undefined>('person')
const treeRef = ref<InstanceType<typeof LeftTree>>()
const route = useRoute()
const router = useRouter()
const organizations = ref<PersonOrganization[]>([])
const informationPath = computed(() => {
  const target = informationTarget.value
  return target ? organizationDisplayPath({ orgId: target.id, organizations: organizations.value }, target.name) : ''
})
const scope = ref<DepartmentScope>({ id: '', title: '', unassigned: false, ids: [], size: 0 })
const visibleTabs = computed(() =>
  scope.value.unassigned ? departmentTabs.value.filter((tab) => tab.key === 'person') : departmentTabs.value,
)
const {
  tabCounts,
  employmentCounts,
  ownershipCounts,
  ownershipKinds,
  spaceDirectory,
  refreshPeople,
  refreshPositions,
  refreshAssets,
  refreshSpaces,
} = useDepartmentOverview(scope, organizations, departmentTabs)

const { t } = useI18n()
const scopeTitle = computed(() => scope.value.title || t('Department.organization.all'))
const tabOptions = computed(() =>
  visibleTabs.value.map((tab) => ({
    key: tab.key,
    label: t(tab.label),
    count: tabCounts.value[tab.key],
  })),
)
const activeTabs = computed(() => visibleTabs.value.filter((tab) => tab.key === activeKey.value))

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

watch(
  visibleTabs,
  (tabs) => {
    if (tabs.some((tab) => tab.key === activeKey.value)) return
    // 外部模块隐藏当前页签时切到首个可见项，避免内容区停留在无效 key。
    activeKey.value = tabs[0]?.key
  },
  { immediate: true },
)
</script>

<style scoped lang="less">
.department-workspace {
  display: flex;
  flex-direction: column;
  flex: 1 1 0;
  width: 100%;
  height: 100%;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
}

.department-workspace__splitter {
  flex: 1 1 0;
  width: 100%;
  min-width: 0;
  min-height: 0;
}

.department-main-pane {
  --splitter-pane-header-padding: 0 var(--space-5);
  --splitter-pane-header-divider: inset 0 -1px 0 var(--shell-border);
}

.department-main-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  width: 100%;
  min-width: 0;
  min-height: 48px;
}

.department-main-header__tabs {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  flex: 1 1 0;
  min-width: 0;
}

.department-main-tabs {
  flex: 1 1 0;
  min-width: 0;
  --slanted-tabs-height: 48px;
  --slanted-tabs-border-color: transparent;
}

.department-scope-pill {
  display: inline-flex;
  align-items: center;
  gap: var(--space-1);
  flex: none;
  max-width: min(38%, 22rem);
  padding: 4px 10px;
  border-radius: var(--r-pill);
  background: var(--shell-surface-subtle);
  color: var(--shell-ink-2);
  font-size: var(--fs-12);
  white-space: nowrap;
}

.department-scope-pill__name {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  font-weight: 500;
  color: var(--shell-ink-1);
}

.department-scope-pill__meta {
  flex: none;
  color: var(--shell-ink-muted);
  font-variant-numeric: tabular-nums;
}

.department-scope-pill__info {
  flex: none;
  height: auto;
  padding: 0 0 0 var(--space-1);
  font-size: var(--fs-12);
}

.department-main-body {
  display: flex;
  flex-direction: column;
  flex: 1 1 0;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
}

.department-information-modal-body {
  max-height: min(68vh, 40rem);
  overflow: auto;
  overscroll-behavior: contain;
}
</style>
