import { legacyNotificationProviders } from '@jetlinks-web-core/components/NotificationConfig/legacy'
import type { NotificationProviderMetadata, NotificationValues } from '@jetlinks-web-core/components/NotificationConfig/types'
import type { ChannelMode, ChannelSettings, ChannelStatus, LoginPolicy, Provider, Purpose } from '../../../api/system/identity'

export interface ChannelDraft {
  provider: Provider
  mode: ChannelMode
  channelProvider: string
  customText: boolean
  configuration: NotificationValues
  template: Record<string, string>
}

export function channelProviders(provider: Provider, status: ChannelStatus) {
  return status.providerMetadata ?? legacyNotificationProviders(provider === 'mobile' ? 'sms' : 'email', status.channelProviders)
}

// 每次切换重新创建两个输入对象，避免同名字段或凭据带到其他服务商。
export function selectProvider(draft: ChannelDraft, id: string) {
  draft.channelProvider = id
  draft.configuration = draft.provider === 'email' ? { port: 465 } : {}
  draft.template = {}
  draft.customText = false
}

export function validEmailText(text: string, token: string) {
  return !!token && text.length <= 1000 && text.includes(token) && !/[{}]/.test(text.split(token).join(''))
}

// 策略接口全量替换。只补用户实际编辑过的渠道，保留未改的 inherit 和未装配的缺省项。
export function changePurpose(policy: LoginPolicy, provider: Provider, purpose: Purpose, enabled: boolean) {
  const channels = policy.channels
  channels[provider] = {
    codeLogin: 'disabled', passwordAlias: 'disabled', bind: 'disabled', verify: 'disabled',
    ...channels[provider],
    [purpose]: enabled ? 'enabled' : 'disabled',
  }
}

// 按本次接口返回的两个字段集独立取值，模式和服务商切换后不提交旧凭据。
export function channelPayload(draft: ChannelDraft, version: number, metadata?: NotificationProviderMetadata): ChannelSettings {
  const { provider, mode, channelProvider } = draft
  if (mode !== 'custom') return { version, mode }
  if (!metadata || metadata.id !== channelProvider) throw new Error('Missing notification provider')
  const configuration: NotificationValues = {}
  const template: Record<string, string> = {}
  for (const { id } of metadata.configuration) configuration[id] = draft.configuration[id]
  for (const { id } of metadata.template) template[id] = draft.template[id]
  if (provider === 'email') {
    configuration.ssl = true
    if (draft.customText) template.text = draft.template.text
  }
  return { version, mode, channelProvider, configuration, template }
}
