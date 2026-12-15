<template>
  <a-select :value="values ?? value" :mode="values === undefined ? undefined : 'multiple'" :options="options"
    :loading="loading" :placeholder="placeholder" :filter-option="false" show-search allow-clear
    @update:value="updateValue"
    @dropdown-visible-change="open" @search="search" @popup-scroll="scroll">
    <template #notFoundContent>
      <a-spin v-if="loading" size="small" />
      <span v-else>{{ t(failed ? 'Department.person.candidatesFailed' : 'Department.person.candidatesEmpty') }}</span>
    </template>
  </a-select>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { SelectProps } from 'ant-design-vue'
import { usePersonCandidateOptions, type CandidateQuery } from './usePersonCandidateOptions'

const props = defineProps<{ value?: string; values?: string[]; placeholder: string; query: CandidateQuery }>()
const emit = defineEmits<{ 'update:value': [value: string | undefined]; 'update:values': [values: string[]] }>()
const { t } = useI18n()
const { options, loading, failed, open, search, scroll } = usePersonCandidateOptions(props)

function updateValue(value: SelectProps['value']) {
  if (props.values === undefined) emit('update:value', typeof value === 'string' ? value : undefined)
  else emit('update:values', Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [])
}
</script>
