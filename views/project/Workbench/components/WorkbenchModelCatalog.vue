<template>
  <WorkbenchTemplateRail
    :title="t('projectWorkbench.templateStart.models')"
    :count="t('projectWorkbench.templateStart.viewAllModels', { count: catalog.total })"
    @open="openPicker()"
  >
    <article v-for="model in catalog.items" :key="model.id" class="wb2-tpl-model">
      <div class="wb2-tpl-model__body">
        <img
          v-if="model.cover && !failedCovers.has(model.cover)"
          class="wb2-tpl-model__cover"
          :src="getFileReadUrl(model.cover, 'external')"
          alt=""
          loading="lazy"
          @error="failedCovers.add(model.cover)"
        />
        <div class="wb2-tpl-model__copy">
          <div class="wb2-tpl-model__heading">
            <strong :title="model.name">{{ model.name }}</strong>
            <span
              v-if="model.industryLabels.length"
              class="wb2-tpl-model__tags"
              :title="model.industryLabels.join(', ')"
            >
              <span v-for="label in model.industryLabels.slice(0, 2)" :key="label">{{ label }}</span>
              <span v-if="model.industryLabels.length > 2">+{{ model.industryLabels.length - 2 }}</span>
            </span>
          </div>
          <div v-if="model.description" class="wb2-tpl-model__description" :title="model.description">
            {{ model.description }}
          </div>
        </div>
      </div>
      <footer class="wb2-tpl-model__footer">
        <a-popover v-if="model.sceneNames.length" placement="bottomLeft" :trigger="['hover', 'click']">
          <template #content>
            <ul class="wb2-tpl-model-scenes">
              <li v-for="(name, index) in model.sceneNames" :key="index">{{ name }}</li>
            </ul>
            <button type="button" class="wb2-link-btn" @click="emit('configure')">
              {{ t('projectWorkbench.templateStart.configureAlgorithms') }}
            </button>
          </template>
          <button type="button" class="wb2-link-btn wb2-tpl-model__joined">
            {{ t('projectWorkbench.templateStart.joined', model.sceneNames.length) }}
            <AIcon type="DownOutlined" aria-hidden="true" />
          </button>
        </a-popover>
        <span v-else>{{ t('projectWorkbench.templateStart.notJoined') }}</span>
        <j-permission-button
          :has-permission="canAdd"
          :disabled="!ModelInstallModal"
          size="small"
          :aria-label="t('projectWorkbench.templateStart.addNamedModel', { name: model.name })"
          @click="openPicker(model.id)"
        >
          {{ t('projectWorkbench.templateStart.add') }}
        </j-permission-button>
      </footer>
    </article>
  </WorkbenchTemplateRail>
  <component
    :is="ModelInstallModal"
    v-if="pickerOpen"
    v-model:open="pickerOpen"
    title="AlgorithmCenter.addAlgorithm"
    :context="installContext"
  />
</template>

<script setup lang="ts">
import { computed, ref, watch, type Component } from 'vue'
import { useI18n } from 'vue-i18n'
import { AIcon } from '@jetlinks-web-core/components'
import { getFileReadUrl } from '@jetlinks-web-core/services/file-address'
import { moduleRegistry } from '@jetlinks-web-core/utils/module-registry'
import type { WorkbenchModelCatalog } from '../types'
import WorkbenchTemplateRail from './WorkbenchTemplateRail.vue'

defineOptions({ name: 'WorkbenchModelCatalog' })

const props = defineProps<{
  catalog: WorkbenchModelCatalog
  canAdd: boolean
  refresh: () => Promise<void>
}>()
const emit = defineEmits<{ configure: [] }>()
const { t } = useI18n()
const failedCovers = ref(new Set<string>())
watch(() => props.catalog, () => failedCovers.value.clear())
const ModelInstallModal = moduleRegistry.getResourceItem<Component>('jetlinks-ai-ui', 'components', 'ModelInstallModal')
const pickerOpen = ref(false)
const initialModelId = ref<string>()
const installContext = computed(() => ({
  initialPackageId: initialModelId.value,
  selectInitialModel: true,
  hideSceneAliases: true,
  canInstall: () => props.canAdd,
  getSnapshot: props.catalog.getSnapshot,
  refresh: props.refresh,
}))

function openPicker(modelId?: string) {
  if (!ModelInstallModal) return
  initialModelId.value = modelId
  pickerOpen.value = true
}
</script>
