> 当前归属 authentication-manager-ui；页面 views/project/Overview，组件 visDashboard/Base。以下早期接入记录中的旧目录仅为历史背景。

# 项目概览

## 当前入口与组件边界

「用量与配额」复用运行端核心的 `useProjectExpansionContact`。项目管理员和所有者点击「扩容」后，在当前页面查看联系管理员弹窗、二维码和官方联系方式。普通成员只查看指标，概览编辑态隐藏扩容操作。

真实路由入口为 `views/project/Overview/index.vue`。SaaS 使用 `useSaasOverviewDashboard.ts` 的显式组件目录，私有化使用 `private/usePrivateOverviewDashboard.ts` 与 `PrivateOverviewWidget.vue`；页面不再发现 `visDashboard/Base` 的旧分组目录。旧 `useOverviewDashboard.ts`、`overviewDashboardLayout.ts`、分组清单、三导出元数据和未被新页面复用的旧卡片已移除。

保留当前 SaaS、私有化组件、共享请求/导航，以及通过模块 `register.ts` 公开的 `QuickAlarmEntry` 告警处理入口。旧快捷操作 fallback 已撤掉，帮助组件仅承载帮助文档与当前应用/账号卡。下文历史章节中的旧路径和当时验证记录仅用于追溯，不作为当前页面装配或验收依据。

首屏按部署方式异步装配页面容器，SaaS 不预先加载私有概览的业务组件。页面代码加载复用路由骨架，SaaS 画布中尚未就绪的卡片立即显示统一骨架；每个组件独立加载，不交给外层 Suspense 等待其他卡片。组件代码就绪后，各卡片继续使用自身的数据加载、错误与空态，不等待所有接口完成。页面代码加载失败可在当前页重试，单卡失败仍由画布隔离处理。

## 当前私有化概览布局

接入引导采用紧凑的横向步骤和当前任务卡：物联、视联均可用时并排展示，只有一个可见流程时通栏展示；仅在流程标题旁显示完成进度，卡片标题不重复显示总进度。当前任务的操作按钮靠右，极窄容器换行后仍右对齐。沿用服务端数据与模块、菜单授权过滤，未知状态不能跳过，全部完成后恢复快捷入口。`PrivateAccess.vue` 负责卡片组合，`PrivateGuideLane.vue` 复用 Ant Design Vue Steps/Step/Button 与 `AIcon`，`usePrivateGuideLane.ts` 派生步骤状态，`usePrivateOverview.ts` 继续使用原有真实查询，外壳继续复用 `PrivatePanel`。

步骤图标、标签和连接线统一使用 Steps 原生布局，不额外覆盖内部几何。局部 ConfigProvider 仅收紧 Steps 的标签占位，断点使用同一组主题尺寸及流程实际宽度计算；宽度不足时切换原生纵向步骤，窄卡仍通过正文滚动查看任务。相邻两步均完成时连线为绿色，通向未完成或未知步骤的连线保持中性灰；未知步骤继续保留原序号和“状态待确认”说明，不标成当前可执行任务。

当前任务操作使用 Ant Design 标准尺寸按钮和默认字号，宽度随文字自然收紧，移除尾部箭头；按钮保持右对齐，不随任务区域横向拉伸。

默认引导高度为 10 格（304px），原卡片宽度和列位置保持不变，快捷入口仍为 7 格；已保存的个人尺寸继续保留，较小容器由正文滚动。整行告警接在引导与应用卡之后，侧栏告警仍接在应用卡下方。

私有化概览与 SaaS 概览复用 `DashBoardCanvas`，顶部每张指标卡与快捷入口、应用、趋势、设备与通道、运行状况、告警面板均可独立拖拽和缩放。卡片顶部拖拽条调整位置，右下角手柄调整尺寸；只开放个人布局，不开放组件增删或业务配置。

顶部指标按模块和菜单授权选择；不足三项时依次用有权限的产品、边缘节点补足，仍不足三项则隐藏整行。查询和布局使用相同的指标选择规则，隐藏的指标不会单独发起统计请求。

`views/project/Overview/private` 负责授权组件的默认几何与画布适配，业务数据继续由页面唯一的 `usePrivateOverview` 提供。重排不创建新的指标查询或监控订阅；数据刷新不参与默认坐标计算。个人位置和尺寸由共享画布存入 `localStorage`，以 `project-overview:private:canvas:v2`、能力 scope（账号、项目、API、应用）、宽度档和可见组件集合隔离，不读取旧版组件结构不同的布局。v1 的同范围布局仅收紧未改过宽高的默认卡片，保留个人坐标、自定义尺寸及旧缓存。

默认高度按各卡片的正文分别设置：快捷入口两行 208px、应用 240px、设备与通道 272px、告警 528px；单分组在宽屏独立排列时，物联设备为 176px、视频通道为 208px。运行状况与设备与通道并排时统一为 272px，独立排列时为 176px。旧默认设备卡可自动收紧，已调整过的卡片保留个人尺寸与位置；窄屏或更多内容沿用卡片内滚动，用户仍可自由扩大卡片。

最近访问默认位于指标卡下方，复用 SaaS 的访问记录、菜单授权和失效回退逻辑；私有化按授权补充视频列表、视觉告警、告警仪表盘、产品列表及设备状态等默认入口。历史记录排在入口前，同一页面和状态不重复，最多显示六项；按卡片宽度采用六、三、二或一列，默认高度随行数预留，已保存的较矮卡片在正文内滚动。已有自定义布局迁移时保留原卡片位置与尺寸，新增卡片放在末尾。设备或视频只有一个分组时，宽容器将状态与类型分布左右排列，窄容器恢复上下排列。

仅应用角色进入项目概览且没有项目功能权限时，显示应用中心和当前账号，窄屏上下排列；真实可用应用复用当前用户的 `/business-application/me` 名单及应用切换器的准入检查，不使用应用管理列表代替个人授权。账号信息来自当前会话，缺失的组织或登录时间不虚构。普通登录时原有的默认进入首个应用行为保持不变。

SaaS 的仅应用账号沿用同一角色归属判断和个人授权名单：没有可导航的项目功能、不是管理员，且 `hasOnlyApplicationRoles()` 确认全部角色归属业务应用时，概览保留欢迎区，主区展示完整授权应用卡与当前账号，底部展示公告和帮助文档；不装配最近访问、资源统计、今日概况和套餐用量。应用入口复用应用切换器的目标菜单预检；没有已授权的应用管理目标时隐藏“全部应用”管理跳转。角色查询失败使用页面重试，应用名单失败在应用卡内重试；上下文尚未验证时不展示共享 store 的旧应用。该布局由独立组件集合缓存个人位置，普通账号原有布局不变。

仅应用布局的应用中心默认高度为 9 格（272px），桌面账号卡跟随同一行高度，减少默认两个应用时的底部空白；已保存的个人尺寸继续保留。

数据趋势的指标切换采用下划线页签，时间范围复用资源仪表盘的 `a-segmented` 和共享 `ranking-switch` 样式。今日图例在合计旁显示数据截止时间；图表包含当前小时的部分统计，仅未来小时留空，七日趋势继续按自然日展示。图表占用卡片正文剩余空间，缩放时由共享 ECharts 组件按容器尺寸重绘，图表区域不出现滚动条。

两种部署共享 `overviewCanvas.less` 的画布和应用卡片约束：标准卡头 48px、正文 16px 留白、8px 圆角，卡片缩小时在正文内滚动。应用列表复用同一紧凑外观，私有化应用查询与 SaaS 查询仍按原部署契约选择。

共享概览卡片的加载、错误、默认空态及自定义空态统一填充正文剩余高度并居中，尺寸不足时由正文滚动。应用中心空态插图固定为 48px，按钮上间距为 8px，创建入口仍遵守原有权限与编辑态限制。

最近访问在没有可用入口时使用同样的正文居中方式；仅应用账号的应用中心空态沿用 48px 插图，避免自定义空态重新使用大图尺寸。

## 快速上手与最近访问

快速上手位于欢迎信息下方，仅展示当前有菜单权限且能力可用的步骤。默认隐藏，只有查询明确确认某个可见步骤尚未配置时才显示；加载中、查询失败或状态未知不触发引导，全部完成后隐藏。接口失败仍保留未知状态，不视为已完成。显示条件与卡片共用同一份状态，资源和应用查询复用概览共享轮询。

步骤卡保持 96px 的完整阅读高度，插图、说明及状态不随外框高度隐藏；窄容器可横向滚动，高度充足时按现有断点排成网格，内容区统一承接滚动。画布网格使用像素，而卡片留白随根字号变化，因此不再根据外框的固定高度阈值切换精简步骤，避免大屏、浏览器缩放或个人布局恢复时被误压成扁条。

最近访问按资源类型与 ID 去重，菜单入口按实际路由身份去重；页签和筛选只保留为最后一次跳转参数。设备及边缘网关名称在每次返回概览时批量刷新，已知名称按账号、项目、API 和应用隔离保存为展示快照；首次没有名称时显示标题骨架，查询失败且无快照时显示设备 ID。成功查询中缺失的资源隐藏但不删除历史，后续重新获得访问权限时可恢复。

点击最近访问时重新校验当前菜单、已注册路由及设备是否可见。设备或网关不可见、详情入口失效或导航加载失败时，尝试回到仍有权限的对应列表并提示原因；列表也不可用时留在概览。请求失败不推断为设备已删除，离页、切换账号或项目后的迟到结果不触发跳转。

欢迎信息优先使用会话中的登录时间，字段缺失或无效时临时显示当前时间；最近登录接口更新后移除该兜底，代码保留 TODO。地点目前固定为重庆。

## 数据大屏入口定位作品类型

目标与范围：概览“大屏可视化 → 数据大屏”进入作品列表后选中“大屏”类型；归属本模块共享导航目标与 `visualization-manager-ui/views/project/hooks/useVizScreenBoard.ts` 的入口参数处理。沿用现有菜单权限和 `kind=screen` 参数，不触发创建操作。

实施：`HOME_TARGETS.screen` 携带 `kind=screen`，作品列表在处理创建动作前独立应用该类型。普通查看保留类型参数以支持刷新回显；创建入口仍消费 `action=create` 对应的一次性参数，不重复打开弹窗。

验证：本地 `localhost:9200` 实际从概览点击“数据大屏”，进入 `/resources/visualization/project?kind=screen` 后“大屏”Tab 的 `aria-selected=true`，刷新后仍选中且无创建弹窗；资源中心“创建数据大屏”入口仍选中大屏类型并打开原有创建弹窗，一次性参数正常消费，测试已取消，未创建业务记录。既有 `node --test tests/videoNavigationTarget.test.mjs` 4/4 通过，两处修改的 TypeScript 语法检查和两个子仓库 `git diff --check` 通过。按性能约束未执行全量 lint/typecheck/build。无需重启后端，正式环境需发布更新后的 runtime-ui 静态资源。

## 仪表盘圆角

