import { getRequestTenantDomain } from '@jetlinks-web-core/utils/comm'
import { isPrivateDeployment } from '@jetlinks-web-core/utils/deployment'
import { isProjectRuntime } from '@jetlinks-web-core/utils/project-runtime'

// 创建时后端会补上项目编码，查重接口则按传入的完整用户名查询。
export function resolveProjectValidationUsername(
  username: string,
  options?: { privateDeployment?: boolean; projectRuntime?: boolean; tenantDomain?: string },
): string {
  if (options?.privateDeployment ?? isPrivateDeployment()) return username
  if (!username || !(options?.projectRuntime ?? isProjectRuntime())) return username

  const projectCode = (options?.tenantDomain ?? getRequestTenantDomain())?.trim()
  if (!projectCode || username.endsWith(`@${projectCode}`)) return username

  return `${username}@${projectCode}`
}
