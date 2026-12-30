<template>
  <GuideDocPanel
    code="system/ThirdPartyLogin"
    :keys="docKeys"
    :settings="settings"
    :loading="loading"
    :badge="$t('ScimConfig.doc.title')"
    :step-label="$t(step === 'groups' ? 'ScimConfig.groupsSection' : `ScimConfig.${step}`)"
    :aria-label="$t('ScimConfig.doc.title')"
    :empty-text="$t('ThirdPartyLogin.guide.empty')"
  />
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { DocumentHelpSettings } from '@jetlinks-web-core/api/document'
import type { UserSyncSection } from '../Save/sections'
import GuideDocPanel from './GuideDocPanel.vue'

const props = defineProps<{
  step: UserSyncSection
  settings?: DocumentHelpSettings
  loading?: boolean
}>()

const docKeys = computed(() => [`userSync:${props.step}`, 'userSync:default'])
</script>
