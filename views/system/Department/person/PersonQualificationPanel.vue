<template>
  <section class="certificate-panel">
    <a-flex vertical gap="middle">
      <a-typography-text strong>{{ text('records') }}</a-typography-text>
      <a-alert v-if="writeError" type="error" show-icon :message="text(writeError)" />
      <PersonQualificationForm v-if="editor && canSave" :record="editor.record" :names="names" :saving="writing"
        @cancel="closeEditor" @save="save" />
      <template v-else>
        <a-alert v-if="loadError" type="error" show-icon :message="text(loadError)">
          <template #action>
            <a-button size="small" @click="retry">{{ text('retry') }}</a-button>
          </template>
        </a-alert>
        <a-list v-else-if="records.length || loading" :data-source="records" :loading="loading" row-key="id">
          <template #renderItem="{ item: record }">
            <a-list-item>
              <a-flex vertical gap="small" class="qualification-record">
                <a-flex justify="space-between" align="start" gap="small" wrap="wrap">
                  <a-flex vertical gap="small">
                    <a-flex align="center" gap="small" wrap="wrap">
                      <a-tag :color="status(record).color">{{ status(record).label }}</a-tag>
                      <a-typography-text strong>{{ record.name }}</a-typography-text>
                    </a-flex>
                    <a-typography-text type="secondary">{{ validity(record) }}</a-typography-text>
                    <a-button type="link" size="small" class="qualification-details-button"
                      aria-haspopup="dialog" @click="openDetails(record)">
                      {{ text('details', { count: record.attachments?.length ?? 0 }) }}
                    </a-button>
                  </a-flex>
                  <TableActions v-if="canSave || canDelete">
                    <TableActionsItem v-if="canSave" common>
                      <j-permission-button type="link" size="small" :has-permission="personPermissions.save"
                        :disabled="writing || loading" @click="openEditor(record)">
                        {{ text('edit') }}
                      </j-permission-button>
                    </TableActionsItem>
                    <TableActionsItem v-if="canSave && record.state !== 'void'" :close-on-click="false">
                      <j-permission-button type="link" size="small" :has-permission="personPermissions.save"
                        :disabled="writing || loading" :pop-confirm="{
                          title: text('voidConfirm', { name: record.name }),
                          onConfirm: () => changeRecord(record, 'void'),
                        }">
                        {{ text('voidAction') }}
                      </j-permission-button>
                    </TableActionsItem>
                    <TableActionsItem v-if="canDelete" :close-on-click="false">
                      <j-permission-button type="link" size="small" danger :has-permission="personPermissions.delete"
                        :disabled="writing || loading" :pop-confirm="{
                          title: text('deleteConfirm', { name: record.name }),
                          onConfirm: () => changeRecord(record, 'delete'),
                        }">
                        {{ text('delete') }}
                      </j-permission-button>
                    </TableActionsItem>
                  </TableActions>
                </a-flex>
              </a-flex>
            </a-list-item>
          </template>
        </a-list>
        <a-typography-text v-else type="secondary">{{ text('empty') }}</a-typography-text>
        <a-pagination v-if="!loadError && total > pageSize" size="small" :current="page" :page-size="pageSize"
          :total="total" :show-size-changer="false" :disabled="writing || loading" @change="changePage" />
        <j-permission-button v-if="canSave && !loadError" type="dashed" block class="add-certificate"
          :has-permission="personPermissions.save" :disabled="writing || loading" @click="openEditor()">
          <AIcon type="PlusOutlined" /> {{ text('add') }}
        </j-permission-button>
      </template>
    </a-flex>
    <a-modal v-if="details" open centered :title="details.name" :width="720" :footer="null"
      @cancel="details = undefined">
      <a-flex vertical gap="middle">
        <a-flex v-if="attachment" vertical align="center" gap="small" class="qualification-preview">
          <a-alert v-if="previewFailed" type="warning" show-icon
            :message="text('previewFailed', { name: attachment.name })" />
          <a-image v-else-if="imageUrl" :key="imageUrl" :src="imageUrl" :alt="attachment.name"
            width="100%" @error="previewFailed = true" />
          <a-spin v-else />
          <a-pagination v-if="details.attachments && details.attachments.length > 1"
            v-model:current="attachmentPage" simple :page-size="1" :total="details.attachments.length" />
        </a-flex>
        <a-typography-text v-else type="secondary">{{ text('noAttachments') }}</a-typography-text>
        <a-descriptions v-if="details.type || details.certificateNo || details.issuerName || details.description"
          size="small" :column="1">
          <a-descriptions-item v-if="details.type" :label="text('type')">
            {{ details.type }}
          </a-descriptions-item>
          <a-descriptions-item v-if="details.certificateNo" :label="text('certificateNo')">
            {{ details.certificateNo }}
          </a-descriptions-item>
          <a-descriptions-item v-if="details.issuerName" :label="text('issuerName')">
            {{ details.issuerName }}
          </a-descriptions-item>
          <a-descriptions-item v-if="details.description" :label="text('description')">
            {{ details.description }}
          </a-descriptions-item>
        </a-descriptions>
      </a-flex>
    </a-modal>
  </section>
</template>

<script setup lang="ts">
import { watch } from 'vue'
import PersonQualificationForm from './PersonQualificationForm.vue'
import { personPermissions } from './permissions'
import { usePersonQualifications } from './usePersonQualifications'

const emit = defineEmits<{ totalChange: [total: number] }>()
const props = defineProps<{ personId: string; readOnly?: boolean }>()
const {
  text, canSave, canDelete, names, records, page, pageSize, total, loading, loadError, writeError,
  editor, writing, retry, changePage, openEditor, closeEditor, save, changeRecord, status, validity,
  openDetails, details, attachmentPage, attachment, imageUrl, previewFailed,
} = usePersonQualifications(props.personId, () => props.readOnly === true)
watch([total, loading], () => {
  if (!loading.value && !loadError.value) emit('totalChange', total.value)
})
defineExpose({ writing })
</script>

<style scoped>
.certificate-panel {
  padding: 1rem;
  border: 1px solid var(--ant-border-color-split, #e5e7eb);
  border-radius: .5rem;
  background: var(--ant-component-background, #fff);
}
.add-certificate { color: var(--jet-theme-primary); border-color: currentColor; width: 100%; }
.qualification-record {
  min-width: 0;
  width: 100%;
  overflow-wrap: anywhere;
}

.qualification-preview :deep(img) {
  max-height: 60vh;
  object-fit: contain;
}

.qualification-details-button {
  align-self: flex-start;
  max-width: 100%;
  padding-inline: 0;
  overflow: hidden;
  text-overflow: ellipsis;
}
</style>
