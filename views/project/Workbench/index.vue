<template>
  <main class="wb2-page">
    <div class="wb2-top">
      <WorkbenchHero
        :user-name="displayUserName"
        :chips="statusChips"
        @chip-click="handleChipClick"
      />
      <WorkbenchCustomizePanel
        :blocks="availableHideableBlocks"
        :hidden-blocks="preferences.hiddenBlocks"
        @toggle="setBlockVisible"
      />
    </div>

    <div class="wb2-layout" :class="{ 'is-side-only': !hasMainContent }">
      <div v-if="hasMainContent" class="wb2-col wb2-col--main">
        <WorkbenchTemplateStartCard
          v-if="templateStartPlacement === 'top-expanded'"
          :catalog="templateCatalog"
          :can-show-devices="access.hasMarketplaceService && access.canAddDevice"
          :can-show-scenes="access.hasMarketplaceService && access.canAddVisualScene"
          :extra-links="templateExtraLinks"
          @open-device="handleOpenDeviceTemplate"
          @open-scene="handleOpenSceneTemplate"
          @retry="reloadTemplateCatalog"
          @open-link="openTarget"
          @hide="hideBlock('templateStart')"
        />

        <div
          v-if="showAlarms || showSpaces"
          class="wb2-pair"
          :class="{ 'is-single': !(showAlarms && showSpaces) }"
        >
          <WorkbenchAlarmCard
            v-if="showAlarms"
            :section="alarms"
            :config-status="alarmConfigStatus"
            :can-config="access.canConfigAlarm"
            @open-list="openTarget(alarmListTarget)"
            @open-config="openTarget(WORKBENCH_TARGETS.alarmConfig)"
            @open-item="handleOpenAlarm"
            @retry="reloadAlarms"
          />

          <WorkbenchSpaceCard
            v-if="showSpaces"
            :section="spaces"
            :can-create="access.canCreateSpace"
            @create="openTarget(WORKBENCH_TARGETS.createSpace)"
            @manage="openTarget(WORKBENCH_TARGETS.space)"
            @open-space="handleOpenSpace()"
            @open-item="handleOpenSpace"
            @hide="hideBlock('space')"
            @retry="reloadSpaces"
          />
        </div>

        <WorkbenchDeviceCard
          v-if="showDevices"
          :section="devices"
          :filter="deviceFilter"
          :can-add="access.canAddDevice"
          :show-space="access.canViewSpaces"
          @open-list="handleOpenDeviceList"
          @add-device="openTarget(WORKBENCH_TARGETS.addDevice)"
          @open-detail="handleOpenDeviceDetail"
          @change-filter="setDeviceFilter"
          @retry="reloadDevices()"
        />

        <WorkbenchActivityCard
          v-if="showActivity"
          :section="activity"
          @hide="hideBlock('act')"
          @retry="reloadActivity"
        />
      </div>

      <div class="wb2-col wb2-col--side">
        <WorkbenchSubscribedAppsCard
          v-if="showSubscribedApps"
          :section="subscribedApps"
          :can-manage-roles="access.canViewRoles"
          @open-roles="openTarget(WORKBENCH_TARGETS.roles)"
          @retry="reloadSubscribedApps"
          @hide="hideBlock('subscribedApps')"
        />

        <WorkbenchSetupCard
          v-if="showSetup && setupSteps.length > 0"
          :steps="setupSteps"
          @action="handleSetupAction"
          @toggle-complete="setStepCompleted"
          @hide="hideBlock('setup')"
        />

        <WorkbenchNoticesCard
          v-if="showNotices"
          :section="notices"
          :active-tab="activeNoticeTab"
          :marking-all="markingNoticesRead"
          @open-center="openTarget(WORKBENCH_TARGETS.messageCenter)"
          @open-item="handleOpenNotice"
          @change-tab="setNoticeTab"
          @mark-all-read="markAllNoticesRead"
          @retry="reloadNotices"
        />

        <WorkbenchQuickLinksCard
          v-if="showQuickLinks"
          :active-links="visibleQuickLinks"
          :available-links="availableQuickLinks"
          :recent-items="recentItems"
          @open="handleOpenQuickLink"
          @open-recent="handleOpenRecent"
          @add="addQuickLink"
          @remove="removeQuickLink"
          @hide="hideBlock('quick')"
        />

        <WorkbenchUsageCard
          v-if="showUsage"
          :section="usage"
          @open-usage="openTarget(WORKBENCH_TARGETS.usage)"
          @retry="reloadUsage"
        />
      </div>
    </div>

    <Transition name="wb2-toast-fade">
      <div v-if="toast" class="wb2-toast" role="status">
        <span>{{ toast.text }}</span>
        <button
          v-if="toast.undo"
          type="button"
          class="wb2-toast__undo"
          @click="triggerUndo"
        >
          {{ $t('projectWorkbench.common.undo') }}
        </button>
      </div>
    </Transition>
  </main>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { isPrivateDeployment } from '@jetlinks-web-core/utils/deployment'
