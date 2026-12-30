<template>
  <div class="permission-choose-container">
    <a-input
      v-model:value="searchValue"
      style="width: 18.75rem"
      allowClear
      :placeholder="$t('components.PermissionChoose.947802-0')"
      :disabled="disabled"
    />

    <a-skeleton v-if="loading" active :paragraph="{ rows: 5 }" />
    <a-alert v-else-if="failed" type="error" show-icon :message="$t('Permission.index.071527-3')">
      <template #action><a-button size="small" @click="handleSearch">{{ $t('AccountCenter.retry') }}</a-button></template>
    </a-alert>
    <CloudEmpty v-else-if="!list.length" :search="searchValue" :search-name="$t('BasicInfo.Permission.040830-8')" />
    <div v-else class="permission-table">
      <a-row class="table-head">
        <a-col :span="firstWidth">{{ $t('components.PermissionChoose.947802-1') }}</a-col>
        <a-col :span="24 - firstWidth">{{ $t('components.PermissionChoose.947802-2') }}</a-col>
      </a-row>
      <div class="table-body" :style="{ 'max-height': maxHeight }">
        <a-row
          class="row"
          v-for="rowItem in list"
          :key="rowItem.id"
        >
          <a-col :span="firstWidth" class="item-name">
            <a-checkbox
              :checked="rowItem.checkAll"
              :indeterminate="rowItem.indeterminate"
              @change="(e) => selectAllOptions(e, rowItem)"
              :disabled="disabled"
            >
              <j-ellipsis>
               {{ rowItem.name }}
              </j-ellipsis>
            </a-checkbox>
          </a-col>
          <a-col :span="24 - firstWidth">
            <a-checkbox-group
              :value="rowItem.checkedList"
              :options="rowItem.options"
              @change="((val:string[])=> selectOption(rowItem, val))"
              :disabled="disabled"
            />
          </a-col>
        </a-row>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue'
import { exportPermission_api } from '@authentication-manager-ui/api/system/permission'

type PermissionType = {
  id: string
  name: string
  checkedList: string[]
  checkAll: boolean
  indeterminate: boolean
  options: any[]
}

defineOptions({ name: 'MenuPermissionChoose' })

const props = defineProps({
  value: {
    type: Array,
    default: () => [],
  },
  firstWidth: {
    type: Number,
    default: 3,
  },
  maxHeight: {
    type: String,
    default: '21.875rem',
  },
  disabled: {
    type: Boolean,
    default: false,
  },
})
const emits = defineEmits(['update:value'])

const searchValue = ref<string>('')
const loading = ref(true)
const failed = ref(false)
const sourceList = ref<any[]>([])
const list = computed(() => handleData(sourceList.value, props.value))
let generation = 0
let searchTimer: ReturnType<typeof setTimeout> | undefined

// 全选/取消全选
const selectAllOptions = (e: any, _row: PermissionType) => {
  const newValue = props.value.filter(
    (item: any) => item.permission !== _row.id,
  )
  if (e.target.checked) {
    newValue.push({
      permission: _row.id,
      actions: _row.options.map((item) => item.value),
    })
  }
  emits('update:value', newValue)
}

const selectOption = (_row: any, newValue: string[]) => {
  const newProp = props.value.filter((item: any) => item.permission !== _row.id)
  if (newValue.length) {
    newProp.push({ permission: _row.id, actions: newValue })
  }
  emits('update:value', newProp)
}

const handleData = (_arr: any[], checkedValue: any[]) => {
  return _arr.map((item) => {
    const checked = checkedValue?.find(
      (checkedItem) => checkedItem.permission === item.id,
    )

    const options =
      (item.actions &&
        item.actions.map((actionItem: any) => ({
          label: actionItem.i18nName || actionItem.name,
          value: actionItem.action,
        }))) ||
      []
    return {
      id: item.id,
      name: item.i18nName ||item.name,
      checkedList: (checked && checked.actions) || [],
      checkAll:
        (checked &&
          item.actions &&
          checked.actions.length === item.actions.length) ||
        false,
      indeterminate:
        (checked &&
          item.actions &&
          checked.actions.length < item.actions.length) ||
        false,
      options,
    }
  }) as PermissionType[]
}

async function handleSearch() {
  clearTimeout(searchTimer)
  const current = ++generation
  loading.value = true
  failed.value = false
  const keyword = searchValue.value.trim()
  try {
    const response = await exportPermission_api({
      paging: false,
      terms: keyword ? [{ column: 'name$like', value: `%${keyword}%` }] : [],
    })
    if (current !== generation) return
    if (!response.success || !Array.isArray(response.result)) throw response
    sourceList.value = response.result
  } catch {
    if (current === generation) failed.value = true
  } finally {
    if (current === generation) loading.value = false
  }
}

watch(searchValue, () => {
  generation++
  clearTimeout(searchTimer)
  loading.value = true
  searchTimer = setTimeout(handleSearch, 300)
})
onUnmounted(() => {
  generation++
  clearTimeout(searchTimer)
})
void handleSearch()
</script>

<style scoped lang="less">
.permission-choose-container {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  min-width: 0;
}

.permission-table {
  color: var(--text-color);
  font-size: var(--fs-14);
}

.table-head {
  color: var(--text-color-secondary);
  font-size: var(--fs-12);
  font-weight: 500;
  border-bottom: 1px solid var(--line);
}

.table-body {
  overflow: auto;
  overscroll-behavior: contain;
}

.row {
  align-items: center;
  border-bottom: 1px solid var(--line);
}

.table-head > div,
.row > div {
  min-width: 0;
  padding: var(--space-2) var(--space-3);
}
</style>
