<template>
  <a-modal
    open
    width="min(640px, calc(100vw - 48px))"
    :title="t(person ? 'Department.person.editTitle' : 'Department.person.add')"
    :confirm-loading="saving"
    :ok-button-props="{ disabled: loadingPositions }"
    :closable="!saving"
    :mask-closable="false"
    :keyboard="!saving"
    @ok="confirm"
    @cancel="!saving && emit('close')"
  >
    <div class="person-form__body">
    <a-alert v-if="saveError" type="error" show-icon :message="t(saveError)" />
    <a-form ref="form" class="person-form" :model="formModel" layout="vertical" :disabled="saving" @finish="submit">
      <a-form-item name="name" :label="t('Department.person.name')"
        :rules="[{ required: true, whitespace: true, message: t('Department.person.nameRequired') }]">
        <a-input v-model:value="draft.name" :maxlength="128" :placeholder="t('Department.organization.personNameExample')" />
      </a-form-item>
      <div class="person-form__contact">
        <a-form-item name="telephone" :label="t('Department.person.telephone')"
          :rules="[{ validator: validateTelephone, transform: trim }]">
          <a-input v-model:value="draft.telephone" type="tel" :maxlength="32" :placeholder="t('Department.organization.optional')" />
        </a-form-item>
        <a-form-item name="email" :label="t('Department.person.email')"
          :rules="[{ type: 'email', transform: trim, message: t('Department.person.emailInvalid') }]">
          <a-input v-model:value="draft.email" :maxlength="256" :placeholder="t('Department.organization.optional')" />
        </a-form-item>
      </div>
      <a-form-item name="organizationIds" :label="t('Department.organization.organization')"
        :rules="person ? [] : [{ type: 'array', required: true, min: 1, message: t('Department.organization.choose') }]">
        <PersonSelectionField v-model:value="draft.organizationIds" :labels="organizationLabels"
          :add-label="t('Department.organization.addOrganization')" icon="TeamOutlined"
          :loading="organizationLoading" :disabled="saving || organizationLoadFailed">
          <template #picker="{ setValue }">
            <AutoTree v-if="organizationTree.length" :tree-data="organizationPickerTree"
              v-model:expanded-keys="expandedOrganizations" :selectable="false" checkable check-strictly
              :checked-keys="draft.organizationIds" @check="setValue(Array.isArray($event) ? $event : $event.checked)" />
            <a-empty v-else :image="Empty.PRESENTED_IMAGE_SIMPLE" />
          </template>
        </PersonSelectionField>
        <a-alert v-if="organizationLoadFailed" type="error" show-icon :message="t('Department.person.configFailed')" />
      </a-form-item>
      <a-form-item name="positionIds">
        <template #label>
          {{ t('Department.organization.positions') }}
          <j-permission-button has-permission="system/Department:bind-position" v-if="draft.organizationIds.length && organizationTree.length"
            class="person-form__new-position" type="link" size="small" @click="positionOpen = true">
            <AIcon type="PlusOutlined" /> {{ t('Department.organization.newPosition') }}
          </j-permission-button>
        </template>
        <a-select v-model:value="draft.positionIds" mode="multiple" :options="positionOptions" :loading="loadingPositions" allow-clear
          :disabled="!draft.organizationIds.length || loadingPositions || positionLoadFailed" show-search option-filter-prop="label"
          :placeholder="t(draft.organizationIds.length ? 'Department.organization.choosePositions' : 'Department.organization.chooseOrganizationFirst')" />
        <a-alert v-if="positionLoadFailed" type="error" show-icon :message="t('Department.person.positionsLoadFailed')" />
        <a-alert v-else-if="removedPositions" type="warning" show-icon
          :message="t('Department.organization.removedPositions', { count: removedPositions })" />
      </a-form-item>
      <a-form-item name="typeIds" :label="t('Department.person.types')">
        <a-select v-model:value="selectedTypeIds" mode="multiple" :options="typeOptions" :loading="typesLoading" allow-clear
          :disabled="saving || typesLoading || !types" show-search option-filter-prop="label"
          :placeholder="t('Department.person.typesPlaceholder')" />
        <div v-if="historicalTypes.length" class="person-form__history">
          {{ t('Department.person.historicalTypes') }}
          <a-tag v-for="type in historicalTypes" :key="type.id">{{ type.name }}</a-tag>
        </div>
      </a-form-item>
      <template v-if="!person">
        <a-form-item class="person-form__account" :label="t('Department.organization.loginAccount')">
          <a-radio-group v-model:value="accountMode" button-style="solid">
            <a-radio-button value="none">{{ t('Department.organization.noAccount') }}</a-radio-button>
            <a-radio-button :disabled="!canCreateAccount" value="new">{{ t('Department.organization.newAccount') }}</a-radio-button>
            <a-radio-button :disabled="!canBind" value="existing">{{ t('Department.organization.existingAccount') }}</a-radio-button>
          </a-radio-group>
        </a-form-item>
        <a-form-item v-if="accountMode === 'existing'" name="userIds"
          :rules="[{ type: 'array', required: true, min: 1, message: t('Department.person.chooseUser') }]">
          <PersonCandidateSelect v-model:values="draft.userIds"
            :query="findUsers" :placeholder="t('Department.person.chooseUser')" />
        </a-form-item>
        <div v-if="accountMode === 'new'" class="person-form__contact">
          <a-form-item
            name="accountUsername"
            :label="t('Department.person.username')"
            :rules="[{ required: true, whitespace: true, message: t('Department.organization.usernameRequired') }]"
          >
            <a-input v-model:value="account.username" autocomplete="off" :placeholder="t('Department.organization.enterUsername')" />
          </a-form-item>
          <a-form-item
            name="accountPassword"
            :label="t('Department.organization.initialPassword')"
            :rules="[{ required: true, message: t('Department.organization.passwordRequired') }]"
          >
            <a-input-password v-model:value="account.password" autocomplete="new-password" :placeholder="t('Department.organization.enterPassword')" />
          </a-form-item>
        </div>
      </template>
    </a-form>
    </div>
  </a-modal>
  <PositionEditor v-if="positionOpen" :organizations="organizationTree" :parent-id="draft.organizationIds[0]"
    @close="positionOpen = false" @saved="onPositionSaved" />
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { Empty, type TreeProps } from 'ant-design-vue'
import type { PersonOrganization, PersonPosition, PersonRecord, PersonScope, PersonType } from '@authentication-manager-ui/api/system/person'
import { usePersonForm } from './usePersonForm'
import PersonCandidateSelect from './PersonCandidateSelect.vue'
import PersonSelectionField from './PersonSelectionField.vue'
import PositionEditor from '../positions/PositionEditor.vue'
import { flattenTree } from '../property/components/spaceDirectory'

