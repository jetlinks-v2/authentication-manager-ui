<template>
    <a-modal
        open
        :title="dialogTitle"
        :maskClosable="false"
        :width="675"
        @ok="confirm"
        @cancel="emits('update:visible', false)"
        class="edit-dialog-container"
        :confirmLoading="loading || detailState === 'loading'"
        :ok-button-props="{ disabled: detailState !== 'ready' }"
        destroy-on-close
        :cancelText="$t('components.EditUserDialog.939453-0')"
        :okText="$t('components.EditUserDialog.939453-1')"
    >
        <a-skeleton v-if="detailState === 'loading'" active :paragraph="{ rows: 7 }" />
        <a-alert v-else-if="detailState === 'failed'" type="error" show-icon
            :message="$t('components.EditUserDialog.detailLoadFailed')">
            <template #action><a-button @click="form.getUserInfo">{{ $t('Department.person.retry') }}</a-button></template>
        </a-alert>
        <a-form v-else ref="formRef" :model="form.data" :disabled="detailState !== 'ready'" layout="vertical">
            <div class="formName" v-if="form.IsShow('add', 'edit')">{{ $t('components.EditUserDialog.939453-2') }}</div>
            <a-row :gutter="24" v-if="form.IsShow('add', 'edit')">
                <a-col :span="24">
                    <a-form-item
                        name="name"
                        :label="$t('components.EditUserDialog.939453-3')"
                        :rules="[
                            { required: true, message: $t('components.EditUserDialog.939453-4') },
                            {
                                max: 64,
                                message: $t('components.EditUserDialog.939453-5'),
                            },
                        ]"
                    >
                        <a-input
                            v-model:value="form.data.name"
                            :placeholder="$t('components.EditUserDialog.939453-4')"
                        />
                    </a-form-item>
                </a-col>
            </a-row>
            <a-row :gutter="24" v-if="form.IsShow('add', 'edit') && !props.hideContactFields">
                <a-col :span="12">
                    <a-form-item
                        name="telephone"
                        :label="$t('components.EditUserDialog.939453-6')"
                        :rules="[
                            {
                                pattern: /^1[3456789]\d{9}$/,
                                message: $t('components.EditUserDialog.939453-7'),
                            },
                        ]"
                    >
                        <a-input
                            v-model:value="form.data.telephone"
                            :placeholder="$t('components.EditUserDialog.939453-8')"
                            :maxlength="64"
                        />
                    </a-form-item>
                </a-col>
                <a-col :span="12">
                    <a-form-item
                        name="email"
                        :label="$t('components.EditUserDialog.939453-9')"
                        :rules="[
                            {
                                pattern:
                                    /^\w+([-+.]\w+)*@\w+([-.]\w+)*\.\w+([-.]\w+)*$/,
                                message: $t('components.EditUserDialog.939453-10'),
                            },
                        ]"
                    >
                        <a-input
                            v-model:value="form.data.email"
                            :placeholder="$t('components.EditUserDialog.939453-11')"
                            :maxlength="64"
                        />
                    </a-form-item>
                </a-col>
            </a-row>
            <a-row :gutter="24" v-if="form.IsShow('add', 'edit')">
                <a-col :span="12">
                    <a-form-item name="roleIdList" :label="$t('components.EditUserDialog.939453-12')">
