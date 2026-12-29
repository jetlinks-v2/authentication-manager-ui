<template>
  <DefineEmptyCreate>
    <j-permission-button
        class="authentication-system-list-page__primary-action"
        type="primary"
        :hasPermission="`${permission}:add`"
        @click="openDialog()"
    >
        <AIcon type="PlusOutlined"/>
        {{ $t('Permission.index.473829-0') }}
    </j-permission-button>
  </DefineEmptyCreate>
  <FullPage flex transparentBackground class="permission-list">
    <ResponsiveToolbar>
      <template #search>
        <ConditionFilter :columns="columns" @change="handleSearch" />
      </template>
      <template #actions>
        <EmptyCreateButton />
        <a-dropdown :trigger="['click']">
          <a-button>{{ $t('Permission.index.473829-1') }}</a-button>
          <template #overlay>
            <a-menu>
              <a-menu-item>
                <j-permission-button :has-permission="`${permission}:import`" :loading="importing" @click="uploadRef?.click()">
                  {{ $t('Permission.index.473829-2') }}
                </j-permission-button>
              </a-menu-item>
              <a-menu-item>
                <j-permission-button
                  :has-permission="`${permission}:export`"
                  :loading="exporting"
                  :pop-confirm="{ title: $t('Permission.index.473829-3'), onConfirm: clickExport }"
                >
                  {{ $t('Permission.index.473829-4') }}
                </j-permission-button>
              </a-menu-item>
            </a-menu>
          </template>
        </a-dropdown>
      </template>
    </ResponsiveToolbar>
    <input ref="uploadRef" type="file" hidden accept=".json" :disabled="!hasPerm || importing" @change="clickImport" />
    <a-alert v-if="loadError" type="error" show-icon :message="$t('Permission.index.071527-3')">
      <template #action><a-button size="small" @click="reload">{{ $t('AccountCenter.retry') }}</a-button></template>
    </a-alert>
    <j-pro-table
      ref="tableRef"
      class="permission-list__table"
      :columns="columns"
      :request="loadPermissions"
      mode="TABLE"
      :params="params"
      :body-style="{ padding: 0, background: 'transparent' }"
      :default-params="{ sorts: [{ name: 'id', order: 'asc' }] }"
      @request-error="loadError = true"
    >
      <template #emptyText>
        <div>
          <CloudEmpty v-if="loadedSuccessfully && !loadError" :search="params.terms" :search-name="$t('BasicInfo.Permission.040830-8')">
            <EmptyCreateButton v-if="!params.terms.length" />
          </CloudEmpty>
        </div>
      </template>
      <template #id="row"><span class="permission-id">{{ row.id }}</span></template>
      <template #status="slotProps">
        <StatusTag
          :bordered="false"
          :status="slotProps.status ? 'success' : 'default'"
          :text="$t(slotProps.status ? 'Permission.index.473829-5' : 'Permission.index.473829-6')"
        />
      </template>
      <template #action="row">
        <TableActions>
          <TableActionsItem common>
            <j-permission-button
              type="link"
              :has-permission="`${permission}:update`"
              :disabled="pending.has(row.id)"
              :tooltip="{ title: $t('Permission.index.473829-7') }"
              @click="openDialog(row)"
            >
              <AIcon type="EditOutlined" />
            </j-permission-button>
          </TableActionsItem>
          <TableActionsItem :close-on-click="false">
            <j-permission-button
              type="text"
              :has-permission="`${permission}:action`"
              :disabled="pending.has(row.id)"
              :pop-confirm="{
                title: $t('Permission.index.473829-8', [$t(row.status ? 'Permission.index.473829-6' : 'Permission.index.473829-5')]),
                onConfirm: () => mutate(row, 'action'),
              }"
            >
              <template #icon><AIcon :type="row.status ? 'StopOutlined' : 'PlayCircleOutlined'" /></template>
              {{ $t(row.status ? 'Permission.index.473829-6' : 'Permission.index.473829-5') }}
            </j-permission-button>
          </TableActionsItem>
          <TableActionsItem separated :close-on-click="false">
            <j-permission-button
              type="text"
              danger
              :has-permission="`${permission}:delete`"
              :disabled="Boolean(row.status) || pending.has(row.id)"
              :tooltip="{ title: $t(row.status ? 'Permission.index.473829-9' : 'Permission.index.473829-10') }"
              :pop-confirm="{ title: $t('Permission.index.473829-11'), onConfirm: () => mutate(row, 'delete') }"
            >
              <template #icon><AIcon type="DeleteOutlined" /></template>
              {{ $t('Permission.index.473829-10') }}
            </j-permission-button>
          </TableActionsItem>
        </TableActions>
      </template>
    </j-pro-table>
  </FullPage>
  <EditDialog v-if="visible" :data="current" @close="visible = false" @save="onSave" />
