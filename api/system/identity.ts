import type { NotificationConfigQuery, NotificationProviderMetadata } from '@jetlinks-web-core/components/NotificationConfig/types'
import { Request } from '@jetlinks-web/core'
import type { AxiosResponseRewrite } from '@jetlinks-web/types'

export const providers = ['mobile', 'email'] as const
export type Provider = typeof providers[number]
export const purposes = ['codeLogin', 'passwordAlias', 'bind', 'verify'] as const
export type Purpose = typeof purposes[number]
export type PolicyState = 'enabled' | 'disabled' | 'inherit'
export interface LoginPolicy {
  version: number
  channels: Partial<Record<Provider, Record<Purpose, PolicyState>>>
}

export type ChannelMode = 'disabled' | 'managed' | 'custom'
export interface ChannelStatus {
  version: number
  mode: ChannelMode
  available: boolean
  managedAvailable: boolean
  managedLinkOnly?: boolean
  customAvailable: boolean
  channelProviders?: string[]
  providerMetadata?: NotificationProviderMetadata[]
  codeVariable?: string
  defaultText?: string
}

export type ChannelSettings = { version: number } & (
  | { mode: 'disabled' | 'managed' }
  | { mode: 'custom'; channelProvider: string
      configuration: Record<string, string | number | boolean>; template: Record<string, string> }
)

const api = new Request('/user/identity')
const options = { hiddenError: true }

export function errorStatus(error: unknown) {
  const e = error as { status?: number; response?: { status?: number } }
  return e?.response?.status ?? e?.status
}

// 统一请求层负责上下文。旧部署没有策略接口，命令发送模式没有本地渠道接口。
async function optionalSetting<T extends { version: number }>(path: string) {
  try {
    const response = await api.get<T>(path, {}, options)
    if (response.success === false) throw response
    return Number.isInteger(response.result?.version) ? response.result : undefined
  } catch (error) {
    if ([403, 404, 405].includes(errorStatus(error) ?? 0)) return undefined
    throw error
  }
}

export async function loadIdentitySettings() {
  const result = await optionalSetting<LoginPolicy & { loginEnabled?: boolean }>('/policy')
  if (!result?.channels) return
  // 登录总开关来自部署配置，不随策略草稿提交或被保存结果覆盖。
  const { loginEnabled, ...policy } = result
  // undefined 表示未提供该接口。单个渠道请求失败用 null 标记，不阻断其余设置。
  const [mobile, email] = await Promise.all(
    providers.map(provider => optionalSetting<ChannelStatus>(`/channels/${provider}`).catch(() => null)),
  )
  return { policy, loginEnabled, channels: { mobile, email } }
}

function saved<T extends { version: number }>(response: AxiosResponseRewrite<T>) {
  if (response.success === false || !Number.isInteger(response.result?.version)) throw response
  return response.result
}

export const saveLoginPolicy = (policy: LoginPolicy) =>
  api.put<LoginPolicy>('/policy', policy, options).then(saved<LoginPolicy>)

export const queryIdentityChannel = (provider: Provider): NotificationConfigQuery => async (command, input) => {
  const response = await api.post<unknown>(`/channels/${provider}/command/${encodeURIComponent(command)}/_execute`, input, options)
  if (response.success === false) throw response
  return response.result
}

export const saveIdentityChannel = (provider: Provider, settings: ChannelSettings) =>
  api.put<ChannelStatus>(`/channels/${provider}`, settings, options).then(saved<ChannelStatus>)
