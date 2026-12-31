<template>
  <div>
    <a-form ref="formRef" :model="formModel" layout="vertical">
      <a-row type="flex">
        <a-col flex="11.625rem">
          <a-form-item
            :label="$t('BasicInfo.Info.607342-0')"
            name="icon"
            :rules="[
              {
                required: true,
                message: $t('BasicInfo.Info.607342-1'),
                trigger: 'change',
              },
            ]"
          >
            <div class="icon-upload has-icon" v-if="formModel.icon">
              <AIcon :type="formModel.icon" style="font-size: var(--fs-90)" />
              <span class="mark" @click="dialogVisible = true">{{ $t('BasicInfo.Info.607342-2') }}</span>
            </div>

            <div
              v-else
              @click="dialogVisible = true"
              class="icon-upload no-icon"
            >
              <span>
                <AIcon type="PlusOutlined" style="font-size: var(--fs-30)" />
                <p>{{ $t('BasicInfo.Info.607342-3') }}</p>
              </span>
            </div>
          </a-form-item>
        </a-col>
        <a-col flex="auto">
          <a-row :gutter="24">
            <a-col :span="12">
              <a-form-item
                :label="$t('BasicInfo.Info.607342-4')"
                name="name"
                :rules="[
                  {
                    required: true,
                    message: $t('BasicInfo.Info.607342-5'),
                    trigger: 'change',
                  },
                  {
                    max: 64,
                    message: $t('BasicInfo.Info.607342-6'),
                    trigger: 'change',
                  },
                ]"
              >
                <a-input
                  v-model:value="formModel.name"
                  :placeholder="$t('BasicInfo.Info.607342-5')"
                />
              </a-form-item>
            </a-col>
            <a-col :span="12">
              <a-form-item
                :label="$t('BasicInfo.Info.607342-7')"
                name="code"
                :rules="[
                  {
                    max: 64,
                    message: $t('BasicInfo.Info.607342-6'),
                    trigger: 'change',
                  },
                  {
										required: true,
                    validator: checkCode,
                    trigger: 'blur',
                  },
                ]"
              >
                <a-input
                  v-model:value="formModel.code"
                  :placeholder="$t('BasicInfo.Info.607342-8')"
                />
              </a-form-item>
            </a-col>
            <a-col :span="12">
              <a-form-item
                :label="$t('BasicInfo.Info.607342-9')"
                name="url"
                :rules="[
                  { validator: checkUrl, trigger: 'blur', required: true },
                ]"
              >
                <a-input
                  v-model:value="formModel.url"
                  :placeholder="$t('BasicInfo.Info.607342-10')"
                />
              </a-form-item>
            </a-col>
            <a-col :span="12">
              <a-form-item
                :label="$t('BasicInfo.Info.607342-12')"
                name="sortIndex"
                :rules="[
                  {
                    pattern: /^(0|[1-9][0-9]*)$/,
                    message: $t('BasicInfo.Info.607342-13'),
                  },
                ]"
              >
                <a-input-number
                  v-model:value="formModel.sortIndex"
                  :placeholder="$t('BasicInfo.Info.607342-14')"
                  style="width: 100%"
                />
              </a-form-item>
            </a-col>
          </a-row>
        </a-col>
      </a-row>

      <a-form-item :label="$t('BasicInfo.Info.607342-15')" name="describe">
        <a-textarea
          v-model:value="formModel.describe"
          :rows="4"
          show-count
          :maxlength="200"
          :placeholder="$t('BasicInfo.Info.607342-16')"
        />
      </a-form-item>
    </a-form>
    <!-- 弹窗 -->
    <ChooseIconDialog
      @close="dialogVisible = false"
      v-if="dialogVisible"
      @save="confirm"
    />
  </div>
</template>

