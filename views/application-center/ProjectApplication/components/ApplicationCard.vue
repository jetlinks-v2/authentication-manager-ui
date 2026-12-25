<template>
  <article
    class="application-card"
    :class="{ 'is-editable': canEdit }"
    @click="canEdit && emits('edit')"
  >
    <div class="application-card__heading">
      <div class="application-card__icon">
        <a-image
          :src="getFileReadUrl(cover)"
          :fallback="defaultCover"
          :alt="item.application.name"
          :preview="false"
          width="100%"
          height="100%"
          :style="{ objectFit: 'cover' }"
        />
      </div>
      <div class="application-card__identity">
        <a-tooltip :title="item.application.name">
          <span
            class="application-card__name"
            :role="canEdit ? 'link' : undefined"
            :tabindex="canEdit ? 0 : undefined"
            @keydown.enter.prevent="canEdit && emits('edit')"
          >
            {{ item.application.name }}
          </span>
        </a-tooltip>
        <a-tooltip v-if="item.template.name?.trim()" :title="item.template.name">
          <span class="application-card__template">{{ item.template.name }}</span>
        </a-tooltip>
      </div>
      <TableActions class="application-card__more">
        <TableActionsItem>
          <j-permission-button type="text" :has-permission="actions.edit" :disabled="deleting" @click="emits('edit')">
            <template #icon><AIcon type="EditOutlined" /></template>
            {{ $t('ProjectApplication.common.edit') }}
          </j-permission-button>
        </TableActionsItem>
        <TableActionsItem>
          <j-permission-button
            type="text"
            :has-permission="actions.toggleStatus"
            :disabled="deleting"
            :loading="loading"
            @click="emits('toggle-status')"
          >
            <template #icon>
              <AIcon :type="item.application.status === 'enabled' ? 'StopOutlined' : 'PlayCircleOutlined'" />
            </template>
            {{ statusActionText }}
          </j-permission-button>
        </TableActionsItem>
        <TableActionsItem separated :close-on-click="false">
          <a-popconfirm
            :title="deleteConfirmText"
            :disabled="!actions.remove || loading || opening || deleting"
            @confirm="emits('delete')"
          >
            <j-permission-button
              type="text"
              danger
              :has-permission="actions.remove"
              :disabled="loading || opening"
              :loading="deleting"
            >
              <template #icon><AIcon type="DeleteOutlined" /></template>
              {{ $t('ProjectApplication.common.delete') }}
            </j-permission-button>
          </a-popconfirm>
        </TableActionsItem>
      </TableActions>
    </div>

    <a-tooltip :title="description">
      <p class="application-card__description">{{ description }}</p>
    </a-tooltip>

    <div class="application-card__footer" @click.stop>
      <StatusTag
        :bordered="false"
        :status="item.application.status === 'enabled' ? 'success' : 'disabled'"
        :text="item.application.statusText"
      />
      <a-button class="application-card__open" :disabled="deleting" :loading="opening" @click.stop="emits('open')">
        {{ $t('ProjectApplication.list.open') }}
      </a-button>
    </div>
  </article>
</template>

<script setup lang="ts">
import { getFileReadUrl } from '@jetlinks-web-core/api/comm'
import { computed, type PropType } from 'vue'
import { useI18n } from 'vue-i18n'
import defaultCover from '@authentication-manager-ui/assets/application-cover.png'
import type { ApplicationActionPermissions } from '../applicationPermissions'
import { applicationImage } from '../applicationModel'
import type { ApplicationTemplate, ProjectApplication } from '../types'

defineOptions({ name: 'ProjectApplicationCard' })

interface ApplicationCardItem {
  application: ProjectApplication
  template: ApplicationTemplate
}

const props = defineProps({
  actions: { type: Object as PropType<ApplicationActionPermissions>, required: true },
  item: {
    type: Object as PropType<ApplicationCardItem>,
    required: true,
  },
  loading: {
    type: Boolean,
    default: false,
  },
  opening: {
    type: Boolean,
    default: false,
  },
  deleting: {
    type: Boolean,
    default: false,
  },
})

const emits = defineEmits<{
  delete: []
  edit: []
  open: []
  'toggle-status': []
}>()
const { t: $t } = useI18n()

const canEdit = computed(() => props.actions.edit && !props.deleting)

const cover = computed(() => applicationImage(props.item.application, props.item.template) || defaultCover)

const description = computed(() =>
  props.item.application.description || props.item.template.description || $t('comm.table.empty'))

const statusActionText = computed(() => $t(props.item.application.status === 'enabled'
  ? 'ProjectApplication.common.disable'
  : 'ProjectApplication.common.enable'))

const deleteConfirmText = computed(() => $t('ProjectApplication.detail.deleteConfirm', {
  name: props.item.application.name,
}))
</script>

<style scoped lang="less">
.application-card {
  display: flex;
  flex-direction: column;
  min-width: 0;
  gap: var(--space-3);
  padding: var(--space-4);
  border: 1px solid var(--line);
  border-radius: var(--r-6);
  background: var(--bg);
  transition:
    border-color var(--duration-fast) var(--ease-out),
    box-shadow var(--duration-fast) var(--ease-out);

  &.is-editable {
    cursor: pointer;

    &:hover {
      border-color: var(--line-strong);
      box-shadow: var(--shadow-hover);
    }

    .application-card__name:is(:hover, :focus-visible) {
      color: var(--primary-color);
    }
  }
}

.application-card__heading {
  display: flex;
  align-items: center;
  min-width: 0;
  gap: var(--space-3);
}

.application-card__icon {
  flex: none;
  width: var(--space-12);
  height: var(--space-12);
  overflow: hidden;
  border-radius: var(--r-5);
  background: var(--bg-sunken);
}

.application-card__identity {
  display: flex;
  flex: 1;
  flex-direction: column;
  align-items: flex-start;
  min-width: 0;
  gap: var(--space-1);
}

.application-card__name,
.application-card__template {
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.application-card__name {
  color: var(--text-color);
  font-size: var(--fs-15);
  font-weight: 600;
  line-height: 1.4;
  transition: color var(--duration-fast) var(--ease-out);
}

.application-card__template {
  padding-inline: var(--space-2);
  border-radius: var(--r-2);
  background: var(--bg-sunken);
  color: var(--text-color-secondary);
  font-size: var(--fs-12);
  line-height: 1.65;
}

.application-card__more {
  flex: none;
  align-self: flex-start;
}

.application-card__description {
  display: -webkit-box;
  min-height: 3.1em;
  margin: 0;
  overflow: hidden;
  overflow-wrap: anywhere;
  color: var(--text-color-secondary);
  font-size: var(--fs-13);
  line-height: 1.55;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}

.application-card__footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  margin-top: auto;
  padding-top: var(--space-3);
  border-top: 1px solid var(--line);
}

.application-card__open {
  flex: none;
  border-radius: var(--r-pill);
  font-size: var(--fs-13);
}
</style>
