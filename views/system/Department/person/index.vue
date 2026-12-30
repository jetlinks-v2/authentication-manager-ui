<template>
  <a-alert v-if="accessMessage" type="warning" show-icon :message="accessMessage" />
  <ContentPanel v-else fill :background="false" :padding="0">
    <a-alert v-if="positionsFailed" type="error" show-icon :message="t('Department.person.configFailed')" />
    <a-alert v-if="typesFailed" type="error" show-icon :message="t('Department.person.typesLoadFailed')">
      <template #action>
        <a-button size="small" @click="loadTypes">{{ t('Department.person.retry') }}</a-button>
      </template>
    </a-alert>
    <a-alert v-if="loadFailed" type="error" show-icon :message="t('Department.person.loadFailed')">
      <template #action>
        <a-button size="small" @click="refresh">{{ t('Department.person.retry') }}</a-button>
      </template>
    </a-alert>
    <j-pro-table
      ref="table"
      class="pro-table__no-padding"
      mode="TABLE"
      table-layout="fixed"
      row-key="id"
      :columns="columns.filter(column => !hiddenColumns.includes(column.key))"
      :row-selection="{ selectedRowKeys: selectedIds, onChange: selectRows, preserveSelectedRowKeys: true }"
      :body-style="{ padding: 0, background: 'transparent' }"
      :request="requestPage"
      :default-params="defaultQuery"
      :params="params"
      @request-error="loadError = true"
    >
      <template #headerLeftRender>
        <div class="department-person__toolbar">
          <div class="department-person__filters">
          <ConditionFilter
            class="department-person__filter"
            no-margin
            target="department-person"
            :columns="columns"
            :placeholder="t('Department.organization.memberSearch')"
            @change="search"
          />
          <a-segmented v-model:value="employment" :options="employmentOptions" @change="rememberEmployment">
            <template #label="{ payload }">
              <span class="department-person__dot" :class="'is-' + payload.status" aria-hidden="true" />
              {{ payload.label }}
              <span v-if="payload.count !== undefined" class="department-person__count">{{ payload.count }}</span>
            </template>
          </a-segmented>
          </div>
          <div class="department-person__actions">
          <j-permission-button type="primary" :has-permission="personPermissions.save"
            @click="newPerson">
            <AIcon type="PlusOutlined" />
            {{ t('Department.person.add') }}
          </j-permission-button>
          <j-permission-button v-if="!positionId" :has-permission="personPermissions.save" @click="importOpen = true">
            <AIcon type="ImportOutlined" /> {{ t('Department.organization.importPeople') }}
          </j-permission-button>
          <PersonExportButton :scope="{ orgId, positionId, organizationIds, unassigned, departed: employment === 'departed' }"
            :query="{ ...defaultQuery, ...params }" :selected-ids="selectedIds" />
          <a-popover trigger="click" placement="bottomRight">
            <a-button :aria-label="t('Department.organization.columns')" :title="t('Department.organization.columns')">
              <AIcon type="TableOutlined" />
            </a-button>
            <template #content>
              <a-checkbox-group :value="columnOptions.filter(option => !hiddenColumns.includes(option.value)).map(option => option.value)"
                :options="columnOptions" @change="selectColumns" />
            </template>
          </a-popover>
          <j-permission-button v-if="positionId" :has-permission="personPermissions.save"
            @click="transferOpen = true">{{ t('Department.person.transfer') }}</j-permission-button>
          </div>
        </div>
      </template>
      <template #name="person">
        <div class="department-person__identity">
          <a-avatar :src="getFileReadUrl(person.avatar)" class="department-person__avatar">{{ person.name?.slice(0, 1) }}</a-avatar>
          <div class="department-person__identity-text">
            <j-ellipsis>
              <RouterLink v-if="personDetailRoute" :to="detailLocation(person.id, personDetailRoute)">{{ person.name }}</RouterLink>
              <span v-else>{{ person.name }}</span>
            </j-ellipsis>
            <small v-if="person.accounts?.length"><j-ellipsis>{{ usernames(person) }}</j-ellipsis></small>
          </div>
        </div>
      </template>
      <template #organizations="person">
        <PersonTags v-if="person.organizations?.length" :items="person.organizations" />
        <span v-else>{{ t(person.organizationAssigned ? 'Department.organization.hiddenOrganization' : 'Department.organization.unassigned') }}
          <j-permission-button v-if="unassigned" :has-permission="personPermissions.save" type="link" size="small" @click="editPerson(person)">
            {{ t('Department.organization.assign') }}
          </j-permission-button>
        </span>
      </template>
      <template #qualificationCount="person">
        <a-button v-if="person.qualificationCount && personDetailRoute" type="link" size="small" @click="openQualifications(person.id)">
          {{ t('Department.organization.certificates', { count: person.qualificationCount }) }}
        </a-button>
        <span v-else>-</span>
      </template>
      <template #accounts="person">
        <a-tooltip v-if="person.accounts?.length" :title="usernames(person)">
          <span class="department-person__accounts">
            <a-tag class="department-person__account-name" :color="person.accounts[0].status === 1 ? 'green' : undefined">{{ person.accounts[0].username || '-' }}</a-tag>
            <a-tag v-if="person.accounts.length > 1" class="department-person__account-count">+{{ person.accounts.length - 1 }}</a-tag>
          </span>
        </a-tooltip>
        <span v-else>-</span>
      </template>
      <template #positionId="person">
        <div class="department-person__positions">
          <j-ellipsis :line-clamp="2">{{ positionNames(person) }}</j-ellipsis>
        </div>
      </template>
      <template #types="{ types }">
        <PersonTags v-if="types?.length" :items="types" />
        <span v-else>-</span>
      </template>
      <template #emptyText>
        <div>
          <CloudEmpty v-if="loadedSuccessfully && !loadError" :search="params.terms" :search-name="t('Department.person.tab')"
            :description="t('Department.person.empty')" />
        </div>
      </template>
      <template #action="person">
        <TableActions>
          <TableActionsItem v-if="personDetailRoute" common>
            <j-permission-button type="link" size="small" :has-permission="personPermissions.view"
              :tooltip="{ title: t('Department.person.qualification.open') }"
              :aria-label="t('Department.person.qualification.open')" @click="openQualifications(person.id)">
              <template #icon><AIcon type="SafetyCertificateOutlined" /></template>
            </j-permission-button>
          </TableActionsItem>
          <TableActionsItem common>
            <j-permission-button type="link" size="small" :has-permission="personPermissions.save"
              :tooltip="{ title: t('Department.person.edit') }" :aria-label="t('Department.person.edit')"
              :loading="loadingEditorId === person.id" @click="editPerson(person)">
              <template #icon><AIcon type="EditOutlined" /></template>
            </j-permission-button>
          </TableActionsItem>
          <TableActionsItem>
            <j-permission-button type="link" size="small" :has-permission="viewUserPermissions"
              :tooltip="{ title: t('Department.person.users') }" :aria-label="t('Department.person.users')"
              @click="userTarget = person">
              <template #icon><AIcon type="LinkOutlined" /></template>
              {{ t('Department.person.users') }}
            </j-permission-button>
          </TableActionsItem>
          <TableActionsItem>
            <j-permission-button type="link" size="small" :has-permission="personPermissions.save"
              :pop-confirm="{ title: t(person.departed ? 'Department.organization.restore' : 'Department.organization.depart'),
                content: t('Department.organization.employmentImpact'), onConfirm: () => updateEmployment(person, !person.departed) }">
              {{ t(person.departed ? 'Department.organization.restore' : 'Department.organization.depart') }}
            </j-permission-button>
          </TableActionsItem>
          <TableActionsItem v-if="person.departed" separated :close-on-click="false">
            <j-permission-button type="link" size="small" danger :has-permission="personPermissions.delete"
              :tooltip="{ title: t('Department.person.delete') }" :aria-label="t('Department.person.delete')"
              :loading="deletingId === person.id" :disabled="Boolean(deletingId)"
              :pop-confirm="{
                title: t('Department.person.deleteConfirm', { name: person.name }),
                content: t('Department.person.deleteImpact'),
                okType: 'danger',
                onConfirm: () => removePerson(person),
              }">
              <template #icon><AIcon type="DeleteOutlined" /></template>
              {{ t('Department.person.delete') }}
            </j-permission-button>
          </TableActionsItem>
        </TableActions>
      </template>
    </j-pro-table>
    <PersonForm v-if="editor" :person="editor.person" :context="{ orgId, positionId, positions }"
      :types="personTypes" :types-loading="typesLoading"
      @close="editor = undefined" @saved="handleSaved" @position-created="emit('positionCreated')" />
    <PersonTransfer v-if="transferOpen && positionId" :scope="{ orgId, positionId }"
      @close="transferOpen = false" @saved="onTransferred" />
    <PersonUsersDrawer v-if="userTarget" :key="userTarget.id" :person="userTarget"
      @close="userTarget = undefined" @changed="refresh" />
    <DirectoryImportDialog v-if="importOpen" kind="person" @close="importOpen = false" @saved="handleSaved" />
  </ContentPanel>
