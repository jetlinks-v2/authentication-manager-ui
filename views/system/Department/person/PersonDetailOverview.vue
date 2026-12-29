<template>
  <SectionCard :title="t('Department.person.types')" icon="TagsOutlined">
    <a-flex v-if="person.types?.length" gap="small" wrap="wrap">
      <a-tag v-for="type in person.types" :key="type.id" color="blue">{{ type.name }}</a-tag>
    </a-flex>
    <span v-else class="person-overview__empty">{{ t('Department.person.detail.noTypes') }}</span>
  </SectionCard>
  <SectionCard :title="t('Department.organization.organization')" icon="ApartmentOutlined">
    <ul v-if="organizations.length" class="person-overview__list">
      <li v-for="org in organizations" :key="org.id">{{ org.name }}</li>
    </ul>
    <span v-else class="person-overview__empty">
      {{ t(person.organizationAssigned ? 'Department.organization.hiddenOrganization' : 'Department.organization.unassigned') }}
    </span>
  </SectionCard>
  <SectionCard :title="t('Department.organization.positions')" icon="IdcardOutlined">
    <ul v-if="person.positions?.length" class="person-overview__list">
      <li v-for="position in person.positions" :key="position.id">{{ personPositionName(position) }}</li>
    </ul>
    <span v-else class="person-overview__empty">{{ t('Department.person.detail.noPositions') }}</span>
  </SectionCard>
  <SectionCard :title="t('Department.person.detail.contact')" icon="ContactsOutlined">
    <KvGrid cols="stacked" :items="contacts">
      <div class="kv-cell">
        <dt>{{ t('Department.organization.loginAccount') }}</dt>
        <dd>
          <ul v-if="person.accounts?.length" class="person-overview__list">
            <li v-for="account in person.accounts" :key="account.id" class="person-overview__account">
              {{ account.username }}
              <a-tag v-if="account.status === 0 || account.status === 1" :color="account.status === 1 ? 'green' : undefined">
                {{ t(account.status === 1 ? 'Department.organization.accountEnabled' : 'Department.organization.accountDisabled') }}
              </a-tag>
            </li>
          </ul>
          <span v-else class="person-overview__empty">{{ t('Department.organization.noAccount') }}</span>
        </dd>
      </div>
    </KvGrid>
  </SectionCard>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import KvGrid from '@jetlinks-web-core/components/KvGrid/index.vue'
import SectionCard from '@jetlinks-web-core/components/SectionCard/index.vue'
import { personPositionName, type PersonDetail } from '@authentication-manager-ui/api/system/person'

const props = defineProps<{ person: PersonDetail }>()
const { t } = useI18n()
const organizations = computed(() => props.person.organizations?.length ? props.person.organizations
  : props.person.organization ? [props.person.organization] : [])

const contacts = computed(() => [
  { label: t('Department.person.telephone'), value: props.person.telephone || t('comm.table.empty') },
  { label: t('Department.person.email'), value: props.person.email || t('comm.table.empty') },
  { label: t('Department.person.description'), value: props.person.description || t('comm.table.empty') },
])
</script>

<style lang="less" scoped>
.person-overview__empty { color: var(--text-color-secondary); }
.person-overview__list { display: grid; gap: .375rem; margin: 0; padding: 0; list-style: none; overflow-wrap: anywhere; }
.person-overview__account { display: flex; flex-wrap: wrap; align-items: center; gap: .5rem; }
</style>
