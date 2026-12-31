import { ref, shallowRef, watch } from 'vue'
import { thirdPartyPointId, type ThirdPartyPoint } from '@jetlinks-web-core/utils/thirdPartyLinkPoints'
import {
  getThirdPartyLinkApplications,
  type ApiApplication,
  type ThirdPartyLink,
} from '@authentication-manager-ui/api/application-center/apiApplication'

export function validLink(url: string) {
  if (!/^https?:\/\/[^/\\\s]/i.test(url) || /[\s\\]/.test(url)) return false
  try {
    const target = new URL(url)
    return !target.username && !target.password
  } catch {
    return false
  }
}

export function linksOf(application: ApiApplication): ThirdPartyLink[] {
  const links = application.configurations?.thirdPartyLinks
  return Array.isArray(links) ? links : []
}

// 只替换本次编辑的点位。清空 URL 表示解绑，保留其他点位及用户授权等配置。
export function mergeLinks(application: ApiApplication, changes: ThirdPartyLink[]) {
  const changed = new Set(changes.map(thirdPartyPointId))
  const retained = linksOf(application).filter(link => !link || !changed.has(thirdPartyPointId(link)))
  return {
    ...application.configurations,
    thirdPartyLinks: [...retained, ...changes.filter(link => link.url)],
  }
}

export function useThirdPartyLinkTargets(point: () => ThirdPartyPoint) {
  const targets = shallowRef<Array<{ id: string; name: string; url: string }>>([])
  const failed = ref(false)
  const revision = ref(0)

  watch([() => point().code, () => point().key, revision], async ([code, key], _, onCleanup) => {
    let active = true
    onCleanup(() => { active = false })
    targets.value = []
    failed.value = false
    try {
      const response = await getThirdPartyLinkApplications({ code, key })
      if (!active) return
      if (!response || response.success === false || !Array.isArray(response.result)) {
        throw new Error('ThirdPartyApplication.requestError')
      }
      // 接口已按点位投影，每个应用只有当前入口的一个地址。
      targets.value = response.result.flatMap(({ id, name, configurations }) => {
        const [link] = Array.isArray(configurations?.thirdPartyLinks) ? configurations.thirdPartyLinks : []
        return link && validLink(link.url) ? [{ id, name, url: link.url }] : []
      })
    } catch {
      if (active) failed.value = true
    }
  }, { immediate: true })

  return { targets, failed, retry: () => { revision.value++ } }
}
