<template>
  <a-dropdown :trigger="['click']" :disabled="busy">
    <a-button :loading="busy">
      <AIcon type="ExportOutlined" /> {{ t('Department.organization.exportPeople') }}
      <span v-if="selectedIds.length"> ({{ selectedIds.length }})</span>
      <AIcon type="DownOutlined" />
    </a-button>
    <template #overlay>
      <a-menu>
        <a-menu-item key="xlsx" @click="exportPeople('xlsx')">XLSX</a-menu-item>
        <a-menu-item key="csv" @click="exportPeople('csv')">CSV</a-menu-item>
      </a-menu>
    </template>
  </a-dropdown>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { onlyMessage } from '@jetlinks-web-core/utils'
import { buildPersonQuery, type PersonQuery, type PersonScope } from '@authentication-manager-ui/api/system/person'
import type { SheetFormat } from '@authentication-manager-ui/api/system/directoryImport'
import { downloadSheet } from '../directoryFiles'

const props = defineProps<{ scope: PersonScope; query: PersonQuery; selectedIds: string[] }>()
const { t } = useI18n()
const busy = ref(false)

async function exportPeople(format: SheetFormat) {
  if (busy.value) return
  busy.value = true
  try {
    const query = buildPersonQuery(props.scope, props.query)
    if (props.selectedIds.length) {
      query.terms.push({ column: 'id', termType: 'in', type: 'and', value: [...props.selectedIds] })
    }
    await downloadSheet('person', format, false, query)
  } catch {
    onlyMessage(t('Department.sheet.downloadFailed'), 'error')
  } finally {
    busy.value = false
  }
}
</script>
