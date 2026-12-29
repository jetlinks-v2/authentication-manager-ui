<template>
  <j-page-container>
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
        :key="route.fullPath"
        :method="method"
        :editing="editing"
        :saving="saving"
        :callback-base-path="callbackBasePath"
        :test-connection="testDirectoryConnection"
        @cancel="back"
        @save="onSave"
      />
    </FullPage>
  </j-page-container>
</template>

<script setup lang="ts">
import { computed, onActivated, onBeforeUnmount, onDeactivated, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { message } from 'ant-design-vue'
import { useMenuStore } from '@jetlinks-web-core/store/menu'
import { testDirectoryConnection } from '@authentication-manager-ui/api/system/thirdPartyDirectory'
import { loginMethods, type LoginConfigDraft } from '../model'
import { useLoginEditor } from '../useThirdPartyLogin'
import ConfigForm from './ConfigForm.vue'

defineOptions({ name: 'ThirdPartyLoginSave' })

const route = useRoute()
const menu = useMenuStore()
const { t } = useI18n()
const { canSave, loading, error, editing, callbackBasePath, saving, load, reset, save } = useLoginEditor()
const method = computed(() => loginMethods.find(value => value === route.query.method) || loginMethods[0])
const active = ref(true)
const back = () => menu.jumpPage('system/ThirdPartyLogin', {})

onActivated(() => { active.value = true })
onDeactivated(() => { active.value = false })
onBeforeUnmount(reset)
watch([active, canSave, () => route.query.id], ([visible, permitted, id]) => {
  if (!visible || !permitted) return reset()
  void load(id === undefined || typeof id === 'string' ? id : '')
}, { immediate: true })

async function onSave(draft: LoginConfigDraft) {
  try {
    if (!await save(draft)) return
    message.success(t('ThirdPartyLogin.saved'))
    back()
  } catch {
    message.error(t('ThirdPartyLogin.saveFailed'))
  }
}
</script>

<style scoped>
.login-save-loading { margin: auto; }
</style>
