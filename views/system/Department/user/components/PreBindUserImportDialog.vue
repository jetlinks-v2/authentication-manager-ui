<template>
  <BatchImport
    :key="orgId"
    :templateName="t('templateName')"
    :message="t('tip')"
    :beforeUpload="beforeUpload"
    :downloadUrlBuilder="(format: 'xlsx' | 'csv') => downloadOrgSsoPreBindTemplate_api(orgId, format)"
    :request="importFile"
    @close="emit('close')"
    @save="emit('save')"
  >
    <template #content>
      <p v-if="loading"><a-spin size="small" /> {{ t('loading') }}</p>
      <a-alert v-else-if="!sources.length" type="warning" show-icon :message="sourceWarning" />
      <p v-else-if="sources.length === 1">{{ t('source') }}: {{ sourceLabel(sources[0]) }}</p>
      <a-form-item v-else :label="t('source')">
        <a-select v-model:value="sourceId" :aria-label="t('source')">
          <a-select-option value="" disabled>{{ t('selectSource') }}</a-select-option>
          <a-select-option v-for="source in sources" :key="source.id" :value="source.id">
            {{ sourceLabel(source) }}
          </a-select-option>
        </a-select>
      </a-form-item>
    </template>
  </BatchImport>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { onlyMessage } from '@jetlinks-web/utils'
import {
  downloadOrgSsoPreBindTemplate_api,
  importOrgSsoPreBindings_api,
  queryOrganizationSsoConfig_api,
  type OrganizationSsoSource,
} from '@authentication-manager-ui/api/system/department'

const props = defineProps<{ orgId: string }>()
const emit = defineEmits(['close', 'save'])
const { t } = useI18n({
  messages: {
    zh: {
      templateName: '组织账号预导入模板',
      tip: '支持 .xlsx、.csv 格式；必填列：第三方用户ID、用户名、密码、角色（member/manager 或 成员/管理员），选填列：姓名',
      source: '企业登录身份源',
      loading: '正在加载企业登录身份源，请稍候',
      selectSource: '请选择企业登录身份源',
      noSource: '当前组织尚未配置企业登录身份源，请先为该组织配置企业登录身份源后再导入账号映射；您仍可先下载导入模板。',
      loadFailed: '企业登录身份源加载失败，请重新打开弹窗重试。您仍可先下载导入模板。',
      invalidFile: '请上传 .xlsx 或 .csv 文件',
    },
    en: {
      templateName: 'Organization Account Pre-import Template',
      tip: 'Use .xlsx or .csv. Required columns: third-party user ID, username, password and role (member/manager or 成员/管理员). Optional: name.',
      source: 'Enterprise identity provider',
      loading: 'Loading identity providers. Please wait.',
      selectSource: 'Select an identity provider',
      noSource: 'Configure an enterprise identity provider for this organization before importing account mappings. You can still download the template.',
      loadFailed: 'Could not load identity providers. Reopen this dialog to retry. You can still download the template.',
      invalidFile: 'Upload an .xlsx or .csv file.',
    },
    ja: {
      templateName: '組織アカウント事前取込テンプレート',
      tip: '.xlsx、.csv 形式に対応。必須列：外部ユーザーID、ユーザー名、パスワード、ロール（member/manager または 成员/管理员）。任意列：氏名。',
      source: '企業ログインの認証元',
      loading: '認証元を読み込んでいます。しばらくお待ちください。',
      selectSource: '認証元を選択してください',
      noSource: 'この組織の企業ログインの認証元を設定してから、アカウントの対応付けを取り込んでください。テンプレートは先にダウンロードできます。',
      loadFailed: '認証元を読み込めませんでした。ダイアログを開き直してください。テンプレートはダウンロードできます。',
      invalidFile: '.xlsx または .csv ファイルをアップロードしてください。',
    },
  },
})

const sources = ref<OrganizationSsoSource[]>([])
const sourceId = ref('')
const loading = ref(false)
const loadFailed = ref(false)
const sourceWarning = computed(() => t(loadFailed.value ? 'loadFailed' : 'noSource'))
const sourceLabel = (source: OrganizationSsoSource) =>
  source.protocol ? `${source.name || source.id} (${source.protocol})` : source.name || source.id

watch(() => props.orgId, async (orgId, _, onCleanup) => {
  let cancelled = false
  onCleanup(() => { cancelled = true })
  sources.value = []
  sourceId.value = ''
  loading.value = true
  const response = await queryOrganizationSsoConfig_api(orgId).catch(() => undefined)
  if (cancelled) return
  loading.value = false
  loadFailed.value = !response?.success
  if (!response?.success || !Array.isArray(response.result)) return

  sources.value = response.result.filter(source => source?.id?.trim())
  if (sources.value.length === 1) sourceId.value = sources.value[0].id
}, { immediate: true })

let uploadTarget: { orgId: string; sourceId: string }
const importFile = (fileUrl: string) => importOrgSsoPreBindings_api(uploadTarget.orgId, uploadTarget.sourceId, fileUrl)

const beforeUpload = (file: File) => {
  if (!sourceId.value) {
    onlyMessage(loading.value ? t('loading') : sources.value.length ? t('selectSource') : sourceWarning.value, 'warning')
    return false
  }
  const valid = /\.(xlsx|csv)$/i.test(file.name) || file.type === 'text/csv'
    || file.type === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  if (!valid) {
    onlyMessage(t('invalidFile'), 'warning')
    return false
  }
  uploadTarget = { orgId: props.orgId, sourceId: sourceId.value }
  return true
}
</script>
