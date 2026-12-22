import { createCurrentRuntimeHref } from '@jetlinks-web-core/utils/project-runtime'

export function createAuthorizationUrl(id: string): string {
  const href = createCurrentRuntimeHref(`/sso/authorize/${encodeURIComponent(id)}`)
  return new URL(href, window.location.origin).href
}
