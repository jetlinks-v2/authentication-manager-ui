<template>
  <j-page-container>
    <DetailWorkspace :status="status" :entity-id="personId" :tabs="tabs" v-model:active-tab="activeTab"
      :back-label="t('Department.person.detail.back')" :not-found-title="t('Department.person.detail.missing')"
      :error-message="t(state.kind === 'forbidden' ? 'Department.person.noPermission' : 'Department.person.detailFailed')"
      skeleton-preset="dashboard" :skeleton-tab-count="2" @back="back" @retry="retry">
      <template #header>
        <header v-if="state.kind === 'ready'" class="person-detail__summary">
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
      </template>
      <template v-if="state.kind === 'ready'">
        <PersonDetailOverview v-if="activeTab === 'overview'" :person="state.person" />
        <PersonQualificationPanel v-else :key="state.person.id" :person-id="state.person.id" @total-change="updateTotal" />
      </template>
    </DetailWorkspace>
  </j-page-container>
</template>

<script setup lang="ts">
import { getFileReadUrl } from '@jetlinks-web-core/api/comm'
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import { usePermission } from '@jetlinks-web-core/hooks'
import { useMenuStore } from '@jetlinks-web-core/store'
import { DetailWorkspace, type DetailWorkspaceStatus } from '@jetlinks-web-core/components'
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
const status = computed<DetailWorkspaceStatus>(() => {
  const kind = state.value.kind
  if (kind === 'missing') return 'not-found'
  return kind === 'failed' || kind === 'forbidden' ? 'error' : kind
})
const tabs = computed(() => [
  { key: 'overview', label: t('Department.person.detail.overview') },
  { key: 'qualifications', label: t('Department.organization.qualifications'),
    count: state.value.kind === 'ready' ? state.value.person.qualificationCount : undefined },
])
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
.person-detail__summary { padding: var(--space-4); display: flex; align-items: center; gap: .875rem; }
.person-detail__avatar { flex: none; background: var(--shell-status-info-bg); color: var(--primary-color); }
.person-detail__identity { min-width: 0; }
.person-detail__title, .person-detail__meta { display: flex; align-items: center; flex-wrap: wrap; gap: .375rem .75rem; }
.person-detail__title h1 { margin: 0; font-size: 1.5rem; line-height: 1.3; overflow-wrap: anywhere; }
.person-detail__meta { margin-top: .25rem; color: var(--text-color-secondary); overflow-wrap: anywhere; }
.person-detail__meta .anticon { margin-inline-end: .125rem; }
</style>
