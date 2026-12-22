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
            <IconValueView
              :value="item.icon"
              :size="40"
              :fallback-text="item.name"
              :border-radius="10"
            />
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
            <b class="wb2-tpl-scene__name" :title="item.name">{{ item.name }}</b>
            <div v-if="item.algorithms.length > 0" class="wb2-tpl-tags">
              <span
                v-for="alg in item.algorithms.slice(0, 2)"
                :key="alg"
                class="wb2-tpl-tag"
                :title="alg"
              >
                {{ alg }}
              </span>
              <a-popover v-if="item.algorithms.length > 2" :trigger="['click', 'hover']">
                <template #content>
                  <div class="wb2-tpl-algorithms">{{ item.algorithms.join(' · ') }}</div>
                </template>
                <button type="button" class="wb2-tpl-tag wb2-tpl-tag--more">
                  {{ $t('projectWorkbench.templateStart.moreAlgorithms', { count: item.algorithms.length }) }}
                </button>
              </a-popover>
            </div>
            <div class="wb2-tpl-scene__ft">
              <button
                type="button"
                class="wb2-btn wb2-btn--sm wb2-btn--white"
                :aria-label="$t('projectWorkbench.templateStart.addNamedScene', { name: item.name })"
                @click="emit('open-scene', item.id)"
              >
                {{ $t('projectWorkbench.templateStart.addScene') }}
              </button>
            </div>
          </div>
        </WorkbenchTemplateRail>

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
              {{ $t(link.labelKey) }}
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
