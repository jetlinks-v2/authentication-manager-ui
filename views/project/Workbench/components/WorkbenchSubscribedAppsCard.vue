<template>
  <WorkbenchCard :header="headerConfig" @hide="emit('hide')">
    <template v-if="canManageRoles" #extra>
      <button
        type="button"
        class="wb2-link-btn"
        @click="emit('open-roles')"
      >
        <span>{{ $t('projectWorkbench.subscribedApps.roleManage') }}</span>
        <span aria-hidden="true">›</span>
      </button>
    </template>

    <div v-if="section.loading" class="wb2-sub-apps" aria-busy="true">
      <div class="wb2-sub-grid is-c-4">
        <div v-for="index in 4" :key="index" class="wb2-sub-skel">
          <a-skeleton active :paragraph="{ rows: 1 }" :title="false" />
        </div>
      </div>
    </div>

    <a-alert
      v-else-if="section.error"
      class="wb2-sub-error"
      type="error"
      show-icon
      :message="$t('projectWorkbench.subscribedApps.loadFailed')"
    >
      <template #action>
        <a-button size="small" @click="emit('retry')">
          {{ $t('projectWorkbench.subscribedApps.retry') }}
        </a-button>
      </template>
    </a-alert>

    <div v-else-if="items.length > 0" class="wb2-sub-apps">
      <div class="wb2-sub-grid" :class="gridClass">
        <a-tooltip
          v-for="item in items"
          :key="item.appId"
          :title="tooltipOf(item)"
        >
          <a
            :href="item.href"
            target="_blank"
            rel="noopener noreferrer"
            :class="isDockLayout ? 'wb2-sub-dock' : 'wb2-sub-quick'"
            :aria-label="$t('projectWorkbench.subscribedApps.openInNewTab', { name: item.name })"
          >
            <img
              v-if="item.logoUrl && !failedLogos.has(item.logoUrl)"
              class="wb2-sub-icon"
              :class="{ 'wb2-sub-icon--dock': isDockLayout }"
              :src="item.logoUrl"
              alt=""
              @error="item.logoUrl && failedLogos.add(item.logoUrl)"
            />
            <span
              v-else
              class="wb2-sub-icon"
              :class="[`is-${item.accent}`, { 'wb2-sub-icon--dock': isDockLayout }]"
              aria-hidden="true"
            >
              <svg
                v-if="item.iconSvg"
                class="wb2-sub-svg"
                :viewBox="item.iconSvg.viewBox || '0 0 24 24'"
                fill="none"
                stroke="currentColor"
                stroke-width="1.9"
                stroke-linecap="round"
                stroke-linejoin="round"
              >
                <rect
                  v-for="(rect, idx) in item.iconSvg.rects || []"
                  :key="`r-${idx}`"
                  :x="rect.x"
                  :y="rect.y"
                  :width="rect.width"
                  :height="rect.height"
                  :rx="rect.rx"
                />
                <circle
                  v-for="(circle, idx) in item.iconSvg.circles || []"
                  :key="`c-${idx}`"
                  :cx="circle.cx"
                  :cy="circle.cy"
                  :r="circle.r"
                />
                <path
                  v-for="(d, idx) in item.iconSvg.paths || []"
                  :key="`p-${idx}`"
                  :d="d"
                />
              </svg>
              <AIcon v-else :type="item.icon || 'AppstoreOutlined'" />
            </span>

            <span v-if="isDockLayout" class="wb2-sub-dock__name">{{ item.name }}</span>
            <template v-else>
              <span class="wb2-sub-quick__text">
                <span class="wb2-sub-quick__name">{{ item.name }}</span>
                <span v-if="items.length === 1 && item.desc" class="wb2-sub-quick__desc">{{ item.desc }}</span>
              </span>
              <span class="wb2-sub-ext" aria-hidden="true">↗</span>
            </template>
          </a>
        </a-tooltip>
      </div>
    </div>
  </WorkbenchCard>
</template>

<script setup lang="ts">
import { computed, reactive } from 'vue'
import { useI18n } from 'vue-i18n'
import { AIcon } from '@jetlinks-web-core/components'
import WorkbenchCard, { type WorkbenchCardHeaderConfig } from './WorkbenchCard.vue'
import type { WorkbenchAsyncSection, WorkbenchSubscribedAppItem } from '../types'

defineOptions({ name: 'WorkbenchSubscribedAppsCard' })

const props = defineProps<{
  section: WorkbenchAsyncSection<WorkbenchSubscribedAppItem[]>
  canManageRoles: boolean
}>()

const emit = defineEmits<{
  'open-roles': []
  retry: []
  hide: []
}>()

const { t: $t } = useI18n()

