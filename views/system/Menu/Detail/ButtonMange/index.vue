<template>

  <DefineEmptyCreate>
    <j-permission-button
      type="primary"
      :hasPermission="`${permission}:update`"
      :disabled="deleting"
      @click="openDialog('add', {})"
    >
      <AIcon type="PlusOutlined" />{{ $t('ButtonMange.index.544049-0') }}
    </j-permission-button>
  </DefineEmptyCreate>
  <a-skeleton v-if="!ready || !value.id" active :paragraph="{ rows: 6 }" />
  <div v-else class="menu-buttons">
    <ResponsiveToolbar>
      <template #actions><EmptyCreateButton /></template>
    </ResponsiveToolbar>
    <j-pro-table
      class="menu-buttons__table"
      mode="TABLE"
      no-pagination
      :body-style="{ padding: 0, background: 'transparent' }"
      :columns="columns"
      :data-source="value.buttons || []"
    >
      <template #emptyText>
        <div>
          <CloudEmpty v-if="ready && value.id" :search-name="$t('EmptyCreate.names.buttons')">
            <EmptyCreateButton />
          </CloudEmpty>
        </div>
      </template>
      <template #name="row">{{ row.i18nName || row.name }}</template>
      <template #action="row">
        <TableActions>
          <TableActionsItem common>
            <j-permission-button
              type="link"
              :has-permission="`${permission}:update`"
              :tooltip="{ title: $t('ButtonMange.index.544049-1') }"
              :disabled="deleting"
              @click="openDialog('edit', row)"
            >
              <AIcon type="EditOutlined" />
            </j-permission-button>
          </TableActionsItem>
          <TableActionsItem>
            <j-permission-button type="text" :has-permission="`${permission}:view`" @click="openDialog('view', row)">
              <template #icon><AIcon type="EyeOutlined" /></template>
              {{ $t('ButtonMange.index.544049-2') }}
            </j-permission-button>
          </TableActionsItem>
          <TableActionsItem separated :close-on-click="false">
            <j-permission-button
              type="text"
              :has-permission="`${permission}:update`"
              :disabled="deleting"
              danger
              :pop-confirm="{ title: $t('ButtonMange.index.544049-4'), onConfirm: () => clickDel(row) }"
            >
              <template #icon><AIcon type="DeleteOutlined" /></template>
              {{ $t('ButtonMange.index.544049-3') }}
            </j-permission-button>
          </TableActionsItem>
        </TableActions>
      </template>
    </j-pro-table>

    <ButtonAddDialog
      v-if="dialogVisible"
      :menu-info="value"
      :mode="dialogMode"
      :data="selectItem"
      @save="onSave"
      @close="dialogVisible = false"
    />
  </div>
</template>

<script setup lang="ts">
import { createReusableTemplate } from '@vueuse/core'

import ResponsiveToolbar from '@jetlinks-web-core/components/ResponsiveToolbar'
import { updateMenu, type MenuButton, type MenuDefinition } from '@authentication-manager-ui/api/system/menu'
import { onlyMessage } from '@jetlinks-web-core/utils'
import ButtonAddDialog from '../../components/ButtonAddDialog.vue'
import { useI18n } from 'vue-i18n';

defineOptions({ name: 'MenuButtons' })

const { t: $t } = useI18n();
const columns = computed(() => [
  {
    title: $t('ButtonMange.index.544049-5'),
    dataIndex: 'id',
    key: 'id',
    ellipsis: true
  },
  {
    title: $t('ButtonMange.index.544049-6'),
    dataIndex: 'name',
    key: 'name',
    scopedSlots: true,
    ellipsis: true
  },
  {
    title: $t('ButtonMange.index.544049-7'),
    dataIndex: 'description',
    key: 'description',
    ellipsis: true
  },
  {
    title: $t('ButtonMange.index.544049-8'),
    dataIndex: 'action',
    key: 'action',
    scopedSlots: true,
    width: 112,
    fixed: 'right',
  },
])
const permission = 'system/Menu'

const props = defineProps<{ value: Partial<MenuDefinition>; ready: boolean }>()
const emits = defineEmits(['refresh'])
const selectItem = ref<Partial<MenuButton>>({})
const dialogVisible = ref(false)
const dialogMode = ref<'add' | 'edit' | 'view'>('add')
const deleting = ref(false)

function openDialog(mode: typeof dialogMode.value, row: Partial<MenuButton>) {
  if (!props.ready || !props.value.id || deleting.value) return
  selectItem.value = row
  dialogMode.value = mode
  dialogVisible.value = true
}

async function clickDel(row: MenuButton) {
  if (!props.ready || !props.value.id || deleting.value) return
  deleting.value = true
  try {
    const buttons = props.value.buttons?.filter(item => item.id !== row.id)
    const response = await updateMenu({ ...props.value, buttons })
    if (!response.success) throw response
    onlyMessage($t('ButtonMange.index.544049-10'))
    emits('refresh')
  } catch {
    onlyMessage($t('components.ThirdMenu.045501-24'), 'error')
  } finally {
    deleting.value = false
  }
}

function onSave() {
  dialogVisible.value = false
  emits('refresh')
}

const [DefineEmptyCreate, EmptyCreateButton] = createReusableTemplate()
</script>

<style scoped lang="less">
.menu-buttons {
  display: flex;
  flex-direction: column;
  flex: 1 1 0;
  min-height: 0;
  gap: var(--space-4);

  &__table {
    flex: 1 1 0;
    min-height: 0;
    overflow: hidden;
  }
}
</style>