</template>

<script setup lang="ts">
import { useDepartmentTable } from '../hooks/useDepartmentTable'
import { getFileReadUrl } from '@jetlinks-web-core/api/comm'
import { personPositionIds, personPositionName, type PersonRecord } from '@authentication-manager-ui/api/system/person'
import PersonForm from './PersonForm.vue'
import PersonTags from './PersonTags.vue'
import PersonUsersDrawer from './PersonUsersDrawer.vue'
import PersonTransfer from './PersonTransfer.vue'
import DirectoryImportDialog from '../components/DirectoryImportDialog.vue'
import PersonExportButton from './PersonExportButton.vue'
import { personPermissions } from './permissions'
import { useDepartmentPeople } from './useDepartmentPeople'
import type { EmploymentCounts } from '../useDepartmentOverview'
import { useRoute, useRouter } from 'vue-router'
import { useMenuStore } from '@jetlinks-web-core/store'
import { PERSON_DETAIL_MENU, personDetailSource, readEmployment } from './personDetailNavigation'

const props = defineProps<{ orgId: string; positionId?: string; organizationIds?: string[]; unassigned?: boolean;
  employmentCounts?: EmploymentCounts }>()
const emit = defineEmits<{ changed: []; positionCreated: [] }>()
const employmentStates = ['active', 'departed'] as const
const route = useRoute()
const listRouteName = route.name
const router = useRouter()
const menuStore = useMenuStore()
const personDetailRoute = computed(() => {
  const name = menuStore.getMenu(PERSON_DETAIL_MENU)?.routeName || PERSON_DETAIL_MENU
  return router.hasRoute(name) ? name : undefined
})
const transferOpen = ref(false)
const importOpen = ref(false)
const {
  t, viewUserPermissions, canView, canSave, editor, userTarget,
  deletingId, loadingEditorId, newPerson, editPerson, removePerson,
  table, params, loadFailed, defaultQuery, columns, positions, positionsFailed, queryPersons, search, refresh, onSaved,
  personTypes, typesFailed, typesLoading, loadTypes, employment, updateEmployment,
  hiddenColumns, selectedIds, changeEmployment,
} = useDepartmentPeople(props, () => emit('changed'), readEmployment(route.query))
const accessMessage = computed(() => canView.value ? undefined : t('Department.person.noPermission'))
const employmentOptions = computed(() => employmentStates.map(status => ({
  value: status,
  payload: { status, label: t('Department.organization.' + status), count: props.employmentCounts?.[status] },
})))
watch(canSave, allowed => {
  if (!allowed) importOpen.value = transferOpen.value = false
})
const columnOptions = computed(() => columns.value.filter(col => col.key !== 'name' && col.key !== 'action')
  .map(col => ({ label: col.title, value: col.key })))

