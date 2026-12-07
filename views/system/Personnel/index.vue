<template>
  <PersonnelPage :key="scopeKey" />
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { APPLICATION_SCOPE_QUERY_KEY } from '@jetlinks-web-core/utils/application-scope'
import PersonnelPage from './PersonnelPage.vue'

const route = useRoute()

// 复用同一路由切换应用时，关掉原档案的编辑、资质及密码面板，并重新查询。
const scopeKey = computed(() => JSON.stringify([route.params.projectId, route.query[APPLICATION_SCOPE_QUERY_KEY]]))
</script>
