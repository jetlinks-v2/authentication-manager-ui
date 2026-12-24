import type {
  WorkbenchHideableBlockDefinition,
  WorkbenchHideableBlockKey,
  WorkbenchMenuTarget,
  WorkbenchQuickLinkDefinition,
  WorkbenchSetupStepDefinition,
  WorkbenchTemplateExtraLink,
} from './types'

const addPermission = (menu: string) => [`${menu}:add`]
const spaceMenus = ['space/Situation', 'space/AreaManagement', 'project/space/Situation', 'project/space/AreaManagement']
const spacePermissions = () => spaceMenus.flatMap(code => [`${code}:add`, `${code}:update`])

export const WORKBENCH_TARGETS = {
  deviceAlarm: {
    menus: ['iot-user/device/alarm'],
  },
  visualAlarm: {
    menus: ['machine-vision/VisualAlarm'],
  },
  alarmList: {
    menus: ['iot-user/device/alarm', 'machine-vision/VisualAlarm'],
  },
  alarmConfig: {
    menus: ['iot-user/device/alarm', 'rule-engine/Scene', 'machine-vision/VisualAlarm'],
    permissions: (code: string) => code === 'machine-vision/VisualAlarm' ? [`${code}:add-alarm`] : addPermission(code),
  },
  space: {
    menus: spaceMenus,
    query: { view: 'management' },
  },
  createSpace: {
    menus: spaceMenus,
    permissions: () => spaceMenus.map(code => `${code}:add`),
    query: { view: 'management', action: 'create' },
  },
  spaceSituation: {
    menus: ['space/Situation', 'project/space/Situation'],
  },
  spaceManagement: {
    menus: ['space/AreaManagement', 'project/space/AreaManagement'],
  },
  devices: {
    menus: ['iot-user-device-list', 'iot-user/device/list'],
  },
  addDevice: {
    menus: ['iot-user-device-list', 'iot-user/device/list'],
    permissions: () => ['iot-user-device-list:add', 'iot-user/device/list:add', 'device/Instance:add'],
    query: { type: 'device', action: 'create' },
  },
  devicesOnline: {
    menus: ['iot-user-device-list', 'iot-user/device/list'],
    query: { status: 'online' },
  },
  devicesOffline: {
    menus: ['iot-user-device-list', 'iot-user/device/list'],
    query: { status: 'offline' },
  },
  devicesNotActive: {
    menus: ['iot-user-device-list', 'iot-user/device/list'],
    query: { status: 'disabled' },
  },
  products: {
    menus: ['device/Product'],
  },
  video: {
    menus: ['video/resources', 'media/Device', 'media/SplitScreen', 'video/live'],
  },
  addVideoSaas: {
    menus: ['video/resources'],
    permissions: () => ['video/resources:access-video'],
    query: { perspective: 'edge-node', action: 'access' },
  },
  addVideoPrivate: {
    menus: ['iot-user-device-list', 'iot-user/device/list'],
    permissions: () => ['video/resources:add'],
    query: { type: 'video', action: 'create' },
  },
  visualScene: {
    menus: ['machine-vision/VisualScene'],
  },
  addVisualScene: {
    menus: ['machine-vision/VisualScene'],
    permissions: () => ['machine-vision/VisualScene:add-scene'],
  },
  visualizationTemplate: {
    menus: ['visualization/resource/template', 'visualization/resource'],
  },
  ruleInstance: {
    menus: ['rule-engine/Instance'],
  },
  alarmRule: {
    menus: ['iot-user/device/alarm', 'rule-engine/Scene'],
  },
  algorithmCenter: {
    menus: ['algorithm-center'],
  },
  applications: {
    menus: ['application-center/ProjectApplication'],
  },
  createApplication: {
    menus: ['application-center/ProjectApplication'],
    permissions: addPermission,
    query: { action: 'create' },
  },
  users: {
    menus: ['system/User'],
  },
  departments: {
    menus: ['system/Department'],
  },
  roles: {
    menus: ['system/Role'],
  },
  notifyChannels: {
    menus: ['system/MessageNotification/Channels', 'system/MessageNotification'],
  },
  overview: {
    menus: ['project/Overview', 'resources/Dashboard'],
  },
  usage: {
    menus: ['system/ProjectUsage', 'system/Operations/Quota'],
  },
  messageCenter: {
    menus: ['account/center'],
    params: { tabKey: 'StationMessage' },
    fallbackPath: '/account/center',
    allowCoreRoute: true,
  },
  accountCenter: {
    menus: ['account/center'],
    fallbackPath: '/account/center',
    allowCoreRoute: true,
  },
  scene: {
    menus: ['iot-user/scene-linkage', 'rule-engine/Scene', 'rule-engine/scene'],
  },
  inspectionPlan: {
    menus: ['inspection-patrol-app-config', 'inspection-patrol-app'],
  },
  inspectionTask: {
    menus: ['inspection-patrol-app-records', 'inspection-patrol-app'],
  },
} satisfies Record<string, WorkbenchMenuTarget>

