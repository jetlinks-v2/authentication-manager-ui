<template>
  <j-page-container>
    <PageChrome>
      <PageBack :label="$t('ThirdPartyLogin.back')" @back="back" />
    </PageChrome>
    <FullPage flex transparent-background :padding="0">
      <a-spin v-if="loading" class="login-save-loading" />
      <a-result
        v-else-if="error || !canSave"
        :status="canSave ? 'error' : '403'"
        :title="$t(canSave ? 'ThirdPartyLogin.loadDetailFailed' : 'ThirdPartyLogin.denied')"
      >
        <template #extra>
          <a-button @click="back">{{ $t('ThirdPartyLogin.back') }}</a-button>
        </template>
      </a-result>
      <ConfigForm
        v-else-if="active"
        :key="editorKey"
        :method="method"
        :editing="editing"
        :initial-tab="initialTab"
        :can-sync-users="canSyncUsers"
        :saving="saving"
        :callback-base-path="callbackBasePath"
        :test-connection="testUserSyncConnection"
        @cancel="back"
        @save="onSave"
        @go-sync="goSyncUsers"
      />
    </FullPage>
  </j-page-container>
</template>

<script setup lang="ts">
import { computed, onActivated, onBeforeUnmount, onDeactivated, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { PageBack, PageChrome } from '@jetlinks-web-core/components'
import { onlyMessage } from '@jetlinks-web-core/utils'
import { useAuthStore } from '@jetlinks-web-core/store/auth'
import { useMenuStore } from '@jetlinks-web-core/store/menu'
import { testUserSyncConnection } from '@authentication-manager-ui/api/system/thirdPartyUserSync'
import { THIRD_PARTY_PERMISSION, THIRD_PARTY_ROUTE } from '../constants'
import { loginMethods, type LoginConfigDraft } from '../model'
import { useLoginEditor } from '../useThirdPartyLogin'
import ConfigForm from './ConfigForm.vue'
import type { ConfigTab } from './sections'

defineOptions({ name: 'ThirdPartyLoginSave' })

const route = useRoute()
const auth = useAuthStore()
const menu = useMenuStore()
const { t } = useI18n()
const { canSave, loading, error, editing, callbackBasePath, saving, load, reload, reset, save } = useLoginEditor()
const method = computed(() => loginMethods.find(value => value === route.query.method) || loginMethods[0])
const initialTab = computed<ConfigTab>(() => route.query.tab === 'userSync' ? 'userSync' : 'sso')
const canSyncUsers = computed(() => auth.hasPermission(THIRD_PARTY_PERMISSION.userAdd))
const editorKey = computed(() => `${route.query.id ?? ''}:${route.query.method ?? ''}`)
const active = ref(true)
const back = () => menu.jumpPage(THIRD_PARTY_ROUTE.list, {})
const goSyncUsers = () => menu.jumpPage(THIRD_PARTY_ROUTE.userSync, {})

onActivated(() => { active.value = true })
onDeactivated(() => { active.value = false })
onBeforeUnmount(reset)
watch([active, canSave, () => route.query.id], ([visible, permitted, id]) => {
  if (!visible || !permitted) return reset()
  void load(id === undefined || typeof id === 'string' ? id : '')
}, { immediate: true })

async function onSave(draft: LoginConfigDraft) {
  const isEditing = Boolean(editing.value?.id)
  try {
    if (!await save(draft)) return
    onlyMessage(t('ThirdPartyLogin.saved'))
    if (isEditing) {
      await reload()
    } else {
      back()
    }
  } catch {
    onlyMessage(t('ThirdPartyLogin.saveFailed'), 'error')
  }
}
</script>

<style scoped>
.login-save-loading { margin: auto; }
</style>
