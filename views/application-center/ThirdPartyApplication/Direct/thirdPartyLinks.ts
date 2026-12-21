import type { ApiApplication } from '@authentication-manager-ui/api/application-center/apiApplication'
import { apiState } from '../applicationUtils'

export interface ThirdPartyPoint {
  code: string
  key: string
}

export interface ThirdPartyLink extends ThirdPartyPoint {
  url: string
}

// 详情入口和地址编辑使用同一声明，显示文案变化不影响已有绑定。
export const applicationDetailPoint: ThirdPartyPoint = {
  code: 'application-center/ThirdPartyApplication',
  key: 'home',
}

const matches = (link: ThirdPartyPoint, point: ThirdPartyPoint) =>
  link.code === point.code && link.key === point.key

export function validLink(url: string) {
  if (!/^https?:\/\/[^/\\\s]/i.test(url) || /[\s\\]/.test(url)) return false
  try {
    const target = new URL(url)
    return !target.username && !target.password
  } catch {
    return false
  }
}

function linksOf(application: ApiApplication): ThirdPartyLink[] {
  const links = application.configurations?.thirdPartyLinks
  return Array.isArray(links) ? links : []
}

export function linkAt(application: ApiApplication, point: ThirdPartyPoint) {
  const url = linksOf(application).find(link => link && matches(link, point))?.url
  return typeof url === 'string' ? url : ''
}

// 只替换本次编辑的点位。清空 URL 表示解绑，保留其他点位及用户授权等配置。
export function mergeLinks(application: ApiApplication, changes: ThirdPartyLink[]) {
  const retained = linksOf(application).filter(link => !link || !changes.some(point => matches(link, point)))
  return {
    ...application.configurations,
    thirdPartyLinks: [...retained, ...changes.filter(link => link.url)],
  }
}

export function targetsFor(applications: ApiApplication[], point: ThirdPartyPoint) {
  return applications.flatMap(application => {
    if (application.provider !== 'api-application' || apiState(application) !== 'enabled') return []
    const url = linkAt(application, point)
    return validLink(url) ? [{ id: application.id, name: application.name, url }] : []
  })
}
