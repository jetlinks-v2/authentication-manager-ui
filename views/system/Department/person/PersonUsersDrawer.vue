<template>
  <JlDrawerShell open :title="t('Department.person.usersTitle', { name: person.name })" :width="680"
    :mask-closable="false" :keyboard="!saving" @update:open="!$event && !saving && emit('close')">
    <a-flex vertical gap="small">
      <a-flex justify="space-between" align="center" gap="small" wrap="wrap">
        <a-typography-text strong>
          {{ t(showCandidates ? 'Department.person.chooseUser' : 'Department.person.boundUsers') }}
        </a-typography-text>
        <a-button v-if="showCandidates" :disabled="saving" @click="browse(false)">
          {{ t('Department.person.backToBound') }}
        </a-button>
        <j-permission-button v-else type="primary" :has-permission="personPermissions.bindUser"
          :disabled="saving || person.departed" @click="browse(true)">
          <AIcon type="PlusOutlined" />
          {{ t('Department.person.bindUser') }}
        </j-permission-button>
      </a-flex>
      <a-alert v-if="loadFailed" type="error" show-icon :message="t('Department.person.usersLoadFailed')">
        <template #action>
          <a-button size="small" @click="table?.reload()">{{ t('Department.person.retry') }}</a-button>
        </template>
      </a-alert>
      <a-alert v-if="writeError" type="error" show-icon :message="t(writeError)" />
      <j-pro-table
        :key="String(showCandidates)"
        ref="table"
        class="pro-table__no-padding"
        mode="TABLE"
        row-key="id"
        :columns="columns"
        :body-style="{ padding: 0, background: 'transparent' }"
        :request="requestPage"
        :default-params="defaultQuery"
        :params="params"
        :row-selection="rowSelection"
        @request-error="loadError = true"
      >
        <template #headerLeftRender>
          <ConditionFilter no-margin :target="showCandidates ? 'person-user-candidates' : 'person-bound-users'"
            :columns="columns" @change="search" />
        </template>
        <template #headerRightRender>
          <j-permission-button v-if="showCandidates" type="primary"
            :has-permission="personPermissions.bindUser" :loading="saving"
            :disabled="!selectedUserIds.length || loadFailed" @click="changeUsers(true)">
            {{ t('Department.person.bindSelected') }}
          </j-permission-button>
          <j-permission-button v-else danger
            :has-permission="personPermissions.bindUser" :loading="saving"
            :disabled="!selectedUserIds.length || loadFailed" :pop-confirm="{
              title: t('Department.person.unbindSelectedConfirm', { count: selectedUserIds.length, name: person.name }),
              onConfirm: () => changeUsers(false),
            }">
            {{ t('Department.person.unbindSelected') }}
          </j-permission-button>
        </template>
        <template #emptyText>
          <div>
            <CloudEmpty v-if="loadedSuccessfully && !loadError" :search="params.terms" :search-name="t('Department.person.systemUser')"
              :description="t(showCandidates ? 'Department.person.noCandidates' : 'Department.person.noBoundUsers')" />
          </div>
        </template>
        <template #linked="record">
          {{ t(record.linked ? 'Department.person.userLinked' : 'Department.person.userUnlinked') }}
        </template>
      </j-pro-table>
    </a-flex>
  </JlDrawerShell>
</template>

<script setup lang="ts">
import { useDepartmentTable } from '../hooks/useDepartmentTable'
import type { PersonRecord } from '@authentication-manager-ui/api/system/person'
import { personPermissions } from './permissions'
import { usePersonUsers } from './useDepartmentPeople'

const props = defineProps<{ person: PersonRecord }>()
const emit = defineEmits<{ close: []; changed: [] }>()
const {
  t, showCandidates, loadFailed, saving, selectedUserIds, rowSelection, writeError, params, table,
  defaultQuery, columns, loadUsers, search, browse, changeUsers,
} = usePersonUsers(props.person, () => emit('changed'))
const { loadedSuccessfully, loadError, requestPage } = useDepartmentTable(loadUsers, loadFailed)
</script>