<!--                      :rules="[-->
<!--                      { required: form.data.username !== 'admin', message: $t('components.EditUserDialog.939453-13') },-->
<!--                      ]"-->
                      <!-- 职位关联禁用及提示已屏蔽，保留原配置。
                      <form-item-role :extraData="detail.roleList" :extraProps="{multiple: true}" :disabledData="disabledData.roles" v-model:value="form.data.roleIdList" :disabled="isRoleReadonly" />
                      <div v-if="isNoCommunity" class="tip"><AIcon style="margin-right: 0.25rem" type="ExclamationCircleOutlined" />{{$t('components.EditUserDialog.939453-33')}}</div>
                      -->
                      <a-skeleton v-if="applicationRoleSelectionLoading" active :title="false" :paragraph="{ rows: 1 }" />
                        <ApplicationRoleSelector v-else
                          :extraData="selectedRoleItems"
                          :roles="roles"
                          :roleGroups="roleGroups"
                          :applications="applications"
                          v-model:value="form.data.roleIdList"
                          :disabled="isRoleReadonly || applicationRoleSelectionLoading || applicationRoleSelectionUnavailable"
                          @created="retryRoles"
                        />
                      <div v-if="applicationRoleSelectionUnavailable" class="tip tip-error">
                        {{ $t('components.EditUserDialog.939453-39') }}
                        <a-button type="link" @click="retryRoles">{{ $t('Department.person.retry') }}</a-button>
                      </div>
                    </a-form-item>
                </a-col>
                <a-col :span="12">
                    <a-form-item name="orgIdList" :label="$t('components.EditUserDialog.939453-14')">
                      <!-- 职位关联禁用及提示已屏蔽，保留原配置。
                      <form-item-org :extraData="detail.orgList" :extraProps="{multiple: true}" :disabledData="disabledData.orgIds" v-model:value="form.data.orgIdList" :disabled="form.data.username === 'admin'" />
                      <div v-if="isNoCommunity" class="tip"><AIcon style="margin-right: 0.25rem" type="ExclamationCircleOutlined" />{{$t('components.EditUserDialog.939453-33')}}</div>
                      -->
                      <form-item-org :extraData="detail.orgList" :extraProps="{multiple: true}" v-model:value="form.data.orgIdList" :disabled="form.data.username === 'admin'" />
                    </a-form-item>
                </a-col>
            </a-row>
          <!-- 职位输入已屏蔽，保留原表单。
          <a-row :gutter="24" v-if="form.IsShow('add', 'edit') && isNoCommunity && isIot">
            <a-col :span="12">
              <a-form-item name="positions" :label="$t('components.EditUserDialog.939453-31')">
                <form-item-position :extraData="detail.positions" :extraProps="{disabled: form.data.username === 'admin', multiple: true}" v-model:value="form.data.positions" @change="onChange" :showAdd="false"/>
              </a-form-item>
            </a-col>
          </a-row>
          -->
            <div class="formName" v-if="form.IsShow('add', 'edit')">{{ $t('components.EditUserDialog.939453-16') }}</div>
            <a-row :gutter="24" v-if="form.IsShow('add', 'edit')">
                <a-col :span="24">
                    <a-form-item
                        name="username"
                        :label="$t('components.EditUserDialog.939453-17')"
                        :validateFirst="true"
                        :rules="[
                            { required: true, message: $t('components.EditUserDialog.939453-18') },
                            {
                                validator: validateUsernameCharacters,
                                trigger: ['change', 'blur'],
                            },
                            {
                                validator: form.rules.checkUserName,
                                trigger: 'blur',
                            }
                        ]"
                    >
                        <a-input
                            v-model:value="form.data.username"
                            :placeholder="$t('components.EditUserDialog.939453-18')"
                            :disabled="props.type === 'edit'"
                        />
                    </a-form-item>
                </a-col>
            </a-row>
            <a-row v-if="form.IsShow('add', 'reset')">
                <a-col :span="24">
                    <a-form-item
                        name="password"
                        :label="$t('components.EditUserDialog.939453-19')"
                        :rules="[
                            {
																required: true,
                                validator: form.rules.checkPassword,
                                trigger: 'change',
                            },
                        ]"
                    >
                        <a-input-password
                            v-model:value="form.data.password"
                            :placeholder="$t('components.EditUserDialog.939453-20')"
                        />
                    </a-form-item>
                </a-col>
            </a-row>
            <a-row v-if="form.IsShow('add', 'reset')">
                <a-col :span="24">
                    <a-form-item
                        name="confirmPassword"
                        :label="$t('components.EditUserDialog.939453-21')"
                        :rules="[
                            {
																required: true,
                                validator: form.rules.checkAgainPassword,
                                trigger: 'blur',
                            },
                        ]"
                    >
                        <a-input-password
                            v-model:value="form.data.confirmPassword"
                            :placeholder="$t('components.EditUserDialog.939453-22')"
                            :maxlength="64"
                        />
                    </a-form-item>
                </a-col>
            </a-row>
        </a-form>
    </a-modal>