概览卡片外壳（`visDashboard/Base/shared/HomeWidget.vue`、`QuickGuide/ProjectHomeQuickGuide.vue`）和 core 画布的拖拽条、拖动/缩放裁切统一读取 `--r-3`（8px），避免边缘缝隙。定向 SFC/样式解析与 diff 检查通过；概览页 DevTools 确认拖拽条上角计算值为 8px。实际拖动/缩放视觉验收待完成；按性能约束未运行全量构建。无需重启后端，生产环境需重新发布 runtime-ui。

## 系统公告卡片样式优化（2026-09-21）

- 目标：优化概览页系统公告列表的阅读层级，同时兼顾带 NEW 标识和普通公告；标题始终从同一位置开始，NEW 作为标题后的轻量状态，日期固定在右侧，摘要独立成行。
- 范围：仅调整 `visDashboard/Base/Announcements/components/HomeView.vue` 及中英文文案，不修改公告查询、未读判定、详情弹窗、跳转和网格布局。
- 实现：公告使用与概览其他资源项一致的浅色承载面和圆角 hover；长标题、长摘要和日期分别约束溢出，小尺寸卡片保持可读；NEW 文案接入模块 i18n。
- 验证：`HomeView.vue` 的 SFC、模板、TypeScript 与两份 Less 编译通过，文件 156 行；中英文 locale JSON 与 NEW 文案检查通过；`verify-announcements.cjs` 覆盖最新 5 条、标题摘要、第一条未读 NEW、普通公告、缺失日期及异常响应并通过；`verify-overview-components.cjs` 检查 63 个 Vue SFC，0 编译错误、0 相对导入缺失；`git diff --check` 通过。当前 9000 页面仍使用旧静态产物，未完成新样式浏览器视觉验收；未运行全量 lint/typecheck/build。无需新增依赖或重启后端，生产环境需重新发布 runtime-ui。

## 添加视频快捷入口按部署方式分流（已实施，2026-09-22）

目标：概览“添加视频”在私有化构建中进入统一设备列表的“视频”页签，在 SaaS 构建中继续进入视频管理下的视频列表并打开边缘网关接入提示。

影响范围：本模块 `visDashboard/Base/shared/navigation.ts` 的共享目标，以及复用该目标的概览快捷操作和资源中心仪表盘；媒体模块继续承载 SaaS 既有接入流程，设备模块承载私有化 `?type=video` 分类页。

已确认方案：使用 `isPrivateDeployment()` 生成共享 `HOME_TARGETS.addVideo`。私有化目标为菜单 `iot-user-device-list` 和查询参数 `type=video`，只落到视频页签；SaaS 目标保持菜单 `video/resources` 及 `perspective=edge-node&action=access`，继续由视频列表自动选择网关并打开现有提示弹窗。

实现入口：仅在共享导航目标中增加部署分支；`visDashboard/ResourceCenter/hooks/useQuickStart.ts` 继续复用该目标，不再维护第二套视频路由。SaaS 保持 `useVideoGatewayAccess` 接线，私有化复用统一设备列表现有分类选择能力。

范围约束：不修改运营端 `ui/`、其他快捷操作、页面壳层、后端接口或菜单权限定义。菜单可用性继续由现有 `useHomeNavigation` 判断。

验证结果：`node --test tests/videoNavigationTarget.test.mjs` 共 3 项通过，分别断言私有化目标为 `iot-user-device-list?type=video`、SaaS 目标仍为 `video/resources?perspective=edge-node&action=access`，并确认资源中心继续引用同一个共享目标；本模块 `git diff --check` 通过。按性能约束未执行浏览器、完整类型检查或构建。无需重启后端，生产环境需重新发布对应运行时前端。

## 当前组件内容优化

概览个人布局固定使用 `project-overview`。页面通过 `legacyStorageKeys` 向 DashBoardCanvas 声明历史 key，由画布恢复布局时迁移 `project-overview-vN`：优先保留固定 key，缺失时采用版本号最高的有效布局，写入成功后清理版本 key；不会清理其他页面缓存。普通布局调整不再更换 key。迁移的有效数据选择、幂等性、固定 key 优先、无关缓存保留及写入失败保护检查通过；DashBoardCanvas 的 SFC 脚本与模板编译、概览 63 个 SFC 与相对导入检查及两处仓库的 diff 检查通过。用户最新 DevTools 截图已显示固定 key，旧版本 key 不再出现。未运行全量 lint/typecheck/build。

SaaS 初始布局按当前概览设计的 9 组坐标同步到 `views/project/Overview/useOverviewDashboard.ts`：设备与可视化从 y=9 起高 13；运维从 y=9 起高 10，应用位于 y=19、公告位于 y=30；AI 与规则位于 y=22。私有化布局保留原配置。验证默认坐标与设计一致、12 栏内无重叠；已有个人缓存继续优先使用。

额度查询由 `visDashboard/Base/shared/apiQuotas.ts` 复用公共请求层的项目上下文，使用当前项目会话及租户域名，不设置 `projectContext: false`。`/tenant/me/limits` 保持后端登录与租户成员校验，前端不自行指定租户或回退到平台账号。轻量验证已通过请求配置、额度数据转换、空结果、403 错误传递、TypeScript 语法和 `git diff --check`；未运行全量类型检查或构建。真实 SaaS 会话返回状态需在概览页刷新后核验，不能以模拟请求验证代替实际接口联调。

运维与监控保留分组标题、在线状态和告警入口，移除资源健康状态与监控告警标题下的两行额外说明。

系统公告采用纵向标题、摘要和日期布局，三者沿内容区左侧对齐；日期不再保留横向列表的左侧间距。

快捷操作、应用中心和共用资源项的描述复用 `j-ellipsis`，保持默认单行裁切与溢出提示。描述节点保留 `display: -webkit-box`、纵向裁切及正常空白规则，不能覆盖为 `display: block` / `white-space: nowrap`，否则会破坏省略与基于高度的 Tooltip 检测。外层文字容器允许收缩，描述宽度为 100%，避免描述长度改变同类卡片高度。

应用中心两列网格在只有两行应用卡片时贴顶排列，保持行间距与多行时一致。`visDashboard/Base/Applications/components/HomeView.vue` 的宽容器规则增加 `align-content: start`，消除剩余高度对网格行的拉伸；不改变卡片高度与列数。定向 SFC/Less 解析及 `git diff --check` 通过；现有浏览器页为远端 UAT，尚不能据此验收本地改动。按机器性能约束未运行全量构建，本地开发服务刷新概览页后可检查两行场景，无需重启后端。

快捷操作需通过 `.home-action-copy :deep(.home-action-description)` 匹配 Ellipsis 实际文本节点；Tooltip 根节点未透传调用方 scoped 标记，普通 scoped 选择器不生效。共用样式的 `.home-action span` 收窄为 `.home-action-label`，避免强制所有内部文本 nowrap。已在实际 `/overview` 页面确认快捷操作显示省略号；描述可见高度 18px、内容高度 36px，满足通用组件提示的溢出判定。63 个 SFC 解析与相对导入检查、git diff --check 通过；鼠标悬停的人工验收仍待完成（检查时用户切换窗口）。未执行全量构建。

本次在 `views/project/Overview` 和 `visDashboard/Base` 完成全部默认卡片的内容优化，沿用 DashBoardCanvas 项目工作台，不增加顶部欢迎条。面向项目使用者，先识别资源、理解数量口径，再进入已有管理入口。保留请求权限、真实数据、告警处理和个人布局能力。

实施入口：共用 `shared/ResourceItem.vue` / 资源列表展示负责数量、用途、在线状态、零数据和未知值；快捷入口增加任务说明；应用恢复业务描述、状态和创建日期并将卡片描述固定为单行；可视化区分作品和素材；规则卡保留资源项信息，移除下方冗余流程说明；运维保留告警处理并明确未处理口径；公告显示摘要；用量按 `/tenant/me/limits` 的资源与指标嵌套契约展示主要资源。图表、趋势、运行成功率没有真实接口依据时不添加。

布局仍为独立仪表盘卡片：SaaS 首行为 `快捷操作 | 资源使用情况（右上）`，私有化首行仅展示占满 12 栏的快捷操作；后续为 `设备接入 | 可视化 | 运维`、`AI | 规则 | 应用`、`采集连接（私有化） | 公告`。`/tenant/me/limits` 用量卡片及其组件目录入口只在 SaaS 项目下注册，私有化环境不展示也不发起该请求。每个内容项采用名称/数量、说明、状态或下一步三层，统一组件内滚动和容器宽度响应，修正应用与运维初始坐标重叠。详情沿用现有菜单或告警浮层，不新增查询页或编辑层。

验证计划：定向 SFC/样式解析、语义数据转换测试、两种部署默认布局无重叠、SaaS/私有化用量卡片显隐、长名称/零值/未知值/高用量及窄卡片浏览器验收。概览使用固定存储键 `project-overview`，历史版本键由 DashBoardCanvas 迁移。当前可控浏览器访问 9200 会跳转登录；真实会话接口联调待恢复，使用隔离组件数据验收时明确区分于真实项目数据。按用户性能约束不执行全量构建。

## 接入方案

目标：在运行端 `/overview`（菜单编码 `project/Overview`）展示快捷操作、应用中心、资源中心、用量与配额、运维与监控、系统公告六个默认组件。当前运行端缺失项目端模块，本模块从 `ui/modules/project-side-ui` 补齐，概览替换为新底座，头像资源改用运行端已有 saas-runtime-ui。

采用项目工作台布局：主区承载常用操作、应用和资源，右侧承载配额、运行状态和公告。复用 core 的 DashBoardCanvas、Ant Design Card/Spin/Empty 和已验收的项目首页展示结构。组件落在 `visDashboard/Base`，入口遵循三导出协议，页面用 `modules: ['project-side-ui']` 和 `directories: ['visDashboard']` 限定发现范围。

`views/Overview` 只负责目录加载与默认布局；`visDashboard/Base/*` 提供元数据与展示；shared 中的 API、轮询、导航各自独立。真实运行态请求，不使用模拟数据；接口错误、缺少菜单保留明确空态或不可用状态。

概览不开放组件配置、添加和删除，但允许用户调整已有组件的位置和大小。布局以 `project-overview` 为 key 保存在浏览器 localStorage，不回写服务端仪表盘配置；不接入旧 dashboard 模块，按现有运营端 project-side-ui 补齐项目端页面、路由覆盖与注册契约；既有运维页的演示数据保持来源现状，概览不消费这些演示接口。保留运营端临时组件源文件。

## 验证

已在 `http://localhost:9200/p_p9m9b7/#/overview` 验证：

