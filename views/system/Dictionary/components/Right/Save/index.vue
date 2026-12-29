<template>
  <a-modal
    open
    :title="
      type === 'add' ? $t('Save.index.134000-0') : $t('Save.index.134000-1')
    "
    @cancel="close"
    @ok="submitData"
    :maskClosable="false"
    :confirmLoading="loading"
  >
    <a-form :model="form" layout="vertical" :rules="rules" ref="formRef">
      <a-form-item :label="$t('Right.index.572408-10')" name="name">
        <a-input
          :placeholder="$t('Save.index.134000-2')"
          v-model:value="form.name"
        ></a-input>
      </a-form-item>
      <a-form-item :label="$t('Right.index.572408-11')" name="value">
        <a-input
          :placeholder="$t('Save.index.134000-3')"
          v-model:value="form.value"
        ></a-input>
      </a-form-item>
      <a-form-item :label="$t('Right.index.572408-12')" name="text">
        <a-input
          :placeholder="$t('Save.index.134000-4')"
          v-model:value="form.text"
        ></a-input>
      </a-form-item>
    </a-form>
  </a-modal>
</template>

<script lang="ts" setup>
import type { Rule } from "ant-design-vue/es/form";
import { saveDicItem, verifyValue } from "@authentication-manager-ui/api/system/dictionary";
import { onlyMessage } from "@jetlinks-web-core/utils";
import { cloneDeep } from "lodash-es";
import { useI18n } from "vue-i18n";

defineOptions({ name: 'DictionaryItemEdit' })

const { t: $t } = useI18n();
const props = defineProps({
  type: {
    type: String,
    default: "add",
  },
  dicId: {
    type: String,
    default: "",
  },
  sort: {
    type: Number,
    default: 1,
  },
  data: {
    type: Object,
    default: () => ({}),
  },
});
const emit = defineEmits(["closeModal", "refresh"]);
const form: any = ref({
  dictId: "",
  name: "",
  value: "",
  text: "",
  ordinal: 0,
  searchCode: "",
});
const lastValue = ref();
const loading = ref(false);
const formRef = ref();
/*
 * 校验name
 */
const validateInput = async (_rule: Rule, value: string) => {
  if (value) {
    if (!/^[a-zA-Z0-9_\-]+$/.test(value)) {
      return Promise.reject($t("Save.index.134000-5"));
    }
  } else {
    return Promise.resolve();
  }
};
/**
 * 校验value唯一
 */
const validateValue = async (_rule: Rule, value: string) => {
  if (value && lastValue.value !== value) {
    const res: any = await verifyValue({
      terms: [
        {
          terms: [
            {
              value: value,
              termType: "eq",
              column: "value",
            },
            {
              value: form.value.dictId,
              termType: "eq",
              column: "dictId",
            },
          ],
        },
      ],
    });
    if (!res.success) return Promise.reject($t("projectWorkbench.common.loadFailed"))
    if (res.result) {
      return Promise.reject($t("Save.index.134000-6"));
    } else {
      return Promise.resolve();
    }
  } else {
    return Promise.resolve();
  }
};
const rules: Record<string, Rule[]> = {
  name: [
    { required: true, message: $t("Save.index.134000-2") },
    { validator: validateInput, trigger: "change" },
    { max: 64, message: $t("Save.index.134000-7"), trigger: "change" },
  ],
  value: [
    { required: true, message: $t("Save.index.134000-3"), trigger: "blur" },
    { max: 64, message: $t("Save.index.134000-7"), trigger: "change" },
    { validator: validateValue, trigger: "blur" },
  ],
  text: [
    { required: true, message: $t("Save.index.134000-4"), trigger: "blur" },
    { max: 64, message: $t("Save.index.134000-7"), trigger: "change" },
  ],
};
const submitData = async () => {
  if (loading.value) return
  loading.value = true
  try {
    if (!await formRef.value.validate().then(() => true, () => false)) return
    form.value.searchCode = form.value.name + ":" + form.value.value + ":" + form.value.text
    const res = await saveDicItem(form.value)
    if (res.status === 200 && res.success !== false) {
      onlyMessage($t("Save.index.134000-8"))
      emit("refresh")
    } else {
      onlyMessage($t("Save.index.134000-9"), "error")
    }
  } catch {
    onlyMessage($t("Save.index.134000-9"), "error")
  } finally {
    loading.value = false
  }
};
const close = () => {
  if (!loading.value) emit("closeModal");
};

onMounted(() => {
  if (props.type === "add") {
    form.value.dictId = props.dicId;
    form.value.ordinal = props.sort;
  } else {
    form.value = cloneDeep(props.data);
    lastValue.value = props.data.value;
  }
});
</script>
<style scoped lang="less"></style>