</template>

<script setup lang="ts">
import { FormInstance } from 'ant-design-vue';
import {
    validateField_api,
    addUser_api,
    updateUser_api,
    getEditableUser_api,
} from '@authentication-manager-ui/api/system/user';
import { Rule } from 'ant-design-vue/es/form';
import { AxiosResponse } from 'axios';
import { passwordRegEx } from '@jetlinks-web-core/utils/validate';
import { onlyMessage } from '@jetlinks-web-core/utils/comm';
import { useI18n } from 'vue-i18n';
// import {queryPositionDetailNoPage} from "@authentication-manager-ui/api/system/positions";
// import {isNoCommunity} from '@jetlinks-web-core/utils/utils';
import { useMenuStore } from '@jetlinks-web-core/store';  
import { useApplicationRoleSelection, type ApplicationRoleItem } from '../useApplicationRoleSelection'
import { useUserPasswordReset } from '../useUserPasswordReset'
import { resolveProjectValidationUsername } from '../usernameValidation'
import ApplicationRoleSelector from './ApplicationRoleSelector.vue'

const { t: $t } = useI18n();

const emits = defineEmits(['confirm', 'update:visible']);
const props = defineProps<{
    type: modalType;
    data: any;
    visible: boolean;
    hideContactFields?: boolean;
}>();
// 弹窗相关
const loading = ref(false);
const detailState = ref<'loading' | 'ready' | 'failed'>(props.type === 'edit' ? 'loading' : 'ready');
const { resetPassword } = useUserPasswordReset();
// const positionsMap = new Map()
const menuStore = useMenuStore();
const {
  roles,
  roleGroups,
  applications,
  formatRoleName,
  loading: applicationRoleSelectionLoading,
  unavailable: applicationRoleSelectionUnavailable,
  load: loadApplicationRoleSelection,
} = useApplicationRoleSelection()

/* 职位关联禁用状态已屏蔽，保留原实现。
const disabledData = reactive<{
  roles: any[],
  orgIds: any[]
}>({
  roles: [],
  orgIds: []
})
*/
const detail = ref<{ roleList?: ApplicationRoleItem[]; orgList?: dictType[] }>({})
const selectedRoleItems = computed(() => (detail.value.roleList || []).map(role => ({
  ...role,
  name: formatRoleName(role),
})))

const dialogTitle = computed(() => {
    if (props.type === 'add') return $t('components.EditUserDialog.939453-23');
    else if (props.type === 'edit') return $t('components.EditUserDialog.939453-24');
    else if (props.type === 'reset') return $t('components.EditUserDialog.939453-25');
    else return '';
});
const retryRoles = () => loadApplicationRoleSelection().catch(() => undefined)
async function submitUser() {
    const resp = await form.submit()
    return { success: Boolean(resp?.success ?? resp?.status === 200), isSelf: false }
}
const confirm = async () => {
    if (loading.value || detailState.value !== 'ready' || !formRef.value) return;
    loading.value = true;
    try {
        await formRef.value.validate();
        const result = props.type === 'reset'
            ? await resetPassword({ id: form.data.id || '', password: form.data.password })
            : await submitUser();
        if (!result.success) return;

        onlyMessage($t('components.EditUserDialog.939453-26'));
        if (!result.isSelf) emits('confirm');
        emits('update:visible', false);
    } catch {
        // 表单校验和请求错误由各自入口处理；失败保留弹窗。
    } finally {
        loading.value = false;
    }
};

