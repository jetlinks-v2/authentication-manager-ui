import { computed, ref, type Ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useMenuStore } from '@jetlinks-web-core/store/menu'
import { usePrivateQuery } from '../../../visDashboard/Base/Private/usePrivateQuery'
import { loadMessageTrend } from '../../../visDashboard/ResourceCenter/services/trends'
import type { TimeRange } from '../../../visDashboard/ResourceCenter/shared'
import { HOME_TARGETS } from '../../../visDashboard/Base/shared/navigation'
import { useResourceChartTheme } from './useResourceChartTheme'

/** 消息图表沿用已有聚合服务；时间筛选、项目切换和离页均受查询生命周期保护。 */
export function useResourceMessage(scope: Ref<string>, initialRange: TimeRange = 'today') {
  const { t } = useI18n()
  const chartTheme = useResourceChartTheme()
  const menu = useMenuStore()
  const range = ref<TimeRange>(initialRange)
  const query = usePrivateQuery(signal => loadMessageTrend(range.value, undefined, signal), computed(() => JSON.stringify([scope.value, range.value])), ref(true))
  const ranges = computed(() => ['today', 'yesterday', '3d', '7d', '30d'].map(value => ({ value, label: t(`resourceDashboard.range.${value}`) })))
  const total = computed(() => query.data?.reduce((sum, point) => sum + point.value, 0).toLocaleString() ?? '—')
  const hourly = computed(() => ['today', 'yesterday', '3d'].includes(range.value))
  const target = computed(() => HOME_TARGETS.devices.menus.find(code => menu.getMenu(code)))
  const option = computed(() => {
    const theme = chartTheme.value
    return {
      animationDuration: 250,
      textStyle: theme.textStyle,
      tooltip: {
        trigger: 'axis',
        axisPointer: theme.axisPointer,
        renderMode: 'html',
        appendTo: 'body',
        ...theme.tooltip,
        valueFormatter: (value: number) => `${value.toLocaleString()} ${t('resourcePage.messagesUnit')}`,
      },
      grid: { top: 18, right: 10, bottom: 8, left: 4, containLabel: true },
      xAxis: {
        type: 'category',
        data: (query.data ?? []).map(item => item.time),
        axisTick: { show: false },
        axisLine: { lineStyle: { color: theme.axisLineColor } },
        axisLabel: {
          ...theme.textStyle,
          hideOverlap: true,
          margin: 10,
          formatter: (value: string) => hourly.value ? (range.value === '3d' && value.slice(11, 16) === '00:00' ? value.slice(5, 10) : value.slice(11, 16)) : value.slice(5, 10),
        },
      },
      yAxis: {
        type: 'value',
        min: 0,
        minInterval: 1,
        splitNumber: 4,
        axisLabel: { ...theme.textStyle, margin: 10 },
        splitLine: theme.splitLine,
      },
      series: [{
        name: t('resourceDashboard.messages'),
        type: 'bar',
        z: 2,
        barMaxWidth: 16,
        barCategoryGap: '34%',
        itemStyle: { color: theme.colors.bar, borderRadius: [4, 4, 0, 0] },
        data: (query.data ?? []).map(point => point.value),
      }],
    }
  })
  function openDevices() {
    if (target.value) menu.jumpPage(target.value)
  }
  return { query, range, ranges, total, hourly, option, target, openDevices }
}
