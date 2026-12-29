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

        <div v-if="catalog.error && (canShowDevices || canShowModels)" class="wb2-tpl-error" role="alert">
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

          <WorkbenchModelCatalog
            v-if="canShowModels && catalog.data.models?.items.length"
            :catalog="catalog.data.models"
            :can-add="canShowModels"
            :refresh="refreshModels"
            @configure="emit('open-link', WORKBENCH_TARGETS.algorithmCenter)"
          />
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
import { AIcon } from '@jetlinks-web-core/components'
import { IconValueView } from '@jetlinks-web-core/components/IconValue'
import WorkbenchCard, { type WorkbenchCardHeaderConfig } from './WorkbenchCard.vue'
import WorkbenchCollapse from './WorkbenchCollapse.vue'
import { WORKBENCH_TARGETS } from '../constants'
import WorkbenchModelCatalog from './WorkbenchModelCatalog.vue'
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
  canShowModels: boolean
  refreshModels: () => Promise<void>
  extraLinks: readonly WorkbenchTemplateExtraLink[]
}>()

const emit = defineEmits<{
  'open-device': [templateId?: string]
  retry: []
  'open-link': [target: WorkbenchMenuTarget]
  hide: []
}>()

const { t: $t } = useI18n()
const collapsed = ref(false)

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
const modelCount = computed(() => props.canShowModels && props.catalog.data.models?.total)
const hasCatalogItems = computed(() => hasDevices.value || Boolean(modelCount.value))
const expanded = computed(() => !hasCatalogItems.value || !collapsed.value)
const showLoading = computed(() => (
  props.catalog.loading && !hasCatalogItems.value && (props.canShowDevices || props.canShowModels)
))

const deviceCountText = computed(() => (hasDevices.value ? formatCount(props.catalog.data.devices) : ''))

const collapsedSummary = computed(() => {
  if (expanded.value) return ''
  const parts: string[] = []
  if (deviceCountText.value) {
    parts.push($t('projectWorkbench.templateStart.summaryDevice', { count: deviceCountText.value }))
  }
  if (modelCount.value) {
    parts.push($t('projectWorkbench.templateStart.summaryModels', { count: modelCount.value }))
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
