<template>
  <a-modal
    open
    :title="title"
    width="min(660px, calc(100vw - 48px))"
    :body-style="{ maxHeight: 'calc(100dvh - 16rem)', overflowY: 'auto', overscrollBehavior: 'contain' }"
    @ok="confirm"
    @cancel="!loading && emits('close')"
    :maskClosable="false"
    :confirmLoading="loading"
  >
    <a-form :model="formModel" class="basic-form" ref="formRef" layout="vertical">
      <a-form-item
        :label="$t('components.ButtonAddDialog.947292-0')"
        name="id"
        :rules="[
          { required: true, message: $t('components.ButtonAddDialog.947292-1') },
          { max: 64, message: $t('components.ButtonAddDialog.947292-2') },
        ]"
      >
        <a-auto-complete
          v-model:value="formModel.id"
          :options="codeOptions"
          :placeholder="$t('components.ButtonAddDialog.947292-1')"
          :disabled="props.mode !== 'add'"
        >
          <template #option="{ value: val, message }">
            {{ val }}
            <span class="message">{{ message }}</span>
          </template>
        </a-auto-complete>
      </a-form-item>
      <a-form-item
        :label="$t('components.ButtonAddDialog.947292-4')"
        name="name"
        :rules="[
          { required: true, message: $t('components.ButtonAddDialog.947292-5') },
          { max: 64, message: $t('components.ButtonAddDialog.947292-2') },
        ]"
      >
        <a-input
          v-model:value="formModel.name"
          :disabled="readOnly"
          :placeholder="$t('components.ButtonAddDialog.947292-5')"
        />
      </a-form-item>
      <a-form-item
        :label="$t('components.ButtonAddDialog.947292-7')"
        name="permissions"
        :rules="[
          {
            required: true,
            message: $t('components.ButtonAddDialog.947292-8'),
            validator: checkPermission,
          },
        ]"
      >
        <PermissionChoose
          :first-width="8"
          max-height="21.875rem"
          v-model:value="formModel.permissions"
          :disabled="readOnly"
        />
      </a-form-item>
      <a-form-item :label="$t('components.ButtonAddDialog.947292-9')" name="description">
        <a-textarea
          v-model:value="formModel.description"
          :rows="4"
          :placeholder="$t('components.ButtonAddDialog.947292-10')"
          :disabled="readOnly"
        />
      </a-form-item>
    </a-form>
  </a-modal>
</template>

<script setup lang="ts">
import { cloneDeep } from 'lodash-es'
import { usePermission } from '@jetlinks-web-core/hooks'
import type { MenuDefinition, MenuButton } from '@authentication-manager-ui/api/system/menu'
import { onlyMessage } from '@jetlinks-web-core/utils'
import PermissionChoose from './PermissionChoose.vue'
import { updateMenu } from '@authentication-manager-ui/api/system/menu'
import { useI18n } from 'vue-i18n';

const { t: $t } = useI18n();
const emits = defineEmits(['save', 'close'])
defineOptions({ name: 'MenuButtonDialog' })

const props = defineProps<{
  menuInfo: Partial<MenuDefinition>
  mode: 'add' | 'edit' | 'view'
  data: Partial<MenuButton>
}>()
const { hasPerm } = usePermission('system/Menu:update')
const readOnly = computed(() => props.mode === 'view')
const title = computed(() => $t({
  add: 'ButtonMange.index.544049-0',
  edit: 'ButtonMange.index.544049-1',
  view: 'ButtonMange.index.544049-2',
}[props.mode]))

const codeOptions = computed(() => [
  { label: 'add', value: 'add', message: $t('components.ButtonAddDialog.947292-3') },
  { label: 'delete', value: 'delete', message: $t('components.ButtonAddDialog.947292-11') },
  { label: 'update', value: 'update', message: $t('components.ButtonAddDialog.947292-12') },
])
const loading = ref<boolean>(false)
const formRef = ref<any>()
const formModel = reactive({
  name: '',
  id: '',
  permissions: [],
  description: '',
  ...cloneDeep(props.data),
})

const checkPermission = (_rule: any, value: string[]) => {
  if (!value || value.length < 1) return Promise.reject($t('components.ButtonAddDialog.947292-8'))
  return Promise.resolve()
}

async function confirm() {
  if (loading.value) return
  if (readOnly.value) return emits('close')
  if (!formRef.value || !hasPerm.value || !props.menuInfo.id) return
  loading.value = true
  try {
    const valid = await formRef.value.validate().then(() => true, () => false)
    if (!valid || !hasPerm.value) return
    const existing = props.menuInfo.buttons ?? []
    const draft = cloneDeep(formModel)
    const buttons = existing.some(item => item.id === draft.id)
      ? existing.map(item => item.id === draft.id ? { ...item, ...draft } : item)
      : [...existing, draft]
    const response = await updateMenu({ ...props.menuInfo, buttons })
    if (!response.success) throw response
    onlyMessage($t('components.ButtonAddDialog.947292-13'))
    emits('save')
  } catch {
    onlyMessage($t('components.ThirdMenu.045501-24'), 'error')
  } finally {
    loading.value = false
  }
}
</script>

<style scoped lang="less">
.message {
  font-size: var(--fs-12);
  color: var(--text-color-secondary);
}
</style>
