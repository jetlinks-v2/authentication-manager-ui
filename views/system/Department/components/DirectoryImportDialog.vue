<template>
  <a-modal
    open
    :title="title"
    width="min(760px, calc(100vw - 48px))"
    :mask-closable="false"
    :closable="!busy"
    :keyboard="!busy"
    @cancel="!busy && emit('close')"
  >
    <div class="directory-import">
      <div class="file-tools">
        <a-button :disabled="busy" @click="input?.click()">
          <template #icon><AIcon type="UploadOutlined" /></template>
          {{ t('Department.sheet.choose') }}
        </a-button>
        <input ref="input" hidden type="file" accept=".xlsx,.csv" :disabled="busy" :aria-label="title" @change="choose">
        <span v-if="file" class="filename" :title="file.name">{{ file.name }}</span>
        <div class="templates">
          <span>{{ t('Department.organization.template') }}</span>
          <a-button v-for="format in formats" :key="format" type="link" size="small" :disabled="busy"
            @click="template(format)">{{ format.toUpperCase() }}</a-button>
        </div>
      </div>
      <div v-if="phase === 'file'" class="rules">
        <div>{{ t('Department.sheet.limits') }}</div>
        <div>{{ t('Department.sheet.' + kind + 'Rules') }}</div>
      </div>
      <a-alert v-if="failure" type="error" show-icon :message="t('Department.sheet.' + failure)" />
      <div v-if="busy" class="import-progress" aria-live="polite">
        <template v-if="progress">
          <div>{{ t('Department.sheet.progress_' + progress.stage, { processed: progress.processed, total: progress.total }) }}</div>
          <a-progress :percent="Math.round(progress.processed / progress.total * 100)" />
        </template>
        <div v-else><a-spin size="small" /> {{ t('Department.sheet.reading') }}</div>
      </div>
      <template v-if="rows.length">
        <a-alert v-if="!busy" :type="failed.length ? 'warning' : phase === 'done' ? 'success' : 'info'" show-icon :message="summary">
          <template v-if="failed.length" #action>
            <a-button type="link" size="small" @click="downloadErrors">{{ t('Department.sheet.errors') }}</a-button>
          </template>
        </a-alert>
        <a-table :key="phase" size="small" row-key="line" :data-source="rows" :columns="columns"
          :pagination="{ pageSize: 6, showSizeChanger: false, hideOnSinglePage: true }" :scroll="{ x: 580 }">
          <template #bodyCell="{ column, record }">
            <template v-if="column.key === 'action'">{{ action(record as ImportRow) }}</template>
            <template v-if="column.key === 'field'">{{ field(record as ImportRow) }}</template>
            <span v-if="column.key === 'result'" :class="{ error: !record.success }">{{ reason(record as ImportRow) }}</span>
          </template>
        </a-table>
      </template>
    </div>
    <template #footer>
      <a-button :disabled="busy" @click="emit('close')">{{ t('Department.organization.close') }}</a-button>
      <a-button v-if="phase === 'file'" type="primary" :loading="busy" :disabled="busy || !file" @click="process(true)">
        {{ t('Department.organization.validateImport') }}
      </a-button>
      <a-button v-else-if="phase === 'preview'" type="primary" :loading="busy" :disabled="busy || !canCommit"
        @click="process(false)">{{ t('Department.organization.runImport') }}</a-button>
    </template>
  </a-modal>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { lastValueFrom, Subject, takeUntil, tap } from 'rxjs'
import { importDirectoryFile, type DirectoryKind, type ImportProgress, type ImportRow, type SheetFormat } from '@authentication-manager-ui/api/system/directoryImport'
import { downloadCsv, downloadSheet } from '../directoryFiles'

