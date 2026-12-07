<template>
  <ContentPanel fill class="personnel-page">
    <FullPage :fixed="!narrow" :padding="0" margin="0" transparent-background>
      <EqualHeightColumns class="personnel-columns" left-width="18.75rem" right-width="1fr">
        <template #left>
          <PersonnelPositionSidebar :manager="directory" :selected="selected" @select="choosePosition" />
        </template>
        <template #right>
          <div class="personnel-panel">
            <div class="personnel-toolbar">
              <ConditionFilter v-model="terms" class="personnel-filter" :fields="fields" :common-fields="['name', 'userName', 'positionId']" :placeholder="text('personnel.search')" @change="applyConditions" />
              <a-button v-if="canSave" type="primary" class="personnel-create" @click="edit()"><AIcon type="PlusOutlined" />{{ text('personnel.create') }}</a-button>
              <a-button :loading="loading" :aria-label="text('catalog.refresh')" @click="refresh"><AIcon type="ReloadOutlined" /></a-button>
            </div>
            <a-alert v-if="error" type="error" show-icon :message="error"><template #action><a-button :loading="loading" @click="reload">{{ text('common.retry') }}</a-button></template></a-alert>
            <a-table :data-source="records" :loading="loading" row-key="id" :pagination="false" :scroll="{ x: 1040 }" table-layout="fixed" class="personnel-table">
              <a-table-column key="name" :title="text('personnel.name')" :width="220">
                <template #default="{ record }"><div class="personnel-identity"><span class="personnel-avatar" aria-hidden="true"><AIcon type="UserOutlined" /></span><InputEditable :value="record.name" :max-length="60" :label="text('personnel.editName')" :error="nameErrors[record.id]" :disabled="!canSave || !record.writable || !!renaming" :save="value => rename(record, value)" /></div></template>
              </a-table-column>
              <a-table-column key="telephone" :title="text('personnel.telephone')" :width="168">
                <template #default="{ record }">
                  <j-ellipsis v-if="record.userReadable && record.telephone?.trim()" class="personnel-contact">{{ record.telephone }}</j-ellipsis>
                  <a-tooltip v-else :title="text(record.userReadable ? 'personnel.notSet' : 'personnel.userUnavailable')" :trigger="['hover', 'focus']">
                    <span class="personnel-contact--empty" tabindex="0" :aria-label="text(record.userReadable ? 'personnel.notSet' : 'personnel.userUnavailable')">—</span>
                  </a-tooltip>
                </template>
              </a-table-column>
              <a-table-column key="certificates" :title="text('qualifications.certificates')">
                <template #default="{ record }">
                  <j-ellipsis v-if="record.certificateTypes?.length" class="personnel-contact">{{ record.certificateTypes.join(' · ') }}</j-ellipsis>
                  <span v-else class="personnel-contact--empty" :aria-label="text('qualifications.noCertificates')">—</span>
                </template>
              </a-table-column>
              <a-table-column key="position" :title="text('positions.position')" :width="160"><template #default="{ record }"><a-tag v-if="record.positionId" class="personnel-position">{{ record.positionName || text('positions.unavailable') }}<template v-if="record.positionEnabled === false"> · {{ text('status.disabled') }}</template></a-tag><span v-else class="personnel-date">{{ text('positions.unassigned') }}</span></template></a-table-column>
              <a-table-column key="created" :title="text('personnel.created')" :responsive="['md']" :width="200">
                <template #default="{ record }">
                  <span v-if="record.createTime" class="personnel-date">{{ date(record.createTime) }}</span>
                  <span v-else class="personnel-date" :aria-label="text('common.notRecorded')">—</span>
                </template>
              </a-table-column>
              <a-table-column key="actions" :title="text('common.actions')" :width="140" fixed="right">
                <template #default="{ record }">
                  <TableActions>
                    <TableActionsItem common>
                      <PermissionButton type="link" size="small" :has-permission="canSave" :disabled="!record.writable"
                        :aria-label="text('personnel.edit')" :tooltip="{ title: text('personnel.edit'), trigger: ['hover', 'focus'] }"
                        @click="edit(record)">
                        <template #icon><AIcon type="LinkOutlined" /></template>
                      </PermissionButton>
                    </TableActionsItem>
                    <TableActionsItem common>
                      <PermissionButton type="link" size="small" :disabled="!passwordReset.canReset(record)"
                        :aria-label="text('personnel.password.title')" :tooltip="{ title: text('personnel.password.title'), trigger: ['hover', 'focus'] }"
                        @click="passwordReset.open(record)">
                        <template #icon><AIcon type="icon-zhongzhimima" /></template>
                      </PermissionButton>
                    </TableActionsItem>
                    <TableActionsItem>
                      <a-button type="text" @click="qualification = record">
                        <template #icon><AIcon type="SafetyCertificateOutlined" /></template>
                        {{ text('qualifications.qualification') }}
                      </a-button>
                    </TableActionsItem>
                  </TableActions>
                </template>
              </a-table-column>
              <template #emptyText><CloudEmpty :description="text(terms.length ? 'personnel.noResults' : 'personnel.empty')" /></template>
            </a-table>
            <a-pagination v-if="total" class="personnel-pagination" :current="page" :page-size="pageSize" :total="total" :show-size-changer="true" :show-total="count => text('personnel.total', { count })" @change="changePage" />
          </div>
        </template>
      </EqualHeightColumns>
    </FullPage>
    <PersonnelEditor v-if="open" :form="form" :editing="!!editing" :saving="saving" :error="formError" :options="options" :user-loading="userLoading" :user-error="userError" :text="text" :positions="positions" @close="close" @save="save" @search="searchUsers" @scroll="scrollUsers" @select="selectUser" @retry="loadUsers()" />
    <PersonnelPasswordReset v-if="passwordReset.draft.value" :draft="passwordReset.draft.value" :feedback="{ saving: passwordReset.saving.value, error: passwordReset.error.value }" :text="text" @close="passwordReset.close" @save="passwordReset.submit" />
    <PersonnelQualifications v-if="qualification" :person="qualification" :writable="canSave && qualification.writable"
      @close="qualification = undefined" @saved="qualification = undefined; reload()" />
  </ContentPanel>
