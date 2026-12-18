<template>
  <div v-if="failed" class="ancestor-positions">
    {{ t('Department.position.ancestorError') }}
    <a-button type="link" @click="reload">{{ t('Department.position.retry') }}</a-button>
  </div>
  <div v-else-if="positions.length" class="ancestor-positions">
    <span>{{ t('Department.position.ancestors') }}</span>
    <a-button v-for="row in positions" :key="row.id" type="link" :title="row.orgName"
      @click="selectedId = row.id">
      {{ row.name }}<span v-if="duplicates.has(row.name)">（{{ row.orgName || '—' }}）</span>
    </a-button>
  </div>
  <AncestorPositionDrawer v-if="selected" :key="selected.id" :position="selected" :organizations="organizations"
    :editable="visibleOwner && auth.hasPermission('system/Department:update-position')"
    @close="selectedId = undefined" @saved="onSaved" />
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useAuthStore } from '@jetlinks-web-core/store/auth'
import { useAncestorPositions, type OrganizationScope } from './useAncestorPositions'
import AncestorPositionDrawer from './AncestorPositionDrawer.vue'

const props = defineProps<OrganizationScope>()
const emit = defineEmits<{ saved: [] }>()
const auth = useAuthStore()
const { t } = useI18n()
const { positions, selected, selectedId, visibleOwner, failed, reload } = useAncestorPositions(props)
const duplicates = computed(() => {
  const seen = new Set<string>()
  const repeated = new Set<string>()
  for (const { name } of positions.value) {
    if (seen.has(name)) repeated.add(name)
    seen.add(name)
  }
  return repeated
})
function onSaved() {
  reload()
  emit('saved')
}
</script>

<style scoped lang="less">
.ancestor-positions {
  flex: none;
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 4px 10px;
  padding: 12px 16px;
  color: var(--ant-text-color-secondary);
  border-top: 1px solid var(--ant-border-color-split, #eee);
  button { height: auto; padding: 0; white-space: normal; overflow-wrap: anywhere; max-width: 100%; }
}
</style>
