<template>
  <WorkbenchCard
    :header="headerConfig"
    class="wb2-tpl-card"
    :class="{ 'is-collapsed': !expanded }"
    @hide="emit('hide')"
  >
    <template v-if="hasCatalogItems" #extra>
      <button
        type="button"
        class="wb2-link-btn"
        :aria-expanded="expanded"
        @click="collapsed = !collapsed"
      >
        <span>{{ expanded ? $t('projectWorkbench.templateStart.collapse') : $t('projectWorkbench.templateStart.expand') }}</span>
        <AIcon :type="expanded ? 'UpOutlined' : 'DownOutlined'" aria-hidden="true" />
      </button>
    </template>

    <WorkbenchCollapse :open="expanded">
      <div class="wb2-tpl-body">
        <WorkbenchStateView
          v-if="showLoading"
          :config="{ mode: 'loading', skeletonRows: 3 }"
        />

        <div v-if="catalog.error && (canShowDevices || canShowScenes)" class="wb2-tpl-error" role="alert">
          <span>{{ catalog.error }}</span>
          <button type="button" class="wb2-link-btn" @click="emit('retry')">
            {{ $t('projectWorkbench.common.retry') }}
          </button>
        </div>

        <div v-if="hasCatalogItems" class="wb2-tpl-catalog">
          <WorkbenchTemplateRail
            v-if="hasDevices"
            :title="$t('projectWorkbench.templateStart.deviceLibrary')"
            :count="deviceCountText"
            @open="emit('open-device')"
          >
            <button
              v-for="item in catalog.data.devices.items"
              :key="item.id"
              type="button"
              class="wb2-tpl-dev"
              @click="emit('open-device', item.id)"
            >
              <span class="wb2-tpl-dev__icon" aria-hidden="true">
                <IconValueView
                  :value="item.icon"
                  image-source="external"
                  :size="52"
                  :fallback-text="item.name"
                  :border-radius="12"
                />
              </span>
              <span class="wb2-tpl-dev__name" :title="item.name">{{ item.name }}</span>
            </button>
          </WorkbenchTemplateRail>

          <WorkbenchTemplateRail
            v-if="hasScenes"
            :title="$t('projectWorkbench.templateStart.scenePack')"
            :count="sceneCountText"
            @open="emit('open-scene')"
          >
            <div
              v-for="item in catalog.data.scenes.items"
              :key="item.id"
              class="wb2-tpl-scene"
            >
              <div class="wb2-tpl-scene__hd">
                <span class="wb2-tpl-scene__icon" aria-hidden="true">
                  <AIcon type="BlockOutlined" />
                </span>
                <b class="wb2-tpl-scene__name" :title="item.name">{{ item.name }}</b>
              </div>
              <span v-if="item.description" class="wb2-tpl-scene__desc" :title="item.description">
                {{ item.description }}
              </span>
              <div class="wb2-tpl-scene__ft">
                <a-popover
                  v-if="item.algorithms.length"
                  trigger="click"
                  placement="bottomLeft"
                  :open="openSceneId === item.id"
                  @open-change="openSceneId = $event ? item.id : undefined"
                >
                  <template #content>
                    <ol
                      class="wb2-tpl-algorithms"
                      :aria-label="item.name"
                      tabindex="0"
                      @keydown.esc="openSceneId = undefined"
                    >
                      <li v-for="(algorithm, index) in item.algorithms" :key="index">
                        {{ algorithm || $t('projectWorkbench.templateStart.unnamedAlgorithm') }}
                      </li>
                    </ol>
                  </template>
                  <button
                    type="button"
                    class="wb2-link-btn wb2-tpl-scene__count"
                    :class="{ 'is-open': openSceneId === item.id }"
                    :aria-expanded="openSceneId === item.id"
                    @keydown.esc="openSceneId = undefined"
                  >
                    <span>{{ $t('projectWorkbench.templateStart.algorithmCount', item.algorithms.length) }}</span>
                    <AIcon :type="openSceneId === item.id ? 'UpOutlined' : 'DownOutlined'" aria-hidden="true" />
                  </button>
                </a-popover>
                <span v-else class="wb2-subtle-meta wb2-tpl-scene__count-empty">
                  {{ $t('projectWorkbench.templateStart.algorithmCount', 0) }}
                </span>
                <button
                  type="button"
                  class="wb2-btn wb2-btn--sm"
                  :aria-label="item.installed
                    ? $t('projectWorkbench.templateStart.configureNamedScene', { name: item.name })
                    : $t('projectWorkbench.templateStart.useNamedScene', { name: item.name })"
                  @click="emit('open-scene', item.id)"
                >
                  {{ item.installed
                    ? $t('projectWorkbench.templateStart.configureAlgorithms')
                    : $t('projectWorkbench.templateStart.useTemplate') }}
                </button>
              </div>
            </div>
          </WorkbenchTemplateRail>
        </div>

        <div
          v-if="extraLinks.length > 0"
          class="wb2-tpl-more"
          :class="{ 'has-divider': showLoading || hasCatalogItems }"
        >
          <span v-if="hasCatalogItems" class="wb2-tpl-more__label">{{ $t('projectWorkbench.templateStart.moreLabel') }}</span>
          <div class="wb2-tpl-more__list">
            <button
              v-for="link in extraLinks"
              :key="link.key"
              type="button"
              class="wb2-tpl-pill"
              @click="emit('open-link', link.target)"
            >
              <AIcon :type="getExtraLinkIcon(link.key)" class="wb2-tpl-pill__icon" aria-hidden="true" />
              <span>{{ $t(link.labelKey) }}</span>
            </button>
          </div>
        </div>
      </div>
    </WorkbenchCollapse>
  </WorkbenchCard>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { AIcon } from '@jetlinks-web/components'