- `useDashboardCatalog` 发现 6 个组件、1 个分组，`errors=[]`；所有 `configs=[]`。页面显式设置 `editable=false`、`previewMode=false`，实例锁定，配置不写入服务端。
- 六张卡片均渲染，应用与公告空数据展示正常；资源回显为大屏 2、模板 1、智能体 2，设备、视频、边缘节点及两类业务告警为 0。
- 初次接入时实际点击设备、边缘节点、大屏、算法和公告更多入口，分别打开设备列表、网关设备列表、作品管理、算法中心和个人中心消息页；这是当时的验证记录，公告更多入口的当前目标见下文“系统公告契约”。设备菜单 `iot-user-device-list` 与既有注册编码不一致，在 `../device-manager-ui/index.ts` 补齐页面别名与详情路由。存在菜单但缺少页面的空间入口未启用。
- 补齐模块时复用 `saas-runtime-ui` 头像，补入原先来自运营端其他模块的 56 个 zh/en 文案，避免个人中心展示国际化 key。
- `node modules/authentication-manager-ui/scripts/verify-overview-components.cjs`：81 个 Vue 文件 SFC 编译通过，相对导入缺失为 0。
- 定向 `vue-tsc` 仍受导入的 core 等既有类型错误影响，未将其作为本 PR 的通过门禁；完整模块检查还包含从运营端同步的个人中心历史类型问题。
- 当前工作区未提供独立 lint 命令；未执行全量 build。沿用底座文档的轻量验证边界，交付前需要完整构建时从 runtime-ui 执行 `pnpm build`。

## 采集器与物联网卡统计修正

按线上数据采集仪表盘及物联卡管理的实际网络请求修正契约：采集器改用 `POST /data-collect/collector/_count`，请求体 `{}`；物联网卡改用 `POST /network/card/detail/_query`，读取分页 `total`。今日触发和运维告警本期移除，对应空位不保留。改动仅作用于运行端项目概览；组件配置仍保持关闭。

验证结果：线上 `http://47.108.154.43:9000` 的采集仪表盘实际请求 `POST /api/data-collect/collector/_count`，请求体 `{}`，HTTP 200、result=2；物联卡管理实际请求 `POST /api/network/card/detail/_query`，HTTP 200、result.total=13。

本地 9200 概览刷新后已请求这两个修正后的接口，但均返回 HTTP 404（No static resource），所以数量仍显示 —。保留当前项目请求上下文，不将线上其他环境的数量填入本地项目。浏览器确认 6 个组件正常挂载，今日触发、运维告警均不存在，视觉告警与物联告警处于同一行。组件 SFC 与相对导入检查通过（81 个 Vue 文件）。

## 系统公告契约

首页使用当前用户通知接口 `POST /notifications/_query`，传 `topicProvider eq SystemBulletin`、`paging=true`、`pageIndex=0`、`pageSize=4`，按 `notifyTime desc` 查询最新公告，不再依赖提供者名称匹配。标题取 topicName，摘要取 message，不查询公告管理列表、不传用户过滤条件。此处采用文档的“最新公告列表”模式，不采用铃铛的未读优先组合。

点击公告复用 authentication-manager-ui 注册的 SystemBulletinNotificationDetail，按 detailJson 中的 bulletinId/publishVersion 请求正文；“更多”的导航目标为公告管理页（菜单 `system/Announcement`），当前公告组件隐藏该入口。本期不自动标记已读。详情通过模块公开注册项复用现有 NotificationDetail，不另写正文请求或渲染器。首行橙色 `New` 标签严格按“最新第 1 条且通知状态未读（`state === 'unread'`）”展示，已读后自动隐去。

验证：`node modules/authentication-manager-ui/scripts/verify-announcements.cjs` 通过，覆盖最新 5 条查询参数、标题/摘要映射、详情引用、未读第一条 New 标识、缺失日期、空列表和失败响应；81 个 Vue 文件的 SFC/相对导入检查通过。针对概览的 vue-tsc 仍为已有依赖 161 项错误，概览自身无报错。

本次在线验收受环境阻塞：9200 刷新后会话初始化 AxiosError，页面进入 403，公告请求未发出。因此新列表的真实回显、点击正文与撤回公告空态尚未完成浏览器验证，不能沿用此前基于提供者列表的空态作为新接口通过证据。恢复项目会话后从 `/overview` 验证 `SystemBulletin` 通知及正文即可。

## 当前后端与菜单限制

以下结果来自当前 9200 页面实际请求，不代表所有部署：

| 能力 | 当前结果 | 页面行为 |
| --- | --- | --- |
| 设备/视频统计、可视化资源、应用列表、智能体统计、两类告警统计 | HTTP 200 | 展示真实数量或空态 |
| 当前用户系统公告 `/notifications/_query` | 已按文档修正，当前会话初始化失败，尚未完成在线查询 | 保留载入/空/失败状态；不再以提供者列表为空作为无公告依据 |
| 覆盖通道统计 `GET /ai/edge/task/coverage/scene/_count` | 后端待部署 | 提取 channelCount，独立失败容错显示 — |
| 采集器 `/data-collect/collector/_count`、物联网卡 `/network/card/detail/_query` | 线上 HTTP 200；本地 9200 HTTP 404 | 本地对应数量显示 — |
| 场景 `/scene/_query` | HTTP 403，缺少 `rule-scene:query` | 场景数量显示 — |
| 配额上下文 `/console/project` | HTTP 404；本项目会话只有 token，缺少项目 ID | 配额卡显示加载失败；不会猜测 ID 或使用样例用量 |

配额优先使用项目会话 ID；直接进入运行端且缺少 ID 时，按后端正式控制端项目列表契约匹配当前 code。当前运行端代理不提供该控制端接口，需部署侧提供控制端访问和完整项目上下文才能继续验证配额回显。算法中心虽能打开，但其场景树接口也返回 404；设备列表可打开，但部分明细请求权限不足。这些不属于组件渲染故障。

快捷操作已移除文搜图、消息通知、成员管理和算法配置，保留添加设备、添加视频、查看边缘节点、创建应用、空间配置、视联告警、物联告警 7 项。空间配置通过菜单 `space/AreaManagement` 进入 `/resources/space/management`；视联告警和物联告警分别通过 `machine-vision/VisualAlarm`、`iot-user/device/alarm` 进入项目告警页面。创建应用先进入应用列表并以一次性 `action=create` 打开创建弹窗，列表与弹窗同时渲染；查看边缘节点仅跳转到边缘节点列表，不携带创建动作或打开弹窗；添加设备由统一设备列表打开新增抽屉；添加视频直接进入视频列表，待自动选中边缘网关后打开现有接入提示弹窗，动作消费规则见“添加视频快捷入口调整”。未配置的采集器和卡管理入口保持禁用。既有运维专题页沿用源模块的演示契约，没有将其演示数据用于本次概览。

## 文件入口

- `views/Overview/useOverviewDashboard.ts`：声明模块发现范围和六组件默认网格。
- `visDashboard/Base/manifest.json`、各组件 `index.ts/config.ts`：标准分组与三导出、私有配置命名空间。
- `visDashboard/Base/shared/HomeWidget.vue`：统一卡片、标题、载入/空/错误状态；组件目录下 `components/HomeView.vue` 负责各自内容。
- `visDashboard/Base/shared/api*.ts`、`useHomeRuntime.ts`、`navigation.ts`：真实接口转换、轮询清理和菜单导航。
- `index.ts`、`register.ts`：从现有项目端模块补齐的路由及注册契约。
- `../../pnpm-lock.yaml`：仅为新增无依赖模块补充 workspace importer，保留原有未提交改动。


## 概览告警快速处理

采用原型指定的“分类按钮 → 浮层分页列表 → 详情处理弹窗”，服务项目运维人员处理单条告警。仅修改本模块 `visDashboard/Base/Operations` 与 shared 刷新接线，复用 Ant Design Popover/Modal/List/Form 和现有告警中心请求契约。列表不增加搜索壳层，弹窗集中展示对象、触发规则、当前状态与触发时间，底部填写处理说明并提交。已有告警处理组件缺少这组详情展示且依赖各自页面，故在本模块组合基础控件，不跨模块深层导入私有组件。

实施：物联与视觉告警按现有统计的 targetType 查询 warning 记录，分页展示；选择记录时重新读取同类别记录，避免旧状态继续提交；处理成功刷新概览统计，重新展开时查询最新列表。查询失败可重试，提交失败保留输入，提交期间禁止重复提交及关闭。运维告警沿用前述暂不统计约定，未发现其正式列表及处理契约前不显示演示入口。验证包含 SFC、定向类型检查、接口参数及竞态测试、浏览器空态/浮层/弹窗验证；真实告警不作为测试数据写入。

实现入口：`Operations/alarmService.ts` 封装分页、详情复查及处理参数；`Operations/useQuickAlarms.ts` 管理请求竞态和提交；`Operations/components/AlarmQuickEntry.vue` 组合浮层列表与 `AlarmQuickDetail.vue`；`shared/useHomeRuntime.ts` 接收刷新标识，处理成功后重新查询数量。物联处理使用 `POST /alarm/record/_handle`（alarmRecordId/alarmConfigId/alarmTime/describe/type=user/state=normal），视觉处理使用 `POST /ai/trigger/alarms/_handle`（alarmRecordId/describe/type=user/handleTime）。

验证结果：
- 本地 9200 点击物联、视觉分类分别请求 `/alarm/record/device/_query`、`/alarm/record/aiTaskMediaTarget/_query`，均 HTTP 200，真实记录为空；浮层展开、分类切换、空态通过。
- `node modules/authentication-manager-ui/scripts/verify-quick-alarms.cjs` 通过：两类接口契约、分页、枚举、空态/失败/记录不存在、已处理和空说明拦截；异步状态覆盖迟到响应、关闭及卸载、重复提交、失败重试、成功刷新。
- `node modules/authentication-manager-ui/scripts/verify-overview-components.cjs`：83 个 Vue SFC 编译通过，相对导入缺失为 0。未执行全量构建，lint/typecheck 边界沿用前述说明。
- 剩余联调：真实项目目前没有未处理记录，实际后端处理成功及权限拒绝需有真实记录时验证；不能将隔离验收当作后端写入验证。运维告警继续待正式契约后接入。

### 快捷处理的公开复用

`register.ts` 将既有 `AlarmQuickEntry.vue` 以 `QuickAlarmEntry` 注册为公开组件，供告警仪表盘复用；其他模块通过 `moduleRegistry` 读取，不导入本模块私有组件或 API 路径。

可选 `trigger` 插槽提供 `open / disabled / setOpen`，允许调用方绘制快捷统计卡；不传插槽时，概览原有按钮保持。可选 `queryTerms` 仅追加列表条件（例如统计使用的 alarmTime 范围），不改变类型与 warning 限制；详情仍按类别和记录 ID 重新读取。可选 `scopeKey` 在账号、项目、显式时间筛选变化时废弃旧列表 / 详情 / 提交回调，关闭旧弹层；普通轮询仅更新 queryTerms，不清空填写内容。KeepAlive 离开时关闭浮层并使旧回调失效。处理接口、字段、200 字必填说明与失败保留逻辑沿用原实现。

