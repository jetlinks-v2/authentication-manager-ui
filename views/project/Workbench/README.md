# 项目工作台（`/workbench`）

> 本轮目标是让工作台的可见内容、操作权限和点击结果一致。沿用现有项目工作台、模板中心置顶及五步引导，不增加独立角色页、AI 问询条或后端接口。

### 本地应用服务 Logo

工作台订阅卡和独立应用页头共用模块入口 `getSubscribedAppMeta()` 返回的 `logoUrl`。各模块通过 `?inline` 导入 24×24 SVG，Vite 将图形打包进前端资源，无需单独部署图片。更换图形时修改对应文件并重新构建运行时前端。

| 应用 | appId | 资源路径（相对 `runtime-ui/modules/`） |
| --- | --- | --- |
| 智慧消防 | `fire-control` | `fire-control-saas-ui/runtime/assets/layout/fire-control.svg` |
| 智慧园区 | `smart-park` | `jetlinks-smart-park-ui/assets/smart-park.svg` |
| 智慧养老 | `eldercare` | `jetlinks-eldercare-ui/assets/eldercare.svg` |
| 智慧物业 | `property-base` | `property-management-ui/assets/property-base.svg` |

首次支持本地 Logo 的提交分别为核心布局 `801bc4d9`、消防 `c1ea0dbe`、园区 `80347349`、养老 `976f7dd7` 和物业 `36d58dbc`。

- `composables/useWorkbenchData.ts` 将 Logo 传给 `components/WorkbenchSubscribedAppsCard.vue`。缺少地址或解码失败时，卡片依次使用 `iconSvg`、`icon` 或通用图标。应用可见性和跳转仍由原有授权逻辑决定。
- `jetlinks-web-core/src/layout/shells/ApplicationHostPage.vue` 仅在固定模块应用入口传递 `appLogo`。养老和物业使用 `ApplicationLayoutPage.vue`，园区使用 `SmartParkLayout.vue`，消防使用 `FireLayout.vue` 与值班页头 `DutyHeader.vue`。未提供 Logo 时沿用布局配置。应用不回写系统 Logo，项目端和登录页沿用原配置。
- 生产构建和 82 项定向测试通过。Chromium 离线挂载组件并模拟布局依赖，确认四个构建内嵌图形与源文件一致，覆盖 1 至 4 个应用、卡片回退、各应用页头、配置刷新和语言切换。真实环境仍需登录项目，从工作台依次打开四个应用并返回项目，核对项目和登录页品牌。
- 工作区未提供通用 lint 脚本。定向 `vue-tsc --noEmit` 前后均有 114 条相同诊断，可在 `runtime-ui/` 用 `pnpm exec vue-tsc --noEmit -p jetlinks-web-core/tsconfig.json` 检查宿主。额外运行 `node modules/jetlinks-eldercare-ui/scripts/test-video-menu.mjs` 时，新旧模块入口均有 6 项失败。测试需要归属为 `app` 的视频菜单，当前数据为 `iot`，且工作区缺少 `deploy/park/eldercare-menu-bundle.mjs`。

### 交互优化范围与验证

1. 在 `modules/authentication-manager-ui/views/project/Workbench` 按实际菜单和按钮授权过滤操作，统一告警状态，拆分设备状态的跳转与说明。
2. 从设备库、场景包带入选中模板，由 `device-manager-ui` 和 `jetlinks-ai-ui` 的现有流程承接。只预选，不自动创建或安装，缺失、无权和失效模板不得误选。
3. 模板只有快捷入口时精简显示，工作台自定义入口上移，窄窗口与少权限场景按可用宽度重排。个人标记与项目真实状态分开表述。
4. 验证授权组合、状态降级、模板预选和已有入口，定向检查 SFC、语言资源和不同内容宽度。关注页面缓存、权限切换及模板失效风险。
5. 模板中心的设备库和场景包由 `workbench.less` 按固定宽度区间排布（设备库 `12.25rem ~ 15rem`、场景包 `16.75rem ~ 25rem`，均以 `min(100%, ...)` 兜底），避免宽屏下少数卡片无上限等比拉伸；在区间内自适应填满，不足一行时自然左对齐，容不下时沿用 `components/WorkbenchTemplateRail.vue` 的横向翻页。核对空组、单项、多项和窄屏溢出，不改接口、计数或权限。

## 1. 页面定位与目标

