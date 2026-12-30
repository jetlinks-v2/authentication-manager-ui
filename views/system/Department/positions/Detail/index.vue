<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { DetailWorkspace, type DetailWorkspaceStatus } from '@jetlinks-web-core/components'
import { onlyMessage } from '@jetlinks-web-core/utils'
import { getDepartmentList_api } from '@jetlinks-web-core/api/system/user'
import { detail, queryPositionDetailNoPage, type PositionRecord } from '@authentication-manager-ui/api/system/positions'
import type { PersonOrganization } from '@authentication-manager-ui/api/system/person'
import Person from '../../person/index.vue'
import PositionForm from './PositionForm.vue'

defineOptions({ name: 'DepartmentPositionDetail' })
const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const routeName = route.name
const id = computed(() => route.name === routeName && typeof route.params.id === 'string' ? route.params.id : '')
const activeKey = computed(() => id.value !== ':id' && ['person', 'user'].includes(String(route.query.tab)) ? 'person' : 'basic')
const tabs = computed(() => [
  { key: 'basic', label: t('Detail.index.765389-0') },
  { key: 'person', label: t('Department.person.management') },
])
const status = ref<DetailWorkspaceStatus>('loading')
const record = shallowRef<PositionRecord>()
const organizations = shallowRef<PersonOrganization[]>([])
const positions = shallowRef<PositionRecord[]>([])
let generation = 0
onScopeDispose(() => { generation++ })

async function load() {
  const current = ++generation
  const target = id.value
  record.value = undefined
  organizations.value = []
  positions.value = []
  status.value = target ? 'loading' : 'not-found'
  if (!target) return
  let readingRecord = target !== ':id'
  try {
    if (readingRecord) {
      const response = await detail(target)
      if (generation !== current) return
      if (!response?.success || !Array.isArray(response.result)) throw response
      const position = response.result.find(item => item.id === target)
      if (!position) {
        status.value = 'not-found'
        return
      }
      record.value = position
    }
    readingRecord = false
    const [orgs, options] = await Promise.all([
      getDepartmentList_api({ paging: false, sorts: [{ name: 'sortIndex', order: 'asc' }, { name: 'createTime', order: 'asc' }] }),
      queryPositionDetailNoPage({ paging: false, sorts: [{ name: 'createTime', order: 'desc' }] }),
    ])
    if (current !== generation) return
    if (!orgs?.success || !Array.isArray(orgs.result) || !options?.success || !Array.isArray(options.result)) {
      status.value = 'error'
      return
    }
    organizations.value = orgs.result
    positions.value = options.result
    status.value = 'ready'
  } catch (error) {
    const failure = error as { status?: number; response?: { status?: number } }
    if (current === generation) status.value = readingRecord && Number(failure?.response?.status ?? failure?.status) === 404
      ? 'not-found' : 'error'
  }
}
watch(id, load, { immediate: true, flush: 'sync' })

function switchTab(key: string) {
  if (!record.value) return onlyMessage(t('positions.index.223804-3'), 'warning')
  void router.replace({ query: { ...route.query, tab: key === 'person' ? key : undefined } })
}
function saved(position: PositionRecord) {
  const tab = window as Window & { onTabSaveSuccess?: (id: string) => void }
  if (!record.value && tab.onTabSaveSuccess) {
    tab.onTabSaveSuccess(position.id)
    setTimeout(() => window.close(), 300)
    return
  }
  record.value = position
  void router.replace({ name: routeName!, params: { id: position.id }, query: { ...route.query, departmentId: position.orgId } })
}
function back() {
  void router.replace({ name: 'system/Department', query: { id: record.value?.orgId || route.query.departmentId } })
}
</script>

<template>
  <j-page-container>
    <DetailWorkspace :entity-id="id" :status="status" :tabs="tabs" :active-tab="activeKey"
      :back-label="t('Api.index.558884-1')" :skeleton-tab-count="2" :constrain-reading-width="activeKey === 'basic'"
      :body-scroll="activeKey === 'basic' ? 'auto' : 'none'" :skeleton-preset="activeKey === 'basic' ? 'form' : 'table'"
      @tab-change="switchTab" @back="back" @retry="load">
      <PositionForm v-if="activeKey === 'basic'" :record="record" :tree-data="organizations" :positions="positions" @saved="saved" />
      <Person v-else-if="record" :org-id="record.orgId" :position-id="record.id" />
    </DetailWorkspace>
  </j-page-container>
</template>
