<template>
  <a-modal
    open
    :title="title"
    :maskClosable="false"
    :width="520"
    @cancel="close"
    @ok="confirm"
    class="edit-dialog-container"
    :confirmLoading="loading"
  >
    <a-form ref="formRef" :model="formModel.data" layout="vertical">
      <a-form-item name="parentId" :label="$t('components.Save.069696-0')">
        <a-tree-select
          v-model:value="formModel.data.parentId"
          style="width: 100%"
          :allow-clear="true"
          :placeholder="$t('components.Save.069696-1')"
          :tree-data="treeData"
          :field-names="{ value: 'id' }"
          @change="handleTreeSelectChange"
        >
          <template #title="{ name }"> {{ name }} </template>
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
    <OrganizationInformation ref="extensionForm" :id="props.data.id" :mode="props.data.id ? 'update' : 'create'"
      :writable="canWrite" :include-basic="false" :show-actions="false" />
  </a-modal>
</template>

<script setup lang="ts">
import { cloneDeep } from 'lodash-es'
import { addDepartment_api, updateDepartment_api } from '@authentication-manager-ui/api/system/department'
import { onlyMessage } from '@jetlinks-web-core/utils'
import { FormType, TreeType } from '../typings';
import { filterTree, findItemById } from '../util';
import { useI18n } from 'vue-i18n';
import { usePermission } from '@jetlinks-web-core/hooks'
import OrganizationInformation from '../information/index.vue'

const { t: $t } = useI18n();
const emits = defineEmits(['save', 'close'])
const props = withDefaults(defineProps<{ treeData?: TreeType[]; data?: Partial<FormType> }>(), { treeData: () => [], data: () => ({}) })
const extensionForm = ref<InstanceType<typeof OrganizationInformation>>()
const { hasPerm: canWrite } = usePermission(computed(() => `system/Department:${props.data.id ? 'update' : 'add'}`))
async function close() { if (!loading.value && await extensionForm.value?.beforeLeave()) emits('close') }
// 弹窗相关
const title = ref<string>('')
// 表单相关
const formRef = ref<any>()
const formModel = reactive({
  data: {} as FormType,
  beforeSortIndex: '' as string | number,
})

// 保存数据
const loading = ref(false)
const confirm = async () => {
  if (loading.value || !canWrite.value || !formRef.value) return
  loading.value = true
  try {
    const fields = await formRef.value.validate().catch(() => undefined)
    const patch = extensionForm.value?.collect()
    if (!fields || !patch || !canWrite.value) return
    const response = props.data.id
      ? await updateDepartment_api({ id: props.data.id, ...fields, ...patch })
      : await addDepartment_api({ ...fields, ...patch })
    if (response?.success) {
      onlyMessage($t('components.Save.069696-7'))
      emits('save', response.result.id)
    }
  } finally {
    loading.value = false
  }
}

// 顺序选择
const treeData = computed(() => {
  if (!props.data.id) return props.treeData
  const result = cloneDeep(props.treeData) as TreeType[]
  const me = findItemById(result, props.data.id) as TreeType
  me.disabled = true
  me.children && me.children.length > 0 && filterTree(me.children)
  return result
})

const checkSort = (e: any) => {
  const value = e.target.value.match(/^[1-9]*/)[0]
  if (value) {
    formModel.data.sortIndex = value
    formModel.beforeSortIndex = value
  } else formModel.data.sortIndex = formModel.beforeSortIndex
}

/**
 * 上级组织选择改变
 */
 const handleTreeSelectChange = (val: string) => {
  // 上级组织
  formModel.data.parentId = val || ''
  const parent: any = treeData.value.find((f: any) => f.id === formModel.data.parentId)
  // 当前编辑的组织排序, 为选择上级组织的最大排序+1, 如上级组织没有自组织, 则默认为1
  formModel.data.sortIndex = parent?.children
    ? parent.children[parent.children.length - 1].sortIndex + 1
    : 1
}

//初始化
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
  {
    immediate: true,
  },
)
</script>