export const WORKBENCH_DEFAULT_HIDDEN_BLOCKS: Readonly<Partial<Record<WorkbenchHideableBlockKey, boolean>>> = {
  act: true,
}

export const WORKBENCH_HIDEABLE_BLOCKS: readonly WorkbenchHideableBlockDefinition[] = [
  { key: 'templateStart', labelKey: 'projectWorkbench.blocks.templateStart' },
  { key: 'space', labelKey: 'projectWorkbench.blocks.space' },
  { key: 'act', labelKey: 'projectWorkbench.blocks.activity' },
  { key: 'setup', labelKey: 'projectWorkbench.blocks.setup' },
  { key: 'quick', labelKey: 'projectWorkbench.blocks.quickLinks' },
]

export const WORKBENCH_SETUP_STEPS: readonly WorkbenchSetupStepDefinition[] = [
  {
    key: 'space',
    titleKey: 'projectWorkbench.setup.steps.space.title',
    descKey: 'projectWorkbench.setup.steps.space.desc',
    icon: 'EnvironmentOutlined',
    showSpaceTree: true,
    actions: [
      {
        labelKey: 'projectWorkbench.setup.steps.space.actionPrimary',
        target: { ...WORKBENCH_TARGETS.space, permissions: spacePermissions },
      },
    ],
  },
  {
    key: 'device',
    titleKey: 'projectWorkbench.setup.steps.device.title',
    descKey: 'projectWorkbench.setup.steps.device.desc',
    icon: 'HddOutlined',
    actions: [
      {
        labelKey: 'projectWorkbench.setup.steps.device.actionDevice',
        target: WORKBENCH_TARGETS.addDevice,
      },
      {
        labelKey: 'projectWorkbench.setup.steps.device.actionVideo',
        target: WORKBENCH_TARGETS.addVideoSaas,
      },
      {
        labelKey: 'projectWorkbench.setup.steps.device.actionProduct',
        target: { ...WORKBENCH_TARGETS.products, permissions: addPermission },
      },
    ],
  },
  {
    key: 'alarm',
    titleKey: 'projectWorkbench.setup.steps.alarm.title',
    descKey: 'projectWorkbench.setup.steps.alarm.desc',
    icon: 'AlertOutlined',
    actions: [
      {
        labelKey: 'projectWorkbench.setup.steps.alarm.actionConfig',
        target: WORKBENCH_TARGETS.alarmConfig,
      },
      {
        labelKey: 'projectWorkbench.setup.steps.alarm.actionChannel',
        target: WORKBENCH_TARGETS.notifyChannels,
      },
    ],
  },
  {
    key: 'people',
    titleKey: 'projectWorkbench.setup.steps.people.title',
    descKey: 'projectWorkbench.setup.steps.people.desc',
    icon: 'TeamOutlined',
    actions: [
      {
        labelKey: 'projectWorkbench.setup.steps.people.actionUsers',
        target: { ...WORKBENCH_TARGETS.users, permissions: addPermission },
      },
      {
        labelKey: 'projectWorkbench.setup.steps.people.actionRoles',
        target: { ...WORKBENCH_TARGETS.roles, permissions: code => [`${code}:add`, `${code}:update`] },
      },
    ],
  },
  {
    key: 'application',
    titleKey: 'projectWorkbench.setup.steps.application.title',
    descKey: 'projectWorkbench.setup.steps.application.desc',
    icon: 'AppstoreAddOutlined',
    actions: [
      {
        labelKey: 'projectWorkbench.setup.steps.application.actionCreate',
        target: WORKBENCH_TARGETS.createApplication,
      },
      {
        labelKey: 'projectWorkbench.setup.steps.application.actionManage',
        target: { ...WORKBENCH_TARGETS.applications, permissions: code => [`${code}:update`, `${code}:bind-device`] },
      },
    ],
  },
]

