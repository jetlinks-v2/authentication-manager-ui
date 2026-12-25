<template>
  <a-modal
    :open="dialogOpen"
    width="min(45rem, calc(100vw - 3rem))"
    :mask-closable="false"
    centered
    destroy-on-close
    wrap-class-name="create-application-dialog"
    @cancel="cancelDialog"
  >
    <template #title>
      <div class="dialog-title">
        <template v-if="preview.template">
          <a-tooltip :title="$t('ProjectApplication.template.back')">
            <a-button
              shape="circle"
              class="dialog-back"
              :aria-label="$t('ProjectApplication.template.back')"
              @click="closePreview"
            >
              <template #icon><AIcon type="ArrowLeftOutlined" /></template>
            </a-button>
          </a-tooltip>
          <span class="title-text" :title="previewTitle">{{ previewTitle }}</span>
          <span class="template-tag">{{ $t('ProjectApplication.template.thirdParty') }}</span>
        </template>
        <template v-else>
          <span class="title-icon" aria-hidden="true"><AIcon type="PlusOutlined" /></span>
          {{ $t('ProjectApplication.create.title') }}
        </template>
      </div>
    </template>

    <div class="create-body" :class="{ 'is-previewing': !!preview.template }">
      <div class="create-form" :inert="preview.template ? true : undefined" :aria-hidden="preview.template ? true : undefined">
        <a-alert
          v-if="templatesError"
          class="templates-error"
          type="error"
          show-icon
          :message="$t('ProjectApplication.create.loadFailed')"
        >
          <template #action>
            <a-button size="small" @click="loadTemplates">{{ $t('ProjectApplication.template.retry') }}</a-button>
          </template>
        </a-alert>
        <a-form ref="formRef" :model="form" :rules="rules" layout="vertical" :disabled="submitting">
          <div class="identity">
            <a-form-item class="image-field" :label="$t('ProjectApplication.create.icon')">
              <div class="icon-upload">
                <ImageUpload
                  v-model:value="form.icon"
                  accept="image/png,image/jpeg"
                  :disabled="submitting"
                  :types="iconTypes"
                  :border-style="iconUploadBorderStyle"
                  :cropper-props="iconCropperProps"
                />
              </div>
              <p class="upload-copy">{{ $t('ProjectApplication.create.iconHint') }}</p>
            </a-form-item>
            <div class="identity-fields">
              <a-form-item class="name-field" :label="$t('ProjectApplication.create.name')" name="name">
                <a-input
                  v-model:value="form.name"
                  :maxlength="30"
                  show-count
                  :placeholder="$t('ProjectApplication.create.namePlaceholder')"
                />
              </a-form-item>
              <a-form-item class="description-field" :label="$t('ProjectApplication.create.descriptionLabel')" name="description">
                <a-textarea
                  v-model:value="form.description"
                  :maxlength="100"
                  show-count
                  :rows="2"
                  :placeholder="$t('ProjectApplication.create.integrationPlaceholder')"
                />
              </a-form-item>
            </div>
          </div>

          <div class="template-header">
            <span class="template-label">{{ $t('ProjectApplication.create.template') }}</span>
            <span v-if="!templatesLoading && !templatesError" class="template-count">
              {{ $t('ProjectApplication.create.counts', templateCounts) }}
            </span>
            <a-input
              v-if="templates.length"
              v-model:value="keyword"
              class="template-search"
              allow-clear
              :aria-label="$t('ProjectApplication.create.search')"
              :placeholder="$t('ProjectApplication.create.search')"
            >
              <template #prefix><AIcon type="SearchOutlined" /></template>
            </a-input>
          </div>
          <a-form-item class="template-field" name="templateId">
            <a-spin v-if="templatesLoading" class="templates-spinner" />
            <TemplateSelector
              v-else-if="visibleTemplates.length"
              v-model="form.templateId"
              :templates="visibleTemplates"
              :inert="submitting ? true : undefined"
              @preview="openPreview"
            />
            <CloudEmpty
              v-else-if="!templatesError"
              type="compact"
              :description="$t('ProjectApplication.create.noTemplates')"
              :search="keyword"
              :search-name="$t('ProjectApplication.create.template')"
            />
          </a-form-item>
        </a-form>
      </div>

      <Transition name="template-detail" @after-enter="focusPreview" @after-leave="restorePreviewFocus">
        <section
          v-if="preview.template"
          ref="previewPaneRef"
          class="template-detail"
          role="region"
          :aria-label="previewTitle"
          tabindex="-1"
        >
          <TemplatePreview
            :state="preview"
            @tab-change="preview.activeTab = $event"
            @menus-change="preview.expandedMenus = Array.isArray($event) ? $event : [$event]"
            @retry-document="loadPreviewDocument"
            @retry-menus="loadPreviewMenus"
          />
        </section>
      </Transition>
    </div>

    <template #footer>
      <div class="dialog-footer">
        <div class="footer-status" :class="{ failed: templatesError }" role="status">
          <span v-if="!preview.template && canSubmit && !templatesError && !templatesLoading" class="status-dot" />
          <span class="status-text" :title="statusText">{{ statusText }}</span>
        </div>
        <a-space v-if="preview.template">
          <a-button @click="closePreview">{{ $t('ProjectApplication.template.back') }}</a-button>
          <a-button type="primary" @click="selectPreview">
            {{ $t(preview.template.id === form.templateId
              ? 'ProjectApplication.template.selectedBack' : 'ProjectApplication.template.select') }}
          </a-button>
        </a-space>
        <a-space v-else>
          <a-button @click="cancelDialog">{{ $t('ProjectApplication.common.cancel') }}</a-button>
          <j-permission-button
            type="primary"
            :has-permission="canCreate"
            :loading="submitting"
            :disabled="!canSubmit || templatesLoading || templatesError"
            @click="submit"
          >
            {{ $t('ProjectApplication.create.submit') }}
          </j-permission-button>
        </a-space>
      </div>
    </template>
  </a-modal>
