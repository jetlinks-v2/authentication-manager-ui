<template>
  <a-form-item :label="$t('ThirdPartyLogin.autoCreateUser')" name="autoCreateUser">
    <a-switch v-model:checked="draft.autoCreateUser" />
    <div class="form-help">{{ $t('ThirdPartyLogin.autoCreateUserHint') }}</div>
  </a-form-item>
  <!-- 关闭时卸载建号字段的校验，保留草稿以便重新开启。 -->
  <div v-if="draft.autoCreateUser" class="user-creation-fields">
    <a-form-item :label="$t('ThirdPartyLogin.usernamePrefix')" name="usernamePrefix" :rules="usernamePrefixRules">
      <a-input
        v-model:value="draft.usernamePrefix"
        :placeholder="$t('ThirdPartyLogin.usernamePrefixPlaceholder')"
        :maxlength="64"
      />
      <div class="form-help">{{ $t('ThirdPartyLogin.usernamePrefixHint') }}</div>
    </a-form-item>
    <a-form-item :label="$t('ThirdPartyLogin.defaultPasswd')" name="defaultPasswd" :rules="passwordRules">
      <a-input-password
        v-model:value="draft.defaultPasswd"
        :placeholder="$t('ThirdPartyLogin.defaultPasswdPlaceholder')"
        autocomplete="new-password"
      />
      <div class="form-help">{{ $t('ThirdPartyLogin.defaultPasswdHint') }}</div>
    </a-form-item>
  </div>
</template>

<script setup lang="ts">
import { computed, type PropType } from 'vue'
import { useI18n } from 'vue-i18n'
import { passwordRegEx } from '@jetlinks-web-core/utils/validate'
import type { LoginConfigDraft } from '../model'

type UserCreationDraft = Pick<LoginConfigDraft, 'autoCreateUser' | 'defaultPasswd' | 'usernamePrefix'>

defineProps({
  draft: { type: Object as PropType<UserCreationDraft>, required: true },
})
defineOptions({ name: 'ThirdPartyLoginUserCreationFields' })

const { t } = useI18n()
const usernamePrefixRules = computed(() => [{
  pattern: /^[^\u4e00-\u9fa5]*$/,
  message: t('ThirdPartyLogin.usernamePrefixInvalid'),
}])
// 与旧应用表单保持相同的长度和强度要求，不修改输入的密码内容。
const passwordRules = computed(() => [
  { required: true, whitespace: true, message: t('ThirdPartyLogin.defaultPasswdPlaceholder') },
  { min: 8, message: t('components.EditForm.949962-88') },
  { max: 64, message: t('components.EditForm.949962-2') },
  {
    validator: (_rule: unknown, value: string) => !value || passwordRegEx(value)
      ? Promise.resolve()
      : Promise.reject(t('components.EditForm.949962-89')),
  },
])
</script>

<style scoped lang="less">
.user-creation-fields {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  column-gap: var(--space-4);
  container-type: inline-size;
}

@container (max-width: 32rem) {
  .user-creation-fields > * {
    grid-column: 1 / -1;
  }
}

.form-help {
  color: var(--text-color-secondary);
  font-size: var(--fs-12);
  margin-top: var(--space-1);
}
</style>