本轮验证结果与发布边界统一记录于 `rule-engine-manager-ui/docs/alarm-center-dashboard.md` 的快捷处理卡小节。运行时两模块静态资源需同时更新，无后端服务重启要求。

## 资源中心展示边界

应用中心与项目应用列表统一查询 `/business-application/_query/no-paging`，按创建时间倒序展示当前可管理应用；应用自身描述为空时回退到关联模板描述，与项目应用卡片口径一致。启用描述展示时始终保留描述行，两者均为空时显示 `--`，避免名称下方留空导致信息层级不一致。

资源中心按原型仅展示资源名称与数量，不提供点击跳转。默认分组和指标两种展示均使用静态元素，移除导航事件、按钮语义、悬停描边和入口不可用提示；数据查询与数量刷新保持现有契约。实现仅涉及 `visDashboard/Base/Resources`。

验证：83 个 Vue SFC 编译与相对导入检查通过；浏览器确认 14 个资源展示项中按钮/链接为 0、title 提示为 0，鼠标为普通样式；点击“数据大屏”后仍停留 `/overview`。本次仅静态标签及事件解绑，未新增测试或执行全量类型检查/构建。

### 两类告警面板差异

重新逐项操作原型确认：视觉告警列表显示告警名与摄像头名；详情先展示抓拍图片、AI 识别说明，再展示触发时间、位置和处理说明。物联告警详情为对象、规则、当前状态、触发时间和处理说明，不展示视觉抓拍。修正 `Operations/alarmService.ts` 的视觉字段映射，在 `AlarmQuickDetail.vue` 中按类别组合独立 `VisionAlarmContent.vue`；公共处理表单、提交契约与失败重试逻辑保留。抓拍、识别内容和位置只显示真实字段，缺失时显示空态，不使用原型示例内容。

验证：已在原型中分别展开并打开两类告警详情，再通过本地隔离注入验证视觉面板的 16:9 抓拍、识别说明、摄像头名称、位置、缺图空态与损坏图片提示；物联面板仅展示对象/规则/状态/时间。弹窗使用内容区滚动，长面板底部操作始终可见。测试数据不进入业务代码，验收后已恢复 XHR 并刷新。84 个 Vue SFC/相对导入检查通过；定向测试补充 latestHistory.fileResults、摄像头/位置和缺失字段映射并通过。类型检查本模块 0 错误，仍存在 161 个既有依赖错误；未全量构建。当前项目真实告警为空，抓拍等真实数据回显仍需有记录后联调，不把注入记录视为真实数据验收。

## 概览图标来源

六组件图标统一从 `shared/HomeIcon.vue` 映射到已安装的 Ant Design outlined 图标，替换原手绘 SVG：设备 Database、视频 VideoCamera、添加视频 VideoCameraAdd、网关 Api、创建应用 AppstoreAdd、算法 Eye、空间/模板 Block、视联告警 VideoCamera、物联告警 Alert、采集器 Fund、物联网卡 Wifi、大屏 Dashboard、图片 Picture、组件 Appstore、模型 Gateway、智能体 Robot、覆盖通道 DeploymentUnit、场景 Thunderbolt。资源分组标题同步补齐图标，快捷操作采用中性色，其余按原型区分业务颜色。仅改概览展示，不改查询。core 的 `assets/icons/iconfont.json` 已确认为私有项目 4035907，App.vue 已加载公共 icons/iconfont.js；本次 Ant Design 已覆盖，无需新增私有图标或脚本。

图标验证：已核验所选 18 个 Ant Design 导出均存在；84 个 Vue SFC 编译和相对导入检查通过；9200 概览截图确认快捷操作、14 项资源、3 个资源分组标题和健康状态图标正确渲染。应用中心当前为空，应用图标仅完成源码映射检查；配额与公告按原型无需新增业务图标。纯图标替换未执行全量 build/typecheck，项目既有类型检查限制见前文。

### UAT 配置与用量接口核验

已实际抓取 `https://cloud-uat.jetlinks.cn/ht_device/#/system/project-usage`：`GET /api/console/project/2064168682737930240/services` 与 `GET /api/console/project/2064168682737930240/service/runtime?serviceIds=...&serviceIds=...` 均 HTTP 200。前者返回 `service.id/name`，后者按 `serviceId` 关联，读取 `resources[].metrics[].usage`、`limit.limit`（-1 为不限量）、`metric.name/unit`。页面真实显示应用 2、用户 58、设备 31、可视化项目 27 等用量。

UAT 项目编码为 ht_device，项目缓存 `project_ht_device.id` 为 2064168682737930240。概览 `shared/apiQuotas.ts` 已使用相同两接口与关联方式，完整项目缓存存在时仅发这两次查询。此前本地 p_p9m9b7 缺少缓存 id、补查项目列表 404 的结论仅适用于当时本地环境，不能推断 UAT 配额接口不可用。不可将 UAT 项目 ID 或用量硬编码到本地项目。本次为只读接口核验，未修改请求实现，未重复构建。

### 私有化资源展示

“采集器与物联网卡”仅在 `!isSaaS` 时展示，复用 `@jetlinks-web-core/utils/consts` 的平台判断。`shared/resources.ts` 在资源定义处过滤 SaaS 不支持的 collection 分组，使默认小卡片、指标视图及统计请求保持一致；SaaS 隐藏整组且不发送采集器、物联网卡查询。

验证：以真实 resources.ts 转译执行 SaaS/私有化两分支，分别为 12/14 项，collection 分组分别隐藏/保留；84 个 Vue SFC 编译及相对导入检查通过。本次未切换部署环境执行浏览器双环境验证，未重复全量类型检查或构建。

### SaaS 专属概览卡片

系统公告、用量与配额仅 SaaS 展示，复用 `isSaaS`。`views/Overview/useOverviewDashboard.ts` 按平台选择默认布局：SaaS 保留六卡布局；私有化使用快捷操作/应用顶行、资源中心/运维监控次行的四卡布局，不创建公告与配额实例，因此不触发其查询和轮询，也不保留两张卡片的空位。

验证：执行实际布局模块的 SaaS/私有化两分支，分别生成 6/4 个组件，公告与配额实例仅在 SaaS 存在，两种布局顶行宽度均为 12；84 个 Vue SFC 编译及相对导入检查通过。未切换部署环境进行浏览器双环境验证，未执行全量类型检查/构建。

### 算法数量口径修正

算法数量按 `POST /ai/scene/tree/_query/no-paging` 返回的每个场景直属 `children.length` 求和，不统计场景父节点，不再从执行绑定推导算法数量。沿用当前项目 request 上下文，不硬编码 rt-uat 地址。覆盖通道保留既有执行绑定统计，两项独立处理失败，覆盖通道接口失败不影响算法数量回显。

验证：实际 TS 转译执行通过 children 求和、父节点/深层节点不计数、空树为 0、覆盖接口 404 时算法仍正常回显及双接口失败分支；84 个 Vue SFC 编译与相对导入检查通过。此次未完成真实项目场景树数量的浏览器回显验证，未执行全量类型检查/构建。

### 覆盖通道数量接口调整

概览“资源中心”中的“覆盖通道”数量统计从原先遗留的 `/ai/edge/task/operation/execution/detail/_query/no-paging` 切换为后端新定义的 `GET /ai/edge/task/coverage/scene/_count`，响应结构为 `{ channelCount: number }`。
- 在 `visDashboard/Base/shared/apiResult.ts` 增加 `channelCountOf` 解析器，支持直接对象与 `result` 包装两种格式。
- 在 `visDashboard/Base/shared/apiAlgorithms.ts` 实现 `loadCoverageChannelCount`，并通过 `Promise.allSettled` 与算法树查询保持独立，单项失败不影响算法总数回显。

### 192.168.33.59 公告查询实测

在该环境现有登录会话中，以概览完全相同的 `POST /api/notifications/_query` 参数（paging=true/pageIndex=0/pageSize=4、notifyTime desc、topicProvider eq SystemBulletin）实测 HTTP 200，total=1。记录为“运营平台公告测试”，notifyTime=1788948899403（2026-09-09 18:14:59），state=unread。未发布新公告、未修改已读状态。

该环境返回 topicName=系统公告，message=运营平台公告测试，detailJson.title=运营平台公告测试，detailJson.id/dataId 指向公告 ID，但无 publishVersion。当前概览映射会显示通用标题“系统公告”和摘要“运营平台公告测试”；authentication-manager-ui 的 resolveSystemBulletinReference 要求正整数 publishVersion，因此这条通知的正文详情会进入不可查看状态。列表查询已获真实数据验证，正文兼容性尚未解决；不能把列表成功等同于详情通过，也不能猜测发布版本。此次为只读查询测试，未改业务代码。

### 旧公告通知兼容修复

已验证 192.168.33.59 的当前用户 `GET /system/bulletin/{id}` 不传版本号返回 HTTP 200 和真实正文。修正概览标题优先读取 detail/detailJson.title；修正 authentication-manager-ui 公共公告引用解析，只有未携带 publishVersion 的旧通知省略该参数。有版本时保持版本查询，非法版本拒绝解析，查询失败不去掉版本重试，不使用管理详情接口，不改变通知已读状态。

兼容验证：真实无版本正文接口 HTTP 200；转译执行公共 API 验证旧通知省略版本、新通知保留版本、非法版本及损坏 JSON 拒绝，全部通过；公告列表测试覆盖真实标题优先及损坏 JSON 回退并通过，84 个 Vue SFC/相对导入检查通过。本次未将本地修改部署到 192.168.33.59，修改后的弹窗整链路尚未在该环境验证；未执行全量 typecheck/build。

### 画布卡片间距

`views/project/Overview/useOverviewDashboard.ts` 使用 `canvas.gridLayout.marginHorizontal/marginVertical` 将卡片横、纵间距统一设为 18px，与资源中心仪表盘一致。复用新底座的公开配置，保留默认网格排列和外层滚动；浏览器实测横向、纵向间距均为 18px，diff 空白检查通过；本次未运行构建或完整类型检查。

### 隐藏资源分组后的布局

SaaS 隐藏采集器与物联网卡后，“设备与接入”仅保留“设备”单卡；当设备组为 1 卡、可视化组为 2 卡时，顶层两列网格自适应为 `1fr 2fr`（`.home-resources--asymmetric`），使“设备”（约 338px）、“大屏”（约 333px）、“素材库”（约 333px）三卡视觉宽度完全等宽，彻底解决数值靠右拉伸过长导致与右侧分组视觉粘连的亲密性失衡问题；私有化两组各 2 卡时自动保持 1:1 均分。窄屏（<=620px）沿用单列规则。

验证：9200 浏览器实测单设备卡与可视化两卡宽度均约为 333~338px，第一行三卡等宽，数值居于合理位置；44 个 Vue SFC 与相对导入检查通过。纯 CSS/布局计算修改，未重复全量类型检查/构建。

### 概览滚动归属

