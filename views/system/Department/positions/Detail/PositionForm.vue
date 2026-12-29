<script setup lang="ts">
import { Modal } from 'ant-design-vue'
import { useI18n } from 'vue-i18n'
import { useRegisterDetailLeaveGuard } from '@jetlinks-web-core/components'
import { filterSelectNode, onlyMessage } from '@jetlinks-web-core/utils'
import { usePermission } from '@jetlinks-web-core/hooks'
import { save, updatePosition, type PositionRecord } from '@authentication-manager-ui/api/system/positions'
import type { PersonOrganization } from '@authentication-manager-ui/api/system/person'
import { clearPositionTreeCache } from '../data'
import PositionRoleSelector from '../PositionRoleSelector.vue'
import PositionTreeField from '../PositionTreeField.vue'

const props = defineProps<{ record?: PositionRecord; treeData: PersonOrganization[]; positions: PositionRecord[] }>()
const emit = defineEmits<{ saved: [record: PositionRecord] }>()
const { t: $t } = useI18n()
const route = useRoute()
const formRef = ref()
const saving = ref(false)
const permission = computed(() => props.record ? 'system/Department:update-position' : 'system/Department:bind-position')
const { hasPerm } = usePermission(permission)
const formModel = reactive({
  id: props.record?.id,
  code: props.record?.code,
  name: props.record?.name,
  orgId: props.record?.orgId ?? (typeof route.query.departmentId === 'string' ? route.query.departmentId : undefined),
  roles: props.record?.roles?.map(role => role.id) ?? [],
  parentId: props.record?.parentId,
  description: props.record?.description,
})
let original = JSON.stringify(formModel)
let disposed = false
onScopeDispose(() => { disposed = true })
useRegisterDetailLeaveGuard(() => {
  if (saving.value) return false
  if (original === JSON.stringify(formModel)) return true
  return new Promise<boolean>(resolve => Modal.confirm({
    title: $t('SystemList.discardChanges'),
    onOk: () => resolve(true),
    onCancel: () => resolve(false),
  }))
})

const parentOptions = computed(() => {
  const parents = new Map(props.positions.map(item => [item.id, item.parentId]))
  function excluded(item: PositionRecord) {
    const visited = new Set<string>()
    let id = item.parentId
    while (id && !visited.has(id)) {
      if (id === props.record?.id) return true
      visited.add(id)
      id = parents.get(id)
    }
    return false
  }
  const groups = new Map<string, PositionRecord[]>()
  for (const item of props.positions) {
    if (item.id === props.record?.id) continue
    const group = groups.get(item.orgId) ?? []
    group.push(item)
    groups.set(item.orgId, group)
  }
  function options(orgs: PersonOrganization[]): PersonOrganization[] {
    return orgs.map(org => ({ ...org, disabled: true, children: [
      ...options(org.children ?? []),
      ...(groups.get(org.id) ?? []).map(item => ({ ...item, disabled: excluded(item) })),
    ] }))
  }
  return options(props.treeData)
})

async function onSave() {
  if (!formRef.value || saving.value || !hasPerm.value) return
  saving.value = true
  try {
    const valid = await formRef.value.validateFields().then(() => true, () => false)
    const { orgId, name } = formModel
    if (!valid || !orgId || !name || disposed || !hasPerm.value) return
    const roles = (formModel.roles ?? []).map(id => props.record?.roles?.find(role => role.id === id)
      ?? { id, name: id })
    const data = { ...formModel, orgId, name, roles: roles.map(({ id }) => ({ id })), sortIndex: props.record?.sortIndex }
    const response = props.record
      ? await updatePosition(props.record.orgId, { ...data, id: props.record.id })
      : await save(orgId, data)
    if (disposed) return
    if (!response?.success) {
      onlyMessage($t('Department.person.saveFailed'), 'error')
      return
    }
    const id = props.record?.id ?? response.result?.id
    if (!id) return
    clearPositionTreeCache()
    original = JSON.stringify(formModel)
    onlyMessage($t('Detail.index.707691-33'))
    emit('saved', { ...data, id, roles })
  } catch {
    if (!disposed) onlyMessage($t('Department.person.saveFailed'), 'error')
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <div class="position-form">
    <a-form ref="formRef" :model="formModel" layout="vertical" :disabled="saving">
      <a-row :gutter="24">
        <a-col :span="12">
          <a-form-item validate-first :label="$t('components.EditUserDialog.939453-37')" name="code" :rules="[
            { required: !formModel.id || !!props.record?.code, message: $t('components.EditUserDialog.939453-36') },
            { max: 64, message: $t('components.EditUserDialog.939453-5') },
            { pattern: /^[a-zA-Z0-9_-]+$/, message: $t('Save.index.902471-2') },
          ]">
            <a-input v-model:value="formModel.code" :placeholder="$t('components.EditUserDialog.939453-36')"></a-input>
          </a-form-item>
        </a-col>
        <a-col :span="12">
          <a-form-item
            :label="$t('components.EditUserDialog.939453-3-1')"
            name="name"
            :rules="[
              { required: true, whitespace: true, message: $t('positions.index.223804-4') },
              { max: 64, message: $t('components.EditUserDialog.939453-5') },
            ]"
          >
            <a-input v-model:value="formModel.name" :placeholder="$t('positions.index.223804-4')" />
          </a-form-item>
        </a-col>
      </a-row>
      <a-row :gutter="24">
        <a-col :span="12">
          <a-form-item name="orgId" :label="$t('Department.organization.organization')"
            :rules="[{ required: true, message: $t('Department.organization.choose') }]">
            <PositionTreeField :value="formModel.orgId ? [formModel.orgId] : []" :nodes="treeData"
              :disabled="saving" @update:value="formModel.orgId = $event[0]" />
          </a-form-item>
        </a-col>
        <a-col :span="12">
          <a-form-item
            name="roles"
            :label="$t('components.EditUserDialog.939453-12')"
          >
            <PositionRoleSelector v-model:value="formModel.roles" :bound-roles="props.record?.roles" :disabled="saving" />
          </a-form-item>
        </a-col>
        <a-col :span="12">
          <a-form-item :label="$t('positions.index.223804-1')">
            <a-tree-select :tree-line="{ showLeafIcon: false }" :filterTreeNode="(v, node) => filterSelectNode(v, node, 'name')" showSearch :fieldNames="{ label: 'name', value: 'id' }" allowClear v-model:value="formModel.parentId" :tree-data="parentOptions" :placeholder="$t('positions.index.223804-2')" />
          </a-form-item>
        </a-col>
      </a-row>
      <a-row :gutter="24">
        <a-col :span="24">
          <a-form-item :label="$t('BasicInfo.Info.607342-15')" name="description">
            <a-textarea
              v-model:value="formModel.description"
              :rows="4"
              show-count
              :maxlength="200"
              :placeholder="$t('BasicInfo.Info.607342-16')"
            />
          </a-form-item>
        </a-col>
      </a-row>
    </a-form>
    <j-permission-button
      :has-permission="permission"
      type="primary"
      :loading="saving"
      @click="onSave"
    >
      {{ $t('Setting.index.113436-2')}}
    </j-permission-button>
  </div>
</template>

<style scoped lang="less">
.position-form {
  padding: var(--space-4);
}
</style>
