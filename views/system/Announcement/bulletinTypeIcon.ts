import { h, type Component, type VNode } from 'vue'
import { theme } from 'ant-design-vue'
import {
  FileTextOutlined,
  NotificationOutlined,
  RocketOutlined,
  SafetyCertificateOutlined,
  ToolOutlined,
  WarningOutlined,
} from '@ant-design/icons-vue'

export const BULLETIN_TYPE_VALUES = ['maintenance', 'release', 'campaign', 'policy', 'emergency'] as const

/** 平台内置公告类型与统一图标语义；类型只表达内容主题，不承担紧急程度或颜色等级。 */
export const BULLETIN_TYPE_ICONS: Record<string, string> = {
  default: 'NotificationOutlined',
  maintenance: 'ToolOutlined',
  incident: 'WarningOutlined',
  release: 'RocketOutlined',
  campaign: 'NotificationOutlined',
  security: 'SafetyCertificateOutlined',
  policy: 'FileTextOutlined',
  emergency: 'WarningOutlined',
}

export const DEFAULT_BULLETIN_TYPE_ICON = 'NotificationOutlined'

const BULLETIN_TYPE_ICON_COMPONENTS: Record<string, Component> = {
  NotificationOutlined,
  ToolOutlined,
  WarningOutlined,
  RocketOutlined,
  SafetyCertificateOutlined,
  FileTextOutlined,
}

export const BULLETIN_TYPE_COLORS: Record<string, string> = {
  default: 'var(--primary-color)',
  maintenance: 'var(--warning)',
  incident: 'var(--danger)',
  release: theme.defaultSeed.colorInfo,
  campaign: 'var(--primary-color)',
  security: 'var(--primary-color)',
  policy: 'var(--success)',
  emergency: 'var(--danger)',
}

export const resolveBulletinTypeColor = (type?: unknown): string => {
  const value = type && typeof type === 'object'
    ? (type as { value?: unknown }).value
    : type
  return BULLETIN_TYPE_COLORS[String(value ?? '').trim()] || BULLETIN_TYPE_COLORS.default
}

/** 兼容枚举对象、字符串与历史异常值，未知类型统一回退默认公告图标。 */
export const resolveBulletinTypeIcon = (type?: unknown): string => {
  const value = type && typeof type === 'object'
    ? (type as { value?: unknown }).value
    : type
  return BULLETIN_TYPE_ICONS[String(value ?? '').trim()] || DEFAULT_BULLETIN_TYPE_ICON
}

/** 程序式通知无法使用模板中的全局 AIcon，统一创建与公告类型一致的图标节点。 */
export const createBulletinTypeIconNode = (type?: unknown): VNode => h(
  BULLETIN_TYPE_ICON_COMPONENTS[resolveBulletinTypeIcon(type)] || NotificationOutlined, {
  style: { color: resolveBulletinTypeColor(type) },
})
