<script setup lang="ts">
import { computed, ref, toRef } from 'vue'
import { Alert, Button, Empty, Modal, Spin } from 'ant-design-vue'
import { useI18n } from 'vue-i18n'
import { EntityFormExtensions, type EntityFormMode } from '@jetlinks-web-core/entity-form'
import { ORGANIZATION_INFORMATION_POINT } from '../../../../contracts/organization'
import { useOrganizationInformation } from './useOrganizationInformation'

const props = withDefaults(defineProps<{ id?: string; mode?: EntityFormMode; writable?: boolean; includeBasic?: boolean; showActions?: boolean }>(),
  { mode: 'update', writable: false, includeBasic: true, showActions: true })
const { t } = useI18n({ useScope: 'local', messages: {
  zh: { select: '请选择组织', retry: '重新加载', discard: '放弃未保存的组织资料修改？', continue: '继续编辑', leave: '放弃修改' },
  en: { select: 'Select an organization', retry: 'Reload', discard: 'Discard unsaved organization information?', continue: 'Continue editing', leave: 'Discard' },
} })
const { bindings, values, access, loading, error, load, save } = useOrganizationInformation(toRef(props, 'id'), toRef(props, 'mode'), toRef(props, 'writable'), toRef(props, 'includeBasic'))
const form = ref<InstanceType<typeof EntityFormExtensions>>()
const dirty = ref(false)
const contextKey = computed(() => JSON.stringify([props.id, props.mode]))
async function beforeLeave() {
  if (!dirty.value) return true
  return new Promise<boolean>(resolve => Modal.confirm({ title: t('discard'), okText: t('leave'), cancelText: t('continue'),
    onOk: () => { form.value?.restore(); resolve(true) }, onCancel: () => resolve(false) }))
}
function collect() {
  const patch = bindings.value.length ? form.value?.collect() : {}
  // Existing hierarchy updates omit untouched extensions; creation and pending drafts still require metadata.
  if (loading.value || error.value) return props.mode === 'update' && !dirty.value && patch && !Object.keys(patch).length ? {} : undefined
  return patch
}
defineExpose({ collect, beforeLeave })
</script>

<template>
  <Empty v-if="!id && mode !== 'create'" :description="t('select')" />
  <Spin v-else :spinning="loading">
    <Alert v-if="error" type="error" show-icon :message="error"><template #action><Button type="link" @click="load">{{ t('retry') }}</Button></template></Alert>
    <EntityFormExtensions v-if="bindings.length" ref="form" :key="contextKey" :point="ORGANIZATION_INFORMATION_POINT" :mode="mode"
      :bindings="bindings" :values="values" :access="access" :show-actions="showActions" :submit="showActions ? save : undefined"
      @dirty-change="dirty = $event" />
  </Spin>
</template>
