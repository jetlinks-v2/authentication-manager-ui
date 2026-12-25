import { useI18n } from 'vue-i18n'
import { getToken, onlyMessage } from '@jetlinks-web-core/utils'
import { updatePassword_api } from '@authentication-manager-ui/api/system/user'
import { clearVerifyCache } from '@jetlinks-web-core/package'
import { jumpLogin } from '@jetlinks-web-core/router'
import { beginLogoutRequest } from '@jetlinks-web-core/router/login-transition'
import { useUserStore } from '@jetlinks-web-core/store/user'

export function useUserPasswordReset() {
  const userStore = useUserStore()
  const { t } = useI18n()

  const resetPassword = async (params: Parameters<typeof updatePassword_api>[0]) => {
    if (!params.id) return { success: false, isSelf: false }
    const isSelf = params.id === userStore.userInfo.id
    // 任意用户密码重置均绑定发起方会话：其他标签页已换号或当前无有效凭证时，禁止旧页面携带新账号凭证发出写请求。
    if (typeof userStore.isCurrentSession === 'function' && !userStore.isCurrentSession()) {
      onlyMessage(t('PersonalCenter.identityFailed'), 'warning')
      return { success: false, isSelf }
    }
    const requestToken = getToken() || null
    if (!requestToken) {
      onlyMessage(t('PersonalCenter.identityFailed'), 'warning')
      return { success: false, isSelf }
    }
    // 仅本人密码重置可能使当前会话失效，在提交前登记以免并发 401 抢先回跳。
    const complete = isSelf ? beginLogoutRequest() : undefined
    let success = false
    let sessionChanged = false
    try {
      const response = await updatePassword_api(params, {
        expectedToken: requestToken,
        allowSameAccountReloginReplay: false,
      })
      success = response?.status === 200 && response.success !== false
      const latestToken = getToken() || null
      sessionChanged = Boolean(latestToken && latestToken !== requestToken)
      if (success && isSelf && !sessionChanged) {
        clearVerifyCache()
        jumpLogin({ reason: 'logout', destination: 'source-page', expiredToken: requestToken })
      }
      return { success: success && !sessionChanged, isSelf }
    } catch (error) {
      const latestToken = getToken() || null
      sessionChanged = Boolean(latestToken && latestToken !== requestToken)
      // 请求发出前、同账号续登重放或等待响应期间若会话凭证已变更，取消并提示用户重新提交，不误删新会话。
      if (sessionChanged) {
        onlyMessage(t('PersonalCenter.identityFailed'), 'warning')
        return { success: false, isSelf }
      }
      throw error
    } finally {
      complete?.(success && !sessionChanged)
    }
  }

  return { resetPassword }
}