function selectRows(keys: (string | number)[]) {
  selectedIds.value = keys.map(String)
}

function detailLocation(id: string, name: string) {
  const orgId = props.positionId ? (typeof route.query.departmentId === 'string' ? route.query.departmentId : '') : props.orgId
  return { name, params: { id }, query: personDetailSource(orgId, props.unassigned, employment.value, props.positionId) }
}

function openQualifications(id: string) {
  if (!canView.value || !personDetailRoute.value) return
  const location = detailLocation(id, personDetailRoute.value)
  void router.push({ ...location, query: { ...location.query, tab: 'qualifications' } })
}

function rememberEmployment() {
  changeEmployment()
  const value = employment.value === 'departed' ? 'departed' : undefined
  if (route.query.employment === value) return
  const query = { ...route.query, employment: value, ...(props.positionId ? { tab: 'person' } : {}) }
  void router.replace({ query })
}

watch(() => [route.name, readEmployment(route.query)] as const, ([name, next]) => {
  if (name !== listRouteName || next === employment.value) return
  employment.value = next
  changeEmployment()
})

function selectColumns(keys: (string | number | boolean)[]) {
  hiddenColumns.value = columnOptions.value.map(option => option.value).filter(key => !keys.includes(key))
}

function usernames(person: PersonRecord) {
  return person.accounts?.map(account => account.username).join(' / ') ?? ''
}

