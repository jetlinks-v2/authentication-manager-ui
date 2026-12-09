<template>
  <PageChrome v-if="actions.edit">
    <a-button class="detail-page__back" type="text" @click="backToList">
      <template #icon><AIcon type="LeftOutlined" /></template>
      {{ $t('ProjectApplication.detail.back') }}
    </a-button>
  </PageChrome>

  <main v-if="actions.edit" class="detail-page">
    <PageChrome v-if="application && detail && template" flush>
      <ApplicationSummary
        class="detail-page__summary"
        :data="{ application, template }"
        :actions="actions"
        :deleting="deleting"
        :syncing-credential="syncingCredential"
        :settings-editing="settingsEditing"
        :settings-saving="settingsSaving || settingsRef?.imageUploading"
        :show-settings-actions="activeTab === 'settings'"
        :opening="openingApplicationIds.includes(application.id)"
        @cancel-settings="cancelSettings"
        @delete="handleDelete"
        @edit-settings="editSettings"
        @save-settings="saveSettings"
        @toggle-status="toggleStatus"
        @open="openApplication"
        @sync-credential="syncCredential"
      />
      <SlantedTabs
        :active-key="activeTab"
        :options="tabOptions"
        @change="activeTab = String($event)"
      />
    </PageChrome>

    <FullPage has-padding show-scroll>
      <a-spin :spinning="loading">
        <a-tabs v-if="application && detail && template" v-model:active-key="activeTab" class="detail-tabs">
          <a-tab-pane key="settings" :tab="$t('ProjectApplication.detail.tab.settings')">
            <ApplicationSettings
              ref="settingsRef"
              v-model:editing="settingsEditing"
              :data="{ application, template }"
              :saving="settingsSaving"
              @save="updateSettings"
            />
          </a-tab-pane>
          <a-tab-pane key="devices" :tab="$t('ProjectApplication.detail.tab.devices')">
            <DeviceBinding
              :key="applicationId"
              :data="deviceBindingData"
              @bind="bindDevices"
              @unbind="unbindDevice"
            />
          </a-tab-pane>
          <a-tab-pane key="users" :tab="$t('ProjectApplication.detail.tab.users')">
            <UserManagement
              :data="{ users: detail.users, roles: detail.roles }"
              :updating-user-ids="updatingUserIds"
              @add="addUsers"
              @unbind="unbindUser"
              @update="updateUser"
            />
          </a-tab-pane>
          <a-tab-pane key="roles" :tab="$t('ProjectApplication.detail.tab.roles')">
            <RoleManagement
              :roles="detail.roles"
              :users="detail.users"
              :scope="{ applicationId: application.id, templateId: application.templateId, isExternal: application.provider === 'third-party' }"
              @save-role="saveRole"
              @delete-role="removeRole"
            />
          </a-tab-pane>
        </a-tabs>

        <CloudEmpty v-else-if="!loading" type="page" :description="$t('ProjectApplication.detail.notFound')">
          <a-button type="primary" @click="backToList">
            {{ $t('ProjectApplication.detail.back') }}
          </a-button>
        </CloudEmpty>
      </a-spin>
    </FullPage>
  </main>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { onlyMessage } from '@jetlinks-web/utils'
import { PageChrome, SlantedTabs } from '@jetlinks-web-core/components'
import { useMenuStore } from '@jetlinks-web-core/store/menu'
import { syncBusinessApplicationCredential } from '@authentication-manager-ui/api/application-center/businessApplication'
import ApplicationSummary from './components/ApplicationSummary.vue'
import ApplicationSettings from './components/ApplicationSettings.vue'
import DeviceBinding from './components/DeviceBinding.vue'
import RoleManagement from './components/RoleManagement.vue'
import UserManagement from './components/UserManagement.vue'
import { useApplicationDeviceBinding } from './useApplicationDeviceBinding'
import { applicationMenu, applicationListLocation, requireApplicationEdit, useApplicationActionPermissions } from '../applicationPermissions'
import { useApplicationDeletion } from '../useApplicationDeletion'
import { useApplicationOpenGuard } from '../useApplicationOpenGuard'
import { useProjectApplication } from '../useProjectApplication'
import type {
  ApplicationRoleDraft,
  ApplicationUser,
  ProjectApplication,
} from '../types'

defineOptions({ name: 'ProjectApplicationDetail', beforeRouteEnter: requireApplicationEdit })

const route = useRoute()
const router = useRouter()
const actions = useApplicationActionPermissions()
watch(() => actions.value.edit, allowed => {
  if (!allowed && route.name === `${applicationMenu}/Detail`) void router.replace(applicationListLocation(route))
}, { immediate: true })
const menuStore = useMenuStore()
const store = useProjectApplication()
const { deletingApplicationIds, deleteApplication } = useApplicationDeletion()
const { t: $t } = useI18n()
const getInitialTab = () => route.query.tab === 'roles' || route.query.tab === 'devices'
  ? route.query.tab
  : 'settings'
const activeTab = ref(getInitialTab())
const tabOptions = computed(() => [
  { key: 'settings', label: $t('ProjectApplication.detail.tab.settings') },
  { key: 'devices', label: $t('ProjectApplication.detail.tab.devices') },
  { key: 'users', label: $t('ProjectApplication.detail.tab.users') },
  { key: 'roles', label: $t('ProjectApplication.detail.tab.roles') },
])
const loading = ref(false)
const settingsEditing = ref(false)
const settingsSaving = ref(false)
const settingsRef = ref<InstanceType<typeof ApplicationSettings>>()
const syncingCredential = ref(false)

