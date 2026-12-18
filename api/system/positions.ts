import { request } from '@jetlinks-web/core'

export interface PositionRecord {
  id: string
  orgId: string
  name: string
  description?: string
  code?: string
  parentId?: string
  sortIndex?: number
  roles?: { id: string; name: string; applicationId?: string; groupId?: string }[]
}

export const save = (orgId: string, data: any) =>  request.post(`/position/${orgId}/_create`, data)

export const update = (id: string, data: any) => request.patch(`/position/${id}/_save`, data)

export function updatePosition(source: string, data: Omit<PositionRecord, 'roles'> & { roles: { id: string }[] }) {
  return source === data.orgId
    ? update(source, [data])
    : request.patch(`/position/${encodeURIComponent(source)}/_move`, data)
}

export const detail = (id: string): Promise<{ success: boolean; result: PositionRecord[] }> => request.post('/position/_query/detail/no-paging', { terms: [{
    "column":"id",
    "termType":"eq",
    "value": id
  }]})
// 职位绑定用户
export const bindUser = (orgId: string, id: string, userIdList: Array<string>) => request.post(`/organization/${orgId}/position/${id}/users/_bind`, userIdList)
// 职位解绑用户
export const unbindUser = (orgId: string, id: string, userIdList: Array<string>) => request.post(`/organization/${orgId}/position/${id}/users/_unbind`, userIdList)

export const del = (id: string, options?: { hiddenError?: boolean }) =>
  request.remove(`/position/${id}`, undefined, options)

export const getUser = (data: any) => request.post(`/user/detail/_query`, data)

export const queryPage = (data: any, options?: { hiddenError?: boolean; signal?: AbortSignal }) =>
  request.post('/position/_query/detail', data, options)

export const queryPageNoPage = (data?: any) => request.post('/position/_query/no-paging', data)

export const queryPositionDetailNoPage = (data?: any) => request.post('/position/_query/detail/no-paging', data)
