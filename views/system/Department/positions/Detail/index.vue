<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import Person from '../../person/index.vue'
import PageChrome from '@jetlinks-web-core/components/PageChrome/index.vue'
import SlantedTabs from '@jetlinks-web-core/components/SlantedTabs'
import type { SlantedTabKey, SlantedTabOption } from '@jetlinks-web-core/components/SlantedTabs'
import {onlyMessage} from "@jetlinks-web/utils";
import {detail, save, update} from '@authentication-manager-ui/api/system/positions'
import { useRequest } from '@jetlinks-web/hooks'
import {clearPositionTreeCache, usePositionList} from "../data";
import {getDepartmentList_api} from "@jetlinks-web-core/api/system/user";
import {cloneDeep} from "lodash-es";
import {filterSelectNode} from "@jetlinks-web-core/utils";

defineOptions({ name: 'Detail' })

const { t: $t } = useI18n();

const activeKey = ref('basic')
const formRef = ref()
const route = useRoute()
const router = useRouter()
const oldData = ref({})
const { loading, run } = useRequest(save, {
  onSuccess: (resp) => {
    clearPositionTreeCache()
    onlyMessage($t('Detail.index.707691-33'))
    if (window.onTabSaveSuccess) {
      window.onTabSaveSuccess(resp.result.id);
      setTimeout(() => window.close(), 300);
    } else {
      router.replace({ name: 'system/Department/positions/Detail', params: { id: resp.result.id }, query: { ...route.query } })
    }
  },
  immediate: false
})

const { loading: updateLoading, run: updateRun } = useRequest(update, {
  onSuccess: () => {
    clearPositionTreeCache()
    onlyMessage($t('Detail.index.707691-33'))
  },
  immediate: false
})

// 改成组织树，职位展示在子节点，只能选择职位，而且在编辑的时候不能选择当前已经选择的职位的下级职位
const { data: positionsList } = usePositionList(route.params.id !== ':id' ? { terms: [{
    column: 'id',
    termType: 'not',
    value: route.params.id
  }],
  sorts: [{name: 'createTime', order: 'desc'}]
} : { sorts: [{name: 'createTime', order: 'desc'}]}, (result) => {

  const _map = new Map()
  result.forEach(item => {
    const arr = _map.get(item.orgId) || [];
    arr.push(item);
    _map.set(item.orgId, arr);
  })
  return _map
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

const handleOrgData = (orgList, positionListMap, disabledIds = []) => {
  const _disabledIds = [...disabledIds]
  return orgList.map(item => {

    let _children = positionListMap.get(item.id) || []

    if (_children) {
      _children = _children.map(pos => {
        const flag = _disabledIds.includes(pos.parentId)
        if(flag && !_disabledIds.includes(pos.id)){
          _disabledIds.push(pos.id)
        }
        return {
          ...pos,
          disabled: flag
        }
      })
    }

    // const _children = positionList.filter(pos => pos.orgId === item.id).map(pos => {
    //   const flag = _disabledIds.includes(pos.parentId)
    //   if(flag && !_disabledIds.includes(pos.id)){
    //     _disabledIds.push(pos.id)
    //   }
    //   return {
    //     ...pos,
    //     disabled: flag
    //   }
    // })
    return {
      ...item,
      disabled: true,
      children: [...handleOrgData(item.children || [], positionsList.value, _disabledIds), ..._children]
    }
  })
}

const _treeData = computed(() => {
  const disabledIds = []
  if(oldData.value.id) {
    disabledIds.push(oldData.value.id)
  }

  return handleOrgData(treeData.value, positionsList.value, disabledIds)
})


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
  if (result) {
    const obj = {
      ...formModel,
      roles: (formModel.roles ?? []).map(item => ({ id: item })),
    }

    if (formModel.id) {
      updateRun(formModel.orgId, [toRaw(obj)])
    } else {
      run(formModel.orgId, toRaw(obj))
    }
  }
}

const getDetail = (id) => {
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
  if (v && v !== ':id') {
    getDetail(v)
  }
}, { immediate: true })

watch(() => route.query.tab, (v) => {
  if (route.params.id !== ':id' && (v === 'person' || v === 'user')) {
    activeKey.value = 'person'
  }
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
          <a-form ref="formRef" :model="formModel" layout="vertical">
            <a-row :gutter="24">
              <a-col :span="12">
                <a-form-item validate-first :label="$t('components.EditUserDialog.939453-37')" name="code" :rules="[
                  { required: true, message: $t('components.EditUserDialog.939453-36') },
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
                <a-form-item name="orgId" :label="$t('components.EditUserDialog.939453-14-1')" :rules="[{ required : true, message: '请选择组织'}]">
                  <form-item-org v-model:value="formModel.orgId" :extraProps="{ multiple: false, disabled: true }" />
                </a-form-item>
              </a-col>
              <a-col :span="12">
                <a-form-item
                  name="roles"
                  :label="$t('components.EditUserDialog.939453-12')"
                >
                  <form-item-role v-model:value="formModel.roles" :extraProps="{multiple: true}" />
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
        <Person v-else-if="formModel.id && typeof formModel.orgId === 'string'"
          :key="formModel.id" :org-id="formModel.orgId" :position-id="formModel.id" />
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
