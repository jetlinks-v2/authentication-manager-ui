<template>
  <section class="announcement-notification-shell">
    <a-skeleton v-if="loading" active :paragraph="{ rows: 6 }" />
    <a-alert v-else-if="loadError" type="error" show-icon :message="$t('projectWorkbench.common.loadFailed')">
      <template #action>
        <a-button size="small" @click="loadDetail">{{ $t('AccountCenter.retry') }}</a-button>
      </template>
    </a-alert>
    <CloudEmpty v-else-if="unavailable" :description="$t('Announcement.notification.unavailable')" />
    <template v-else-if="detail">
      <header class="announcement-notification-dialog-header">
        <h2 v-if="showTitle">{{ detail.title }}</h2>
        <div class="announcement-notification-dialog-header__meta">
          <AIcon :type="typeIcon" />
          <span v-if="detail.typeText || detail.type">{{ detail.typeText || detail.type }}</span>
          <time v-if="detail.deployTime != null">{{ dayjs(detail.deployTime).format('YYYY-MM-DD HH:mm:ss') }}</time>
        </div>
      </header>
      <div class="announcement-notification-scroll">
        <MarkdownEditor :model-value="detail.content" :rows="14" readonly :show-upload-file-toolbar="false" />
      </div>
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import dayjs from 'dayjs'
import { useI18n } from 'vue-i18n'
import MarkdownEditor from '@jetlinks-web-core/components/MarkdownEditor'
import {
  getSystemBulletinNotificationDetail,
  isAnnouncementUnavailable,
  resolveSystemBulletinReference,
  type SystemBulletinNotificationDetail,
} from '../api'
import { resolveBulletinTypeIcon } from '../bulletinTypeIcon'

defineOptions({ name: 'AnnouncementNotificationDetail' })
const props = defineProps<{ data: Record<string, any>; showTitle?: boolean }>()
const { locale } = useI18n()
const detail = ref<SystemBulletinNotificationDetail>()
const loading = ref(false)
const loadError = ref(false)
const unavailable = ref(false)
const typeIcon = computed(() => resolveBulletinTypeIcon(detail.value?.type))
let requestSequence = 0

/** 同一详情壳连续切换通知时，只允许最新请求更新正文。 */
async function loadDetail() {
  const sequence = ++requestSequence
  detail.value = undefined
  loading.value = false
  unavailable.value = false
  loadError.value = false
  const reference = resolveSystemBulletinReference(props.data)
  if (!reference) {
    unavailable.value = true
    return
  }
  loading.value = true
  try {
    const response = await getSystemBulletinNotificationDetail(reference)
    if (sequence === requestSequence) detail.value = response
  } catch (error) {
    if (sequence !== requestSequence) return
    unavailable.value = isAnnouncementUnavailable(error)
    loadError.value = !unavailable.value
  } finally {
    if (sequence === requestSequence) loading.value = false
  }
}

watch([() => props.data, locale], loadDetail, { immediate: true })
</script>

<style scoped lang="less">
.announcement-notification-shell {
  min-width: 0;
  overflow-wrap: anywhere;
}

.announcement-notification-dialog-header {
  margin-bottom: var(--space-4);

  h2 {
    margin: 0 0 var(--space-2);
    color: var(--text-color);
    font-size: var(--fs-20);
    line-height: var(--lh-snug);
  }

  &__meta {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-2);
    color: var(--text-color-secondary);
    font-size: var(--fs-12);
    font-variant-numeric: tabular-nums;
  }
}

.announcement-notification-scroll {
  max-height: min(70dvh, 48rem);
  overflow-y: auto;
  overscroll-behavior: contain;
}
</style>