- 所有具备项目运行态访问权限的账号共用工作台。按当前角色获授的菜单、可用路由及按钮显示内容。管理员身份只影响默认快捷链接，前端不扩大服务端授权的数据范围。
- **与 `/overview` 的分工**：项目端侧栏将「工作台」置顶，并保留独立的「概览」入口。数据概览承载资源统计、今日概况、配额、应用、最近访问与公告（`modules/authentication-manager-ui/views/project/Overview/useSaasOverviewDashboard.ts`）；工作台聚焦**继续建设、发现异常、直达具体业务**，不重复铺设独立资产 KPI 条。
- **进入后的第一任务**：
  - 空项目或建设中可从模板中心或「开始使用」继续配置。存在待处理告警时，顶部先显示告警数量和最高级数量，模板中心保持原有位置。
  - 常态运行：快速识别最高级待处理告警与离线设备，直达对应业务页或继续上次配置。
- **成功标准**：
  1. 未授权或隐藏的区块不渲染。查询按可见功能需要触发，例如隐藏空间卡后，仍可为可见的空间引导查询绑定情况。
  2. 告警、设备、空间、通知、用量及跳转筛选口径与目标业务页一致。
  3. 建设引导与数据概览共用同一套四态（`complete` / `incomplete` / `loading` / `unknown`）及完成标准，接口失败或加载中不误判为空项目或未完成。
  4. 清理所有静态占位项（假二维码、空工单 Tab、静态续费/扩容 toast）。

## 2. 入口、路由与布局骨架

- [项目菜单](../../../baseMenu.json) 的 `owner` 为 `iot`，编码为 `project/Workbench`，位于「概览」之前。菜单本身不附带业务权限，卡片根据账号实际授权显示。
- [模块入口](../../../index.ts) 按页面路径自动识别组件，并通过 `getCoreRouteOverrides()` 在项目端注册登录可访问的 `/workbench`。兼容路由隐藏自身的菜单项，已有菜单时侧栏只展示该菜单，未同步时沿用快捷入口。应用端和租户端不注册这条路由。
- 项目有可访问的业务菜单时默认进入工作台。独立构建未安装本模块时默认打开首个可访问页面。无可访问菜单时沿用原有的 403 处理。
- [工作台页面](index.vue) 使用双栏布局。
  - 顶部 `WorkbenchHero` 按告警、设备、引导进度排序。右上角 `WorkbenchCustomizePanel` 控制模板中心、空间、告警趋势、开始使用和快捷链接。AI 对话沿用已有入口。
  - **左主栏（`wb2-col--main`）**：
    1. [模板中心](components/WorkbenchTemplateStartCard.vue) 默认在主栏顶部展开，支持收起和隐藏。按原型将设备库和场景包分成上下两行，分别复用 `WorkbenchTemplateRail`。设备图标与名称横排，场景包保留真实简介、算法明细和使用入口。仅溢出时显示翻页按钮。仅剩授权快捷入口时隐藏折叠按钮和多余标签。单组请求失败支持重试，另一组可继续使用。
    2. `WorkbenchAlarmCard` 与 `WorkbenchSpaceCard` 并排，单卡占满主栏。告警优先显示待处理记录，其次按实际配置区分「未配置告警」「没有待处理的告警」，查询失败可重试。空间层级示例只在引导中展示。
    3. `WorkbenchDeviceCard` 有离线设备时默认选中离线页签，仅展示可操作筛选的「全部 / 在线 / 离线 / 未启用」，不再展示不可下钻的「观察 / 无数据」角标与额外 `_summary` 请求。设备卡内容宽度不超过 575px 时改为分行展示。
    4. [告警趋势](components/WorkbenchActivityCard.vue) 默认隐藏，可通过自定义面板开启。用同一份近 30 天的逐日数据展示累计、今日新增和单日峰值。宽屏摘要与柱图并排，窄栏上下排列。悬停时日期高亮带绘制在柱体下方，检查高柱、低柱和零值日的提示及柱体可见性。
  - **右侧栏（`wb2-col--side`）**：
    1. **`WorkbenchSubscribedAppsCard`**：置顶挂件，仅在项目运行态且当前账号至少具备 1 条已授权行业模块（`owner = 'app'` 且携带固定 `appId`）叶子菜单时渲染，0 个可用模块时不渲染；使用原生 `<a target="_blank" rel="noopener noreferrer">` 新开独立标签页（`/app/{projectCode}/{appId}/#/`，私有化 `${basePath}app/{projectCode|default}/{appId}/#/`）；右上角「角色管理 ›」严格按 `system/Role` 菜单权限门控；支持自定义隐藏/恢复、Loading 骨架与 Error 重试。
    2. **`WorkbenchSetupCard`**：按授权动态呈现（基础 4 步：空间、组织和人员、设备与视频、告警和通知；按模块扩展 3 步：视觉分析、知识库资料、巡检计划），已移除过时的业务应用步骤，全部完成后自动折叠。
    3. **`WorkbenchNoticesCard`**：复用顶栏通知分类、汇总与已读机制；当主栏展示告警卡时，默认优先展示非告警/公告分组（可切告警分组），「全部已读」仅清理当前选中分组。
    4. **`WorkbenchQuickLinksCard`**：严格按授权菜单过滤，支持用户增删，并入「最近访问 / 继续配置」与「组织架构」等候选入口（已移除「应用管理」与模板中心「应用模板」）。
    5. **`WorkbenchUsageCard`**：仅非私有化、项目运行态、非独立应用且具备菜单权限时展示，沿用 `/tenant/me/limits` Top 4，移除静态「续费」与假「扩容」toast，扩容入口跳转资源用量页。
  - 工作台内容宽度不超过 985px 时改为单栏，不超过 648px 时拆开告警和空间卡。主栏无内容时侧栏按可用宽度平铺。

