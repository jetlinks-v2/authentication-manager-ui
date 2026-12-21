<template>
  <a-modal open :title="t('ThirdPartyApplication.links.choose')" :footer="null" centered @cancel="emit('close')">
    <a-spin :spinning="loading">
      <a-alert v-if="error" type="error" show-icon :message="error" />
      <a-list v-else-if="targets.length" :data-source="targets">
        <template #renderItem="{ item }">
          <a-list-item :key="item.id">
            <a-list-item-meta :title="item.name" :description="item.url" class="link-target" />
            <a-button type="link" :href="item.url" target="_blank" rel="noopener noreferrer" @click="emit('close')">
              {{ t('ThirdPartyApplication.links.open') }}
              <AIcon type="ExportOutlined" />
            </a-button>
          </a-list-item>
        </template>
      </a-list>
      <CloudEmpty v-else-if="!loading" :description="t('ThirdPartyApplication.links.empty')" />
    </a-spin>
  </a-modal>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { queryApiApplications } from '@authentication-manager-ui/api/application-center/apiApplication'
import { applicationError, responseBody } from '../applicationUtils'
import { targetsFor, type ThirdPartyPoint } from './thirdPartyLinks'

const props = defineProps<{ point: ThirdPartyPoint }>()
const emit = defineEmits<{ close: [] }>()
const { t } = useI18n()
const targets = ref<ReturnType<typeof targetsFor>>([])
const error = ref('')
const loading = ref(false)

watch(() => [props.point.code, props.point.key], async (_, __, onCleanup) => {
  let active = true
  onCleanup(() => { active = false })
  loading.value = true
  targets.value = []
  error.value = ''
  try {
    const page = responseBody(await queryApiApplications({
      paging: false,
      includes: ['id', 'name', 'provider', 'state', 'configurations'],
      terms: [
        { column: 'provider', termType: 'eq', value: 'api-application' },
        { column: 'state', termType: 'eq', value: 'enabled' },
      ],
    }))
    if (!Array.isArray(page?.data)) throw new Error('ThirdPartyApplication.project.invalidResponse')
    if (active) targets.value = targetsFor(page.data, props.point)
  } catch (cause) {
    if (active) error.value = applicationError(cause, t)
  } finally {
    if (active) loading.value = false
  }
}, { immediate: true })
</script>

<style scoped>
.link-target { min-width: 0; overflow-wrap: anywhere; }
</style>
