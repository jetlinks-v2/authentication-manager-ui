<template>
  <j-page-container>
    <div class="person-detail">
      <PageBack :label="t('Department.person.detail.back')" @back="back" />
      <a-skeleton v-if="state.kind === 'loading'" active avatar :paragraph="{ rows: 5 }" />
      <a-alert v-else-if="state.kind !== 'ready'" show-icon :type="state.kind === 'failed' ? 'error' : 'warning'"
        :message="t(state.kind === 'forbidden' ? 'Department.person.noPermission' : state.kind === 'missing'
          ? 'Department.person.detail.missing' : 'Department.person.detailFailed')">
        <template v-if="state.kind === 'failed'" #action>
          <a-button size="small" @click="retry">{{ t('Department.person.retry') }}</a-button>
        </template>
      </a-alert>
      <template v-else>
        <header class="person-detail__summary">
          <a-avatar class="person-detail__avatar" :size="52" :src="getFileReadUrl(state.person.avatar)">{{ state.person.name?.slice(0, 1) }}</a-avatar>
          <div class="person-detail__identity">
            <div class="person-detail__title">
              <h1>{{ state.person.name }}</h1>
              <a-tag :color="state.person.departed ? undefined : 'green'">
                {{ t(state.person.departed ? 'Department.organization.departed' : 'Department.organization.active') }}
              </a-tag>
            </div>
            <div class="person-detail__meta">
              <span v-if="state.person.accounts?.length"><AIcon type="UserOutlined" /> {{ state.person.accounts.map(account => account.username).join(' / ') }}</span>
              <span><AIcon type="ApartmentOutlined" /> {{ organizationNames(state.person) }}</span>
              <span><AIcon type="IdcardOutlined" /> {{ positionNames(state.person) || t('Department.person.detail.noPositions') }}</span>
            </div>
          </div>
        </header>
        <a-tabs v-model:active-key="activeTab" class="person-detail__tabs" :tab-bar-gutter="0" destroy-inactive-tab-pane>
          <a-tab-pane key="overview" :tab="t('Department.person.detail.overview')">
            <PersonDetailOverview :person="state.person" />
          </a-tab-pane>
          <a-tab-pane key="qualifications">
            <template #tab>
              {{ t('Department.organization.qualifications') }}
              <span v-if="state.person.qualificationCount !== undefined" class="person-detail__count">{{ state.person.qualificationCount }}</span>
            </template>
            <PersonQualificationPanel :key="state.person.id" :person-id="state.person.id" @total-change="updateTotal" />
          </a-tab-pane>
        </a-tabs>
      </template>
    </div>
  </j-page-container>
</template>

<script setup lang="ts">
import { getFileReadUrl } from '@jetlinks-web-core/api/comm'
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import { usePermission } from '@jetlinks-web/hooks'
import { useMenuStore } from '@jetlinks-web-core/store'
import PageBack from '@jetlinks-web-core/components/PageBack/index.vue'
import { personPositionName, type PersonDetail } from '@authentication-manager-ui/api/system/person'
import { DEPARTMENT_MENU, personDetailReturn } from '../personDetailNavigation'
import { personPermissions } from '../permissions'
import { usePersonDetail } from '../usePersonDetail'
import PersonDetailOverview from '../PersonDetailOverview.vue'
import PersonQualificationPanel from '../PersonQualificationPanel.vue'

defineOptions({ name: 'DepartmentPersonDetail' })
const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const menuStore = useMenuStore()
const { hasPerm: canView } = usePermission(personPermissions.view)
const personId = computed(() => typeof route.params.id === 'string' ? route.params.id : undefined)
const { state, retry } = usePersonDetail(personId, canView)
const activeTab = computed({
  get: () => route.query.tab === 'qualifications' ? 'qualifications' : 'overview',
  set: (tab: string) => {
    void router.replace({ query: { ...route.query, tab: tab === 'qualifications' ? tab : undefined } })
  },
})

function updateTotal(total: number) {
  if (state.value.kind === 'ready') state.value.person.qualificationCount = total
}

function organizationNames(person: PersonDetail) {
  const names = person.organizations?.map(org => org.name).join(' / ') || person.organization?.name
  return names || t(person.organizationAssigned ? 'Department.organization.hiddenOrganization' : 'Department.organization.unassigned')
}

function positionNames(person: PersonDetail) {
  return person.positions?.map(personPositionName).join(' / ')
}

function back() {
  const target = personDetailReturn(route.query)
  const name = menuStore.getMenu(target.menu)?.routeName
  const fallback = menuStore.getMenu(DEPARTMENT_MENU)?.routeName
  const destination = name && router.hasRoute(name)
    ? { name, params: target.params, query: target.query }
    : { name: fallback || DEPARTMENT_MENU, query: { employment: target.query.employment } }
  const location = router.resolve(destination)
  if (router.options.history.state.back === location.fullPath) router.back()
  else void router.replace(destination)
}
</script>

<style lang="less" scoped>
.person-detail { display: flex; flex-direction: column; align-items: stretch; gap: 1rem; min-width: 0; padding: 1rem; }
.person-detail :deep(.page-back) { align-self: flex-start; }
.person-detail__summary { display: flex; align-items: center; gap: .875rem; }
.person-detail__avatar { flex: none; background: var(--ant-primary-1, #e6f4ff); color: var(--jet-theme-primary); }
.person-detail__identity { min-width: 0; }
.person-detail__title, .person-detail__meta { display: flex; align-items: center; flex-wrap: wrap; gap: .375rem .75rem; }
.person-detail__title h1 { margin: 0; font-size: 1.5rem; line-height: 1.3; overflow-wrap: anywhere; }
.person-detail__meta { margin-top: .25rem; color: var(--jet-theme-text-secondary); overflow-wrap: anywhere; }
.person-detail__meta .anticon { margin-inline-end: .125rem; }
.person-detail__count { margin-inline-start: .25rem; color: var(--jet-theme-text-secondary); font-variant-numeric: tabular-nums; }
.person-detail__tabs {
  :deep(> .ant-tabs-nav::before), :deep(> .ant-tabs-nav .ant-tabs-ink-bar) { display: none; }
  :deep(> .ant-tabs-nav .ant-tabs-nav-list) { padding: 3px; border-radius: 1.25rem; background: var(--ant-fill-color-quaternary, #f0f1f3); }
  :deep(> .ant-tabs-nav .ant-tabs-tab) { padding: .25rem .75rem; border-radius: 1rem; }
  :deep(> .ant-tabs-nav .ant-tabs-tab-active) { background: var(--ant-component-background, #fff); box-shadow: 0 1px 3px rgb(0 0 0 / 12%); }
  :deep(> .ant-tabs-nav .ant-tabs-tab-active .ant-tabs-tab-btn) { color: var(--jet-theme-text-title); font-weight: 600; }
}
</style>
