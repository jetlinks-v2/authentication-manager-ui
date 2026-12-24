import type { ChannelMode, ChannelSettings, ChannelStatus, LoginPolicy, Provider, Purpose } from '../../../api/system/identity'

export const channelFields = {
  mobile: ['regionId', 'accessKeyId', 'secret', 'signName', 'code'],
  email: ['host', 'port', 'username', 'password', 'sender', 'subject'],
} as const

export interface ChannelDraft {
  provider: Provider
  mode: ChannelMode
  channelProvider: string
  customText: boolean
  port: number
  fields: Record<string, string>
}

// 旧版本只支持阿里云短信，不返回服务商列表。空列表表示当前没有可用服务商。
export function smsProviders(status: ChannelStatus) {
  return status.channelProviders ?? ['aliyunSms']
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

// 密钥不回显。按模式白名单构造请求，停用或切换托管时不携带上次输入的凭据。
export function channelPayload({ provider, mode, fields, port, channelProvider, customText }: ChannelDraft, version: number): ChannelSettings {
  if (mode !== 'custom') return { version, mode }
  if (provider === 'mobile') {
    const { regionId, accessKeyId, secret, signName, code } = fields
    return { version, mode, channelProvider, configuration: { regionId, accessKeyId, secret }, template: { signName, code } }
  }
  const { host, username, password, sender, subject, text } = fields
  return { version, mode, channelProvider: 'embedded', configuration: { host, port, ssl: true, username, password, sender },
    template: customText ? { subject, text } : { subject } }
}