</template>
<script setup lang="ts">
import { shallowRef } from 'vue'
import { useMediaQuery } from '@vueuse/core'
import ContentPanel from '@jetlinks-web-core/components/ContentPanel/index.vue'
import EqualHeightColumns from '@jetlinks-web-core/components/EqualHeightColumns/index.vue'
import ConditionFilter from '@jetlinks-web-core/components/ConditionFilter'
import CloudEmpty from '@jetlinks-web-core/components/CloudEmpty/index.vue'
import InputEditable from '@jetlinks-web-core/components/Editable/InputEditable.vue'
import PermissionButton from '@jetlinks-web-core/components/PermissionButton'
import TableActions, { TableActionsItem } from '@jetlinks-web-core/components/TableActions'
import FullPage from '@jetlinks-web-core/layout/FullPage.vue'
import PersonnelEditor from './PersonnelEditor.vue'
import PersonnelPositionSidebar from './PersonnelPositionSidebar.vue'
import PersonnelPasswordReset from './PersonnelPasswordReset.vue'
import PersonnelQualifications from './PersonnelQualifications.vue'
import type { PersonnelRecord } from '../../../api/system/personnel'
import { usePersonnelPasswordReset } from './usePersonnelPasswordReset'
import { usePersonnel } from './usePersonnel'
const { text, fields, terms, records, total, page, pageSize, loading, error, saving, open, editing, form, formError,
  canSave, options, userLoading, userError, nameErrors, renaming, date, positions, reload, applyConditions, changePage,
  loadUsers, searchUsers, scrollUsers, selectUser, edit, close, save, rename, directory, selected, choosePosition, refresh } = usePersonnel()
const passwordReset = usePersonnelPasswordReset(text)
const qualification = shallowRef<PersonnelRecord>()
const narrow = useMediaQuery('(max-width: 680px)')
</script>
<style scoped>
.personnel-page { min-width: 0; width: 100%; }
.personnel-panel { display: flex; flex-direction: column; min-width: 0; height: 100%; gap: var(--space-4); overflow: auto; }
.personnel-toolbar { display: flex; align-items: center; flex-wrap: wrap; gap: var(--space-4); }
.personnel-filter { flex: 1; min-width: min(100%, 20rem); }
.personnel-create { flex-shrink: 0; }
.personnel-identity { display: flex; align-items: center; gap: var(--space-3); min-width: 0; }
.personnel-avatar { display: grid; place-items: center; flex-shrink: 0; width: var(--space-8); height: var(--space-8); border-radius: var(--r-3); background: var(--bg-sunken); color: var(--jet-theme-text-secondary); }
.personnel-identity :deep(.input-editable) { min-width: 0; font-weight: 500; }
.personnel-position { color: var(--jet-theme-primary); background: var(--jet-theme-primary-soft); border-color: var(--jet-theme-primary-2); margin-inline-end: 0; padding: var(--space-1) var(--space-2); font-size: inherit; line-height: 1.5; white-space: normal; overflow-wrap: anywhere; }
.personnel-date { color: var(--jet-theme-text-secondary); font-variant-numeric: tabular-nums; }
.personnel-contact { display: block; max-width: 100%; font-variant-numeric: tabular-nums; }
.personnel-contact--empty { color: var(--jet-theme-text-secondary); }
.personnel-table :deep(.ant-table-cell) { overflow-wrap: anywhere; }
.personnel-pagination { align-self: flex-end; margin-top: auto; padding-top: var(--space-3); }
@media (max-width: 680px) {
  .personnel-columns { display: flex; flex: none; flex-direction: column; gap: var(--space-4); height: auto; }
  .personnel-columns::before { display: none; }
  .personnel-columns :deep(.equal-height-columns__pane) { height: auto; }
  .personnel-panel { height: auto; }
  .personnel-toolbar { align-items: stretch; }
  .personnel-filter { flex-basis: 100%; }
  .personnel-create { align-self: flex-end; margin-inline-start: auto; min-height: 44px; }
  .personnel-avatar { display: none; }
  .personnel-table :deep(.ant-table-cell) { padding: var(--space-3) var(--space-2); }
  .personnel-pagination { max-width: 100%; flex-wrap: wrap; display: flex; gap: var(--space-2); }
}
</style>