import { useSaasRecent } from '@authentication-manager-ui/visDashboard/Base/Saas/useSaasRecent'
import WorkbenchActivityCard from './components/WorkbenchActivityCard.vue'
import WorkbenchAlarmCard from './components/WorkbenchAlarmCard.vue'
import WorkbenchCustomizePanel from './components/WorkbenchCustomizePanel.vue'
import WorkbenchDeviceCard from './components/WorkbenchDeviceCard.vue'
import WorkbenchHero from './components/WorkbenchHero.vue'
import WorkbenchNoticesCard from './components/WorkbenchNoticesCard.vue'
import WorkbenchQuickLinksCard from './components/WorkbenchQuickLinksCard.vue'
import WorkbenchSetupCard from './components/WorkbenchSetupCard.vue'
import WorkbenchSpaceCard from './components/WorkbenchSpaceCard.vue'
import WorkbenchSubscribedAppsCard from './components/WorkbenchSubscribedAppsCard.vue'
import WorkbenchTemplateStartCard from './components/WorkbenchTemplateStartCard.vue'
import WorkbenchUsageCard from './components/WorkbenchUsageCard.vue'
import { useWorkbenchActions } from './composables/useWorkbenchActions'
import { useWorkbenchData } from './composables/useWorkbenchData'
import { useWorkbenchPreferences } from './composables/useWorkbenchPreferences'
import { WORKBENCH_TARGETS } from './constants'

defineOptions({ name: 'ProjectWorkbenchPage' })

const { t: $t } = useI18n()

// 与概览共用历史记录和跳转校验，排除默认推荐和名称仍在加载的条目。
const { rows: recentRows, open: handleOpenRecent } = useSaasRecent(isPrivateDeployment() ? 'private' : undefined)
const recentItems = computed(() => recentRows.value.filter(row => row.visit && !row.loadingTitle).slice(0, 4))

const {
  preferences,
  loadingPreferences,
  toast,
  activeQuickLinkIds,
  showToast,
  triggerUndo,
  isBlockVisible,
  hideBlock,
  setBlockVisible,
  addQuickLink,
  removeQuickLink,
  setStepCompleted,
} = useWorkbenchPreferences()

const {
  grantedMenuCodes,
  access,
  showAlarms,
  showSpaces,
  showDevices,
  showActivity,
  showUsage,
  showSetup,
  showNotices,
  showQuickLinks,
  showSubscribedApps,
  availableHideableBlocks,
  subscribedApps,
  alarms,
  alarmConfigStatus,
  alarmListTarget,
  spaces,
  devices,
  activity,
  notices,
  usage,
  templateCatalog,
  deviceFilter,
  activeNoticeTab,
  markingNoticesRead,
  setupSteps,
  templateExtraLinks,
  templateStartPlacement,
  statusChips,
  setDeviceFilter,
  setNoticeTab,
  reloadSubscribedApps,
  reloadAlarms,
  reloadTemplateCatalog,
  reloadSpaces,
  reloadDevices,
  reloadActivity,
  reloadNotices,
  reloadUsage,
  markSingleNoticeRead,
  markAllNoticesRead,
} = useWorkbenchData({
  preferences,
  loadingPreferences,
  isBlockVisible,
})

const {
  displayUserName,
  visibleQuickLinks,
  availableQuickLinks,
  openTarget,
  handleChipClick,
  handleOpenDeviceTemplate,
  handleOpenSceneTemplate,
  handleOpenAlarm,
  handleOpenSpace,
  handleOpenDeviceList,
  handleOpenDeviceDetail,
  handleSetupAction,
  handleOpenNotice,
  handleOpenQuickLink,
} = useWorkbenchActions({
  grantedMenuCodes,
  activeQuickLinkIds,
  showToast,
  markSingleNoticeRead,
})

const hasMainContent = computed(() => templateStartPlacement.value !== 'hidden'
  || showAlarms.value || showSpaces.value || showDevices.value || showActivity.value)
</script>

<style lang="less" src="./workbench.less"></style>
