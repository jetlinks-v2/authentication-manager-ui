<template>
  <a-modal open centered :width="720" :title="t('ThirdPartyApplication.links.configure')"
    :mask-closable="false" :closable="!busy" :keyboard="!busy" :footer="canSave ? undefined : null"
    :ok-text="t('ThirdPartyApplication.links.publish')" :confirm-loading="busy"
    :cancel-button-props="{ disabled: busy }" :ok-button-props="{ disabled: !canPublish }"
    @cancel="emit('close')" @ok="publish">
    <a-form layout="vertical" class="link-form" @submit.prevent>
      <a-alert v-if="error" type="error" show-icon :message="error" />
      <ThirdPartyLinkField v-for="(row, index) in rows" :key="row.id" :show-labels="index === 0"
        v-model:point-id="row.pointId" v-model:url="row.url"
        :options="options" :registered="points.has(row.pointId)" :invalid="invalid[index]"
        :can-save="canSave" :busy="busy" @remove="rows.splice(index, 1)" />
      <CloudEmpty v-if="!rows.length" :description="t(points.size ? 'ThirdPartyApplication.links.empty' : 'ThirdPartyApplication.links.noPoints')" />
      <a-button v-if="canSave" block type="dashed" :disabled="busy" @click="add">
        <template #icon><AIcon type="PlusOutlined" /></template>
        {{ t('ThirdPartyApplication.links.add') }}
      </a-button>
    </a-form>
  </a-modal>
</template>

<script setup lang="ts">
import { computed, onScopeDispose, ref, shallowRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { moduleRegistry } from '@jetlinks-web-core/utils/module-registry'
import { getThirdPartyLinkPoints, thirdPartyPointId } from '@jetlinks-web-core/utils/thirdPartyLinkPoints'
import type { ApiApplication, ThirdPartyLink } from '@authentication-manager-ui/api/application-center/apiApplication'
import ThirdPartyLinkField from './ThirdPartyLinkField.vue'
import { linksOf, validLink } from './thirdPartyLinks'

const props = defineProps<{
  application: ApiApplication
  canSave: boolean
  busy: boolean
  error: string
  save: (changes: ThirdPartyLink[]) => Promise<boolean>
}>()
const emit = defineEmits<{ close: [] }>()
const { t } = useI18n()
const points = shallowRef(getThirdPartyLinkPoints())
onScopeDispose(moduleRegistry.onChange(() => { points.value = getThirdPartyLinkPoints() }))

const original = new Map(linksOf(props.application).filter(Boolean).map(link => [
  thirdPartyPointId(link), { ...link, url: typeof link.url === 'string' ? link.url : '' },
]))
let nextId = 0
const rows = ref(Array.from(original, ([pointId, link]) => ({ id: nextId++, pointId, url: link.url })))
function add() {
  rows.value.push({ id: nextId++, pointId: '', url: '' })
}
if (props.canSave && points.value.size && !rows.value.length) add()

const options = computed(() => {
  const used = new Set(rows.value.map(row => row.pointId))
  const items = Array.from(points.value, ([value, point]) => ({ value, label: point.name(), disabled: used.has(value) }))
  // 未注册的历史点位仅供回显，允许保留原地址重新选择发布位置。
  for (const [value, { code, key }] of original) {
    if (!points.value.has(value) && used.has(value)) {
      items.push({ value, label: t('ThirdPartyApplication.links.unregistered', { code, key }), disabled: true })
    }
  }
  return items
})
const invalid = computed(() => rows.value.map(row =>
  points.value.has(row.pointId) && !!row.url && !validLink(row.url.trim())
))

// 按点位对比草稿和打开时的值，重新选择点位同时撤下旧地址。
const changes = computed(() => {
  const removed = new Map(original)
  const updates: ThirdPartyLink[] = []
  for (const row of rows.value) {
    removed.delete(row.pointId)
    const point = points.value.get(row.pointId)
    if (point && row.url.trim() !== original.get(row.pointId)?.url) {
      updates.push({ code: point.code, key: point.key, url: row.url.trim() })
    }
  }
  return [...updates, ...Array.from(removed.values(), link => ({ ...link, url: '' }))]
})
const canPublish = computed(() => changes.value.length > 0 && rows.value.every((row, index) =>
  row.pointId && (!points.value.has(row.pointId) || (row.url.trim() && !invalid.value[index]))
))

async function publish() {
  if (!canPublish.value) return
  if (await props.save(changes.value)) emit('close')
}
</script>

<style scoped>
.link-form {
  display: grid;
  gap: var(--space-4);
  max-height: 60vh;
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: var(--space-1);
}
</style>