export const WORKBENCH_QUICK_LINKS: readonly WorkbenchQuickLinkDefinition[] = [
  {
    id: 'space',
    labelKey: 'projectWorkbench.quickLinks.items.space',
    icon: 'EnvironmentOutlined',
    target: WORKBENCH_TARGETS.space,
    isDefault: true,
    isAdminDefault: true,
  },
  {
    id: 'devices',
    labelKey: 'projectWorkbench.quickLinks.items.devices',
    icon: 'HddOutlined',
    target: WORKBENCH_TARGETS.devices,
    isDefault: true,
    isAdminDefault: true,
  },
  {
    id: 'alarmConfig',
    labelKey: 'projectWorkbench.quickLinks.items.alarmConfig',
    icon: 'AlertOutlined',
    target: WORKBENCH_TARGETS.alarmConfig,
    isAdminDefault: true,
  },
  {
    id: 'applications',
    labelKey: 'projectWorkbench.quickLinks.items.applications',
    icon: 'AppstoreAddOutlined',
    target: WORKBENCH_TARGETS.applications,
    isAdminDefault: true,
  },
  {
    id: 'users',
    labelKey: 'projectWorkbench.quickLinks.items.users',
    icon: 'TeamOutlined',
    target: WORKBENCH_TARGETS.users,
    isAdminDefault: true,
  },
  {
    id: 'notify',
    labelKey: 'projectWorkbench.quickLinks.items.notify',
    icon: 'NotificationOutlined',
    target: WORKBENCH_TARGETS.notifyChannels,
    isAdminDefault: true,
  },
  {
    id: 'alarmList',
    labelKey: 'projectWorkbench.quickLinks.items.alarmList',
    icon: 'BellOutlined',
    target: WORKBENCH_TARGETS.alarmList,
    isDefault: true,
  },
  {
    id: 'overview',
    labelKey: 'projectWorkbench.quickLinks.items.overview',
    icon: 'DashboardOutlined',
    target: WORKBENCH_TARGETS.overview,
    isDefault: true,
  },
  {
    id: 'messages',
    labelKey: 'projectWorkbench.quickLinks.items.messages',
    icon: 'MailOutlined',
    target: WORKBENCH_TARGETS.messageCenter,
    isDefault: true,
  },
  {
    id: 'products',
    labelKey: 'projectWorkbench.quickLinks.items.products',
    icon: 'AppstoreOutlined',
    target: WORKBENCH_TARGETS.products,
  },
  {
    id: 'video',
    labelKey: 'projectWorkbench.quickLinks.items.video',
    icon: 'VideoCameraOutlined',
    target: WORKBENCH_TARGETS.video,
  },
  {
    id: 'visualScene',
    labelKey: 'projectWorkbench.quickLinks.items.visualScene',
    icon: 'ScanOutlined',
    target: WORKBENCH_TARGETS.visualScene,
  },
  {
    id: 'scene',
    labelKey: 'projectWorkbench.quickLinks.items.scene',
    icon: 'BranchesOutlined',
    target: WORKBENCH_TARGETS.scene,
  },
  {
    id: 'roles',
    labelKey: 'projectWorkbench.quickLinks.items.roles',
    icon: 'SafetyCertificateOutlined',
    target: WORKBENCH_TARGETS.roles,
  },
  {
    id: 'inspection',
    labelKey: 'projectWorkbench.quickLinks.items.inspection',
    icon: 'ScheduleOutlined',
    target: WORKBENCH_TARGETS.inspectionPlan,
  },
  {
    id: 'account',
    labelKey: 'projectWorkbench.quickLinks.items.account',
    icon: 'UserOutlined',
    target: WORKBENCH_TARGETS.accountCenter,
  },
]

export const DEFAULT_QUICK_LINK_IDS: readonly string[] = WORKBENCH_QUICK_LINKS
  .filter(item => item.isDefault)
  .map(item => item.id)

export const DEFAULT_ADMIN_QUICK_LINK_IDS: readonly string[] = WORKBENCH_QUICK_LINKS
  .filter(item => item.isAdminDefault)
  .map(item => item.id)

export const WORKBENCH_TEMPLATE_EXTRA_LINKS: readonly WorkbenchTemplateExtraLink[] = [
  {
    key: 'visualization',
    labelKey: 'projectWorkbench.templateStart.more.visualization',
    target: WORKBENCH_TARGETS.visualizationTemplate,
  },
  {
    key: 'ruleInstance',
    labelKey: 'projectWorkbench.templateStart.more.ruleInstance',
    target: WORKBENCH_TARGETS.ruleInstance,
  },
  {
    key: 'alarmRule',
    labelKey: 'projectWorkbench.templateStart.more.alarmRule',
    target: WORKBENCH_TARGETS.alarmRule,
  },
  {
    key: 'algorithmCenter',
    labelKey: 'projectWorkbench.templateStart.more.algorithmCenter',
    target: WORKBENCH_TARGETS.algorithmCenter,
  },
  {
    key: 'application',
    labelKey: 'projectWorkbench.templateStart.more.application',
    target: WORKBENCH_TARGETS.createApplication,
  },
]

export const MARKETPLACE_SERVICE_ID = 'marketplaceService'
