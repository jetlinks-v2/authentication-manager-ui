<template>
  <div class="basic-info-container">
    <div class="card">
      <TitleComponent :data="$t('BasicInfo.index.966110-0')" />
      <Info ref="basicFormRef" :value="value" />
    </div>
    <div class="card">
      <TitleComponent :data="$t('BasicInfo.index.966110-1')" />
      <Permission ref="permissionFormRef" :value="value" />
      <j-permission-button
        :has-permission="value.id ? 'system/Menu:update' : 'system/Menu:add'"
        :loading="loading"
        type="primary"
        @click="onSave"
      >
        {{ $t('BasicInfo.index.966110-2') }}
      </j-permission-button>
    </div>
  </div>
</template>

<script setup lang="ts">
import Info from './Info.vue'
import Permission from './Permission.vue'
import { addMenu, updateMenu } from '@authentication-manager-ui/api/system/menu'
import { onBeforeUnmount } from 'vue'
import { useMenuStore } from '@jetlinks-web-core/store/menu'
import {OWNER_KEY} from "@jetlinks-web-core/utils/consts";
import { useI18n } from 'vue-i18n';

defineOptions({ name: 'MenuBasicInfo' })

const { t: $t } = useI18n();
const menuStore = useMenuStore()

const basicFormRef = ref<any>()
const permissionFormRef = ref<any>()

const emits = defineEmits(['refresh', 'saved'])
const props = defineProps({
  value: {
    type: Object,
    default: () => ({}),
  },
})

const loading = ref(false)

let disposed = false
onBeforeUnmount(() => { disposed = true })

const handleSave = async (params: any) => {
  const resp = props.value?.id
    ? await updateMenu({ ...params, id: props.value.id })
    : await addMenu(params)
  if (disposed || !resp.success) return
  emits('saved')
  if (!props.value.id) {
    menuStore.jumpPage('system/Menu/Detail', { params: { id: resp.result.id } })
  } else {
    emits('refresh')
  }
}

/** 合并基础信息与已校验的权限字段，权限表单对新旧资产字段拥有最终解释权。 */
const onSave = async () => {
  if (loading.value || !basicFormRef.value || !permissionFormRef.value) return
  loading.value = true
  try {
    const info = await basicFormRef.value.onSave()
    if (disposed) return
    const permission = await permissionFormRef.value.onSave()
    if (disposed) return
    const accessSupportValue = permission.accessSupport
    const params = {
      ...props.value,
      ...info,
      ...permission,
      accessSupport: {
        value: accessSupportValue,
        label:
            accessSupportValue === 'unsupported'
                ? $t('BasicInfo.index.966110-4')
                : accessSupportValue === 'support'
                    ? $t('BasicInfo.index.966110-5')
                    : $t('BasicInfo.index.966110-6'),
      },
      owner: props.value.owner || OWNER_KEY,
    }
    await handleSave(params)
  } finally {
    loading.value = false
  }
}
</script>

<style lang="less" scoped>
.basic-info-container {
  .card {
    padding-top: 1.5rem;
  }
}
</style>