function handleSaved() {
  onSaved()
  emit('changed')
}

function positionNames(person: PersonRecord) {
  if (person.positions) return person.positions.map(personPositionName).join('、') || '—'
  return personPositionIds(person).map(id => positions.value.find(position => position.id === id)?.name)
    .filter(Boolean).join('、') || '—'
}

function onTransferred() {
  transferOpen.value = false
  refresh()
}
const { loadedSuccessfully, loadError, requestPage } = useDepartmentTable(queryPersons, loadFailed)
</script>

<style lang="less" scoped>
.department-person__toolbar,
.department-person__filters,
.department-person__actions { display: flex; align-items: center; flex-wrap: wrap; min-width: 0; }
.department-person__toolbar { justify-content: space-between; width: 100%; gap: .625rem 1.5rem; }
.department-person__filters {
  flex: 1 1 33rem;
  gap: .5rem;
}
.department-person__filter {
  flex: 1 1 22rem;
  min-width: 0;
  max-width: min(100%, 36rem);
}
.department-person__actions {
  gap: .375rem;
  margin-inline-start: auto;
}
.department-person__dot {
  display: inline-block;
  width: .375rem;
  height: .375rem;
  margin-inline-end: .125rem;
  border-radius: 50%;
  vertical-align: .12em;
  background: var(--line-strong);
}
.department-person__dot.is-active { background: var(--success); }
.department-person__count { color: var(--text-color-secondary); font-weight: 400; font-variant-numeric: tabular-nums; }
.department-person__identity,
.department-person__positions {
  display: flex;
  align-items: center;
  height: 2.75rem;
  min-width: 0;
  overflow: hidden;
}
.department-person__identity { gap: .5rem; }
.department-person__positions > :deep(.j-ellipsis) { width: 100%; }
.department-person__avatar {
  flex: none;
  color: var(--shell-accent-sky-ink);
  background-color: var(--shell-accent-sky-bg);
}
.department-person__identity-text {
  flex: 1;
  min-width: 0;
}
small {
  display: block;
  color: var(--text-color-secondary);
}
.department-person__accounts {
  display: inline-flex;
  align-items: center;
  gap: .25rem;
  max-width: 100%;
  min-width: 0;
}
.department-person__accounts :deep(.ant-tag) {
  margin-inline-end: 0;
}
.department-person__account-name {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.department-person__account-count {
  flex: none;
}
</style>