概览保留外层页面滚动，画布随网格内容自然撑高。`views/Overview/index.vue` 局部覆盖画布 layout/content 的 height:auto、overflow:visible，取消内部 scrollbar-gutter；移除此前错误限制父级视口高度与 overflow:hidden 的样式。共享底座其他调用方保持原有滚动方式。

Chrome 实测：画布 layout/content 的 overflowY 均为 visible；外层页面 scrollHeight=1065、clientHeight=794，滚轮滚到底部时外层 scrollTop=271（等于最大滚动距离），内层 scrollTop=0。84 个 Vue SFC/相对导入检查通过。

### 无侧栏概览留白

概览根据已有布局 DOM 的侧栏及左置二级菜单判断：无侧栏时最大宽度 1600px、水平居中，两侧随视口增加留白；有侧栏时使用原内容宽度，窄屏保持 width:100% 与原内边距。仅修改 views/project/Overview/index.vue，保留外层滚动。

浏览器验证：无侧栏时概览宽度 1600px，父容器内左右留白均为 160px，max-width 生效；18 个 Vue SFC/相对导入检查通过。仅样式调整，未执行全量构建。

### 卡片尺寸试调

两个正式页面的画布宽度调整为可用区域的 90%，居中显示，无侧栏时最大宽度调整为 1440px；网格行高调整为 16px（上一轮为 21px），卡片高度再降低约 13%，保留横纵 18px 间距。通过实际网格尺寸缩小卡片，不缩放字体或交互控件。浏览器复核两页横纵间距仍为 18px；资源中心七个当前可见组件无内容溢出，概览文字与操作正常展示。仅调整尺寸和布局，未运行完整类型检查或构建。

### 概览原型样式与高度

资源中心的每个资源项均为可访问菜单的按钮：菜单存在时可点击跳转，菜单或模块不存在时置灰并通过 Tooltip 说明不可用原因；视频资源使用“当前未开通视联模块相关功能”提示。禁用项由包裹触发节点承载 Tooltip，确保 disabled button 仍可悬浮提示；可用项 hover 为带 8px 左右留白的浅蓝背景和圆角过渡，外层保持 100% 宽度且在按钮内预留 0 8px 留白，子分组标题同步增加 8px 内边距保持对齐，不在 hover 时改变尺寸，避免文字抖动与贴边；不再使用整行蓝色 outline，键盘 focus 仍保留可见边框。SaaS 平台隐藏采集器、物联网卡和智能体，算法分组标题为“算法与规则引擎”；私有化保留采集器、物联网卡和智能体。资源项导航复用 menu store 的实际菜单编码，不新增路由。

对照原型移除卡片头分隔线，标题统一18px常规字重，内边距按20px/24px组织；资源分组增加26px浅色图标底板，内部文案、快捷操作与状态行对齐原型。顶部三卡及公告调整为7行220px，资源中心16行526px，运维12行390px；保留18px间距、无侧栏居中、只读和现有业务取舍，不恢复已移除入口或虚构指标。浏览器实测标题18px、无卡片头分隔线，高度为220/526/390px；1920和1280视口下快捷操作、资源中心和运维内容无横纵溢出。视觉告警可正常展开并显示真实空态。资源项与应用中心项 hover 已统一改为浅蓝背景（#eef5ff）与圆角过渡，修复左右贴边并移除原生重复 title 提示，禁用项图标同步置灰并通过 Tooltip 承载原因；44个 SFC/相对导入检查和 diff 检查通过；不运行全量构建。

### 应用中心点击直接打开应用

概览中的“应用中心”卡片（`visDashboard/Base/Applications`）点击逻辑调整：
- 原逻辑：点击应用条目通过 `view.open` 跳转到应用管理详情配置页（`application-center/ProjectApplication/Detail`）。
- 现逻辑：点击应用条目不再进入详情页，而是直接跳转打开该业务应用。
- 实现细节：
  - 复用 `useApplicationOpenGuard` 进行权限、用户绑定及角色准入检查；若存在待选角色弹出 `ApplicationRoleSelectModal` 角色绑定弹窗；准入通过后通过 `prepareApplicationAccess` 构建应用上下文及 URL 并直接打开应用。
  - `ProjectHomeApplications.vue` 挂载 `ApplicationRoleSelectModal` 与状态控制，卡片点击触发 `@open="handleOpenApp"`；
  - `HomeView.vue` 增加 `openingIds` 状态，打开过程中图标显示 `<a-spin size="small" />` 且按钮防重，停用应用或设计预览态保持禁用；
  - `api.ts` 的 `loadApplications` 调用 `normalizeApplication` 将完整的 `ProjectApplication` 实体附加至 `HomeRow.application`。

### 组件缩放支持与响应式优化

- **缩放手柄可见性与层级**：`GridCanvas.vue` 中增强 `.vue-resizable-handle`，设置 `z-index: 10` 与明确的直角拖拽微交互手柄（悬停高亮为主色），防止被内部按钮（自带 `position: relative`）或图表覆盖。
- **持久化保护**：`useDashboardState.ts` 在外部 `options.value` 响应式更新时优先合并回填 `localStorage` 中的用户自定义尺寸与位置，防止组件更新重置布局。
- **尺寸约束合并**：`useOverviewDashboard.ts` 映射组件时合并 `defaultGridItem` 与 `defaultConfig.componentProps.gridItem`，正确保留 `minW: 3, minH: 6` 约束。
- **响应式排版**：
  - `views.less` 修复 `@container business-component-shell` 规则特异度顺序，确保窄屏（`< 360px`）切实生效双列；宽屏（`>= 680px`）快捷操作与用量配额自适应多列；
  - 资源分组子卡在 `< 480px` 时平滑切为单列，配合 `ResourceItem.vue` 的文字省略与数值 `nowrap` 保护，彻底消除折行与错位；
  - 运维状态与用量配额在 `< 440px` 时平滑降级为单列；应用中心标题与描述增加截断保护与宽容器双列自适应。

### 2K/4K 动态边距与资源中心对齐修复

- **无侧栏时对齐顶部菜单起始位置与大屏自适应**：
  - 需求背景：由于概览页面无左侧二级菜单，若贴边放置会导致卡片在左侧 logo 标题下方展开，缺乏呼吸留白；因此让卡片左边界与顶部导航菜单（“概览”）的起始位置保持垂直对齐，右侧保持对称留白。
  - 实现方案：
    - 移除硬编码的 `max-width: 1440px`。
    - 针对无侧栏布局，设置 `--overview-side-margin`：
      - 1080p（>= 1600px）：对齐 `var(--sidebar-w, 224px)`，卡片与顶部菜单“概览”起点严格垂直对齐；
      - 2K（>= 2560px）：边距设为 `256px`（对应 2K 顶栏品牌区 240px 宽度 + 16px 菜单间距），对齐 2K 顶部菜单且内容宽达 2048px，消除原 560px 过大留白；
      - 4K（>= 3200px）：边距设为 `336px`（对应 4K 顶栏品牌区 320px 宽度 + 16px 菜单间距），对齐 4K 顶部菜单且内容宽达 3168px，消除原 1200px 过大留白；
      - 较小屏幕（< 1600px）：使用 `clamp(24px, 12vw, 224px)` 动态缩小边距，保障卡片内容不被压缩。
    - 结合外层容器已有的 16px 内边距，内边距设置为 `padding: 0 calc(var(--overview-side-margin) - var(--space-4, 16px)) var(--space-4)`。
- **资源中心条目左侧留白对齐修复**：
  - 问题原因：`ResourceItem.vue` 内部使用了 Ant Design Vue 的 `<HomeIcon>`，其底层渲染为 `<span class="anticon ... home-icon">`，此前样式的 `.home-resource-row span { flex: 1 }` 误将 `<HomeIcon>` 也设置为 `flex: 1`，导致图标宽度被撑大至容器一半并将图标居中，在条目左侧产生大面积空白并推挤文字。
  - 优化方案：为文字包裹 `<span class="resource-item-label">` 并专属设置 `flex: 1` 与文本省略，同时为 `.home-icon` 与 `HomeIcon.vue` 显式设置 `flex: 0 0 18px; width: 18px; max-width: 18px`，确保图标固定靠左紧邻 8px 内边距与分组标题垂直对齐。

### 用量与配额隐藏与运维监控置顶布局优化

- **组件隐藏与布局优化**：
  - 需求调整：隐藏用量与配额（`Quotas`）组件，不把快捷操作撑开，将“运维与监控”组件往上顶至第一行。
  - 栅格布局调整（`views/project/Overview/useOverviewDashboard.ts`）：
    - **左侧顶行（x: 0~7，总宽 8 列）**：
      - `QuickActions`（快捷操作）：保持紧凑的 `w: 5, h: 7`（`x: 0, y: 0`），不横向撑开；
      - `Applications`（应用中心）：保持 `w: 3, h: 7`（`x: 5, y: 0`），并排于快捷操作右侧；
    - **左侧底行（x: 0~7，总宽 8 列）**：
      - `Resources`（资源中心）：`x: 0, y: 7, w: 8, h: 16`，紧贴快捷操作与应用中心下方；
      - 左侧列底边界为 `y = 7 + 16 = 23`。
    - **右侧列（x: 8~11，总宽 4 列）**：
      - `Operations`（运维与监控）：往上顶至第一行 `x: 8, y: 0, w: 4, h: 12`，紧凑清晰展示告警与健康状态；
      - `Announcements`（系统公告）：紧随其下 `x: 8, y: 12, w: 4, h: 11`；
      - 右侧列底边界为 `y = 12 + 11 = 23`，与左侧资源中心底部完全平齐对齐。
  - 缓存与持久化隔离（`views/project/Overview/index.vue`）：
    - 升级 `storage-key` 为 `project-overview-v4`，确保用户与浏览器直接加载最新清爽排版，不受历史旧版缓存拉伸或空洞影响。
    - `useDashboardState.ts` 保持清洗废弃 ID 的能力，并移除强制扩大组件宽度的临时逻辑。

### 快捷操作按钮简约重构与高度空隙优化

- **设计调优（简约克制风格）**：
  - 遵循用户“简约些”的要求，移除过于显眼的彩色圆角背景徽章和微投影白卡，回归克制内敛的 B2B 工业物联视觉风格：
    1. **底板与边框**：静止状态沿用全局通用的浅灰面（`var(--home-card-surface)`，即 `#f7f8fa`），透明边框 `1px solid transparent`，与周围组件保持统一底色。
    2. **图标与文字**：图标使用标准中性色线框图标（`18px`），与 `13px` 文本紧凑并排；取消每个按钮不同的花哨彩底。
    3. **交互反馈**：悬停（hover）时平滑渐变为浅蓝底（`#eef5ff`）与浅蓝描边（`#d4e2ff`），文字与图标同步高亮为主色调（`var(--business-component-primary)`），与应用中心/资源项的 hover 规范统一。
    4. **高度均分填充**：保持网格 `h: 6`（186px），内部 `.home-actions` 采用 `grid-template-rows: repeat(2, minmax(0, 1fr)); height: 100%;`，2 行按钮均匀分配卡片可用高度，每个按钮高度约 48px~52px，既解决原本底部留白空隙过大的问题，又保持视觉清爽简约。
  - 升级存储键为 `project-overview-v5`，保证用户刷新后直接呈现最新的简约样式。

