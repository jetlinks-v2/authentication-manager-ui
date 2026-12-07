import { onBeforeUnmount, ref } from 'vue'
import { usePermission } from '@jetlinks-web/hooks'
import { message } from 'ant-design-vue'
import { clearVerifyCache } from '@jetlinks-web-core/package'
import { jumpLogin } from '@jetlinks-web-core/router'
import { beginLogoutRequest } from '@jetlinks-web-core/router/login-transition'
import { useUserStore } from '@jetlinks-web-core/store/user'
import { passwordRegEx } from '@jetlinks-web-core/utils/validate'
import { personnelApi, type PersonnelRecord } from '../../../api/system/personnel'

export interface PersonnelPasswordDraft {
  userId: string; userName: string; userAccount?: string
  password: string; confirmation: string
}

/** 目标用户在打开时固定；不保存密码，页面离开后不再发起迟到的重置请求。 */
export function usePersonnelPasswordReset(text: (key: string) => string) {
  const { hasPerm: permitted } = usePermission('system/Personnel:personnelResetPassword')
  const userStore = useUserStore()
  const draft = ref<PersonnelPasswordDraft>(), saving = ref(false), error = ref('')
  let active = true
  const canReset = (person: PersonnelRecord) => permitted.value && !!person.userReadable && !!person.passwordResettable && !saving.value
  /** 已提交的本人重置即使页面卸载也须完成会话收尾；只使用宿主既有公开能力。 */
  async function resetPassword(userId: string, password: string) {
    const isSelf = userId === userStore.userInfo.id
    const complete = isSelf ? beginLogoutRequest() : undefined
    let success = false
    try {
      const response = await personnelApi.resetPassword(userId, password)
      success = response?.status === 200 && response.success !== false && response.result === true
      if (success && isSelf) {
        clearVerifyCache()
        jumpLogin({ reason: 'logout', destination: 'source-page' })
      }
      return { success, isSelf }
    } finally { complete?.(success) }
  }
  function open(person: PersonnelRecord) {
    if (!canReset(person)) return
    draft.value = { userId: person.userId, userName: person.userName, userAccount: person.userAccount, password: '', confirmation: '' }
    error.value = ''
  }
  function clear() {
    if (draft.value) { draft.value.password = ''; draft.value.confirmation = '' }
    draft.value = undefined; error.value = ''
  }
  function close() { if (!saving.value) clear() }
  async function submit() {
    const target = draft.value
    if (!target || !permitted.value || saving.value) return
    error.value = ''
    if (target.password.length < 8 || target.password.length > 64 || !passwordRegEx(target.password)) {
      error.value = text('personnel.password.invalid'); return
    }
    if (target.password !== target.confirmation) { error.value = text('personnel.password.mismatch'); return }
    saving.value = true
    try {
      const validation = await personnelApi.validatePassword(target.password)
      if (!active || draft.value !== target) return
      if (validation.status !== 200 || validation.success === false || !validation.result?.passed) {
        error.value = validation.result?.reason || text('personnel.password.invalid'); return
      }
      const result = await resetPassword(target.userId, target.password)
      if (!active || draft.value !== target) return
      if (!result.success) { error.value = text('personnel.password.failed'); return }
      if (!result.isSelf) message.success(text('personnel.password.saved'))
      clear()
    } catch (reason) { if (active) error.value = reason instanceof Error ? reason.message : text('personnel.password.failed') }
    finally { saving.value = false }
  }
  onBeforeUnmount(() => { active = false; clear() })
  return { draft, saving, error, canReset, open, close, submit }
}
