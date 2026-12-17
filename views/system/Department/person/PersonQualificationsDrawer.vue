<template>
  <JlDrawerShell open :title="t('Department.person.qualification.title', { name: person.name })" :width="680"
    :mask-closable="!panel?.writing" :keyboard="!panel?.writing" @update:open="!$event && !panel?.writing && emit('close')">
    <PersonQualificationPanel ref="panel" :key="person.id" :person-id="person.id" />
  </JlDrawerShell>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import type { PersonRecord } from '@authentication-manager-ui/api/system/person'
import PersonQualificationPanel from './PersonQualificationPanel.vue'

defineProps<{ person: PersonRecord }>()
const emit = defineEmits<{ close: [] }>()
const { t } = useI18n()
const panel = ref<InstanceType<typeof PersonQualificationPanel>>()
</script>