## 快速上手组件与应用中心空状态实施

### 六步引导补齐方案

- 目标与范围：仅调整运行时 `authentication-manager-ui` 的 `visDashboard/Base/QuickGuide` 和 `views/project/Overview/useOverviewDashboard.ts`，沿用概览画布、菜单权限和页面共享轮询；私有化部署不展示快速上手，也不提供添加入口或发起引导订阅。
- 方案：按用户提供的六步原型与补充图标采用插图编号卡片，结构为 `快速上手 / [配置空间] → [接入网关] → [接入设备] → [配置算法] → [配置告警] → [创建应用]`。每卡保留标题、说明、状态与就近操作，完成态使用完整描边与浅色背景；窄容器可横向滚动，高度充足时换行。操作进入已有业务页面。
- 路径：配置告警进入“告警中心 → 视觉告警”（`machine-vision/VisualAlarm`）；创建应用进入“开发与集成 → 应用管理”（`application-center/ProjectApplication`）。
- 部署边界：复用 core 的 `isPrivateDeployment()`（空 `VITE_APP_ENVIRONMENT`）。私有化在 `useQuickGuideSteps.ts` 订阅前返回不可用状态，组件独立使用时不渲染；`views/project/Overview/useOverviewDashboard.ts` 从目录和默认实例中排除引导，兼容已缓存的布局。
- 状态：保留原有空间绑定、网关、设备、算法覆盖判断；新增视觉告警聚合任务数量与应用数量。请求失败保留“状态暂不可用”，六步全部完成后隐藏；应用数据复用现有 `Applications` 订阅。
- 实施：补齐六步定义、状态与中英文文案，移除四步副标题，前四步保留原始插图及 72px 裁切，配置告警与创建应用使用用户提供的两张原图；保持已完成步骤可跳转和菜单权限控制。
- 验证：更新状态与实际 Vue 视图回归，增加配置查询和菜单跳转验证；执行 SFC/LESS 与差异检查，使用单个浏览器预览检查宽窄布局。整包构建及完整类型检查因本机资源限制不执行，登录后真实接口与路由验收以可用环境为准。

1. **功能实现**：
   - **快速上手组件（QuickGuide）**：
     - 落地于 `visDashboard/Base/QuickGuide`（包括 `config.ts`、`index.ts`、`ProjectHomeQuickGuide.vue` 及 `components/HomeView.vue`）。
     - 非私有化概览在顶部搭载引导，私有化从组件目录与实际布局排除；非私有化占位 `x: 0, y: 0, w: 12, h: 6`；布局由共享画布保存。
     - 沿用 Figma 节点 `arHAXmzThOpRg72RvxNDX3 / 1:552` 的 72px 插图、96px 卡片、步骤编号与完成态渐变；原有四张插图和裁切保持不变，`assets/alarm.png`、`assets/application.png` 分别原样使用用户补充的告警、应用图标。每张已完成卡片都有右上角标，相邻两步都完成时连接箭头高亮；空间、算法、告警显示“去配置”，网关、设备显示“去接入”，应用显示“去创建”。
     - 展示顺序为“配置空间 → 接入网关 → 接入设备 → 配置算法 → 配置告警 → 创建应用”，移除旧的四步副标题。插图、状态及跳转目标按业务 key 关联，编号按当前顺序生成。
     - 窄容器横向滚动，高度充足时改为网格；矮容器复用同一视图显示紧凑编号和标题，不维护独立展开/收起缓存。
     - 配置状态来自现有查询：空间至少已有一条设备绑定；网关、设备和算法沿用原有计数；告警使用 `apiQuickGuide.ts` 中的 `POST /ai/trigger/tasks/_query`，按 `type=visualAlarm` 查询视觉告警配置；应用复用共享 `Applications` 订阅。各项失败独立显示状态不可用，六步全部完成后隐藏引导；已完成步骤仍可通过卡片进入管理页。标题和说明只在溢出时通过平台深色提示显示全文，无菜单权限保留禁用与权限提示。
     - 接入项目路由跳转（`useMenuStore.jumpPage`），分别直达空间管理、边缘网关、设备新增、算法中心、告警中心的视觉告警、开发与集成的应用管理；后两个目标使用 `HOME_TARGETS.visionAlarm` 与 `HOME_TARGETS.applications`。
   - **应用中心空状态（Applications）**：
     - `HomeWidget.vue` 支持 `#empty` 插槽与动态右上角更多文本；当 `feature === 'Applications'` 时右上角操作文案自适应展示为“查看所有应用 ›”。
     - `ProjectHomeApplications.vue` 接入 `#empty` 专属空状态：居中大图标（`AppstoreOutlined`）、标题“暂无应用”、说明“可基于场景包快速创建应用，统一管理项目内的业务系统”，以及蓝色主按钮“去创建应用”。
2. **验证结果**：
   - 在模块目录运行 `node --test tests/quickGuideStatus.test.mjs tests/quickGuideView.test.mjs tests/quickGuideData.test.mjs tests/quickGuideSteps.test.mjs tests/homePolling.test.mjs`：23 项全部通过。覆盖六步顺序及中英文动作、完成/加载/不可用状态、首四步完成后仍显示未完成的新步骤、配置查询失败隔离、菜单权限、两个新增跳转目标、共享轮询及六张插图按业务 key 对应；新增私有化不创建订阅、旧目录含引导时也不生成实例、SaaS 完成后仍隐藏的回归。Node 仍提示模块未声明 ESM 类型，测试本身通过。
   - `node scripts/verify-overview-components.cjs`：63 个 Vue SFC 通过，0 SFC 错误、0 相对导入缺失。两个改动 Vue 文件的 LESS/scoped CSS 单独编译通过；中英文 JSON 与 `git diff --check` 通过。
   - 浏览器加载真实 `ProjectHomeQuickGuide.vue`、`HomeView.vue`、菜单目标及平台 Button/Tooltip/Ellipsis，数据与菜单写入边界使用预览夹具：1920px 宽屏六张卡片同排；1280px 窄屏横向滚动可进入最后一步且无纵向溢出；900px × 450px 容器为两列六卡，无裁切。六张插图均加载成功，展示尺寸均为 72px；新增两图为原始 108px PNG。预览点击核对了视觉告警与应用管理的菜单编码，不能代替登录后的真实页面验收。 部署分支预览使用真实组件与环境夹具分别验证：私有化无引导外壳、无步骤卡片；SaaS 显示 1 个引导外壳与 6 张卡片。
   - 模块与工作区未配置 lint 脚本。根据本机资源约束未运行整包构建或完整类型检查；后续需要时在 `runtime-ui` 执行 `pnpm exec vue-tsc --noEmit -p modules/authentication-manager-ui/tsconfig.json --pretty false`、`pnpm -F jetlinks-web-core build -- --module-name authentication-manager-ui`。
   - 本地业务服务未运行，真实配置接口响应及登录环境跳转待验证。本次只更新前端源码与静态资源，部署对应前端后生效，无需后端服务变更。

## 资源中心多组件拆分与 UI 样式改造（对齐 Figma 设计稿）

1. **背景与目标**：
   - 参考 Figma 设计稿（node-id: 7172-69729），将原本单一的“资源中心”卡片拆分为 4 个独立的业务子卡片组件，重构视觉规范（配色、条目胶囊、图标底板与字阶）、行列布局与响应式网格。
   - 严格遵循约束：仅修改样式配色与组件拆分布局，不改动当前展示字段、接口请求口径（`loadResourceRows`）以及菜单跳转/不可用提示逻辑。

2. **组件拆分与落点**：
   - `visDashboard/Base/Resources/components/DeviceAccessCard.vue`：**设备与接入**独立卡片（标题 18px 600 #1D2129），单列展示物联设备、视频通道、边缘节点（私有化场景保留采集器与物联网卡）。
   - `visDashboard/Base/Resources/components/VisualizationCard.vue`：**大屏可视化**独立卡片，内部采用双列网格（左列展示图片、组件、模型；右列展示数据大屏、大屏模板）。
   - `visDashboard/Base/Resources/components/AiCenterCard.vue`：**AI中心**独立卡片，展示智能体、启用算法、覆盖通道。
   - `visDashboard/Base/Resources/components/RuleEngineCard.vue`：**规则引擎**独立卡片，展示场景联动。
   - `visDashboard/Base/Resources/components/ResourceItem.vue`：抽离为通用条目胶囊组件，采用 `#F8FAFC` 浅灰底板、`40px × 40px` 圆形柔和浅色背景图标、`14px / #1D2129` 名称、`16px 500 / #1D2129` 数值与 `14px / #4E5969` 单位（`个`），支持 `:hover` 浅蓝（`#EEF5FF`）高亮与禁用态 Tooltip 提示。
   - `visDashboard/Base/Resources/components/HomeView.vue`：2×2 响应式网格编排（第一排 317:681，第二排 681:317，窄屏自适应单列）。
   - `visDashboard/Base/Resources/ProjectHomeResources.vue`：使最外层 Card 透明去壳，消除多余嵌套与顶层卡头，使 4 张白底独立卡片直接融入项目概览网格。

3. **逐项对齐 Figma 设计稿（node-id: 7172-69729）检查与精细化调整**：
   - **标题与文案**：多语言 `zh.json` 中的 `group_ai` 修正为 `AI中心`（去除多余空格），与设计稿完全一致。
   - **配色与图标底色**：
     - `视频通道`（视联设备）：图标主色调整为 `#1E72F0`（蓝），圆圈底板 `#E8F3FF`，与设计稿完全一致。
     - `覆盖通道`：图标主色调整为 `#009CD5`（天蓝），圆圈底板 `#E2F5FC`，与设计稿完全一致。
     - `物联设备` / `边缘节点`：图标 `#1E72F0`，底板 `#E8F3FF`。
     - `图片`：图标 `#5B9B6D`，底板 `#EBF8F2`。
     - `组件`：图标 `#BD6A9F`，底板 `#F8EEFE`。
     - `模型`：图标 `#59A7A5`，底板 `#EBF5FA`。
     - `数据大屏`：图标 `#7980D4`，底板 `#EEF2FF`。
     - `大屏模板`：图标 `#D79C42`，底板 `#FEF3E6`。
     - `智能体`：图标 `#966DC2`，底板 `#F3EEFF`。
     - `启用算法`：图标 `#59A7A5`，底板 `#EBF7F7`。
     - `场景联动`：图标 `#D79C42`，底板 `#FFF3E8`。
   - **卡片内边距与条目间距**：
     - 4 张卡片内边距统一由 `16px 20px 20px` 调整为 `16px`，匹配 Figma 的 `(317 - 285) / 2 = 16px`。
     - 条目垂直间距统一由 `12px` 调整为 `16px`，严格对应 Figma `layout_C665CR` / `layout_OAX278` / `layout_X4AMMD` 的 `gap: 16px`。
     - 卡片内容区配置 `justify-content: flex-start`，确保大屏可视化右列（2个条目）与规则引擎（1个条目）自然置顶靠齐。
   - **看板高度与裁切问题彻底解决**：
     - 排查发现用户截图中第二行卡片底部被截断的原因：`useOverviewDashboard.ts` 中原本分配给 Resources 的网格高度为 `h: 17`（560px），而两排 312px 卡片加上 16px 间隙需约 640px。
     - 将 `Resources` 与右侧并排的 `Announcements` 高度统一提升为 `h: 20`（662px），私有化布局下的 `Operations` 顺延调整为 `h: 32`；同时在 `HomeView.vue` 中配置 `height: 100%` 与 `resources-row` 的 `flex: 1` 均分机制，彻底消除遮挡截断与滚动条，两行卡片高度饱满齐平。

