import { request } from '@jetlinks-web/core'
import type { AxiosResponseRewrite } from '@jetlinks-web/types'
import notifyConfigApi from '../notice/config'
import notifyTemplateApi from '../notice/template'
import type { EnumValue, PagerResult } from './thirdPartyLogin'

export type TenantLoginChannel = 'wechat' | 'sms' | 'email'

export interface TenantLoginPolicy {
  channel: TenantLoginChannel
  enabled: boolean
  applicationId?: string
  notifierId?: string
  templateId?: string
  rateLimit?: number
  rateWindowSeconds?: number
  dailyLimit?: number
}

export interface TenantLoginSetting extends TenantLoginPolicy {
  used?: number
  resetAt?: number
  lastRejection?: string
}

export interface LoginNotifyConfig {
  id: string
  name: string
  type: string | EnumValue
  provider: string | EnumValue
}

export interface LoginNotifyTemplate extends LoginNotifyConfig {
  configId?: string
}

type NotifyQueryResult<T> = Promise<AxiosResponseRewrite<PagerResult<T> | T[]>>

const settingsTarget = (projectId?: string) => projectId
  ? {
      path: `/saas/project/${encodeURIComponent(projectId)}/login-settings`,
      options: { hiddenError: true, projectContext: false, applicationScope: false, tenantDomain: false },
    }
  : { path: '/tenant/login/settings', options: { hiddenError: true } }

export const getTenantLoginSettings = (projectId?: string, signal?: AbortSignal): Promise<AxiosResponseRewrite<TenantLoginSetting[]>> => {
  const { path, options } = settingsTarget(projectId)
  return request.get(path, undefined, { ...options, signal })
}

export const updateTenantLoginSetting = (policy: TenantLoginPolicy, projectId?: string): Promise<AxiosResponseRewrite<TenantLoginSetting>> => {
  const { path, options } = settingsTarget(projectId)
  return request.put(`${path}/${policy.channel}`, policy, options)
}

export const getLoginNotifyConfigs = (type: 'sms' | 'email'): NotifyQueryResult<LoginNotifyConfig> =>
  notifyConfigApi.list({
    paging: false,
    includes: ['id', 'name', 'type', 'provider'],
    terms: [{ column: 'type', termType: 'eq', value: type }],
  })

export const getLoginNotifyTemplates = (type: 'sms' | 'email'): NotifyQueryResult<LoginNotifyTemplate> =>
  notifyTemplateApi.list({
    paging: false,
    includes: ['id', 'name', 'type', 'provider', 'configId'],
    terms: [{ column: 'type', termType: 'eq', value: type }],
  })
