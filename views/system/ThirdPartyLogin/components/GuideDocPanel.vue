<template>
  <aside class="sync-doc" :aria-label="ariaLabel">
    <header class="sync-doc__header">
      <span class="sync-doc__title">{{ badge || ariaLabel }}</span>
      <span v-if="stepLabel" class="sync-doc__step">{{ stepLabel }}</span>
    </header>

    <div v-if="loading && !matchedContent" class="sync-doc__empty">
      <a-spin size="small" />
    </div>

    <div v-else-if="matchedContent" class="sync-doc__body">
      <slot name="before-body" />
      <MarkdownPreview class="sync-doc__markdown" :content="matchedContent" />
      <slot name="after-body" />
    </div>

    <div v-else class="sync-doc__empty">
      <slot name="before-body" />
      <p v-if="emptyText">{{ emptyText }}</p>
      <slot name="after-body" />
    </div>
  </aside>
</template>

<script setup lang="ts">
import { computed, type PropType } from 'vue'
import { useI18n } from 'vue-i18n'
import { MarkdownPreview } from '@jetlinks-web-core/components'
import type { DocumentHelpSettings } from '@jetlinks-web-core/api/document'
import { resolveDocumentHelpContent } from '@jetlinks-web-core/utils/documentHelpContent'

defineOptions({ name: 'ThirdPartyLoginGuideDocPanel' })

const { locale } = useI18n()
const props = defineProps({
  code: { type: String, required: true },
  keys: { type: Array as PropType<string[]>, required: true },
  settings: { type: Object as PropType<DocumentHelpSettings>, default: undefined },
  badge: { type: String, default: '' },
  stepLabel: { type: String, default: '' },
  ariaLabel: { type: String, default: '' },
  emptyText: { type: String, default: '' },
  loading: { type: Boolean, default: false },
})

const matchedContent = computed<string>(() => {
  const entries = Object.values(props.settings || {})
  if (!entries.length) return ''
  for (const key of props.keys) {
    for (const item of entries) {
      if (!item || item.code !== props.code || item.key !== key || item.enabled === false) continue
      const content = resolveDocumentHelpContent(item, locale.value)
      if (content) return content
    }
  }
  return ''
})
</script>

<style scoped lang="less">
.sync-doc {
  height: 100%;
  padding: var(--space-4) var(--space-5);
  overflow-y: auto;
  overscroll-behavior: contain;
  border-left: 1px solid var(--border-color-split, var(--line));
  color: var(--text-color);
  font-size: var(--fs-13);
  line-height: 1.65;
}

.sync-doc__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
  padding-bottom: var(--space-3);
  margin-bottom: var(--space-3);
  border-bottom: 1px solid var(--border-color-split, var(--line));
}

.sync-doc__title {
  color: var(--text-color);
  font-size: var(--fs-14);
  font-weight: 600;
}

.sync-doc__step {
  color: var(--text-color-secondary);
  font-size: var(--fs-12);
}

.sync-doc__body {
  min-width: 0;
}

.sync-doc__markdown {
  min-width: 0;
}

.sync-doc__empty {
  color: var(--text-color-secondary);
  font-size: var(--fs-13);

  p {
    margin: 0;
  }
}
</style>
