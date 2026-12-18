<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import Person from '../../person/index.vue'
import PageChrome from '@jetlinks-web-core/components/PageChrome/index.vue'
import SlantedTabs from '@jetlinks-web-core/components/SlantedTabs'
import type { SlantedTabKey, SlantedTabOption } from '@jetlinks-web-core/components/SlantedTabs'
import {onlyMessage} from "@jetlinks-web/utils";
import {detail, save, updatePosition, type PositionRecord} from '@authentication-manager-ui/api/system/positions'
import type { PersonOrganization } from '@authentication-manager-ui/api/system/person'
import { useRequest } from '@jetlinks-web/hooks'
import {clearPositionTreeCache, usePositionList} from "../data";
import PositionRoleSelector from '../PositionRoleSelector.vue'
import PositionTreeField from '../PositionTreeField.vue'
import {getDepartmentList_api} from "@jetlinks-web-core/api/system/user";
import {cloneDeep} from "lodash-es";
import {filterSelectNode} from "@jetlinks-web-core/utils";

defineOptions({ name: 'Detail' })

const { t: $t } = useI18n();

const activeKey = ref('basic')
const formRef = ref()
const route = useRoute()
const router = useRouter()
const oldData = ref<Partial<PositionRecord>>({})
const { loading, run } = useRequest(save, {
  onSuccess: (resp) => {
    clearPositionTreeCache()
    onlyMessage($t('Detail.index.707691-33'))
    const tab = window as Window & { onTabSaveSuccess?: (id: string) => void }
    if (tab.onTabSaveSuccess) {
      tab.onTabSaveSuccess(resp.result.id);
      setTimeout(() => window.close(), 300);
    } else {
      router.replace({ name: 'system/Department/positions/Detail', params: { id: resp.result.id },
        query: { ...route.query, departmentId: formModel.orgId } })
    }
  },
  immediate: false
})

const { loading: updateLoading, run: updateRun } = useRequest(updatePosition, {
  onSuccess: () => {
    if (oldData.value.orgId !== formModel.orgId) {
      oldData.value.orgId = formModel.orgId
      void router.replace({ query: { ...route.query, departmentId: formModel.orgId } })
    }
    clearPositionTreeCache()
    onlyMessage($t('Detail.index.707691-33'))
  },
  immediate: false
})

// 改成组织树，职位展示在子节点，只能选择职位，而且在编辑的时候不能选择当前已经选择的职位的下级职位
const { data: positions } = usePositionList(route.params.id !== ':id' ? { terms: [{
    column: 'id',
    termType: 'not',
    value: route.params.id
  }],
  sorts: [{name: 'createTime', order: 'desc'}]
} : { sorts: [{name: 'createTime', order: 'desc'}]})
const positionsList = computed(() => {
  const byOrg = new Map<string, PositionRecord[]>()
  for (const item of positions.value ?? []) {
    const group = byOrg.get(item.orgId) ?? []
    group.push(item)
    byOrg.set(item.orgId, group)
  }
  return byOrg
})

const { data: treeData } = useRequest(getDepartmentList_api, {
  defaultParams: {
    paging: false,
    sorts: [
      { name: "sortIndex", order: "asc" },
      { name: "createTime", order: "asc" },
    ],
  },
  defaultValue: [],
});

interface ParentOption extends PersonOrganization { disabled: boolean; children?: ParentOption[] }
function handleOrgData(orgs: PersonOrganization[], excluded: string[]): ParentOption[] {
  return orgs.map(org => {
    const disabledIds = new Set(excluded)
    const children = (positionsList.value.get(org.id) ?? []).map(pos => {
      const disabled = !!pos.parentId && disabledIds.has(pos.parentId)
      if (disabled) disabledIds.add(pos.id)
      return { ...pos, disabled }
    })
    return { ...org, disabled: true, children: [...handleOrgData(org.children ?? [], [...disabledIds]), ...children] }
  })
}
const _treeData = computed(() => handleOrgData(treeData.value, oldData.value.id ? [oldData.value.id] : []))


const formModel = reactive<{
  id?: string
  code?: string
  name?: string
  orgId?: string
  roles?: string[]
  parentId?: string
  description?: string
}>({
  code: undefined,
  name: undefined,
  orgId: typeof route.query.departmentId === 'string' ? route.query.departmentId : undefined,
  roles: undefined,
  parentId: undefined,
  description: undefined,
})

const onTabClick = (v: SlantedTabKey) => {
  if (route.params.id !== ':id') {
    activeKey.value = String(v)
    const tab = v === 'person' ? 'person' : undefined
    void router.replace({ query: { ...route.query, tab } })
    return
  }
  onlyMessage($t('positions.index.223804-3'), 'warning')
}

// 页签文案由调用方国际化；数量能力当前未接入，省略 count。
const tabs = computed<SlantedTabOption[]>(() => [
  { key: 'basic', label: $t('Detail.index.765389-0') },
  { key: 'person', label: $t('Department.person.management') },
])

const onSave = async () => {
  const result = await formRef.value.validateFields()
  if (result && formModel.orgId && formModel.name) {
    const obj = {
      ...formModel,
      roles: (formModel.roles ?? []).map(item => ({ id: item })),
    }

    if (formModel.id) {
      if (!oldData.value.orgId) return
      updateRun(oldData.value.orgId, { ...toRaw(obj), id: formModel.id, orgId: formModel.orgId,
        name: formModel.name, sortIndex: oldData.value.sortIndex })
    } else {
      run(formModel.orgId, toRaw(obj))
    }
  }
}