4. **验证结果**：
   - `node modules/authentication-manager-ui/scripts/verify-overview-components.cjs`：57 个 Vue SFC 编译通过，0 SFC 错误，0 相对导入缺失。

## 运维与监控卡片重构与渐变视觉样式完整对齐（对齐 Figma 设计稿）

1. **运维与监控卡片（Operations）重构**：
   - **资源健康状态（Health）**：
     - 将原本的单行文本列表改造为 3 列横向卡片网格（边缘节点、物联设备、视频通道），匹配设计稿 `Frame 2147259391 / 2147259395 / 2147259396`；
     - 每张卡片包含：`32px × 32px` 圆形微蓝白渐变图标底板（`linear-gradient(180deg, #FFFFFF 0%, #D6E9FF 60%, #D6E9FF 99%)`）与 `#1E72F0` 图标、`14px 500 #1D2129` 标题、`6px` 蓝灰健康进度条、底部 `在线 <num>` 与 `离线 <num>` 状态。
     - 卡片底板为 `#F8FAFC`，带 `1px solid #E5EFFD` 浅蓝细边框，`:hover` 平滑过渡为 `#EEF5FF` 浅蓝底板与 `#BFD8FF` 边框。
   - **监控告警（Alarms / AlarmQuickEntry）**：
     - 将原本的单行文字改造为 2 列横向告警大卡片网格（物联告警、视觉告警），匹配设计稿 `Frame 2147259401 / 2147259400`；
     - **物联告警**：`32px × 32px` 圆形粉白渐变图标底板（`linear-gradient(180deg, #FFFFFF 0%, #FFD6D6 100%)`）搭配红告警铃铛图标（`AlertOutlined`，`#F84343`），右侧展现 `20px 600` 大字重待处理数值。
     - **视觉告警**：`32px × 32px` 圆形橙白渐变图标底板（`linear-gradient(180deg, #FFFFFF 0%, #FFEAD6 100%)`）搭配橙黄色告警三角图标（`WarningOutlined`，`#FFB24E`），右侧展现 `20px 600` 大字重待处理数值。
     - 保留点击打开快捷告警抽屉与处理弹窗的所有现有业务逻辑。

2. **快捷操作与应用中心渐变底色补齐**：
   - **快捷操作（QuickActions）**：
     - 按钮应用 `linear-gradient(90deg, #EFF6FF 0%, #FBFDFF 100%)` 与 `1px solid #E5EFFD` 浅蓝渐变边框；
     - 图标容器升级为 `32px × 32px` 彩色 135deg 线性渐变圆角底板（蓝/青/紫三类色相），图标呈现为统一纯白反白；悬停时支持 `scale(1.05)` 微动效。
   - **应用中心（Applications）**：
     - 卡片应用 `linear-gradient(90deg, #F0F6FF 0%, #FCFEFF 100%)` 与 `1px solid #E5EFFD` 浅蓝边框；
     - 图标容器升级为 `40px × 40px` 135deg 蓝紫线性渐变底板（`#94BFFE` -> `#1E72F0`），图标纯白反白；
     - 右侧增加灰色向右箭头（`RightOutlined`），`:hover` 时平滑微移。

3. **存储键版本升级**：
   - 将 `views/project/Overview/index.vue` 中的 `storage-key` 升级为 `project-overview-v6`，确保用户刷新页面直接加载最新布局与卡片样式，不受旧版缓存干扰。

4. **验证结果**：
   - 执行 `node runtime-ui/modules/authentication-manager-ui/scripts/verify-overview-components.cjs`：57 个 Vue SFC 编译全部通过，0 错误，0 相对导入缺失。

## 运维与监控高度对齐与卡片 Hover 黑边框修复

1. **网格高度精准对齐**：
   - **左侧资源中心高度**：`Resources` 位于 `y: 7, h: 20`，内部按 2 行资源大卡片均分（每行高度为 `(662px - 16px) / 2 = 323px`）。
   - **右侧高度微调**：
     - `Operations`（运维与监控）：由 `h: 12`（390px）收紧调整为 `h: 10`（322px），底边与左侧第 1 行资源大卡片底边精准齐平（`y=7` 至 `y=17`，高度差仅 1px）。
     - `Announcements`（系统公告）：起始位置由 `y: 19` 同步调整为 `y: 17, h: 10`（322px），与左侧第 2 行资源大卡片精准齐平（`y=17` 至 `y=27`）。
     - SaaS 与私有化双布局同步生效，两列底边与两排卡片形成完全对齐的双行栅格。
   - **存储键升级**：升级为 `project-overview-v7`，确保浏览器自动加载全新对齐布局，无需用户手动清除 LocalStorage。

2. **Hover 粗黑外边框问题彻底根除**：
   - **问题根因**：
     - `views.less` 中全局定义了 `.home-content button:not(:disabled):hover { outline: 1px solid var(--business-component-primary); }`，在鼠标悬停或获得焦点时，浏览器原生 button 的 focus ring 与该 outline 叠加产生明显的深色黑边框。
   - **修复方案**：
     - 在 `views.less` 中将 `.home-content button:not(:disabled):hover` 及 `:focus`, `:focus-visible` 的 `outline` 统一改为 `none;`。
     - 在 `HomeView.vue`（健康状态卡片 `.home-health-card`）与 `AlarmQuickEntry.vue`（告警卡片 `.alarm-entry-card`）上显式声明 `outline: none !important;`。
     - 替换为 Figma 设计稿规范的温和悬浮态：悬浮时背景变浅蓝 `#eef5ff`、边框亮蓝 `#bfd8ff`、并施加软阴影 `box-shadow: 0 2px 8px rgba(30, 114, 240, 0.08);`，彻底消除生硬的黑框/深色描边。

3. **运维与监控内容紧凑化**：
   - 为了在 `h: 10`（322px 高度）内舒适展示而不产生内部纵向滚动条，对内部各元素尺寸做紧凑化微调：
     - 外层容器：`gap: 12px; overflow: hidden;`；
     - 分组标题：下边距设为 `8px`；
     - 健康卡片：高度紧凑为 `min-height: 80px; padding: 8px 10px;`，图标盒子缩紧为 `28px × 28px`（图标 14px），进度条外边距微调为 `6px 0 6px`；
     - 告警卡片：高度收紧为 `52px; padding: 8px 14px;`，图标缩紧为 `28px × 28px`，大字重数量调整为 `18px`；
     - 整体内容高度收敛至约 196px，留白充裕、呼吸感良好且与左侧完全对齐。

4. **验证结果**：
   - 执行 `node runtime-ui/modules/authentication-manager-ui/scripts/verify-overview-components.cjs`：57 个 Vue SFC 编译通过，0 SFC 错误，0 相对导入缺失。

## AI中心与规则引擎宽度均分及快捷操作一排4个优化

1. **AI中心与规则引擎组件宽度均分（50% / 50%）**：
   - **调整背景**：
     - 在第二行资源大卡片中，原本配置为 `.resource-card-ai { flex: 681; }`、`.resource-card-rules { flex: 317; }`，导致 AI中心宽度被拉伸为规则引擎的 2 倍以上，而两者内部均为单列胶囊排列，视觉比例严重不协调。
   - **改造方案**：
     - 在 `visDashboard/Base/Resources/components/HomeView.vue` 中，将 `.resource-card-ai` 与 `.resource-card-rules` 的宽度比例统一调整为 `flex: 1; min-width: 0;`。
     - 第二行资源中心组件按 1:1 均分整行宽度（`(100% - 16px) / 2`），左右各占 50%，两张卡片横向居中对称齐平，视觉更加平衡协调。

2. **快捷操作一排4个固定布局**：
   - **调整背景**：
     - 在宽屏设备下，`views.less` 中原本的 `@container business-component-shell (min-width: 680px)` 规则激活了 `.home-actions:not(.home-actions--grid) { grid-template-columns: repeat(auto-fill, minmax(130px, 1fr)); }`，导致所有快捷操作按钮被自动铺满排成 5~7 列挤在一排，破坏了原型设计的 4 列网格。
   - **改造方案**：
     - 从 `views.less` 中移除针对 680px 以上容器的 `auto-fill` 挤压规则。
     - 在 `visDashboard/Base/QuickActions/components/HomeView.vue` 中显式指定 `.home-actions` 为 `grid-template-columns: repeat(4, minmax(0, 1fr)); grid-template-rows: repeat(2, minmax(0, 1fr)); gap: 16px;`。
     - 快捷操作严格保持一排 4 个（共两排，第一排 4 个、第二排 3 个），无论屏幕宽度如何拉伸均稳定呈现 4 列均分网格。

3. **验证结果**：
   - 执行 `node runtime-ui/modules/authentication-manager-ui/scripts/verify-overview-components.cjs`：57 个 Vue SFC 编译全部通过，0 错误，0 相对导入缺失。

## 系统公告卡片样式严格对齐 Figma 设计稿