## 3. 建设引导完成标准（基础 4 步 + 扩展 3 步，动态生效）

沿用四态判定（`complete`、`incomplete`、`loading`、`unknown`）。仅显示有可用操作的步骤；未授权或未安装模块不展示、不发起探针。个人「标记完成」写入 `home_{projectCode}`，可撤销，不覆盖加载或失败状态，也不改变顶部及卡片中的告警判断。

| 步骤 | 准入条件 | 完成判定 | 说明 |
| --- | --- | --- | --- |
| 1. 建立空间 | 有空间菜单且可新增或编辑 | 空间树节点数 `spaces.total > 0` | 与设备接入解耦，直接复用空间卡结果（隐藏空间卡时回退轻查空间树） |
| 2. 添加组织和人员 | 可维护组织架构（`system/Department`）或新增用户（`system/User`）或新增/编辑角色（`system/Role`） | 按已授权来源取并集：`POST /organization/_all/tree` 节点数 `> 0`，或 `POST /user/detail/_query`（`pageSize: 10`）存在除当前与内置 `admin` 外且已分配角色的成员 | 入口按权限拆分「组织架构」「添加用户」「设置角色」 |
| 3. 接入设备与视频 | 可接入设备、视频或新增产品 | 按已授权来源取并集：物联设备 `> 0` 或视频设备 `> 0` | 视联使用轻计数 `POST /media/device/_query`（`pageSize: 1`），不分页扫全量通道 |
| 4. 开启视觉分析 | 授权 `machine-vision/VisualScene` 且具备 `add-scene` | `POST /ai/task/_count > 0` | 若当前已确认无视频设备且未完成，副标题提示「未接入摄像头」并提供「接入视频」入口 |
| 5. 设置告警和通知 | 可新增物联告警、视觉告警或规则引擎场景，单独拥有通知权限不计入 | 按已授权来源取并集：物联告警配置 `POST /alarm/config/_count > 0` 或视觉触发任务 `POST /ai/trigger/tasks/_query`（`type = visualAlarm`）`> 0` | 按权限拆分「物联告警」「视觉告警」「通知渠道」按钮，避免仅能跳物联告警 |
| 6. 上传知识库资料 | 授权 `knowledgeBase` 且具备 `knowledgeBase:save` | `POST /knowledge/resource/detail/_query`（`pageSize: 1`）`total > 0` | 仅开通知识库模块时出现 |
| 7. 排巡检计划 | 授权 `patrol/config` 且具备 `patrol/config:update` | `POST /inspection/plans/_count > 0` | 仅开通巡检模块时出现；修正巡检菜单编码为 `patrol/config` / `patrol/records` / `patrol/workbench` |

## 4. 关键 API、菜单编码与数据源

