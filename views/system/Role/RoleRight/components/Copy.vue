<template>
  <a-modal :maskClosable="false" :width="700" open
    :closable="!loading" :keyboard="!loading" :ok-button-props="{ disabled: !hasPerm || grantState !== 'ready' }"
    :title="$t('components.AddDialog.956922-11')" @cancel="!loading && emits('close')" @ok="onSave" :confirm-loading="loading">
    <div class="alert-info">
      <div>
        <AIcon style="margin-right: 0.5rem" type="InfoCircleFilled"/>
        {{$t('components.AddDialog.956922-12')}}
      </div>
      <div style="font-weight: 600; min-width: 12.5rem">
        <j-ellipsis>{{ data.name }}</j-ellipsis>
      </div>
    </div>
    <a-skeleton v-if="grantState === 'loading'" active :paragraph="{ rows: 5 }" />
    <a-alert v-else-if="grantState === 'error'" type="error" show-icon :message="$t('projectWorkbench.common.loadFailed')">
      <template #action><a-button @click="queryGrant">{{ $t('ProjectApplication.list.retry') }}</a-button></template>
    </a-alert>
    <a-alert v-if="saveFailed" type="error" show-icon :message="$t('Department.sheet.writeFailed')" />
    <a-form v-if="grantState === 'ready'" :disabled="loading || !!createdId" ref="formRef" :model="formData" layout="vertical">
      <a-form-item
          name="name"
          :label="$t('components.AddDialog.956922-2')"
          :rules="[
                    { required: true, message: $t('components.AddDialog.956922-3') },
                    { max: 64, message: $t('components.AddDialog.956922-4') },
                ]"
      >
        <a-input
            v-model:value="formData.name"
            :placeholder="$t('components.AddDialog.956922-5')"
            allow-clear
        />
      </a-form-item>
      <a-form-item
          name="groupId"
          :label="$t('components.AddDialog.956922-6')"
          :rules="[
                    { required: true, message: $t('components.AddDialog.956922-7') },
                ]"
      >
        <a-select
            show-search
            v-model:value="formData.groupId"
            :placeholder="$t('components.AddDialog.956922-7')"
            :options="groupOptions"
            optionFilterProp="label"
        />
      </a-form-item>
      <a-form-item name="description" :label="$t('components.AddDialog.956922-8')">
        <a-textarea
            v-model:value="formData.description"
            :placeholder="$t('components.AddDialog.956922-9')"
            allow-clear
            :maxlength="200"
            show-count
        />
      </a-form-item>
    </a-form>
  </a-modal>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import {
  bindUser_api, getPermissionDetail_api, getUserByRoleNoPaging_api, queryRoleGroup, saveRole_api, updatePermissionTree_api,
} from '@authentication-manager-ui/api/system/role'
import { onlyMessage, paramsEncodeQuery } from '@jetlinks-web-core/utils'
import type { AssetAccessPolicy, MenuPermissionNode } from '@jetlinks-web-core/hooks'
import type { RoleGroup } from '../../roleScope'
import type { FormInstance } from 'ant-design-vue'
import { usePermission } from '@jetlinks-web-core/hooks'

const props = defineProps<{ data: { id: string; name: string; groupId?: string } }>()
const emits = defineEmits<{ close: []; save: [id: string] }>()
const { t: $t } = useI18n()
const { hasPerm } = usePermission('system/Role:copy')
const formRef = ref<FormInstance>()
const loading = ref(false)
const grantState = ref<'loading' | 'ready' | 'error'>('loading')
const formData = reactive({ name: '', groupId: props.data.groupId, description: '' })
const groupOptions = ref<{ label: string; value: string }[]>([])
const createdId = ref<string>()
const saveFailed = ref(false)
let grantSaved = false
let sequence = 0
let menus: MenuPermissionNode[] = []
let assetAccesses: AssetAccessPolicy[] = []
let users: string[] = []
onScopeDispose(() => { sequence++ })

function flattenMenus(nodes: MenuPermissionNode[]): MenuPermissionNode[] {
  return nodes.flatMap(({ children, ...menu }) => [menu, ...flattenMenus(children ?? [])])
}

async function queryGrant() {
  const current = ++sequence
  const id = props.data.id
  grantState.value = 'loading'
  try {
    const [grant, members, groups] = await Promise.all([
      getPermissionDetail_api(id, paramsEncodeQuery({
        terms: [{ value: '%show":false%', termType: 'nlike', column: 'options' }],
      })),
      getUserByRoleNoPaging_api({ terms: [{ terms: [{ column: 'id$in-dimension$role', value: id }] }] }),
      queryRoleGroup({ paging: false, sorts: [{ name: 'createTime', order: 'desc' }] }),
    ])
    if (current !== sequence) return
    if (!grant?.success || !Array.isArray(grant.result?.menus) || !Array.isArray(grant.result.assetAccesses)
      || !members?.success || !Array.isArray(members.result) || !groups?.success || !Array.isArray(groups.result)) {
      grantState.value = 'error'
      return
    }
    menus = flattenMenus(grant.result.menus)
    assetAccesses = grant.result.assetAccesses
    users = members.result.map((user: { id: string }) => user.id)
    groupOptions.value = groups.result.map(({ name, id }: RoleGroup) => ({ label: name, value: id }))
    grantState.value = 'ready'
  } catch {
    if (current === sequence) grantState.value = 'error'
  }
}

async function onSave() {
  if (loading.value || !hasPerm.value || grantState.value !== 'ready' || !formRef.value) return
  const current = sequence
  loading.value = true
  saveFailed.value = false
  try {
    // Resume a partially completed copy without creating a second role.
    if (!createdId.value) {
      const valid = await formRef.value.validate().then(() => true, () => false)
      if (!valid || current !== sequence || !hasPerm.value) return
      const created = await saveRole_api({ ...formData })
      if (current !== sequence) return
      if (!created?.success || !created.result?.id) throw created
      createdId.value = created.result.id
    }
    const id = createdId.value
    if (!id) return
    if (!grantSaved && (menus.length || assetAccesses.length)) {
      const granted = await updatePermissionTree_api(id, { menus, assetAccesses })
      if (current !== sequence) return
      if (!granted?.success) throw granted
      grantSaved = true
    }
    if (users.length) {
      const bound = await bindUser_api(id, users)
      if (current !== sequence) return
      if (!bound?.success) throw bound
    }
    onlyMessage($t('Permission.index.071527-2'))
    emits('save', id)
  } catch {
    if (current === sequence) saveFailed.value = true
  } finally {
    if (current === sequence) loading.value = false
  }
}

watch(() => props.data.id, () => {
  createdId.value = undefined
  grantSaved = loading.value = saveFailed.value = false
  Object.assign(formData, { groupId: props.data.groupId, name: '', description: '' })
  void queryGrant()
}, { immediate: true })
</script>

<style lang="less" scoped>
.alert-info {
  display: flex;
  justify-content: space-between;
  padding: 0.375rem 0.75rem;
  border: 1px solid var(--line);
  border-radius: 0.25rem;
  margin-bottom: 1rem;
  background-color: var(--bg-hover);
  align-items: center;
}
</style>