</template>

<script setup lang="ts">
import { computed, defineAsyncComponent } from 'vue'
import { useI18n } from 'vue-i18n'
import TemplateSelector from './TemplateSelector.vue'
import { useApplicationCreate } from './useApplicationCreate'
import type { ProjectApplication } from '../types'

defineOptions({ name: 'ProjectApplicationCreate' })

const TemplatePreview = defineAsyncComponent(() => import('./TemplatePreview.vue'))
const { t: $t } = useI18n()
const props = defineProps({
  open: { type: Boolean, default: false },
  embedded: { type: Boolean, default: false },
})
const emits = defineEmits<{
  (event: 'update:open', value: boolean): void
  (event: 'created', application: ProjectApplication): void
}>()

const {
  templates,
  visibleTemplates,
  templateCounts,
  keyword,
  formRef,
  submitting,
  templatesLoading,
  templatesError,
  loadTemplates,
  form,
  iconTypes,
  iconUploadBorderStyle,
  iconCropperProps,
  dialogOpen,
  canCreate,
  canSubmit,
  statusText,
  rules,
  cancelDialog,
  submit,
  preview,
  previewPaneRef,
  openPreview,
  closePreview,
  selectPreview,
  focusPreview,
  restorePreviewFocus,
  loadPreviewDocument,
  loadPreviewMenus,
} = useApplicationCreate({
  open: () => props.open,
  embedded: () => props.embedded,
  onOpenChange: value => emits('update:open', value),
  onCreated: application => emits('created', application),
})

const previewTitle = computed(() => $t('ProjectApplication.template.previewTitle', { name: preview.template?.name }))
</script>

<style scoped lang="less">
.dialog-title,
.dialog-footer,
.footer-status,
.template-header {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  min-width: 0;
}

.dialog-title {
  padding-inline-end: var(--space-10);
  font-size: var(--fs-18);
  font-weight: 600;
}

.title-icon,
.dialog-back {
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: var(--space-8);
  height: var(--space-8);
}

.title-icon {
  background: var(--primary-color-1);
  color: var(--primary-color);
  border-radius: var(--r-4);
  font-size: var(--fs-16);
}

.title-text,
.status-text {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.template-tag {
  flex: none;
  padding: 0.125rem var(--space-2);
  border-radius: var(--r-2);
  background: var(--bg-sunken);
  color: var(--text-color-secondary);
  font-size: var(--fs-12);
  font-weight: 500;
  white-space: nowrap;
}

.create-body {
  position: relative;
  overflow: hidden;

  &.is-previewing {
    min-height: min(28rem, calc(100dvh - 12rem));
  }
}

.create-form {
  max-height: min(36rem, calc(100dvh - 12rem));
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: var(--space-1);
}

.templates-error {
  margin-bottom: var(--space-4);
}

.identity {
  display: grid;
  grid-template-columns: 96px minmax(0, 1fr);
  gap: var(--space-5);
  padding-bottom: var(--space-5);
  margin-bottom: var(--space-4);
  border-bottom: 1px solid var(--line);
}

.identity-fields {
  min-width: 0;
}

.name-field {
  margin-bottom: var(--space-3);
}

.image-field,
.description-field,
.template-field {
  margin-bottom: 0;
}

.icon-upload {
  width: 96px;
  height: 96px;
}

.upload-copy {
  margin: var(--space-1) 0 0;
  color: var(--text-color-secondary);
  font-size: var(--fs-12);
  text-align: center;
  white-space: pre-line;
}

.template-header {
  flex-wrap: wrap;
  margin-bottom: var(--space-3);
}

.template-label {
  font-size: var(--fs-14);
  font-weight: 500;

  &::before {
    content: '*';
    margin-inline-end: var(--space-1);
    color: var(--danger);
  }
}

.template-count {
  color: var(--text-color-secondary);
  font-size: var(--fs-12);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.template-search {
  --shell-field-radius: var(--r-pill);

  width: min(12.5rem, 100%);
  margin-inline-start: auto;
  font-size: var(--fs-13);
}

.templates-spinner {
  display: block;
  padding: var(--space-8);
}

.template-detail {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  background: var(--bg-sunken);
}

.template-detail-enter-active,
.template-detail-leave-active {
  transition: transform var(--duration-base) var(--ease-drawer);
}

.template-detail-enter-from,
.template-detail-leave-to {
  transform: translateX(100%);
}

.dialog-footer {
  justify-content: space-between;
}

.footer-status {
  flex: 1;
  color: var(--text-color-secondary);
  font-size: var(--fs-12);

  &.failed {
    color: var(--danger);
  }
}

.status-dot {
  width: 6px;
  height: 6px;
  flex: none;
  border-radius: var(--r-pill);
  background: var(--success);
}

@media (prefers-reduced-motion: reduce) {
  .template-detail-enter-active,
  .template-detail-leave-active {
    transition: none;
  }
}
</style>