const props = defineProps<{ kind: DirectoryKind }>()
const emit = defineEmits<{ close: []; saved: [] }>()
const { t } = useI18n()
const title = computed(() => t(props.kind === 'person' ? 'Department.organization.importPeople' : 'Department.organization.importOrganizations'))
const input = ref<HTMLInputElement>()
const file = ref<File>()
const formats: SheetFormat[] = ['xlsx', 'csv']
const rows = ref<ImportRow[]>([])
const phase = ref<'file' | 'preview' | 'done'>('file')
const busy = ref(false)
const failure = ref('')
const progress = ref<ImportProgress>()
const disposed = new Subject<void>()
let closed = false
onBeforeUnmount(() => {
  closed = true
  disposed.next()
  disposed.complete()
})
const failed = computed(() => rows.value.filter(row => !row.success))
const skipped = computed(() => rows.value.filter(row => row.success && (row.action === 'skip' || row.action === 'sample')).length)
const canCommit = computed(() => phase.value === 'preview' && !failed.value.length && rows.value.length > skipped.value)
const summary = computed(() => {
  if (phase.value === 'done' && failed.value.length) return t('Department.sheet.rolledBack')
  return t('Department.sheet.' + phase.value, {
    ok: rows.value.length - skipped.value - failed.value.length, skipped: skipped.value, failed: failed.value.length,
  })
})
const columns = computed(() => [
  { title: t('Department.organization.line'), key: 'line', dataIndex: 'line', width: 64 },
  { title: t(props.kind === 'person' ? 'Department.person.name' : 'Department.sheet.organizations'), key: 'name', dataIndex: 'name', ellipsis: true },
  { title: t('Department.sheet.action'), key: 'action', width: 120 },
  { title: t('Department.sheet.field'), key: 'field', width: 100 },
  { title: t('Department.sheet.result'), key: 'result', width: 200 },
])
const action = (row: ImportRow) => row.action ? t('Department.sheet.action_' + row.action) : '-'
const field = (row: ImportRow) => row.field ? t('Department.sheet.' + row.field) : '-'
const reason = (row: ImportRow) => row.success
  ? t('Department.sheet.' + (row.action === 'sample' ? 'sample' : row.action === 'skip' ? 'existing' : phase.value === 'done' ? 'saved' : 'valid'))
  : t('Department.sheet.' + (row.error || 'invalid'))

function downloadErrors() {
  downloadCsv(props.kind + '-errors.csv', [columns.value.map(column => column.title),
    ...failed.value.map(row => [String(row.line), row.name || '', action(row), field(row), reason(row)])])
}

async function template(format: SheetFormat) {
  failure.value = ''
  try {
    await downloadSheet(props.kind, format)
  } catch {
    failure.value = 'downloadFailed'
  }
}

function choose(event: Event) {
  const target = event.target as HTMLInputElement
  const picked = target.files?.[0]
  target.value = ''
  if (!picked) return
  failure.value = !/\.(csv|xlsx)$/i.test(picked.name) || !picked.size || picked.size > 5 * 1024 * 1024 ? 'invalidFile' : ''
  file.value = failure.value ? undefined : picked
  rows.value = []
  phase.value = 'file'
}

async function process(preview: boolean) {
  if (!file.value || busy.value || (!preview && !canCommit.value)) return
  busy.value = true
  failure.value = ''
  progress.value = undefined
  rows.value = []
  const lines = new Set<number>()
  try {
    const final = await lastValueFrom(importDirectoryFile(props.kind, file.value, preview).pipe(
      takeUntil(disposed),
      tap(frame => {
        if (progress.value?.stage === 'complete' || (progress.value && progress.value.total !== frame.total)) {
          throw new Error('Inconsistent import progress')
        }
        progress.value = frame
        if (frame.result) {
          const row = frame.result
          if (frame.stage !== (preview ? 'validating' : 'result')
            || !Number.isInteger(row.line) || row.line < 2 || row.line > frame.total + 1
            || typeof row.success !== 'boolean' || lines.has(row.line)) {
            throw new Error('Invalid import row')
          }
          lines.add(row.line)
          rows.value.push(row)
        }
      }),
    ))
    if (closed) return
    if (final.stage !== 'complete' || final.processed !== final.total || rows.value.length !== final.total) {
      throw new Error('Incomplete import response')
    }
    phase.value = preview ? 'preview' : 'done'
    if (!preview && !failed.value.length) emit('saved')
  } catch {
    if (closed) return
    failure.value = preview ? 'validateFailed' : 'commitUnknown'
    rows.value = []
    phase.value = 'file'
    if (!preview) {
      file.value = undefined
    }
  } finally {
    busy.value = false
    progress.value = undefined
  }
}
</script>

<style lang="less" scoped>
.directory-import {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 16px;
}
.file-tools, .templates {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}
.templates {
  margin-left: auto;
  gap: 4px;
}
.filename {
  flex: 1;
  min-width: 90px;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.rules {
  color: var(--text-color-secondary);
  line-height: 1.8;
}
.error {
  color: var(--danger);
}
</style>