const applicationId = computed(() => actions.value.edit && route.name === `${applicationMenu}/Detail` ? String(route.params.id || '') : '')
const deleting = computed(() => deletingApplicationIds.has(applicationId.value))
const application = computed(() => store.applications.find((item) => item.id === applicationId.value))
const detail = computed(() => store.details[applicationId.value])
const updatingUserIds = computed(() => store.getUpdatingUserIds(applicationId.value))
const template = computed(() => store.templates.find((item) => item.id === application.value?.templateId))
const { data: deviceBindingData, bindDevices, unbindDevice } = useApplicationDeviceBinding(
  applicationId,
  computed(() => activeTab.value === 'devices' && Boolean(application.value)),
)
let detailLoadVersion = 0
const {
  openingApplicationIds,
  openApplication: openGuardedApplication,
} = useApplicationOpenGuard({
  syncDetail: async id => {
    if (applicationId.value === id) await store.loadDetail(id)
  },
})
watch(applicationId, async id => {
  const version = ++detailLoadVersion
  if (!id) return
  activeTab.value = getInitialTab()
  settingsEditing.value = false
  loading.value = true
  try {
    await Promise.all([store.loadTemplates(), store.loadApplication(id)])
    if (version !== detailLoadVersion || applicationId.value !== id) return
    await store.loadDetail(id)
  } catch {
    // The shared request layer reports the backend error.
  } finally {
    if (version === detailLoadVersion) loading.value = false
  }
}, { immediate: true })

const backToList = () => menuStore.jumpPage('application-center/ProjectApplication', {})

const toggleStatus = async () => {
  if (!actions.value.toggleStatus || !application.value) return
  const actionKey = application.value.status === 'enabled' ? 'disable' : 'enable'
  const status = application.value.status === 'enabled' ? 'disabled' : 'enabled'
  const updated = await store.updateApplication(applicationId.value, { status })
  if (updated) {
    onlyMessage($t('ProjectApplication.detail.statusSuccess', {
      action: $t(`ProjectApplication.common.${actionKey}`),
      name: updated.name,
    }))
  }
}

const openApplication = () => {
  if (!application.value) return
  void openGuardedApplication(application.value)
}

const syncCredential = async () => {
  if (!application.value || syncingCredential.value || deleting.value) return
  syncingCredential.value = true
  try {
    await syncBusinessApplicationCredential(application.value.id)
    onlyMessage($t('ProjectApplication.detail.credentialSyncSubmitted'))
  } catch {
    // The shared request layer reports the backend error.
  } finally {
    syncingCredential.value = false
  }
}

const handleDelete = async () => {
  if (actions.value.remove && application.value && await deleteApplication(application.value)) backToList()
}

const editSettings = () => {
  if (actions.value.edit) settingsRef.value?.startEdit()
}

const cancelSettings = () => {
  settingsRef.value?.cancelEdit()
}

const saveSettings = () => {
  if (actions.value.edit) settingsRef.value?.saveSettings()
}

const updateSettings = async (patch: Partial<ProjectApplication>) => {
  if (!actions.value.edit) return
  settingsSaving.value = true
  try {
    const updated = await store.updateApplication(applicationId.value, patch)
    if (!updated) return
    settingsEditing.value = false
    onlyMessage($t('ProjectApplication.settings.updated', { name: updated.name }))
  } finally {
    settingsSaving.value = false
  }
}

const addUsers = async (userIds: string[]) => {
  await store.addUsers(applicationId.value, userIds)
  onlyMessage($t('ProjectApplication.user.bindSuccess', { count: userIds.length }))
}

const unbindUser = async (user: ApplicationUser) => {
  await store.unbindUser(applicationId.value, user.id)
  onlyMessage($t('ProjectApplication.user.unbindSuccess', { name: user.name }))
}

const updateUser = async (user: ApplicationUser, patch: Partial<ApplicationUser>) => {
  const targetApplicationId = applicationId.value
  try {
    const updated = await store.updateUser(targetApplicationId, user.id, patch)
    if (updated && applicationId.value === targetApplicationId) {
      onlyMessage($t('ProjectApplication.user.updateSuccess', { name: user.name }))
    }
  } catch {
    // The shared request layer reports the backend error.
  }
}

const saveRole = async (draft: ApplicationRoleDraft, roleId?: string) => {
  await store.saveRole(applicationId.value, draft, roleId)
  onlyMessage($t('ProjectApplication.role.saveSuccess', { name: draft.name }))
}

const removeRole = async (role: { id: string; name: string }) => {
  await store.removeRole(applicationId.value, role.id)
  onlyMessage($t('ProjectApplication.role.deleteSuccess', { name: role.name }))
}
</script>

<style scoped>
.detail-page {
  min-width: 0;
  min-height: 0;
}

.detail-page__back.ant-btn {
  height: auto;
  padding: 0;
  color: var(--jet-theme-text-secondary);
}

.detail-page__back.ant-btn:hover,
.detail-page__back.ant-btn:focus {
  color: var(--jet-theme-primary);
  background: transparent;
}

.detail-page__summary { margin-block: var(--space-4); }
.detail-tabs { min-height: 100%; }

/* 与模板详情共用导航布局，仅隐藏原页签头以保留内容的懒挂载和编辑草稿。 */
.detail-tabs :deep(> .ant-tabs-nav) {
  display: none;
}
</style>