<script lang="ts" setup>
import { useRoute } from 'vue-router'
import ChooseIconDialog from '../../components/ChooseIconDialog.vue'
import { validMenuCode } from '@authentication-manager-ui/api/system/menu'
import {OWNER_KEY} from "@jetlinks-web-core/utils/consts";
import { useI18n } from 'vue-i18n';

defineOptions({ name: 'MenuBasicInfoForm' })

const { t: $t } = useI18n();
const route = useRoute()
const formRef = ref<any>()

const props = defineProps({
  value: {
    type: Object,
    default: () => ({}),
  },
})

const menuId = computed(() => route.params.id === ':id' ? undefined : String(route.params.id || ''))
const routeParams = computed(() => ({
  id: menuId.value,
  sortIndex: route.query.sortIndex == null ? undefined : Number(route.query.sortIndex),
  url: String(route.query.basePath ?? ''),
  parentId: props.value.parentId ?? route.query.pid,
}))

const formModel = reactive({
  ...routeParams.value,
  name: '',
  code: '',
  icon: '',
  describe: '',
})

const dialogVisible = ref<boolean>(false)

const confirm = (url: string) => {
  dialogVisible.value = false
  formModel.icon = url
  formRef.value.validate('icon')
}

const checkCode = async (_rule: any, value: string): Promise<any> => {
  if (!value) {
    return Promise.reject($t('BasicInfo.Info.607342-8'))
  } else if (value.length > 64) {
    return Promise.reject($t('BasicInfo.Info.607342-6'))
  } else if (
    route.params.id &&
    route.params.id !== ':id' &&
    value === props.value?.code
  ) {
    // 编辑时不校验原本的编码
    return Promise.resolve('')
  } else {
    const businessAppCode = typeof props.value?.options?.meta?.businessAppCode === 'string'
      ? props.value.options.meta.businessAppCode.trim()
      : ''
    const resp: any = await validMenuCode({
      code: value,
      owner: props.value?.owner || OWNER_KEY,
      ...(props.value?.appId ? { appId: props.value.appId } : {}),
      ...(businessAppCode ? { businessAppCode } : {}),
    })
    if (resp.result.passed) return Promise.resolve()
    else return Promise.reject($t('BasicInfo.Info.607342-17'))
  }
}

const checkUrl = async (_rule: any, value: string): Promise<any> => {
  const reg = /^\//
  if (!value) {
    return Promise.reject($t('BasicInfo.Info.607342-10'))
  }
  if(value && !reg.test(value)) {
    return Promise.reject($t('BasicInfo.Info.607342-18'))
  } else if(value.length > 128) {
    return Promise.reject($t('BasicInfo.Info.607342-11'))
  } else {
    return Promise.resolve()
  }
}

watch(
  [menuId, () => props.value],
  () => {
    Object.assign(formModel, routeParams.value, { name: '', code: '', icon: '', describe: '' }, props.value)
  },
  {
    deep: true,
    immediate: true,
  },
)

const onSave = async () => {
  const params = routeParams.value
  const fields = await formRef.value.validate()
  return { ...params, ...fields }
}

defineExpose({ onSave })
</script>

<style lang="less" scoped>
.icon-upload {
  width: 10rem;
  height: 9.375rem;
  border: 1px dashed var(--line-strong);
  font-size: var(--fs-14);
  display: flex;
  justify-content: center;
  align-items: center;
  text-align: center;
  cursor: pointer;
  transition: border-color var(--duration-fast) var(--ease-out);
  &:hover {
    border-color: var(--primary-color);
  }
}
.has-icon {
  position: relative;
  text-align: center;

  .mark {
    position: absolute;
    left: 0;
    top: 0;
    display: none;
    background-color: color-mix(in srgb, var(--text-color) 65%, transparent);
    color: var(--bg);
    width: 100%;
    height: 100%;
    font-size: var(--fs-16);
    align-items: center;
    justify-content: center;
  }
  &:hover .mark {
    display: flex;
  }
}
.no-icon {
  background-color: var(--canvas);
}
</style>