const props = defineProps<{
  person?: PersonRecord; context: PersonScope & { positions: PersonPosition[] };
  types?: PersonType[]; typesLoading?: boolean;
}>()
const typeOptions = computed(() => (props.types ?? []).map(type => ({ value: type.id, label: type.name })))
const emit = defineEmits<{ close: []; saved: []; positionCreated: [] }>()
const positionOpen = ref(false)
const { t, form, saving, saveError, canBind, draft, trim, confirm, submit, findUsers,
  positionOptions, loadingPositions, positionLoadFailed, organizationLoading, organizationLoadFailed,
  removedPositions, canCreateAccount, accountMode, account, organizationTree, createdPosition, selectedTypeIds, historicalTypes } =
  usePersonForm(props.person, props.context, () => emit('saved'), () => props.types)
const formModel = new Proxy(draft as Record<string, unknown>, {
  get(target, prop, receiver) {
    if (prop === 'accountUsername') return account.username
    if (prop === 'accountPassword') return account.password
    return Reflect.get(target, prop, receiver)
  },
  has(target, prop) {
    if (prop === 'accountUsername' || prop === 'accountPassword') return true
    return Reflect.has(target, prop)
  },
})
const expandedOrganizations = ref<(string | number)[]>([])
const organizationPickerTree = computed(() => toPickerTree(organizationTree.value))
const organizationNodes = computed(() => flattenTree(organizationTree.value))
const organizationLabels = computed(() => new Map(
  [...(props.person?.organizations ?? []), ...organizationNodes.value].map(node => [node.id, node.name]),
))
watch(organizationNodes, (nodes) => {
  expandedOrganizations.value = nodes.filter(node => node.children?.length).map(node => node.id)
}, { immediate: true })

async function validateTelephone(_rule: unknown, value: string) {
  // 修改其他资料时，不因未改动的历史号码阻止保存。
  if (!value || value === props.person?.telephone?.trim()) return
  const mobile = /^(?:(?:\+?86|0086)-?)?1[3-9]\d{9}$/
  const landline = /^0[1-9]\d{1,2}-?[2-9]\d{6,7}$/
  if (!mobile.test(value) && !landline.test(value)) {
    throw new Error(t('Department.person.telephoneInvalid'))
  }
}

function toPickerTree(organizations: PersonOrganization[]): NonNullable<TreeProps['treeData']> {
  return organizations.map(org => ({
    key: org.id,
    title: org.name,
    children: org.children?.length ? toPickerTree(org.children) : undefined,
  }))
}

function onPositionSaved(id?: string) {
  positionOpen.value = false
  createdPosition.value = id
  emit('positionCreated')
}
</script>

<style lang="less" scoped>
.person-form__body {
  max-height: min(68vh, 40rem);
  overflow: auto;
  overscroll-behavior: contain;
}

.person-form__history {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-1);
  margin-top: 6px;
  color: var(--text-color-secondary);
  font-size: var(--fs-12);
}

.person-form__history :deep(.ant-tag) {
  max-width: 100%;
  white-space: normal;
  overflow-wrap: anywhere;
}

.person-form {
  margin-top: var(--space-3);
}

.person-form :deep(.ant-form-item) {
  margin-bottom: 0.875rem;
}

.person-form :deep(.ant-form-item-label) {
  padding-bottom: 0.375rem;
}

.person-form__account :deep(.ant-radio-group) {
  display: flex;
  flex-wrap: wrap;
  row-gap: var(--space-1);
}

.person-form__new-position {
  margin-inline-start: 0.375rem;
}

.person-form__contact {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 12rem), 1fr));
  gap: 0 var(--space-4);
}
</style>
