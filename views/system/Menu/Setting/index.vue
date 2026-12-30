<template>
  <j-page-container>
    <div class="menu-setting">
      <a-alert type="info" show-icon :message="$t('Setting.index.113436-0')" />
      <a-alert v-if="loadError" type="error" show-icon :message="$t('MenuSetting.loadFailed')">
        <template #action><a-button @click="load">{{ $t('MenuSetting.retry') }}</a-button></template>
      </a-alert>
      <a-alert v-if="failureMessage" type="error" show-icon :message="failureMessage" />
      <a-skeleton v-if="loading" active :paragraph="{ rows: 10 }" />
      <template v-else-if="!loadError">
        <a-tabs v-model:activeKey="activeOwner">
          <a-tab-pane v-for="owner in MENU_OWNERS" :key="owner" :tab="ownerLabel(owner)" :disabled="busy" />
        </a-tabs>
        <div v-if="appFilterOptions.length > 1" class="menu-setting__app-filter">
          <a-segmented
            v-model:value="activeAppFilter"
            :options="appFilterOptions"
            :disabled="busy"
            :aria-label="$t('MenuSetting.appFilter.ariaLabel')"
          >
            <template #label="{ payload }">
              <span class="menu-setting__filter-item">
                <span>{{ payload.label }}</span>
                <span class="menu-setting__filter-count">{{ payload.count }}</span>
              </span>
            </template>
          </a-segmented>
        </div>
        <div class="menu-setting__tree">
          <AutoTree
            v-if="treeData.length"
            :key="`${activeOwner}:${activeAppFilter}`"
            defaultExpandAll
            multiple
            :draggable="canSave"
            :disabled="!canSave"
            :tree-data="treeData"
            :selectedKeys="selectedKeys"
            :fieldNames="{ key: 'id' }"
            :show-line="{ showLeafIcon: false }"
            @select="onSelect"
            @drop="onDrop"
          >
            <template #title="row">
              <span class="menu-setting__node">
                <AIcon type="HolderOutlined" />
                <span>{{ row.i18nName || row.name }}</span>
              </span>
            </template>
          </AutoTree>
          <CloudEmpty v-else />
        </div>
      </template>
      <a-space>
        <j-permission-button has-permission="system/Menu:update" type="primary" :disabled="!canSave" :loading="saving" @click="visible = true">
          {{ $t('Setting.index.113436-2') }}
        </j-permission-button>
        <j-permission-button
          has-permission="system/Menu:update"
          :disabled="!canSave"
          :popConfirm="{
            title: $t('Setting.index.113436-3'),
            okText: $t('Setting.index.113436-4'),
            cancelText: $t('Setting.index.113436-5'),
            onConfirm: () => save(true),
          }"
        >{{ $t('Setting.index.113436-6') }}</j-permission-button>
      </a-space>
    </div>
    <a-modal
      modalType="message"
      :open="visible"
      :confirmLoading="saving"
      :mask-closable="false"
      @ok="save()"
      @cancel="visible = false"
    >
      {{ $t('MenuSetting.confirmSaveAll') }}
      <a-alert v-if="failureMessage" type="error" show-icon :message="failureMessage" />
    </a-modal>
  </j-page-container>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { usePermission } from '@jetlinks-web-core/hooks'
import { useI18n } from 'vue-i18n'
import {
  listSubscribedAppMetas,
  resolveModuleAppDisplayName,
} from '@jetlinks-web-core/layout/runtime/subscribedModules'
import { MENU_OWNERS } from './utils'
import { useMenuSetting } from './useMenuSetting'

defineOptions({ name: 'MenuSetting' })

const { t: $t, te } = useI18n()
const translateExists = typeof te === 'function' ? te : undefined

const {
  activeOwner,
  activeAppFilter,
  appFilterOptions,
  treeData,
  selectedKeys,
  visible,
  loading,
  saving,
  loadError,
  failureMessage,
  busy,
  canSave: readyToSave,
  ownerLabel,
  load,
  onSelect,
  onDrop,
  save: saveSettings,
} = useMenuSetting({
  orderedAppIds: () => listSubscribedAppMetas().map(item => item.meta.appId),
  resolveAppLabel: (appId) => resolveModuleAppDisplayName(appId, $t, translateExists),
})

const { hasPerm } = usePermission('system/Menu:update')
const canSave = computed(() => readyToSave.value && hasPerm.value)
function save(reset = false) {
  if (canSave.value) return saveSettings(reset)
}
</script>

<style scoped lang="less">
.menu-setting {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.menu-setting__app-filter {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  margin-bottom: var(--space-3);
  min-width: 0;
  overflow-x: auto;
  overscroll-behavior: contain;
}

.menu-setting__filter-item {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
  white-space: nowrap;
}

.menu-setting__filter-count {
  font-size: var(--fs-12);
  font-variant-numeric: tabular-nums;
  color: var(--text-color-secondary);
}

.menu-setting__tree {
  height: min(60vh, 34rem);
  overscroll-behavior: contain;
  min-height: 16rem;
  overflow: auto;
}

.menu-setting__node {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
}
</style>
