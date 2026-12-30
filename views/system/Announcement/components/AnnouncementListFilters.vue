<template>
  <ResponsiveToolbar>
    <template #leading>
      <a-segmented
        v-model:value="state"
        :options="stateOptions"
        :aria-label="$t('Announcement.column.state')"
        @change="submitFilters"
      />
    </template>
    <template #search>
      <ConditionFilter
        :fields="fields"
        :common-fields="['keyword']"
        :placeholder="$t('Announcement.search.keywordPlaceholder')"
        @change="handleSearch"
      />
    </template>
    <template #actions><slot name="actions" /></template>
  </ResponsiveToolbar>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import ResponsiveToolbar from '@jetlinks-web-core/components/ResponsiveToolbar'
import ConditionFilter, { type ConditionFieldSchema, type ConditionFilterChangePayload } from '@jetlinks-web-core/components/ConditionFilter'
import type { AnnouncementState } from '../types'

defineOptions({ name: 'AnnouncementListFilters' })

type StateFilter = 'all' | AnnouncementState
type Terms = ConditionFilterChangePayload['filter']['terms']
const emit = defineEmits<{
  (event: 'change', filter: { terms: Terms; state: StateFilter }): void
}>()
const { t: $t } = useI18n()
const state = ref<StateFilter>('all')
const terms = ref<Terms>([])
const fields = computed<ConditionFieldSchema[]>(() => [{
  title: $t('Announcement.search.keywordPlaceholder'),
  dataIndex: 'keyword',
  search: { type: 'string', termTypeOptions: ['like'] },
}])
const stateOptions = computed(() => [
  { value: 'all', label: $t('Announcement.search.allStatus') },
  { value: 'published', label: $t('Announcement.status.published') },
  { value: 'unpublished', label: $t('Announcement.status.unpublished') },
])

function handleSearch({ filter }: ConditionFilterChangePayload) {
  terms.value = filter.terms
  submitFilters()
}

function submitFilters() {
  emit('change', { terms: terms.value, state: state.value })
}
</script>