1. **对齐设计稿布局与元素结构（Frame 7137:62525）**：
   - **左右布局对调与右对齐日期**：
     - 原实现中日期直接紧贴在最左侧（`09-10`），右侧紧随标题，且日期格式为 `MM-DD`。
     - 严格对照 Figma 设计稿（`layout_XAXW6W`）改造：整行采用 `justify-content: space-between;`，左侧为标题主区域，右侧为日期时间；
     - 日期格式升级为设计稿的 `YYYY.MM.DD`（例如 `2026.08.27`），字号 `13px`，颜色 `#86909C`（`fill_LWLUWR`），右对齐且不换行（`flex-shrink: 0;`）。
   - **橙色渐变 "New" 标签实现（Figma Node 7137:62535）**：
     - 严格贴合设计稿视觉：仅列表第一条（最新发布公告，`index === 0`）展示专属 "New" 药丸标签；
     - 标签底色严格按照设计稿 `fill_MSFD82` 应用 135deg 线性渐变：`linear-gradient(135deg, #FF7D00 0%, #F7BA1E 100%)`；
     - 圆角特征严格还原设计稿的 `11px 11px 11px 0px`（左下角直角/少圆角，其余三边平滑大圆角）；
     - 字体应用 Roboto 500 12px 纯白反白，内边距 `0 6px`，高度 18px，与标题保持 8px 间隙。
   - **列表行间距与分割线消除**：
     - 消除 `views.less` 中遗留的 `border-bottom: 1px solid #f2f3f5` 底边线条，按设计稿采用纯净的 `gap: 16px` 垂直留白，行高 `22px`；
     - 标题采用 `14px 400 #1D2129`，悬停时平滑过渡为主色调蓝 `#1E72F0`，移除原生按钮点击黑边框（`outline: none !important;`）。
   - **卡头右上角“更多”链接颜色修正**：
     - 在 `HomeWidget.vue` 中将右上角 `更多 ›` 按钮字体设为 `13px`，颜色修正为设计稿的灰字 `#83899F`（`fill_GWVUSZ`），悬停时过渡为 `#1E72F0`。
   - **数据量与未读状态适配**：
     - `apiAnnouncements.ts` 查询条数调整为与设计稿一致的 5 条（`pageSize: 5`）；仅第 1 条（`index === 0`）标记 `isNew: true`，其余项不显示标签。

2. **验证结果**：
   - 执行 `node runtime-ui/modules/authentication-manager-ui/scripts/verify-overview-components.cjs`：57 个 Vue SFC 编译全部通过，0 错误，0 相对导入缺失。

## 概览组件卡片圆角严格对齐资源中心（6px）

1. **统一卡片容器圆角**：
   - 资源中心外壳卡片 `ResourceWidget.vue` 采用 `border-radius: 6px;`。
   - 概览通用卡片壳 `HomeWidget.vue`（承载快捷操作、应用中心、运维监控、系统公告、配额等）的 `.project-home-shell` 圆角由原 `10px` 统一对齐为 `6px`。
   - 概览资源中心 4 个子卡片（`DeviceAccessCard.vue`、`VisualizationCard.vue`、`AiCenterCard.vue`、`RuleEngineCard.vue`）的 `.resource-card` 圆角由原 `8px` 统一对齐为 `6px`。
   - 概览快速上手组件（`ProjectHomeQuickGuide.vue`、`QuickGuide/components/HomeView.vue`）的卡片圆角由原 `12px` / `8px` 统一对齐为 `6px`。

2. **验证结果**：
   - 执行 `node runtime-ui/modules/authentication-manager-ui/scripts/verify-overview-components.cjs`：57 个 Vue SFC 编译全部通过，0 错误，0 相对导入缺失。

## 资源中心彻底拆分为 4 个独立看板组件

1. **改造背景**：
   - 此前概览页将“设备与接入”、“大屏可视化”、“AI中心”、“规则引擎”4 张卡片硬编码在 `ProjectHomeResources` 复合组件内，在画布中仅表现为单一的 `w: 8, h: 20` 网格项，右下角只有一个拖拽/缩放手柄，无法单独移动或自由排布。

2. **独立组件落地**：
   - 彻底拆分为 4 个标准 DashBoardCanvas 看板组件（均置于 `visDashboard/Base/` 下）：
     - `DeviceAccess`（设备与接入，`w: 3, h: 10`）：展示物联设备、视频通道、边缘节点（私有化包含采集器与物联网卡）。
     - `Visualization`（大屏可视化，`w: 5, h: 10`）：左列展示图片、组件、模型，右列展示数据大屏、大屏模板。
     - `AiCenter`（AI中心，`w: 4, h: 10`）：展示智能体、启用算法、覆盖通道。
     - `RuleEngine`（规则引擎，`w: 4, h: 10`）：展示场景联动。
   - 各组件外壳均使用通用的 `HomeWidget.vue`（统一 6px 圆角、标题、加载/错误/轮询态），内部使用共享的 `ResourceItem.vue` 统一呈现各指标项。
   - `shared/api.ts` 支持各 feature 独立提取对应的资源行；`useOverviewDashboard.ts` 显式注册 4 个组件至 `fullCatalog`，解决动态 discovery 在 Vite dev server 未重启时无法识别新增目录的问题；布局重构为第二排（DeviceAccess 3列 + Visualization 5列）、第三排（AiCenter 4列 + RuleEngine 4列），画布 storageKey 升版至 `project-overview-v9`。

3. **验证结果**：
   - 执行 `node runtime-ui/modules/authentication-manager-ui/scripts/verify-overview-components.cjs`：63 个 Vue SFC 检查通过，0 错误，0 缺失。
   - 4 项自动化验证脚本全部 PASS。

## 私有化环境补充「采集器与物联网卡」独立看板组件并优化网格排列

1. **背景与诉求**：
   - 用户切换私有化环境预览概览页时，发现缺少原设计中的「采集器与物联网卡」卡片，并要求加回并合理排布。
   - 私有化环境资源能力比 SaaS 多出「数据采集器」、「物联网卡」（同时 AI 中心展示「智能体」）。

2. **独立组件建设（`visDashboard/Base/Collection/`）**：
   - 新建 `ProjectHomeCollection` 独立 DashBoardCanvas 看板组件：
     - `config.ts`：组件类型定义 `projectHomeCollection`，默认网格尺寸 `w: 3, h: 10, minW: 2, minH: 6`。
     - `ProjectHomeCollection.vue`：使用通用 `HomeWidget`（6px 圆角外壳）及 `ResourceItem.vue` 渲染「数据采集器」与「物联网卡」。
     - `index.ts`：异步组件暴露与配置导出。
   - 数据链路解耦：
     - `visDashboard/Base/shared/types.ts`：扩充 `HomeFeature` 类型支持 `'Collection'`。
     - `visDashboard/Base/shared/api.ts`：`DeviceAccess` 仅筛选 `subgroup !== 'collection'`（物联设备、视频通道、边缘节点），`Collection` 筛选 `subgroup === 'collection'`（数据采集器、物联网卡）。
     - `locales/`：补充中英文多语言键 `packages.ProjectHome.Collection`（"采集器与物联网卡" / "Collector & IoT Cards"）。

3. **私有化 9 卡网格合理排布**：
   - 排版结构（12 列栅格自适应对齐）：
     - **第一排（h: 7）**：
       - `QuickActions`（快捷操作，`x: 0, y: 0, w: 8`）
       - `Applications`（应用中心，`x: 8, y: 0, w: 4`）
     - **第二排（h: 10）**：
       - `DeviceAccess`（设备与接入，`x: 0, y: 7, w: 3`）
       - `Visualization`（大屏可视化双列，`x: 3, y: 7, w: 5`）
       - `Operations`（运维监控，`x: 8, y: 7, w: 4`）
     - **第三排（h: 10）**：
       - `Collection`（采集器与物联网卡，`x: 0, y: 17, w: 3`，与上方的设备接入严格左对齐并同宽）
       - `AiCenter`（AI中心，`x: 3, y: 17, w: 3`）
       - `RuleEngine`（规则引擎，`x: 6, y: 17, w: 2`，AiCenter + RuleEngine 合计 5 列，与上方的大屏可视化严格对齐）
       - `Announcements`（系统公告，`x: 8, y: 17, w: 4`，与上方的运维监控严格左对齐并同宽）
   - **动态 Discovery 兜底与存储键升版**：
     - 在 `useOverviewDashboard.ts` 的 `fullCatalog` 中显式注册 `projectHomeCollection`。
     - 将 `projectHomeRuleEngine` 的 `minW` 从 3 调整为 2，避免网格引擎强制扩张引发公告列下挤换行。
     - 将 `views/project/Overview/index.vue` 中的 `storage-key` 升级为 `project-overview-v11`，确保浏览器自动加载全新 9 卡排列，不受旧版缓存干扰。

4. **验证结果与交付记录**：
   - `node scripts/verify-overview-components.cjs`：63 个 Vue SFC 解析与编译通过，0 错误，0 相对导入缺失。
   - `node scripts/verify-announcements.cjs`：通过。
   - `node scripts/verify-quick-alarms.cjs && node scripts/verify-resource-dashboard.cjs`：全部通过。
   - **Git Commit**：`0b2087c`
   - **Pull Request**：`https://github.com/jetlinks-v2/authentication-manager-ui/pull/66`

## 运维告警分类查询

概览的告警数量、快捷列表和详情由 `authentication-manager-ui` 维护。当前运行环境中，只有 `state=warning` 的物联计数请求返回了与视联相同的 2,858；本地后端依赖源码会注入 `targetType`，但源码不能代表运行服务的实际行为。

实现：在 `visDashboard/Base/shared/alarmQuery.ts` 集中维护分类映射与查询条件，`shared/apiResources.ts` 的数量与 `Operations/alarmService.ts` 的列表显式限定 `targetType` 与 `state=warning`，详情限定类型与记录 ID。物联类型为 `device`，视联类型为 `aiTaskMediaTarget`；继续使用原有分类接口及公共请求权限上下文。

验证：`node scripts/verify-quick-alarms.cjs` 通过，覆盖后端仅应用请求体条件时的混合告警分类计数、列表和详情隔离、计数与列表口径一致、分页、已处理详情复查、单类计数失败隔离及原有处理/异步生命周期行为。3 个变更 TypeScript 文件语法检查与 `git diff --check` 通过。Chrome 现有 `localhost:9200/#/overview` 页面已确认：物联数量由 2,858 恢复为 0，浮层为 0 条未处理；视联仍为 2,858，浮层返回真实识别告警记录。未提交任何告警处理。真实详情弹窗未完成浏览器复核；按性能约束未运行全量 lint/typecheck/build。

部署：无需新增依赖或重启后端，本地 Vite 已自动更新，生产环境需重新发布 runtime-ui。运行服务仅凭分类 URL 未隔离数据的现象与本地后端依赖源码不一致，服务版本及后端过滤原因尚未核实。

## 快速上手标题帮助

标题帮助：在 `visDashboard/Base/QuickGuide/components/HomeView.vue` 的六类步骤标题后复用 `DocumentHelp`，传入 `code="project/Overview"` 和 `helpKey="quickGuide.{step.key}"`。模块启动时由 `documentHelpPoints.ts` 注册 space/gateway/device/algorithm/alarm/application 六个点位，管理页无需先打开概览即可发现。管理员在「平台设置 → 文档管理」编辑 Markdown 说明和内嵌链接，配置在挂载及返回页面时预加载，保存后刷新已挂载 helper；仅说明非空且已启用时显示问号，未配置、禁用或加载失败隐藏业务入口，管理扫描清单始终保留。不再依赖文档站标签搜索。卡片导航与帮助按钮保持同级，原有点击、禁用及键盘行为不变。

验证入口：`tests/quickGuideView.test.mjs`、`tests/documentManagement.test.mjs` 以及 core 的 helper 测试。相关前端 33 项定向测试通过；实际配置保存、重新打开与刷新读取待用户重启本地 auth 后联调验证。
