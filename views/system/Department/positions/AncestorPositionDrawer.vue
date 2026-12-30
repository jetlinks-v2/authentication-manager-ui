<template>
  <JlDrawerShell open :width="560" @update:open="!$event && emit('close')">
    <template #head>
      <div class="position-title">{{ position.name }}</div>
      <small>{{ t('Department.position.createdAt', { time: createdAt == null ? '—' : dayjs(createdAt).format('YYYY-MM-DD HH:mm') }) }}</small>
    </template>
    <template #head-extra>
      <j-permission-button :disabled="!editable" has-permission="system/Department:update-position" type="link" @click="editing = true">{{ t('Department.organization.editPosition') }}</j-permission-button>
    </template>
    <div class="position-info">
      <section>
        <small>{{ t('Department.person.description') }}</small>
        <div class="description">{{ position.description || '—' }}</div>
      </section>
      <section>
        <small>{{ t('Department.organization.organization') }}</small>
        <div>{{ position.orgName || '—' }}</div>
      </section>
      <section>
        <header>
          <strong>{{ t('Department.organization.boundRoles') }}</strong>
          <j-permission-button :disabled="!editable" has-permission="system/Department:update-position" size="small" type="link" @click="editing = true">
            <AIcon type="PlusOutlined" />{{ t('Department.position.addRole') }}
          </j-permission-button>
        </header>
        <a-space v-if="position.roles?.length" wrap>
          <a-tag v-for="role in position.roles" :key="role.id" color="blue">{{ role.name }}</a-tag>
        </a-space>
        <span v-else>—</span>
      </section>
      <section v-if="peopleVisible">
        <header><strong>{{ t('Department.position.people') }} {{ total ?? '—' }}</strong></header>
        <a-skeleton v-if="loading" active :paragraph="{ rows: 5 }" />
          <div v-else-if="failed">{{ t('Department.person.loadFailed') }}
            <a-button type="link" @click="retry">{{ t('Department.position.retry') }}</a-button>
          </div>
          <ul v-else-if="people.length">
            <li v-for="person in people" :key="person.id">
              <a-avatar>{{ person.name?.slice(0, 1) }}</a-avatar>
              <span>{{ person.name }}</span>
              <small class="org">{{ person.organizations?.map(org => org.name).join('、') ||
                t(person.organizationAssigned ? 'Department.organization.hiddenOrganization' : 'Department.organization.unassigned') }}</small>
              <small>{{ status(person) }}</small>
            </li>
          </ul>
          <a-empty v-else-if="!loading" />
        <a-pagination v-if="total && total > pageSize" v-model:current="page"
          :page-size="pageSize" :total="total" :show-size-changer="false" />
      </section>
    </div>
    <PositionEditor v-if="editing" :record="position" :organizations="organizations"
      @close="editing = false" @saved="editing = false; emit('saved')" />
  </JlDrawerShell>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import dayjs from 'dayjs'
import { useAuthStore } from '@jetlinks-web-core/store/auth'
import type { PersonOrganization, PersonRecord } from '@authentication-manager-ui/api/system/person'
import { personPermissions } from '../person/permissions'
import { usePositionPeople, type AncestorPosition } from './useAncestorPositions'
import PositionEditor from './PositionEditor.vue'

const props = defineProps<{ position: AncestorPosition; organizations: PersonOrganization[]; editable: boolean }>()
const emit = defineEmits<{ close: []; saved: [] }>()
const { t } = useI18n()
const auth = useAuthStore()
const editing = ref(false)
const peopleVisible = computed(() => auth.hasPermission(personPermissions.view))
const canReadAccounts = computed(() => auth.hasPermission([personPermissions.viewUsers, personPermissions.bindUser]))
const { createdAt, people, total, page, pageSize, failed, loading, retry } =
  usePositionPeople(props.position.id, () => peopleVisible.value)

function status(person: PersonRecord) {
  if (person.departed) return t('Department.organization.departed')
  if (!canReadAccounts.value || !person.accounts) return t('Department.organization.active')
  if (!person.accounts.length) return t('Department.position.noAccount')
  return person.accounts.map(account => account.status == null ? '—' :
    t(account.status === 1 ? 'Department.organization.accountEnabled' : 'Department.organization.accountDisabled')).join('、')
}
</script>

<style scoped lang="less">
.position-title, .position-info { overflow-wrap: anywhere; }
small { color: var(--text-color-secondary); font-size: 13px; font-weight: normal; }
.position-info { display: grid; gap: 24px; }
.description { white-space: pre-wrap; }
header, li { display: flex; align-items: center; gap: 10px; }
header { justify-content: space-between; margin-bottom: 10px; }
ul { padding: 0; border: 1px solid var(--line); border-radius: 8px; }
li { padding: 12px; }
li + li { border-top: 1px solid var(--line); }
.ant-avatar { flex: none; background: var(--shell-status-info-bg); color: var(--primary-color); }
.org { flex: 1; min-width: 0; }
</style>