import { IconValueView } from '@jetlinks-web-core/components/IconValue'
import WorkbenchCard, { type WorkbenchCardHeaderConfig } from './WorkbenchCard.vue'
import WorkbenchCollapse from './WorkbenchCollapse.vue'
import WorkbenchTemplateRail from './WorkbenchTemplateRail.vue'
import WorkbenchStateView from './WorkbenchStateView.vue'
import type {
  WorkbenchAsyncSection,
  WorkbenchMenuTarget,
  WorkbenchTemplateCatalogPage,
  WorkbenchTemplateCatalogSummary,
  WorkbenchTemplateExtraLink,
} from '../types'

defineOptions({ name: 'WorkbenchTemplateStartCard' })

const props = defineProps<{
  catalog: WorkbenchAsyncSection<WorkbenchTemplateCatalogSummary>
  canShowDevices: boolean
  canShowScenes: boolean
  extraLinks: readonly WorkbenchTemplateExtraLink[]
}>()

const emit = defineEmits<{
  'open-device': [templateId?: string]
  'open-scene': [templateId?: string]
  retry: []
  'open-link': [target: WorkbenchMenuTarget]
  hide: []
}>()

const { t: $t } = useI18n()
const collapsed = ref(false)
const openSceneId = ref<string>()

const EXTRA_LINK_ICONS: Record<string, string> = {
  visualization: 'DesktopOutlined',
  ruleInstance: 'LinkOutlined',
  alarmRule: 'AlertOutlined',
  algorithmCenter: 'DeploymentUnitOutlined',
  application: 'AppstoreOutlined',
}

const getExtraLinkIcon = (key: string): string => EXTRA_LINK_ICONS[key] || 'AppstoreOutlined'

const formatCount = <T>(page: WorkbenchTemplateCatalogPage<T>): string => {
  if (page.total !== null && page.total > 0) return page.total.toLocaleString('en-US')
  if (page.items.length > 0) return page.hasMore ? `${page.items.length}+` : String(page.items.length)
  return ''
}

const hasDevices = computed(() => props.canShowDevices && props.catalog.data.devices.items.length > 0)
const hasScenes = computed(() => props.canShowScenes && props.catalog.data.scenes.items.length > 0)
const hasCatalogItems = computed(() => hasDevices.value || hasScenes.value)
const expanded = computed(() => !hasCatalogItems.value || !collapsed.value)
const showLoading = computed(() => (
  props.catalog.loading && !hasCatalogItems.value && (props.canShowDevices || props.canShowScenes)
))

const deviceCountText = computed(() => (hasDevices.value ? formatCount(props.catalog.data.devices) : ''))
const sceneCountText = computed(() => (hasScenes.value ? formatCount(props.catalog.data.scenes) : ''))

const collapsedSummary = computed(() => {
  if (expanded.value) return ''
  const parts: string[] = []
  if (deviceCountText.value) {
    parts.push($t('projectWorkbench.templateStart.summaryDevice', { count: deviceCountText.value }))
  }
  if (sceneCountText.value) {
    parts.push($t('projectWorkbench.templateStart.summaryScene', { count: sceneCountText.value }))
  }
  return parts.join(' · ')
})

const headerConfig = computed<WorkbenchCardHeaderConfig>(() => ({
  icon: 'AppstoreAddOutlined',
  title: $t('projectWorkbench.templateStart.title'),
  count: collapsedSummary.value || undefined,
  hideable: true,
  hideLabel: $t('projectWorkbench.common.hideBlock', { name: $t('projectWorkbench.blocks.templateStart') }),
  anchorId: 'wb-template-start',
}))
</script>