const getDetail = (id: string) => {
  detail(id).then((resp) => {
    if (resp.success && resp.result.length) {
      const record = resp.result[0]
      oldData.value = cloneDeep(record)
      Object.assign(formModel, {
        id: record.id,
        code: record.code,
        name: record.name,
        orgId: record.orgId,
        roles: record.roles?.map((item: { id: string }) => item.id),
        parentId: record.parentId,
        description: record.description,
      })
    }
  })
}

watch(() => route.params.id, (v) => {
  if (typeof v === 'string' && v && v !== ':id') {
    getDetail(v)
  }
}, { immediate: true })

watch(() => route.query.tab, (v) => {
  activeKey.value = route.params.id !== ':id' && (v === 'person' || v === 'user') ? 'person' : 'basic'
}, {immediate: true})
</script>

<template>
    <!-- 斜边页签充当面板顶栏：flush 让它与布局面板贴合。 -->
    <PageChrome flush>
      <SlantedTabs
        class="position-detail__types"
        :activeKey="activeKey"
        :options="tabs"
        @change="onTabClick(String($event))"
      />
    </PageChrome>
    <div class="position-detail">
      <div class="position-detail__content">
        <template v-if="activeKey === 'basic'">
          <a-form ref="formRef" :model="formModel" layout="vertical" :disabled="loading || updateLoading">
            <a-row :gutter="24">
              <a-col :span="12">
                <a-form-item validate-first :label="$t('components.EditUserDialog.939453-37')" name="code" :rules="[
                  { required: !formModel.id || !!oldData.code, message: $t('components.EditUserDialog.939453-36') },
                  { max: 64, message: $t('components.EditUserDialog.939453-5')},
                   {
                                  pattern: /^[a-zA-Z0-9_\-]+$/,
                                  message: $t('Save.index.902471-2'),
                              }
                ]">
                  <a-input v-model:value="formModel.code" :placeholder="$t('components.EditUserDialog.939453-36')"></a-input>
                </a-form-item>
              </a-col>
              <a-col :span="12">
                <a-form-item
                  :label="$t('components.EditUserDialog.939453-3-1')"
                  name="name"
                  :rules="[
                          { required: true, message: $t('positions.index.223804-4') },
                          {
                              max: 64,
                              message: $t('components.EditUserDialog.939453-5'),
                          },
                      ]"
                >
                  <a-input v-model:value="formModel.name" :placeholder="$t('positions.index.223804-4')" />
                </a-form-item>
              </a-col>
            </a-row>
            <a-row :gutter="24">
              <a-col :span="12">
                <a-form-item name="orgId" :label="$t('Department.organization.organization')"
                  :rules="[{ required: true, message: $t('Department.organization.choose') }]">
                  <PositionTreeField :value="formModel.orgId ? [formModel.orgId] : []" :nodes="treeData"
                    :disabled="loading || updateLoading" @update:value="formModel.orgId = $event[0]" />
                </a-form-item>
              </a-col>
              <a-col :span="12">
                <a-form-item
                  name="roles"
                  :label="$t('components.EditUserDialog.939453-12')"
                >
                  <PositionRoleSelector v-model:value="formModel.roles" :bound-roles="oldData.roles" :disabled="loading || updateLoading" />
                </a-form-item>
              </a-col>
              <a-col :span="12">
                <a-form-item :label="$t('positions.index.223804-1')">
                  <a-tree-select :tree-line="{ showLeafIcon: false }" :filterTreeNode="(v, node) => filterSelectNode(v, node, 'name')" showSearch :fieldNames="{ label: 'name', value: 'id' }" allowClear v-model:value="formModel.parentId" :tree-data="_treeData" :placeholder="$t('positions.index.223804-2')" />
                </a-form-item>
              </a-col>
            </a-row>
            <a-row :gutter="24">
              <a-col :span="24">
                <a-form-item :label="$t('BasicInfo.Info.607342-15')" name="description">
                  <a-textarea
                    v-model:value="formModel.description"
                    :rows="4"
                    show-count
                    :maxlength="200"
                    :placeholder="$t('BasicInfo.Info.607342-16')"
                  />
                </a-form-item>
              </a-col>
            </a-row>
          </a-form>
          <j-permission-button
            hasPermission="system/Department:bind-position"
            type="primary"
            :loading="loading || updateLoading"
            @click="onSave"
          >
            {{ $t('Setting.index.113436-2')}}
          </j-permission-button>
        </template>
        <Person v-else-if="formModel.id && oldData.orgId"
          :key="formModel.id" :org-id="oldData.orgId" :position-id="formModel.id" />
      </div>
    </div>
</template>

<style scoped lang="less">
  /*
   * 作为布局面板的 flex 项：面板已定高，这里撑满并把滚动留给内容区，
   * 避免出现第二条滚动条。
   */
  .position-detail {
    display: flex;
    flex: 0 1 auto;
    flex-direction: column;
    min-width: 0;
    min-height: 0;

    &__content {
      display: flex;
      flex: 1 1 auto;
      flex-direction: column;
      min-height: 0;
      overflow-y: auto;
    }
  }
</style>
