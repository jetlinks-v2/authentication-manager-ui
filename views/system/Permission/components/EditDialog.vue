<template>

  <DefineEmptyCreate>
    <a-button
      type="dashed"
      style="width: 100%; margin-top: 0.3125rem"
      @click="clickAdd"
    >
      <AIcon type="PlusOutlined" /> {{ $t('components.EditDialog.859823-7') }}
    </a-button>
  </DefineEmptyCreate>
  <a-modal v-bind="$attrs"
    open
    :title="dialogTitle"
    width="min(960px, calc(100vw - 48px))"
    :mask-closable="false"
    :body-style="{ maxHeight: 'calc(100dvh - 16rem)', overflowY: 'auto', overscrollBehavior: 'contain' }"
    @ok="confirm"
    @cancel="!loading && emits('close')"
    :confirmLoading="loading"
    class="edit-dialog-container"
  >
    <a-form ref="formRef" :model="modelRef" layout="vertical">
      <a-form-item
        name="id"
        :rules="[
          { required: true, message: $t('components.EditDialog.859823-0') },
          { validator: idCheck, trigger: 'blur' },
        ]"
      >
        <template #label>
          <span style="margin-right: 0.3125rem">{{ $t('components.EditDialog.859823-1') }}</span>
          <a-tooltip :title="$t('components.EditDialog.859823-2')">
            <AIcon type="QuestionCircleOutlined" />
          </a-tooltip>
        </template>
        <a-input
          v-model:value="modelRef.id"
          :placeholder="$t('components.EditDialog.859823-0') + '(ID)'"
          :disabled="Boolean(props.data.id)"
        />
      </a-form-item>
      <a-form-item
        name="name"
        :label="$t('components.EditDialog.859823-3')"
        :rules="[
          { required: true, message: $t('components.EditDialog.859823-4') },
          {
            max: 64,
            message: $t('components.EditDialog.859823-5'),
          },
        ]"
      >
        <a-input v-model:value="modelRef.name" :placeholder="$t('components.EditDialog.859823-4')" />
      </a-form-item>
      <!-- 操作权限列表 -->
      <a-table
        :columns="editColumns"
        :data-source="modelRef.actions"
        :pagination="false"
        class="m-table"
        :scroll="{ y: 300 }"
      >
        <template #emptyText>
          <CloudEmpty :search-name="$t('ThirdPartyLogin.actions')">
            <EmptyCreateButton />
          </CloudEmpty>
        </template>
        <template #bodyCell="{ column, record, index }">
          <template v-if="column.key === 'index'">
            {{ `#${index + 1}.` }}
          </template>
          <template v-else-if="column.key === 'actions'">
            <a-button
              style="padding: 0"
              type="link"
              danger
              @click="clickRemove(index)"
            >
              <AIcon type="DeleteOutlined" />
            </a-button>
          </template>
          <template v-else-if="typeof column.key === 'string'">
            <a-form-item
              :name="['actions', index, column.key]"
              :rules="[
                {
                  required: column.key !== 'describe',
                  message: $t('components.EditDialog.859823-6', [column.title]),
                },
                {
                  max: 64,
                  message: $t('components.EditDialog.859823-5'),
                },
              ]"
            >
              <a-input v-model:value="record[column.key]" />
            </a-form-item>
          </template>
        </template>
      </a-table>
    </a-form>
    <EmptyCreateButton v-if="modelRef.actions.length" />
  </a-modal>
</template>

<script setup lang="ts">
import { createReusableTemplate } from '@vueuse/core'

import {
  checkId_api,
  editPermission_api,
  addPermission_api,
} from '@authentication-manager-ui/api/system/permission'
import { cloneDeep } from 'lodash-es'
import { usePermission } from '@jetlinks-web-core/hooks'
import type { PermissionItem } from '../typings'
import { onlyMessage } from '@jetlinks-web-core/utils'
import { editColumns, defaultAction } from '../util'
import { useI18n } from 'vue-i18n';

defineOptions({ name: 'EditDialog' })

const { t: $t } = useI18n();
const emits = defineEmits(['save', 'close'])

const props = defineProps<{ data: Partial<PermissionItem> }>()
const { hasPerm } = usePermission(computed(() => props.data.id ? 'system/Permission:update' : 'system/Permission:add'))

const dialogTitle = computed(() => (props.data.id ? $t('components.EditDialog.859823-8') : $t('components.EditDialog.859823-9')))

// 表单相关
const formRef = ref<any>()

const modelRef = reactive({
  name: props.data.name ?? '',
  id: props.data.id ?? '',
  actions: cloneDeep(props.data.id ? props.data.actions ?? [] : defaultAction.value),
})

// 校验标识是否可用
const idCheck = async (_rule: any, id: string): Promise<any> => {
  if (!id) return Promise.resolve()
  else if (id.length > 64) return Promise.reject($t('components.EditDialog.859823-5'))
  else if (props.data.id && props.data.id === modelRef.id)
    return Promise.resolve()
  else {
    const resp = await checkId_api({ id }).catch((error: unknown) => error) as { success?: boolean; response?: { data?: { message?: string } } }
    if (resp.success) return Promise.resolve()
    else return Promise.reject(resp?.response?.data?.message || $t('components.ThirdMenu.045501-24'))
  }
}

// 删除actions
const clickRemove = (index: number) => {
  modelRef.actions.splice(index, 1)
}

// 新增actions
const clickAdd = () => {
  modelRef.actions.push({
    action: '',
    name: '',
    describe: '',
  })
}

const loading = ref(false)
async function confirm() {
  if (!formRef.value || loading.value || !hasPerm.value) return
  loading.value = true
  try {
    const valid = await formRef.value.validate().then(() => true, () => false)
    if (!valid || !hasPerm.value) return
    const save = props.data.id ? editPermission_api : addPermission_api
    const response = await save({
      ...props.data,
      ...modelRef,
      actions: modelRef.actions.filter(item => item.action && item.name),
    })
    if (!response.success) throw response
    onlyMessage($t('components.EditDialog.859823-10'))
    emits('save')
  } catch {
    onlyMessage($t('components.ThirdMenu.045501-24'), 'error')
  } finally {
    loading.value = false
  }
}

const [DefineEmptyCreate, EmptyCreateButton] = createReusableTemplate()
</script>

<style lang="less" scoped>
.m-table {
  :deep(.ant-form-item) {
    margin-bottom: 0;
  }
}
</style>
