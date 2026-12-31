<template>
  <a-modal
    open
    :title="title"
    :mask-closable="false"
    width="min(520px, calc(100vw - 48px))"
    class="edit-dialog-container"
    :confirm-loading="loading"
    :ok-button-props="{ disabled: !canWrite }"
    :closable="!loading"
    :keyboard="!loading"
    @cancel="close"
    @ok="confirm"
  >
    <div class="department-save-modal__body">
      <a-form ref="formRef" :model="formModel.data" layout="vertical" :disabled="loading || !canWrite">
        <a-form-item name="parentId" :label="$t('components.Save.069696-0')">
          <a-tree-select
            v-model:value="formModel.data.parentId"
            class="department-save-modal__select"
            :allow-clear="true"
            :placeholder="$t('components.Save.069696-1')"
            :tree-data="treeData"
            :field-names="{ value: 'id' }"
            @change="handleTreeSelectChange"
          >
            <template #title="{ name }">{{ name }}</template>
          </a-tree-select>
        </a-form-item>

        <a-form-item
          name="name"
          :label="$t('components.Save.069696-2')"
          :rules="[
            { required: true, message: $t('components.Save.069696-3') },
            { max: 64, message: $t('components.Save.069696-4') },
          ]"
        >
          <a-input v-model:value="formModel.data.name" :placeholder="$t('components.Save.069696-3')" />
        </a-form-item>

        <a-form-item
          name="sortIndex"
          :label="$t('components.Save.069696-5')"
          :rules="[{ required: true, message: $t('components.Save.069696-6') }]"
        >
          <a-input
            v-model:value="formModel.data.sortIndex"
            :placeholder="$t('components.Save.069696-6')"
            :maxlength="64"
            @blur="checkSort"
          />
        </a-form-item>
      </a-form>

      <OrganizationInformation
        ref="extensionForm"
        :id="props.data.id"
        :mode="props.data.id ? 'update' : 'create'"
        :writable="canWrite"
        :include-basic="false"
        :show-actions="false"
      />
    </div>
  </a-modal>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { cloneDeep } from 'lodash-es'
import { useI18n } from 'vue-i18n'
import { usePermission } from '@jetlinks-web-core/hooks'
import { onlyMessage } from '@jetlinks-web-core/utils'
import { addDepartment_api, updateDepartment_api } from '@authentication-manager-ui/api/system/department'
import type { FormType, TreeType } from '../typings'
import { filterTree, findItemById } from '../util'
import OrganizationInformation from '../information/index.vue'

defineOptions({ name: 'DepartmentSaveDialog' })

const { t: $t } = useI18n()
const emits = defineEmits(['save', 'close'])
const props = withDefaults(defineProps<{ treeData?: TreeType[]; data?: Partial<FormType> }>(), {
  treeData: () => [],
  data: () => ({}),
})

const extensionForm = ref<InstanceType<typeof OrganizationInformation>>()
const { hasPerm: canWrite } = usePermission(computed(() => `system/Department:${props.data.id ? 'update' : 'add'}`))
const title = ref('')
const formRef = ref<any>()
const formModel = reactive({
  data: {} as FormType,
  beforeSortIndex: '' as string | number,
})
const loading = ref(false)

async function close() {
  if (!loading.value && (await extensionForm.value?.beforeLeave()) !== false) {
    emits('close')
  }
}

const confirm = async () => {
  if (loading.value || !canWrite.value || !formRef.value) return
  loading.value = true
  try {
    const fields = await formRef.value.validate().catch(() => undefined)
    const patch = extensionForm.value?.collect()
    if (!fields || !patch || !canWrite.value) return
    const response: any = props.data.id
      ? await updateDepartment_api({ id: props.data.id, ...fields, ...patch })
      : await addDepartment_api({ ...fields, ...patch })
    if (response?.success) {
      onlyMessage($t('components.Save.069696-7'))
      emits('save', response.result.id)
    } else {
      onlyMessage($t('Department.sheet.writeFailed'), 'error')
    }
  } finally {
    loading.value = false
  }
}

const treeData = computed(() => {
  if (!props.data.id) return props.treeData
  const result = cloneDeep(props.treeData) as TreeType[]
  const me = findItemById(result, props.data.id) as TreeType | undefined
  if (me) {
    me.disabled = true
    if (me.children && me.children.length > 0) {
      filterTree(me.children)
    }
  }
  return result
})

const checkSort = (e: any) => {
  const value = e.target.value.match(/^[1-9]\d*/)?.[0]
  if (value) {
    formModel.data.sortIndex = value
    formModel.beforeSortIndex = value
  } else {
    formModel.data.sortIndex = formModel.beforeSortIndex
  }
}

const handleTreeSelectChange = (val: string) => {
  formModel.data.parentId = val || ''
  const parent = val ? (findItemById(treeData.value, val) as TreeType | undefined) : undefined
  const siblings = parent ? parent.children ?? [] : treeData.value
  const indices = siblings.length ? siblings.map((item) => Number(item.sortIndex) || 0) : [0]
  formModel.data.sortIndex = Math.max(...indices) + 1
  formModel.beforeSortIndex = formModel.data.sortIndex
}

const init = () => {
  if (props.data.id) {
    title.value = $t('components.Save.069696-8')
    Object.assign(formModel.data, props.data)
  } else if (props.data.parentId) {
    title.value = $t('components.Save.069696-9')
    formModel.data = {
      name: '',
      sortIndex: props.data.sortIndex ?? 1,
      parentId: props.data.parentId,
    }
  } else {
    title.value = $t('components.Save.069696-10')
    formModel.data = {
      name: '',
      sortIndex: props.data.sortIndex ?? 1,
    }
  }
  formModel.beforeSortIndex = formModel.data.sortIndex
}

watch(
  () => props.data.id,
  () => {
    init()
  },
  { immediate: true },
)
</script>

<style scoped lang="less">
.department-save-modal__body {
  max-height: min(65vh, 36rem);
  overflow: auto;
  overscroll-behavior: contain;
}

.department-save-modal__select {
  width: 100%;
}
</style>