</template>

<script setup lang="ts">
import { createReusableTemplate } from '@vueuse/core'

import ResponsiveToolbar from '@jetlinks-web-core/components/ResponsiveToolbar'
import type { ConditionFilterChangePayload } from '@jetlinks-web-core/components/ConditionFilter'
import EditDialog from './components/EditDialog.vue'
import {
  getPermission_api,
  editPermission_api,
  delPermission_api,
  exportPermission_api,
} from '@authentication-manager-ui/api/system/permission'
import { usePermission } from '@jetlinks-web-core/hooks'
import type { PermissionItem } from './typings'
import { onlyMessage } from '@jetlinks-web-core/utils'
import { downloadJson } from '@jetlinks-web-core/utils/comm'
import { columns } from './util'
import { useI18n } from 'vue-i18n';
import { FullPage } from "@jetlinks-web-core/layout";

defineOptions({ name: 'Permission' })

const { t: $t } = useI18n()
const permission = 'system/Permission'
const { hasPerm } = usePermission(`${permission}:import`)

const { hasPerm: canToggle } = usePermission('system/Permission:action')
const { hasPerm: canDelete } = usePermission('system/Permission:delete')
const { hasPerm: canExport } = usePermission('system/Permission:export')
const params = ref<ConditionFilterChangePayload['filter']>({ terms: [] })
const visible = ref(false)
const current = ref<Partial<PermissionItem>>({})
const tableRef = ref<{ reload: () => void }>()
const uploadRef = ref<HTMLInputElement>()
const importing = ref(false)
const exporting = ref(false)
const pending = reactive(new Set<string>())
const loadedSuccessfully = ref(false)
const loadError = ref(false)
const reload = () => tableRef.value?.reload()

async function loadPermissions(query: Record<string, unknown>, { signal }: { signal: AbortSignal }) {
  loadedSuccessfully.value = false
  loadError.value = false
  const response = await getPermission_api(query)
  if (!signal.aborted) loadedSuccessfully.value = response.success
  return response
}

function handleSearch({ filter }: ConditionFilterChangePayload) {
  params.value = filter
}

function openDialog(row?: PermissionItem) {
  current.value = { ...row }
  visible.value = true
}

async function clickImport(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file || importing.value || !hasPerm.value) return
  if (!/\.json$/i.test(file.name)) return onlyMessage($t('Permission.index.473829-14'), 'error')
  importing.value = true
  try {
    const data = JSON.parse(await file.text())
    if (!hasPerm.value) return
    const response = await editPermission_api(data)
    if (!response.success) throw response
    onlyMessage($t('Permission.index.473829-12'))
    reload()
  } catch {
    onlyMessage($t('Permission.index.473829-13'), 'error')
  } finally {
    importing.value = false
  }
}

async function clickExport() {
  if (exporting.value || !canExport.value) return
  exporting.value = true
  try {
    const response = await exportPermission_api({ ...params.value, paging: false })
    if (!response.success) throw response
    downloadJson(response.result, $t('Permission.index.473829-15'))
    onlyMessage($t('Permission.index.473829-16'))
  } catch {
    onlyMessage($t('Permission.index.473829-17'), 'error')
  } finally {
    exporting.value = false
  }
}

async function mutate(row: PermissionItem, action: 'action' | 'delete') {
  const id = row.id
  if (!id || pending.has(id)) return
  if (action === 'delete' ? row.status || !canDelete.value : !canToggle.value) return
  pending.add(id)
  try {
    const response = action === 'delete'
      ? await delPermission_api(id)
      : await editPermission_api({ ...row, status: row.status ? 0 : 1 })
    if (!response.success) throw response
    onlyMessage($t(action === 'delete' ? 'Permission.index.473829-19' : 'Permission.index.473829-18'))
    reload()
  } catch {
    onlyMessage($t('components.ThirdMenu.045501-24'), 'error')
  } finally {
    pending.delete(id)
  }
}

function onSave() {
  visible.value = false
  reload()
}

const [DefineEmptyCreate, EmptyCreateButton] = createReusableTemplate()
</script>

<style scoped lang="less">
.permission-list {
  gap: var(--space-4);

  &__table {
    flex: 1 1 0;
    min-height: 0;
    min-width: 0;
    overflow: hidden;
  }
}

.permission-id {
  font-family: var(--font-mono);
}
</style>
