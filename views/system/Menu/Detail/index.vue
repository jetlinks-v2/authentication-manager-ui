<template>
  <DetailWorkspace
    :key="menuId"
    :entity-id="menuId"
    :status="status"
    :tabs="tabs"
    :active-tab="activeKey"
    :back-label="$t('Api.index.558884-1')"
    :guard-route-leave="false"
    :skeleton-tab-count="tabs.length"
    :skeleton-preset="activeKey === 'basic' ? 'form' : 'table'"
    :body-scroll="activeKey === 'basic' ? 'auto' : 'none'"
    @tab-change="activeKey = $event"
    @back="backToList"
    @retry="load"
  >
    <BasicInfo
      v-if="activeKey === 'basic'"
      :key="menuId"
      :value="initData"
      @saved="onSaved"
      @refresh="load"
    />
    <ButtonMange v-else :value="initData" :ready="status === 'ready'" @refresh="load" />
  </DetailWorkspace>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { DetailWorkspace } from '@jetlinks-web-core/components'
import { useMenuStore } from '@jetlinks-web-core/store/menu'
import { onlyMessage } from '@jetlinks-web-core/utils'
import { getMenuInfo, type MenuDefinition } from '@authentication-manager-ui/api/system/menu'
import BasicInfo from './BasicInfo/index.vue'
import ButtonMange from './ButtonMange/index.vue'

defineOptions({ name: 'MenuDetail' })

const { t: $t } = useI18n()
const route = useRoute()
const router = useRouter()
const menuStore = useMenuStore()
const menuId = computed(() => typeof route.params.id === 'string' ? route.params.id : '')
const activeKey = ref('basic')
const initData = ref<Partial<MenuDefinition>>({})
const status = ref<'loading' | 'ready' | 'not-found' | 'error'>('loading')
const tabs = computed(() => [
  { key: 'basic', label: $t('Detail.index.765389-0') },
  { key: 'button', label: $t('Detail.index.765389-1'), disabled: !initData.value.id },
])
let generation = 0

function backToList() {
  const previous = router.options.history.state.back
  if (typeof previous === 'string' && router.resolve(previous).name === 'system/Menu') {
    router.back()
  } else {
    menuStore.jumpPage('system/Menu')
  }
}

function onSaved() {
  onlyMessage($t('BasicInfo.index.966110-3'))
}

async function load() {
  const id = menuId.value
  const requestId = ++generation
  initData.value = {}
  if (!id || id === ':id') {
    status.value = id ? 'ready' : 'not-found'
    return
  }
  status.value = 'loading'
  try {
    const response = await getMenuInfo(id)
    if (requestId !== generation) return
    if (!response.success) throw response
    if (!response.result) {
      status.value = 'not-found'
      return
    }
    if (String(response.result.id) !== id) throw new Error('Unexpected menu ID')
    initData.value = response.result
    status.value = 'ready'
  } catch (error) {
    if (requestId !== generation) return
    const failure = error as { status?: number; response?: { status?: number; data?: { status?: number } }; data?: { status?: number } }
    const responseStatus = failure?.response?.status ?? failure?.response?.data?.status ?? failure?.status ?? failure?.data?.status
    status.value = responseStatus === 404 ? 'not-found' : 'error'
  }
}

watch(menuId, () => {
  activeKey.value = 'basic'
  void load()
}, { immediate: true })
onBeforeUnmount(() => { generation++ })
</script>