| 模块 | 菜单编码 / 跳转目标 | 关键接口 / 能力来源 | 约束与修正点 |
| --- | --- | --- | --- |
| 告警 | `iot-user/device/alarm`、`machine-vision/VisualAlarm`，规则配置兜底 `rule-engine/Scene` | `/alarm/record/_query`、`/alarm/record/_count`、`queryLevel()` 和已授权来源的配置计数 | `isVisualAlarmTokens` 识别 `targetType=aiTaskMediaTarget` 与 `alarmConfigSource=aiAggregateTask/aiTriggerTask`；点击明细按来源传 `recordId`，点击卡片标题与顶部胶囊按当前待处理（或已配置）告警来源优先跳转视觉/物联处置页。 |
| 设备 / 边缘网关 | `iot-user-device-list`、`iot-user/device/list`、`device/Instance/Detail`、`iot-user-edge-node-list/GatewayDetail` | `/device/instance/_count`、`/device/instance/detail/_query`、`/space/data-bind/_query/no-paging` | 顶部离线入口使用 `status=offline`。区分未启用与离线。仅有空间权限时才显示空间列和查询绑定，查询失败不误报未绑定。最近活动取上报、上线和离线时间的最大值，缺失时显示暂无记录。 |
| 空间 | `space/Situation`、`space/AreaManagement` 及项目路由别名 | `POST /space/_query/tree`、`POST /space/data-bind/_count` | 标题进入空间页。行点击用 `spaceId` 定位态势或用 `space` 定位管理页。管理入口传 `view=management`，新建额外传 `action=create`。 |
| 视联（引导计数） | `video/resources`、`media/Device`、`video/live`；SaaS 添加：`video/resources?perspective=edge-node&action=access`；私有化：`iot-user-device-list?type=video&action=create` | `POST /media/device/_query`（`pageSize: 1`） | 仅用于引导与入口准入，不扫描全量通道 |
| 模板中心 | 设备库：`iot-user-device-list?type=device&action=create`<br>场景包：`machine-vision/VisualScene`<br>模板中心还有：`visualization/resource/template`（回退 `visualization/resource`）、`rule-engine/Instance`、`iot-user/device/alarm`（回退 `rule-engine/Scene`）、`algorithm-center` | `hasCommandSupport('marketplaceService')`（`GET /command-supports/service/marketplaceService/exists`，因服务端 `RuntimeCapabilityMarketplaceCommandService` 声明了 `@Hidden`，不能走 `/services` 目录）；SaaS 优先 `POST /marketplace/capabilities/version/_query`（`SaasMarketplaceCapabilityQueryController`，含 `total`），私有化或降级走 `POST /marketplace/capabilities/version/_search`（`401/403` 直接返回空），均带 `hiddenError: true` | 设备库传 `type: 'device-template'`（12 条），场景包传 `type: 'AiTaskScene'`（首页 8 条，另补当前项目已用的可用包），算法数量与明细取 `version.dependencyDetails` 中 `provider === 'AiModel'` 项；点击具体模板额外传 `templateId=resource.id`；市场不可用或卡片隐藏时不查询模板列表；不调用 `MarketplacePublicService#checkUpdates`（服务端返回 `Flux.empty()`） |
| 通知与公告 | `account/center`（`params: { tabKey: 'StationMessage' }`） | 复用 `jetlinks-web-core/src/layout/components/noticeListHandler.ts`（`filterSupportedNoticeProviders`、`queryNoticeUnreadSummary`、`markNoticeProvidersRead`、`changeNoticeReadState`） | 废除 `pageSize: 30` 后正则过滤取长度及按全量 `providers` 标已读 |
| 最近访问 / 继续配置 | 复用到 `WorkbenchQuickLinksCard` 候选/分组 | [与概览共用的最近访问记录](../../../visDashboard/Base/Saas/useSaasRecent.ts) | 无访问记录时保持干净空态或仅展示默认快捷入口 |
| 资源用量 | `system/ProjectUsage`、`system/Operations/Quota` | `GET /tenant/me/limits`（无 `{ success, result }` 包装兼容） | 契约见 `modules/saas-runtime-ui/docs/project-usage-resource-view.md`；不设到期时间、不以瞬时 80% 置顶中断 |
| 组织 / 人员 / 角色 / 视觉 / 知识库 / 巡检（引导计数） | `system/Department`、`system/User`、`system/Role`、`machine-vision/VisualScene`、`knowledgeBase`、`patrol/config` | `POST /organization/_all/tree`、`POST /user/detail/_query`、`POST /ai/task/_count`、`POST /knowledge/resource/detail/_query`、`POST /inspection/plans/_count` | 均仅在对应菜单及操作权限已授权且引导可见时请求 |
| 偏好持久化 | — | [工作台偏好接口](../../../api/workbench.ts)（`home_{projectCode}`） | 仅保存个人显隐、快捷入口与手动勾选，不作为项目级阶段真值 |

## 5. Store / Hook、权限与回跳边界

- **主要 Store / Hook**：
  - `jetlinks-web-core/src/store/user.ts`（`isAdmin`、`isSuperAdmin`、`userInfo`）
  - `jetlinks-web-core/src/store/menu.ts`（`initialized`、`loading`、`menuResultCache`、`siderMenus`、`jumpPage`）
  - `views/project/Workbench/composables/{useWorkbenchData,useWorkbenchActions,useWorkbenchPreferences}.ts`
  - `services/workbenchAccess.ts`、`services/workbenchNavigation.ts` 共同校验菜单树、路由与 `useAuthStore().hasPermission`。动作权限在 `constants.ts` 声明，点击时重新检查。
- **统一门控顺序**：`运行环境（isPrivateDeployment / isProjectRuntime / isApplicationRuntime / projectCode）` → `模块及服务可用性（moduleRegistry / hasCommandSupport）` → `服务端授权菜单（仅读 menuResultCache）` → `按钮权限（涉及新增/编辑动作时）` → `后端资产范围`。
- **`isAdmin` 边界**：`isAdmin` 只决定默认视角与默认排序/快捷入口推荐，**不能替代菜单授权或接口鉴权**。
- **Core 解耦约束**（见 `runtime-ui/jetlinks-web-core/ARCHITECTURE.md`）：`jetlinks-web-core` 同时被 SaaS 与私有化复用，**严禁静态导入任何 `modules/*` 或 `@xxx-ui/*`**；跨模块能力一律经 `moduleRegistry` 或 `componentsRegistry` 可选解析。

