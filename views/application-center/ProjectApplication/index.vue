<template>
  <DefineEmptyCreate>
    <j-permission-button
      :has-permission="`${permission}:add`"
      type="primary"
      :aria-label="$t('ProjectApplication.list.create')"
      @click="openCreate"
    >
      <template #icon><AIcon type="PlusOutlined" /></template>
      <span>
        <span class="application-create-label">{{ $t('ProjectApplication.list.create') }}</span>
        <span class="application-create-short">{{ $t('ProjectApplication.list.createShort') }}</span>
      </span>
    </j-permission-button>
  </DefineEmptyCreate>

  <j-page-container>
    <FullPage transparentBackground flex>
      <ResponsiveToolbar class="application-toolbar" :stack-below="0">
        <template #leading>
          <a-segmented
            v-model:value="statusFilter"
            :options="statusOptions"
            :aria-label="$t('ProjectApplication.detail.status')"
          >
            <template #label="{ payload }">
              <span class="application-status">
                <span v-if="payload.dot" class="application-status__dot" :class="payload.dot" aria-hidden="true" />
                {{ payload.text }}
                <a-tooltip v-if="loadFailed" :title="$t('ProjectApplication.list.loadFailed')">
                  <AIcon type="ExclamationCircleOutlined" :aria-label="$t('ProjectApplication.list.loadFailed')" />
                </a-tooltip>
                <SkeletonText v-else-if="!loaded" :width="16" :height="12" />
                <span v-else class="application-status__count" :class="{ 'is-zero': payload.count === 0 }">
                  {{ payload.count }}
                </span>
              </span>
            </template>
          </a-segmented>
        </template>
        <template #search>
          <div class="application-search">
            <ConditionFilter
              v-model="filterTerms"
              :fields="filterFields"
              :placeholder="$t('ProjectApplication.list.filterPlaceholder')"
              :common-fields="['name']"
              @change="handleSearch"
            />
          </div>
        </template>
        <template #actions>
          <EmptyCreateButton />
          <a-tooltip :title="$t('ProjectApplication.list.refresh')">
            <a-button
              type="text"
              shape="circle"
              :aria-label="$t('ProjectApplication.list.refresh')"
              :loading="loading"
              @click="refresh"
            >
              <template #icon><AIcon type="ReloadOutlined" /></template>
            </a-button>
          </a-tooltip>
        </template>
      </ResponsiveToolbar>

      <div class="application-results" :aria-busy="loading">
        <CloudEmpty v-if="loadFailed" type="page" :description="$t('ProjectApplication.list.loadFailed')">
          <a-button @click="refresh">{{ $t('ProjectApplication.list.retry') }}</a-button>
        </CloudEmpty>
        <a-spin v-else-if="!loaded || (loading && !cardItems.length)" class="application-loading" />
        <ResponsiveGrid
          v-else-if="cardItems.length"
          :cols="fourColumnLayout ? 4 : undefined"
          :inert="loading || undefined"
          min="min(100%, 18.5rem)"
          gap="var(--space-4)"
        >
          <ApplicationCard
            v-for="item in cardItems"
            :key="item.application.id"
            :item="item"
            :actions="actions"
            :loading="updatingApplicationIds.includes(item.application.id)"
            :opening="openingApplicationIds.includes(item.application.id)"
            :deleting="deletingApplicationIds.has(item.application.id)"
            @delete="handleDelete(item.application)"
            @edit="openDetail(item.application.id)"
            @toggle-status="toggleApplicationStatus(item.application)"
            @open="openApplication(item.application)"
          />
        </ResponsiveGrid>
        <CloudEmpty
          v-else-if="!loading"
          type="page"
          :description="$t('ProjectApplication.list.noApplications')"
          :search="hasFilters"
          :search-name="$t('ProjectApplication.list.objectName')"
        >
          <EmptyCreateButton />
          <template #search-action>
            <a-button @click="clearFilters">{{ $t('ProjectApplication.list.clearFilters') }}</a-button>
          </template>
        </CloudEmpty>
      </div>
    </FullPage>
    <ApplicationCreateDialog
      v-if="canCreate"
      v-model:open="createOpen"
      embedded
      @created="handleCreated"
    />
  </j-page-container>
</template>

<script setup lang="ts">
import { createReusableTemplate, useMediaQuery } from '@vueuse/core'
import ResponsiveToolbar from '@jetlinks-web-core/components/ResponsiveToolbar'
import ConditionFilter from '@jetlinks-web-core/components/ConditionFilter'
import SkeletonText from '@jetlinks-web-core/components/SkeletonText/index.vue'
import ApplicationCreateDialog from './Create/index.vue'
import ApplicationCard from './components/ApplicationCard.vue'
import { useApplicationList } from './useApplicationList'

defineOptions({ name: 'ProjectApplication' })

// 标准大屏限制为四列，2K 起由网格按根字号自动扩列。
const fourColumnLayout = useMediaQuery('(min-width: 100rem) and (max-width: 127.99rem)')
const [DefineEmptyCreate, EmptyCreateButton] = createReusableTemplate()
const {
  permission,
  actions,
  canCreate,
  openCreate,
  loading,
  loaded,
  loadFailed,
  createOpen,
  filterFields,
  filterTerms,
  statusFilter,
  statusOptions,
  clearFilters,
  hasFilters,
  cardItems,
  updatingApplicationIds,
  openingApplicationIds,
  deletingApplicationIds,
  openApplication,
  refresh,
  handleSearch,
  openDetail,
  toggleApplicationStatus,
  handleDelete,
  handleCreated,
} = useApplicationList()
</script>

<style scoped lang="less">
.application-create-short {
  display: none;
}

@container (max-width: 48rem) {
  .application-create-label {
    display: none;
  }

  .application-create-short {
    display: inline;
  }
}

.application-status {
  display: inline-flex;
  align-items: center;
  gap: var(--space-1);
  font-size: var(--fs-13);
  white-space: nowrap;
}

.application-status__dot {
  width: 0.375rem;
  height: 0.375rem;
  border-radius: var(--r-pill);
  background: var(--shell-ink-muted);

  &.enabled {
    background: var(--success);
  }
}

.application-status__count {
  color: var(--shell-ink-muted);
  font-variant-numeric: tabular-nums;

  &.is-zero {
    color: var(--text-color-disabled);
  }
}

.application-search {
  max-width: 36rem;
}

.application-results {
  flex: 1 1 0;
  min-width: 0;
  min-height: 0;
  margin-top: var(--space-4);
  overflow-y: auto;
  overscroll-behavior: contain;
}

.application-loading {
  display: block;
  padding-block: var(--space-10);
}
</style>
