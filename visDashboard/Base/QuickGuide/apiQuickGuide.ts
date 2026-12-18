import { request } from '@jetlinks-web/core'
import { countOf, recordOf, rowsOf, textOf } from '../shared/apiResult'
import type { HomeRow, HomeTarget } from '../shared/types'
import { resourceRowAvailable } from '../shared/resources'
import { HOME_TARGETS } from '../shared/navigation'
import { getSaasGrantedMenus, hasSaasTarget } from '../Saas/services/access'

const collectSpaceIds = (rows: Record<string, unknown>[]): string[] => rows.flatMap(row => [
  textOf(row.id),
  ...collectSpaceIds(Array.isArray(row.children) ? row.children.map(recordOf) : []),
]).filter(Boolean)

/** 空间步骤需要已有空间且至少一条设备绑定；默认空空间树不算完成。 */
async function loadSpaceBindings(): Promise<number> {
  const tree = rowsOf(await request.post('/space/_query/tree', { paging: false }, { hiddenError: true }))
  const spaceIds = [...new Set(collectSpaceIds(tree))]
  if (!spaceIds.length) return 0
  return countOf(await request.post('/space/data-bind/_count', {
    terms: [{ column: 'spaceId', termType: 'in', value: spaceIds }],
  }, { hiddenError: true }))
}

/** 告警配置按已授权来源（物联告警配置 / 视觉触发任务）取并集，与项目工作台保持一致。 */
async function loadAlarmConfigurationCount(hasDeviceAlarm: boolean, hasVisionAlarm: boolean): Promise<number> {
  const tasks: Promise<number>[] = []
  if (hasDeviceAlarm) {
    tasks.push(request.post('/alarm/config/_count', { terms: [] }, { hiddenError: true }).then(countOf))
  }
  if (hasVisionAlarm) {
    tasks.push(request.post('/ai/trigger/tasks/_query', {
      paging: true, pageIndex: 0, pageSize: 1,
      terms: [{ column: 'type', termType: 'eq', value: 'visualAlarm' }],
    }, { hiddenError: true }).then(countOf))
  }
  const results = await Promise.allSettled(tasks)
  let total = 0
  let hasRejected = false
  for (const result of results) {
    if (result.status === 'fulfilled') {
      total += result.value
      if (result.value > 0) return total
    } else {
      hasRejected = true
    }
  }
  if (hasRejected) throw new Error('Alarm configuration unavailable')
  return total
}

/** 单项失败只影响对应步骤，不能清空另一项已查到的配置状态。 */
export async function loadQuickGuideRows(): Promise<HomeRow[]> {
  const menus = getSaasGrantedMenus()
  const hasDeviceAlarm = hasSaasTarget(menus, HOME_TARGETS.deviceAlarm)
  const hasVisionAlarm = resourceRowAvailable({ id: 'alarm' }) && hasSaasTarget(menus, HOME_TARGETS.visionAlarm)
  const loaders: Array<{ id: string; enabled: boolean; target?: HomeTarget; load: () => Promise<number> }> = [
    { id: 'space', enabled: resourceRowAvailable({ id: 'space' }) && hasSaasTarget(menus, HOME_TARGETS.space), load: loadSpaceBindings },
    { id: 'alarm', enabled: hasDeviceAlarm || hasVisionAlarm, load: () => loadAlarmConfigurationCount(hasDeviceAlarm, hasVisionAlarm) },
  ]
  return Promise.all(loaders.filter(item => item.enabled).map(async ({ id, load }) => {
    try { return { id, value: await load() } } catch { return { id, failed: true } }
  }))
}
