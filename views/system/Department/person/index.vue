<template>
  <ContentPanel v-if="canView && orgId">
    <a-alert v-if="positionsFailed" type="error" show-icon :message="t('Department.person.configFailed')" />
    <a-alert v-if="loadFailed" type="error" show-icon :message="t('Department.person.loadFailed')">
      <template #action>
        <a-button size="small" @click="refresh">{{ t('Department.person.retry') }}</a-button>
      </template>
    </a-alert>
    <j-pro-table
      ref="table"
      class="pro-table__no-padding"
      mode="TABLE"
      row-key="id"
      :columns="columns"
      :request="queryPersons"
      :default-params="defaultQuery"
      :params="params"
      @request-error="loadFailed = true"
    >
      <template #headerLeftRender>
        <a-flex gap="small" align="center" wrap="wrap">
          <ConditionFilter
            class="department-person__filter"
            no-margin
            target="department-person"
            :columns="columns"
            @change="search"
          />
          <j-permission-button v-if="canSave" type="primary" :has-permission="personPermissions.save"
            @click="newPerson">
            <AIcon type="PlusOutlined" />
            {{ t('Department.person.add') }}
          </j-permission-button>
          <j-permission-button v-if="canSave && positionId" :has-permission="personPermissions.save"
            @click="transferOpen = true">{{ t('Department.person.transfer') }}</j-permission-button>
        </a-flex>
      </template>
      <template #positionId="person">{{ positionNames(person) }}</template>
      <template #emptyText>
        <CloudEmpty v-if="!loadFailed" :search="params.terms" :search-name="t('Department.person.tab')"
          :description="t('Department.person.empty')" />
      </template>
      <template #action="person">
        <TableActions>
          <TableActionsItem common>
            <j-permission-button type="link" size="small" :has-permission="personPermissions.view"
              :tooltip="{ title: t('Department.person.qualification.open') }"
              :aria-label="t('Department.person.qualification.open')" @click="qualificationTarget = person">
              <template #icon><AIcon type="SafetyCertificateOutlined" /></template>
            </j-permission-button>
          </TableActionsItem>
          <TableActionsItem v-if="canSave" common>
            <j-permission-button type="link" size="small" :has-permission="personPermissions.save"
              :tooltip="{ title: t('Department.person.edit') }" :aria-label="t('Department.person.edit')"
              :loading="loadingEditorId === person.id" @click="editPerson(person)">
              <template #icon><AIcon type="EditOutlined" /></template>
            </j-permission-button>
          </TableActionsItem>
          <TableActionsItem v-if="canViewUsers" common>
            <j-permission-button type="link" size="small" :has-permission="viewUserPermissions"
              :tooltip="{ title: t('Department.person.users') }" :aria-label="t('Department.person.users')"
              @click="userTarget = person">
              <template #icon><AIcon type="LinkOutlined" /></template>
            </j-permission-button>
          </TableActionsItem>
          <TableActionsItem v-if="canDelete" common>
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
            </j-permission-button>
          </TableActionsItem>
        </TableActions>
      </template>
    </j-pro-table>
    <PersonForm v-if="editor && canSave" :person="editor.person" :context="{ orgId, positionId, positions }"
      @close="editor = undefined" @saved="onSaved" />
    <PersonTransfer v-if="transferOpen && canSave && positionId" :scope="{ orgId, positionId }"
      @close="transferOpen = false" @saved="onTransferred" />
    <PersonUsersDrawer v-if="userTarget && canViewUsers" :key="userTarget.id" :person="userTarget"
      @close="userTarget = undefined" />
    <PersonQualificationsDrawer v-if="qualificationTarget && canView" :key="qualificationTarget.id"
      :person="qualificationTarget" @close="qualificationTarget = undefined" />
  </ContentPanel>
  <CloudEmpty v-else :description="t(canView ? 'Department.person.chooseOrganization' : 'Department.person.noPermission')" />
</template>

<script setup lang="ts">
import { personPositionIds, personPositionName, type PersonRecord } from '@authentication-manager-ui/api/system/person'
import PersonForm from './PersonForm.vue'
import PersonUsersDrawer from './PersonUsersDrawer.vue'
import PersonQualificationsDrawer from './PersonQualificationsDrawer.vue'
import PersonTransfer from './PersonTransfer.vue'
import { personPermissions } from './permissions'
import { useDepartmentPeople } from './useDepartmentPeople'

const props = defineProps<{ orgId: string; positionId?: string }>()
const transferOpen = ref(false)
const {
  t, viewUserPermissions, canView, canSave, canDelete, canViewUsers, editor, userTarget, qualificationTarget,
  deletingId, loadingEditorId, newPerson, editPerson, removePerson,
  table, params, loadFailed, defaultQuery, columns, positions, positionsFailed, queryPersons, search, refresh, onSaved,
} = useDepartmentPeople(props)

function positionNames(person: PersonRecord) {
  if (person.positions) return person.positions.map(personPositionName).join('、') || '—'
  return personPositionIds(person).map(id => positions.value.find(position => position.id === id)?.name)
    .filter(Boolean).join('、') || '—'
}

function onTransferred() {
  transferOpen.value = false
  refresh()
}
</script>

<style scoped>
.department-person__filter {
  flex: 1;
}
</style>
