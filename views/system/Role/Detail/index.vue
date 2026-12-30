<template>
  <j-page-container>
    <DetailWorkspace
      :status="status"
      :entity-id="roleId"
      :tabs="tabs"
      :active-tab="activeKey"
      :back-label="$t('Api.index.558884-1')"
      skeleton-preset="table" :skeleton-tab-count="2"
      :body-scroll="activeKey === 'user' ? 'none' : 'auto'"
      @tab-change="switchTab"
      @back="router.replace({ name: 'system/Role' })"
      @retry="load"
    >
      <User v-if="detail && activeKey === 'user'" :key="roleId"
        :role-id="roleId" :application-id="application?.scope.applicationId" />
      <Permission v-else-if="detail" :key="roleId" :application="application" />
    </DetailWorkspace>
  </j-page-container>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import { DetailWorkspace } from '@jetlinks-web-core/components'
import Permission from './Permission/index.vue'
import User from './User/index.vue'
import { useRoleDetail } from './useRoleDetail'

defineOptions({ name: 'RoleDetail' })

const { t: $t } = useI18n()
const route = useRoute()
const router = useRouter()
const roleId = computed(() => typeof route.params.id === 'string' ? route.params.id : '')
const { detail, application, status, activeKey, tabs, load } = useRoleDetail()
function switchTab(key: string) {
  void router.replace({ query: { ...route.query, tab: key === 'user' ? key : undefined } })
}
</script>