const failedLogos = reactive(new Set<string>())
const items = computed(() => props.section.data)
const isDockLayout = computed(() => items.value.length >= 3)
const gridClass = computed(() => {
  if (items.value.length <= 1) return 'is-c-1'
  if (items.value.length === 2) return 'is-c-2'
  if (items.value.length === 3) return 'is-c-3'
  return 'is-c-4'
})

const headerConfig = computed<WorkbenchCardHeaderConfig>(() => ({
  icon: 'AppstoreOutlined',
  title: $t('projectWorkbench.subscribedApps.title'),
  count: !props.section.loading && !props.section.error && items.value.length > 0
    ? items.value.length
    : undefined,
  hideable: true,
  hideLabel: $t('projectWorkbench.common.hideBlock', { name: $t('projectWorkbench.blocks.subscribedApps') }),
}))

const tooltipOf = (item: WorkbenchSubscribedAppItem) => (
  item.desc ? `${item.name} · ${item.desc}` : item.name
)
</script>

<style scoped lang="less">
.wb2-sub-apps {
  container-type: inline-size;
  min-width: 0;
}

.wb2-sub-grid {
  display: grid;
  gap: var(--space-2);

  &.is-c-1 { grid-template-columns: minmax(0, 1fr); }
  &.is-c-2 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  &.is-c-3 { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  &.is-c-4 { grid-template-columns: repeat(4, minmax(0, 1fr)); }
}

.wb2-sub-skel {
  padding: var(--space-3) var(--space-2);
  border-radius: var(--r-5);
  background: var(--shell-surface-subtle);
}

.wb2-sub-error {
  border-radius: var(--r-4);
}

.wb2-sub-quick,
.wb2-sub-dock {
  min-width: 0;
  border: 1px solid transparent;
  border-radius: var(--r-5);
  background: var(--shell-surface-subtle);
  color: var(--shell-ink-1);
  text-decoration: none;
  cursor: pointer;
  transition:
    background-color var(--duration-fast) var(--ease-out),
    border-color var(--duration-fast) var(--ease-out),
    transform var(--duration-press) var(--ease-out);

  &:hover {
    background: var(--shell-surface-solid);
    border-color: var(--primary-color-2);
  }

  &:focus-visible {
    outline: 2px solid var(--primary-color);
    outline-offset: 2px;
  }
}

.wb2-sub-quick {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  min-height: 3.125rem;
  width: 100%;
  padding: var(--space-2) var(--space-3);

  &:hover .wb2-sub-quick__name { color: var(--primary-color); }
  &:hover .wb2-sub-ext { opacity: 1; color: var(--primary-color); transform: translate(1px, -1px); }
  &:active { transform: scale(0.98); }
}

.wb2-sub-quick__text {
  flex: 1 1 auto;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.wb2-sub-quick__name {
  font-size: var(--fs-13);
  font-weight: 500;
  color: var(--shell-ink-1);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  transition: color var(--duration-fast) var(--ease-out);
}

.wb2-sub-quick__desc {
  font-size: var(--fs-12);
  color: var(--shell-ink-muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.wb2-sub-ext {
  flex: none;
  font-size: var(--fs-12);
  color: var(--shell-ink-muted);
  opacity: 0.6;
  transition:
    opacity var(--duration-fast) var(--ease-out),
    color var(--duration-fast) var(--ease-out),
    transform var(--duration-fast) var(--ease-out);
}

.wb2-sub-dock {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 10px 4px 9px;
  text-align: center;

  &:hover .wb2-sub-dock__name { color: var(--primary-color); }
  &:active { transform: scale(0.96); }
}

.wb2-sub-dock__name {
  width: 100%;
  min-width: 0;
  font-size: var(--fs-12);
  font-weight: 500;
  color: var(--shell-ink-1);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  transition: color var(--duration-fast) var(--ease-out);
}

.wb2-sub-icon {
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 2.125rem;
  height: 2.125rem;
  border-radius: var(--r-4);
  font-size: var(--fs-18);

  &--dock { width: 2.375rem; height: 2.375rem; }
  &.is-danger { background: var(--shell-status-error-bg); color: var(--shell-status-error-ink); }
  &.is-info { background: var(--shell-status-info-bg); color: var(--shell-status-info-text); }
  &.is-warning { background: var(--shell-status-warning-bg); color: var(--shell-status-warning-ink); }
  &.is-success { background: var(--shell-status-success-bg); color: var(--shell-status-success-ink); }
  &.is-primary { background: var(--primary-color-1); color: var(--primary-color); }
}

.wb2-sub-svg {
  width: 1.1875rem;
  height: 1.1875rem;
}

@container (max-width: 18rem) {
  .wb2-sub-grid.is-c-4 {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@container (min-width: 32.5rem) {
  .wb2-sub-grid.is-c-3,
  .wb2-sub-grid.is-c-4 {
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 8.25rem), 1fr));
  }
}
</style>