/* 职位联动已屏蔽，保留原处理函数。
const handleData = (data: string[], newData: string[], key: string) => {
  // 删除原本的数据，然后加入新的数据
  const _dataSet = new Set(data || []);
  (disabledData[key] || []).map((i: string) => {
    if(_dataSet.has(i)){
      _dataSet.delete(i)
    }
  })
  disabledData[key] = [...new Set(newData)]
  return [...new Set([...newData, ..._dataSet])]
}

const onChange = (value: string[]) => {
  const arr = (value || []).map(i => {
    return positionsMap.get(i) || i
  })

  const roles = map(flatten(map(arr, 'roles')), 'id').filter(i => i);
  const orgIds = map(arr, 'orgId').filter(i => i);

  form.data.roleIdList = handleData(form.data.roleIdList, roles, 'roles')
  form.data.orgIdList = handleData(form.data.orgIdList, orgIds, 'orgIds')
}
*/

const formRef = ref<FormInstance>();
const PROJECT_OWNER_USER_TYPE = 'projectOwner';

const resolveUserTypeId = (value: unknown): string => {
    if (typeof value === 'string') return value;
    if (value && typeof value === 'object' && !Array.isArray(value)) {
        const record = value as Record<string, unknown>;
        const typeId = record.id ?? record.value;
        return typeof typeId === 'string' ? typeId : '';
    }
    return '';
};

const form = reactive({
    data: {} as formType,
    rules: {
        checkUserName: async (_rule: Rule, value: string) => {
            if (props.type !== 'add') return;
            if (!value) throw new Error($t('components.EditUserDialog.939453-18'));
            if (value.length > 64) throw new Error($t('components.EditUserDialog.939453-5'));
            const resp: any = await validateField_api('username', resolveProjectValidationUsername(value));
            if (!resp?.result?.passed) {
                throw new Error(resp?.result?.reason || resp?.message || '');
            }
        },
        checkPassword: (_rule: Rule, value: string): Promise<any> =>
            new Promise((resolve, reject) => {
                if (!value) return reject($t('components.EditUserDialog.939453-20'));
                else if (value.length > 64) return reject($t('components.EditUserDialog.939453-5'));
                else if (value.length < 8) return reject($t('components.EditUserDialog.939453-27'));
                else if (!passwordRegEx(value))
                    return reject($t('components.EditUserDialog.939453-28'));
                validateField_api('password', value).then((resp: any) => {
                    resp.result.passed
                        ? resolve('')
                        : reject(resp.result.reason);
                });
            }),
        checkAgainPassword: (_rule: Rule, value: string): Promise<any> => {
            if (!value) return Promise.reject($t('components.EditUserDialog.939453-22'));
            return value === form.data.password
                ? Promise.resolve()
                : Promise.reject($t('components.EditUserDialog.939453-29'));
        },
    },

    init: () => {
        form.getUserInfo();
    },
    getUserInfo: async () => {
        const id = props.data.id || '';
        if (props.type === 'add') form.data = {} as formType;
        else if (props.type === 'reset') form.data = { id } as formType;
        else if (props.type === 'edit') {
            detailState.value = 'loading';
            try {
                const response = await getEditableUser_api(id);
                const user: EditableUserDetail | undefined = response?.result;
                if (!response?.success || !user || user.id !== id
                    || !Array.isArray(user.orgList) || !Array.isArray(user.roleList) || !Array.isArray(user.positions)) {
                    detailState.value = 'failed';
                    return;
                }
                // The edit endpoint supplies direct assignments for the full replacement on save.
                // Personnel position roles are effective authorization only and must not enter this form.
                detail.value = user;
                form.data = {
                    ...user,
                    orgIdList: user.orgList.map(item => item.id),
                    roleIdList: user.roleList.map(item => item.id),
                    positions: user.positions.map(item => item.id),
                };
                detailState.value = 'ready';
                nextTick(() => {
                    formRef.value?.clearValidate();
                });
            } catch {
                detailState.value = 'failed';
            }
        }
    },
    submit: (): Promise<any> => {
        let api: axiosFunType;
        let params = {};
        const { positions, ...extraFormData} = form.data
        if (props.type === 'add') {
            api = addUser_api;
            params = {
                user: extraFormData,
                orgIdList: form.data.orgIdList,
                roleIdList: form.data.roleIdList,
                positions: positions,
            };
        } else if (props.type === 'edit') {
            api = updateUser_api;
            params = {
                id: form.data.id,
                user: extraFormData,
                orgIdList: form.data.orgIdList,
                roleIdList: form.data.roleIdList,
                positions: positions,
            };
        } else return Promise.reject();
        return api(params);
    },
    IsShow: (...typeList: modalType[]) => typeList.includes(props.type),
});