### 跨模块操作

- `services/workbenchHelpers.ts` 取设备库模板的 `icon`。市场提供的完整图片地址由 `IconValueView` 按来源读取，不转到项目文件库。相对路径和项目自己的文件沿用公共读取逻辑。无图片时保留字体、色块或名称缩写。
- 设备库卡片进入 [设备接入](../../../../device-manager-ui/views/device/list/README.md#设备库模板选择弹窗)。`useUnifiedDeviceActions.ts` 读取一次性 `templateId`，`useIotAddDeviceDrawer.ts` 按资源 ID 回查后进入可编辑配置。需要设备新增权限。
- 场景包卡片展示包名和市场提供的本地化简介，点击算法数量查看逐条原名。计数与场景安装页相同，取当前版本 `dependencyDetails` 中 `provider === 'AiModel'` 的条数，同名依赖分别保留。验证时对照市场图片响应、同名算法、横向滚动、窄宽切换和预选参数。
- `services/workbenchData.service.ts` 通过 AI 模块公开的 `queryAiScenesNoPaging` 读取本项目场景 ID，批量查询 `POST /marketplace/capabilities/AiTaskScene/installed`。仅匹配当前项目的 `dataId` 和场景包类型，按 `resourceId` 去重并将已用包排在前面。目录有后续页且缺少已用包时补查一次，忽略同名其他资源和不可用包。安装状态查询失败可单独重试，设备库仍可操作。
- `components/WorkbenchTemplateStartCard.vue` 对已用包显示「配置算法」，未用包显示「使用」。两者都以包 ID 进入[场景包选择](../../../../jetlinks-ai-ui/docs/plans/visual-scene-page.md#工作台场景包预选)。`useSceneTemplateEntry.ts` 等待快照和市场就绪并复核 `add-scene`，回显已有算法，允许补选。失效时提示重选，用户确认前不会安装或更新。
- [新建空间](../../../../jetlinks-space-ui/README.md#空间管理与设施) 由 `useSituationRoute.ts` 消费一次性参数，`useSpaceManagement.ts` 检查新增权限，保留已有草稿，不自动提交。
- 工作台的设备库图标展示需要 `authentication-manager-ui`、`jetlinks-web-core` 和 `device-manager-ui` 配套发布。市场原图需能从浏览器访问，沿用现有后端接口。已有项目同步项目端菜单后，菜单管理中才会出现「工作台」。未同步期间仍可通过原路径访问。

### 模板中心与告警趋势验证范围

- 场景包入口验证覆盖两种文案和预选、跨页去重、项目切换时旧请求迟到、只读权限和失败重试。工作台 42 项及场景包预选与分页 9 项测试通过，工作台数据服务和类型声明定向类型检查、三语键与占位符校验通过。登录态已核对两个已用包的算法回显、取消和返回。当前项目没有未用包，未执行真实安装或升级。模块未定义 lint 脚本，未做整站构建及完整类型检查，如需发布，在 `runtime-ui` 运行 `pnpm exec vue-tsc --noEmit -p modules/authentication-manager-ui/tsconfig.json` 和 `pnpm build`。

- 工作台 38 项、文件与图标组件 18 项、设备接入 29 项、场景包 9 项定向测试通过。公共组件的 `IconValueEditor` 用例有两条匿名组件缺少渲染函数的 Vue 警告。16 个变更的 Vue 和 TypeScript 文件定向类型检查无诊断，工作台中英日 190 个文案键及各单复数分支的占位符一致。
- 登录环境下验证了设备库原图、设备预选与更换、场景预选与取消。模板中心在 960px 下设备可翻页，在 1750px 和 2560px 下 4 个设备与 2 个场景包分两排对齐。设备名称和场景简介最多显示两行。算法明细分别为 2 和 12 条，长列表可滚动，Esc 可收起。未实际创建设备、安装或更新场景包。
- 告警趋势在 515px 宽的卡片中上下排列，宽屏并排。实测横轴保留近 30 天的首尾日期。鼠标在峰值柱、矮柱和零值日之间移动并停稳后，非零柱体仍可见，提示显示对应日期和数量。工作台用例覆盖高亮带与柱体的绘制顺序、全零空态、隐藏或无权限时不请求趋势。
- 模块无独立 lint 脚本，未全量构建。发布前可在 `runtime-ui` 运行 `pnpm build` 和 `pnpm build:standalone`，复核部署环境的市场图片可达性。

## 6. 不应借鉴的页面模式

- 不在工作台重做 `/overview` 已有的 4 格资产 KPI 或大屏卡片。
- 不维护依赖多接口聚合结果的全局 `isFresh` / `S0 / S1 / S2` 自动阶段状态机（防止加载竞态、接口失败转 `0`、跨管理员视角割裂）。
- 不在 `resolveAccessibleMenuCode` 未命中 `menuResultCache` 时回退 `menuStore.getMenu(code)`，不对单个业务入口（如 `inspection`）硬编码放行，不在无匹配快捷入口时回退全量列表。
- 不在卡片隐藏或无权限时发查询请求，不把请求失败静默吞为 `0`。
- 不用前端文本正则过滤通知后再按原始 `providers` 执行「全部已读」。
- 不保留无真实数据的占位 UI（静态哈希二维码、空工单趋势 Tab、静态续费/扩容 toast）。

---

## 迁移前验证记录（2026-12-17）

- 在各自子仓库执行工作台 `node --test tests/workbench*.test.mjs` 31 项、设备接入及关联流程 33 项、场景包 `node --test tests/marketplaceCapabilityPagination.test.mjs` 8 项、空间 `node --test --test-name-pattern="workbench space creation" tests/spatialPrototypeWorkspace.test.mjs` 3 项，共 75 项通过。设备测试命令见设备接入文档。
- 19 个工作台 Vue 组件通过 SFC 解析和脚本编译，三语各 187 个键一致。用组件模拟数据和实际 Less 离线检查 340–1140px 内容宽度，覆盖空项目、待处理告警、只读、仅设备、仅人员管理和无能力市场。图标与外部弹层为替身，未验证登录环境中的后端数据、弹层定位及发布产物。
- 定向 `vue-tsc --noEmit` 仍报告导入依赖的类型问题，工作台目录无诊断。设备模块定向检查与改动前对照，均为 279 条诊断，无新增。场景和空间入口改动处定向检查通过。涉及仓库的 `git diff --check` 通过。扩大回归时仍有 6 个既有失败，涉及设备的网关保存与模板副标题、视觉菜单的查询按钮，以及空间列表、导入按钮和旧路由。
- 工作台未配置独立 lint 脚本。本轮未做整站构建。发布前可在 `runtime-ui` 执行 `pnpm exec vue-tsc --noEmit -p jetlinks-web-core/tsconfig.json`、`pnpm build` 和 `pnpm build:standalone`，使用真实不同权限账号复核一次性跳转和告警、离线筛选。
- 本轮未创建提交或 PR。

## 7. 历史 v1 实施计划

> 以下为此前的计划和验证记录，仅用于追溯。当前交互、权限条件、模块范围和验证结果以上文为准。

### 7.1 目标
在保留现有双栏骨架与原业务页承接的前提下，完成「项目管理视角（超管）v1」的权限门控、口径修正、模板 3 分类起步入口、引导 5 步标准对齐及占位清理。

### 7.2 影响范围与 owning module
- **任务级别**：`M/L`（`runtime-ui` 内跨 2 个前端子模块，不改 `ui/` 与后端）。
- **主归属**：`runtime-ui/jetlinks-web-core`
  - `src/views/workbench/**`
  - `src/views/README.md`（已挂载索引）
  - `src/locales/lang/{zh,en,ja}.json`（`projectWorkbench.*` 文案）
  - `tests/workbenchHelpers.test.mjs` 及新增门控/引导/通知定向测试
- **协作归属（最小解耦改动）**：`runtime-ui/modules/authentication-manager-ui`
  - `register.ts`：按需经 `moduleRegistry` 暴露最近访问读取/共享能力（复用 `useSaasRecent.ts`，待实施时确认最小导出面）。
  - `visDashboard/Base/QuickGuide/{apiQuickGuide,quickGuideStatus}.ts`：与工作台对齐「告警配置」按已授权来源（物联/视觉）取并集及「应用」口径，避免两页结论冲突。
- **工作区保护**：`runtime-ui/jetlinks-web-core` 当前已有与本任务无关的未提交改动（`src/components/IconValue/`、`src/layout/components/User.vue`、`src/layout/components/useLayoutSidebarUser.ts`、`src/utils/file-url.ts` 及对应测试），实施期间不得修改。

### 7.3 明确不做什么
- 不修改 `ui/`（运营端）及任何后端模块（含 `MarketplacePublicService#checkUpdates`）。
- 不新增 4 格资产 KPI 条、不重做设备表为半宽卡片、不跨栏搬移建设引导、不新增置顶风险横幅。
- 不做模板 460px 聚合列表与更新徽标。
- 不做跨业务自动关联聚合卡片、自由拖拽布局、统一处置抽屉。
- 不做一线角色（设备运维、安防、物业客服）专属待办/工作台视图（下一批次）。
- 不做「通知发送失败提醒」（延后至 P1）。
- 不在第一版开发通用工作台插件框架。

### 7.4 实施步骤
1. **统一门控与导航契约**：新增 `workbenchAccess.ts`（仅读 `menuResultCache`、结合运行环境与服务探测），移除 `workbenchNavigation.ts` 的 `getMenu()` 回退与 `useWorkbenchActions.ts` 的 `inspection`/全量回退；将 `useWorkbenchData.ts` 改为仅对「有权限且未隐藏」区块发请求，去除失败静默转 `0`。
2. **清理占位项与布局微调**：删除 `WorkbenchMobileCard` 引用与静态二维码逻辑；移除 `WorkbenchActivityCard` 的「工单」Tab 并设为默认隐藏；移除 `WorkbenchUsageCard` 的假「续费/扩容」toast，改为跳 `system/ProjectUsage`（受菜单权限控制）；`WorkbenchSpaceCard` 加入自定义隐藏开关，单卡时占满主栏。
3. **修复告警、设备、空间、AI 口径与跳转**：
   - 告警：保留 `targetType` 分流物联/视觉页，传 `query.recordId`；展示 `queryLevel()` 真实等级名；Hero 胶囊按最高级未处理告警置前。
   - 设备：保留整行 5 列表格；有离线时默认选 `offline`；明确 `notActive` 不计入在线；修正「最后上报」字段与文案；边缘网关详情跳 `iot-user-edge-node-list/GatewayDetail`（`params.gatewayId`）。
   - 空间：补齐 `space/Situation` 候选菜单，行点击携带定位参数。
   - AI：结合 `AiDialogueWorkspace` 注册状态、`hasCommandService('aiAgentService')` 与 `queryProjectGeneralAgentDeployment()` 控制 `WorkbenchAskBar` 显隐；推荐问题沿用 AI 模块动态能力池，不硬编码。
4. **重写通知卡片加载与已读逻辑**：复用 `noticeListHandler.ts` 的 `filterSupportedNoticeProviders`、`queryNoticeUnreadSummary`、`markNoticeProvidersRead`、`changeNoticeReadState`；主栏展示告警卡时默认优先展示非告警/公告分组，「全部已读」仅作用于当前分组。
5. **实现模板 3 分类起步入口与建设引导 5 步对齐**：
   - 新增轻量 `WorkbenchTemplateStartCard`（设备库 / 视觉场景包 / 应用模板），通过 `hasCommandService('marketplaceService')` 探测市场部署并按单区块规则展开/折叠/隐藏。
   - 将引导步切换为 `complete` / `incomplete` / `loading` / `unknown` 四态，按已授权模块动态生成 5 步（空间绑定、设备/视频、告警配置、人员/角色、应用交付），同步对齐 `authentication-manager-ui` 的 `QuickGuide` 判定。
6. **接入「最近访问」与「应用管理」入口 + 文案与测试**：在 `WorkbenchQuickLinksCard` 增补 `applications` 候选并经 `moduleRegistry` 可选接入最近访问；同步 `zh/en/ja` 文案；补齐定向单元测试并执行静态与构建校验。

### 7.5 风险与待确认点（实施前需确认）
1. **「人员与角色」完成判定**：当前无单接口返回「已授权成员数」。推荐 v1 使用：`POST /user/detail/_query`（`pageSize: 10`）存在除当前/内置 `admin` 外用户且用户返回体含已分配角色（`roles.length > 0`），否则 `incomplete`（并保留个人手动确认但不覆盖 `unknown`）。如返回体不含角色，则需二次查角色绑定或退为手动确认。
2. **「应用交付」完成判定**：
   - **推荐（默认）**：`POST /business-application/_query`（`pageSize: 1`）`total > 0` 即 `complete`，与概览 `quickGuideStatus.ts` 一致、无 N+1 请求；步骤描述提示前往应用详情完成设备/用户/角色绑定。
   - **备选**：抽查前 1~3 个应用的设备/用户/角色绑定（增加多次请求，且需同步改造概览）。
3. **空间行点击落点**：`useSituationRoute.ts` 中 `query.spaceId` 进入场景视图，`query.space` 进入管理视图。推荐默认传 `{ spaceId }`（进入态势场景），仅在无 `space/Situation` 仅剩 `space/AreaManagement` 时传 `{ space }`。
4. **私有化与 SaaS 差异**：`hasCommandService('marketplaceService')` 在私有化未部署市场时返回 `false`，设备库入口回退为「从产品/添加设备接入」；私有化前序协议/网络组件/流媒体步骤仍由概览私有化引导 `Private/services/guide.ts` 承载，工作台 v1 不重复铺设。
5. **设备列表跳转筛选**：`iot-user-device-list` 对 `query.status=offline`、`query.type=device&action=create` 的消费需在实施第 3 步复核实测，确保首页数字与列表条数一致。
6. **既有类型诊断与构建基线**：`runtime-ui/jetlinks-web-core` 与 `modules/*` 存在大量既有 `vue-tsc` 诊断，需对比改动文件增量，确保本次无新增诊断；且需同时验证 SaaS 与 `build:standalone`（私有化）构建，防止 core 意外引入业务模块依赖。

### 7.6 验证方式
- **定向单测**（在 `runtime-ui/jetlinks-web-core` 执行）：
  - `node --test tests/workbenchHelpers.test.mjs` 及新增的门控、导航回退拦截、四态引导、模板入口展开/折叠、通知分组与局部已读回归测试。
- **静态检查**（在 `runtime-ui` 执行）：
  - `pnpm exec vue-tsc --noEmit -p jetlinks-web-core/tsconfig.json --pretty false`（筛查本次改动文件无新增诊断）。
  - 若改动 `authentication-manager-ui`，同步筛查其 `vue-tsc` 改动文件诊断。
  - `git diff --check`（在对应修改的子模块仓库内执行）。
- **构建校验**（在 `runtime-ui` 执行）：
  - `pnpm build --outDir /tmp/jetlinks-workbench-build`
  - `pnpm build:standalone --outDir /tmp/jetlinks-workbench-standalone-build`（验证无 `saas-runtime-ui` 时构建正常）。
- **浏览器手工验收清单**（待联调环境确认）：
  - SaaS 空项目（`projectOwner`）：模板 3 分类展开、引导 5 步四态正确、用量卡片无假续费/扩容 toast、无假二维码。
  - 已有设备且存在最高级告警的项目：告警卡与 Hero 胶囊置前，模板入口自动折叠到设备下方，点击物联/视觉告警准确带 `recordId` 定位，设备默认选中离线且点击离线数与列表条数一致，空间行定位正确。
  - 私有化 / 无能力市场 / 无 AI 部署 / 局部授权账号：缺失能力的区块完全不渲染且网络面板零无效请求；通知「全部已读」仅清理当前分组。

## 8. 历史 v1 验证结果与交付记录

- **已执行且通过的验证（2026-12-17）**：
  - 定向单测：
    - `node --test runtime-ui/jetlinks-web-core/tests/workbenchHelpers.test.mjs`：18/18 通过（含 `hasCommandSupport` / 模板中心默认顶部展开 / 能力市场设备库与场景包映射 / 无市场门控降级用例）。
    - 基线协作模块/边界单测（本轮未改动对应文件，沿用同日通过记录）：`authentication-manager-ui/tests/{quickGuideData,quickGuideStatus,quickGuideSteps,quickGuideView,saasRecent}.test.mjs` 31/31、`aiChatLauncher.test.mjs` 2/2、`agentModuleBoundary.test.mjs` 9/9。
  - 文案与组件检查：`projectWorkbench.*` 在 `zh/en/ja.json` 键完全一致（186 键），页面内 218 处引用全部存在；全部 18 个 Vue SFC 均低于 300 行（最大 `index.vue` 256 行）。
  - 类型检查（`vue-tsc --noEmit`）：`jetlinks-web-core`（全量日志 785 行）中 `src/views/workbench/` 0 条诊断（`src/api/account/workbench.ts(10,3)` 为既有未改动诊断）；`authentication-manager-ui` 本轮未改动（基线日志 811 行，改动文件 0 条诊断）。
  - 空白与格式：`git -C runtime-ui/jetlinks-web-core diff --check` 通过（`authentication-manager-ui` 本轮未改动，基线已通过）。
  - 定向生产构建：`pnpm --dir runtime-ui/jetlinks-web-core build --outDir /tmp/jetlinks-workbench-build -- --module-name authentication-manager-ui` 通过（46.59s，已含切设备 Tab / 刷新告警时顶部胶囊防闪烁修复）。
- **未验证项与剩余风险**：
  - 未完成全量 35+ 模块 `pnpm build` 与 `pnpm build:standalone`（首次全量构建因服务重启中止于 `visualization player` 构建阶段；发布前需在 `runtime-ui` 执行上述两条命令复核）。
  - 工作区未配置独立 lint 脚本。
  - 尚未在真实浏览器联调环境验收 SaaS 空项目、有最高级告警/离线设备项目、私有化无市场/无 AI 部署、局部授权账号，以及 `iot-user-device-list` 对 `status=offline` / `status=disabled` / `type=device&action=create` 筛选条数的一致性。
- **Git commit / PR**：`pending`（`runtime-ui/jetlinks-web-core` 与 `runtime-ui/modules/authentication-manager-ui` 均为独立 Git 仓库，且分别存在与本任务无关的既改文件，提交时需按仓库与改动文件分别暂存）。
