import { request } from '@jetlinks-web/core'

export interface WorkbenchSettingRecord {
  name?: string
  content?: string
}

/** 读取当前账号的工作台自定义视图与偏好配置。 */
export const getWorkbenchSettings_api = (key: string): Promise<{ result?: WorkbenchSettingRecord }> => (
  request.get(
    `/user/settings/workbench/${encodeURIComponent(key)}`,
    undefined,
    { hiddenError: true },
  )
)

/** 保存当前账号的工作台自定义视图与偏好配置。 */
export const saveWorkbenchSettings_api = (key: string, content: string) => (
  request.patch(
    `/user/settings/workbench/${encodeURIComponent(key)}`,
    { name: key, content },
    { hiddenError: true },
  )
)