// 列表使用 typeId，详情可能返回 type 枚举对象；两种形态都必须锁定项目所有者的角色。
const isProjectOwner = computed(() => [
    form.data.typeId,
    props.data?.typeId,
    resolveUserTypeId(form.data.type),
    resolveUserTypeId(props.data?.type),
].some(typeId => typeId === PROJECT_OWNER_USER_TYPE));
const isRoleReadonly = computed(() => form.data.username === 'admin' || isProjectOwner.value);

const validateUsernameCharacters = async (_rule: Rule, value: string) => {
    if (props.type === 'add' && value?.includes('@')) {
        throw new Error($t('components.EditUserDialog.usernameNoAtSign'));
    }
    if (/[\u4e00-\u9fa5]/.test(value)) {
        throw new Error($t('components.EditUserDialog.939453-30'));
    }
};

onMounted(async () => {
  /* 职位查询已屏蔽，保留原加载逻辑。
  if(isNoCommunity) {
    const resp = await queryPositionDetailNoPage({
      paging: false,
      sorts: [{name: 'sortIndex', order: 'asc'}]
    })
    if(resp.success){
      resp.result.map(i => {
        positionsMap.set(i.id, {
          ...i,
          name:`${i.orgName}(${i.name})`
        })
      })
    }
  }
  */
  form.init();
  try {
    await loadApplicationRoleSelection()
  } catch {
    // 候选加载失败时展示错误并保护已有绑定；应用名称缺失已由 hook 回退为原角色名。
  }
})

interface AxiosResponseRewrite<T = any[]> extends AxiosResponse<T, any> {
    result: T;
    success: boolean;
}
type axiosFunType = (data: any) => Promise<AxiosResponseRewrite<unknown>>;
type modalType = '' | 'add' | 'edit' | 'reset';
type formType = {
    id?: string;
    typeId?: string;
    type?: string | { id?: string; value?: string };
    name: string;
    username: string;
    password: string;
    confirmPassword: string;
    roleIdList: string[];
    positions: string[];
    orgIdList: string[];
    telephone: string;
    email: string;
};
type EditableUserDetail = Omit<formType, 'orgIdList' | 'roleIdList' | 'positions'> & {
    orgList: dictType[];
    roleList: ApplicationRoleItem[];
    positions: { id: string }[];
};
type dictType = {
    id: string;
    name: string;
    children?: dictType;
};
type optionType = {
    value: string;
    label: string;
};
</script>

<style lang="less" scoped>
.formName{
    margin-bottom: 0.625rem;
    font-size: var(--fs-16);
    &::before{
        width: 0.125rem;
        background-color: var(--line-strong);
        display: inline-block;
        height: 0.8125rem;
        margin-right: 0.1875rem;
        content:''
    }
}

.tip {
  color: var(--text-color-secondary);
  margin-top: 0.25rem;
}

.tip-error {
  color: var(--danger);
}
</style>
