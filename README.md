# Authentication Manager UI

## 第三方登录 · 外部通讯录与同步用户

「第三方登录」配置渠道如何访问外部通讯录，「用户管理 → 批量操作 → 同步用户」决定预创建或绑定哪些账号。OAuth2/OIDC 渠道的外部通讯录默认关闭。`provider` 为空或 `default` 时使用默认 HTTP 同步，按 SCIM 2.0 解析，也可配置其他响应格式。

### 渠道配置与保存顺序

`system/ThirdPartyLogin/Save`（`views/system/ThirdPartyLogin/Save/index.vue`）沿用 `system/ThirdPartyLogin:save`。新增沿用列表所选登录方式，未指定时默认 OAuth2。保存时校验各分区并定位错误，取消不提交。`Save/sections.ts` 分开处理「账号绑定规则」和「默认权限分配」：关闭首次登录自动建号后保留前缀和密码草稿但不校验，默认角色和所属组织可用于同步预填；开启时默认角色必填，所属组织选填。

`views/system/ThirdPartyLogin/useThirdPartyLogin.ts` 通过 `api/system/thirdPartyLogin.ts` 随应用一次读写 `ApplicationEntity.sso.userSync`。用户同步与默认密码、自动建号等同属单点登录扩展配置，不新增表。应用响应可能含同步密钥；页面只显示是否已配置，不应记录完整响应。渠道摘要不含密钥。

1. `components/UserSyncFields.vue` 使用独立完整地址。启用后必填用户接口 `usersUrl`，打开组织或角色开关后分别必填 `groupsUrl`、`rolesUrl`。使用 HTTPS；开发环境的私网 IPv4 HTTP 还需服务端放行。页面不推导路径。
2. 默认复用单点登录凭据（OIDC 免密除外）。也可选择独立 OAuth2、Bearer、查询参数令牌或请求头令牌。后两种需填写 `tokenParamName`（例如 `access_token` 或 `X-Api-Key`），只允许 `[A-Za-z0-9_.~-]+`，请求头还禁止 `Host`、`Content-Length` 等保留名称。令牌值填在密码框，不写入地址。
3. `model.ts` 的列表和编辑模型只保留 `hasSecret`，预览和保存都不回传已存密钥。鉴权方式不变且各启用接口与原地址同源（协议、主机、有效端口相同）时，留空沿用密钥；跨源或切换独立鉴权方式须重新输入。关闭已有配置时只停用，不提交本次未保存的编辑。

组织、角色、成员地址均可点击标签或按回车追加公共静态变量、`{page}` 和 `{pageSize}`。仅成员地址可用 `{keyword}` 和已开启的组织、角色接口导出的变量。三处自定义变量名须匹配 `^[A-Za-z][A-Za-z0-9_]*$`、全局唯一且不能使用 `page`、`pageSize`、`keyword`，固定值或响应字段路径必填。探测组织、角色列表时无需先填完导出变量。

`groupId`、`roleId` 不再自动提供，已有模板需显式声明。例如 Gitee 组织地址填 `https://gitee.com/api/v5/user/orgs`，组织标识映射为 `login`，另添加导出变量 `groupId`，字段路径填 `login`。成员地址填 `https://gitee.com/api/v5/orgs/{groupId}/members?page={page}&per_page={pageSize}`，用户名映射为 `login`、姓名映射为 `name`。列表路径留空时使用 SCIM `Resources` 或根数组，也可填写 `data.list` 等点分路径。用户唯一标识需与登录返回值一致。「测试连接并预览」不保存配置。

**变量验证**：第三方登录与用户同步七个定向 Node 测试文件 148/148 通过，覆盖列表独立探测、成员样本、预览、保存与三语文案。`CHROME_CHANNEL=chrome node --test --test-name-pattern='user sync variable insertion' tests/thirdPartyPreProvision.browser.mjs` 通过 1/1，验证三个地址的标签点选、回车插入与开关联动。浏览器使用模拟接口，未验证真实身份源。

#### 单点登录与外部通讯录界面重构及接口请求头/请求体动态变量配置

- **目标**：按最新 `DESIGN.md` 纯中性白瓷与炭黑克制规范，将 `Save/ConfigForm.vue`（单点登录）与 `components/UserSyncFields.vue`（外部通讯录）统一重构为「左侧摘要态可折叠节点卡 + 右侧实时预览/实时验收与配置说明切换栏」双栏工作台；同时为组织、角色、成员三个接口补齐 `GET`/`POST`、自定义请求头与请求体（JSON / Form 表单）动态变量配置，并移除外部通讯录中的快捷模板区块；右侧单点登录预览直接复用 `@jetlinks-web-core/views/login/components/LoginPanelHeader.vue` 与 `LoginMethodActions.vue`，点击即可发起真实沙箱测试登录（弹窗授权 + `BroadcastChannel` / `postMessage` + 轮询展示外部身份与绑定预判结果），同时修正图标重置文案为「恢复默认图标」并仅在已上传自定义图标时展示。
- **影响范围**：仅改动 `runtime-ui/modules/authentication-manager-ui`（`api/system/thirdPartyLogin.ts`、`api/system/thirdPartyUserSync.ts`、`views/system/ThirdPartyLogin/model.ts`、`views/system/ThirdPartyLogin/Save/sections.ts`、`views/system/ThirdPartyLogin/Save/ConfigForm.vue`、`views/system/ThirdPartyLogin/components/UserSyncFields.vue`、`locales/lang/{zh,en,ja}.json` 与对应测试）；不改动 `ui/`。
- **验证结果**：`node --test tests/thirdPartyLoginForm.test.mjs tests/thirdPartyLoginModel.test.mjs tests/thirdPartyUserSync.test.mjs tests/thirdPartyUserSyncModel.test.mjs tests/thirdPartyButtonPermissions.test.mjs` 通过 **135/135**，改动文件 `vue-tsc` **0 错误**，`pnpm -F jetlinks-web-core build -- --module-name authentication-manager-ui` 构建通过，`git diff --check` 通过；commit / PR：`pending`。

### 同步用户与平台授权

`api/system/thirdPartyUserSync.ts` 通过 `/application/sso/{appId}/user-sync` 下的 `POST /_test`（请求体 `{ userSync, sso? }`）、`POST /users/_query` 和 `POST /groups/_query` 测试连接、查询用户和组。渠道、快照、绑定映射和管理员解绑使用 `/user/third-party/user-sync` 下的 `GET /channels`、`GET /{appId}/bindings`、`POST /users/_query`、`POST /_refresh` 和 `POST /{appId}/_unbind`。手工导入与预置提交使用 `/user/third-party/{appId}` 下的 `GET /pre-provision/template.{format}`、`POST /pre-provision/_parse` 及 `POST /_pre-provision`。右侧配置说明通过 `/system/config/document-help` 读取文档管理配置并按当前语言解析 `i18nMessages`；`docs/third-party-login-document-help.json` 提供可直接导入文档管理的种子 JSON 模板（覆盖 SSO 与 `userSync:connection` / `userSync:groups` / `userSync:members` / `userSync:default`）。

「第三方登录」首次加载和返回列表时并行读取渠道 `health`。保存后服务端异步探测，`unknown` 时列表限次重查；缺少状态或渠道查询失败不影响主列表。已启用外部通讯录且状态为 `failed` 时，悬停标签旁红色图标可查看脱敏原因，有 `system/ThirdPartyLogin:save` 权限时点击图标或标签直达「外部通讯录」。测试连接和探测返回结构失败时就地显示服务端返回的 `error`。

**渠道健康验证**：第三方登录与同步用户七个定向 Node 测试文件 150/150 通过。`CHROME_CHANNEL=chrome node --test --test-name-pattern='directory health|snapshot refresh' tests/thirdPartyPreProvision.browser.mjs` 对应的 3 个模拟用例通过，覆盖状态重查、详情悬停、修复跳转和 960px、1440px 同步页刷新，未连接真实身份源。

`system/User/Sync`（`views/system/User/Sync/index.vue`）要求 `system/User:add`，不授予应用管理权限。主列表接入 `@jetlinks-web-core/components` 的 `VirtualTable` 虚拟滚动（支持 50/100/200/500 条/页与虚拟切片全选），数据来自后端持久化通讯录表（同时涵盖自动拉取渠道与手工导入渠道），可按状态、来源渠道、外部部门、外部角色和关键词筛选。刷新不再展示单个渠道的失败横幅或弹窗，页面数据加载失败仍可重试。支持单人或跨页、跨渠道选择；停用、缺少外部标识或已绑定但缺少 `boundUserId` 的用户不可选。

「手工录入」（`ManualOrExactSyncDrawer.vue`）顶部将来源渠道选择器、「批量导入」下拉按钮（与设备列表「批量操作」同款样式，含 Excel 导入及 `.xlsx`/`.csv` 模板下载）和「去开启外部通讯录 / 通讯录配置」合并为一排。手工录入默认以**平台账号列表**（`ManualBindAccountsPanel.vue`）为准，面向零星几个外部账号直接填写外部唯一标识绑定已有平台账号，并在界面提供场景说明，平台账号列表与绑定结果表均使用 `VirtualTable` 虚拟滚动（取消客户端分页，筛选变化时自动回顶）；点击「批量导入 → Excel 导入」切换至**流式批量导入**视图，支持 5MB / 5000 行内 `.xlsx`/`.csv`（4 列外部账号模板 `账号`、`用户名`、`组织`、`角色`）与「自动创建平台不存在的组织 / 角色（区分大小写）」勾选，通过 `createRuntimeNdJson` 消费 `/pre-provision/_import-stream` 实时渲染进度条与成功/失败计数；校验通过行自动入库并刷新主列表，失败行仅保留错误数据并在末尾追加 `错误信息` 列返回 `detailFile`，前端通过 `getFileDownloadUrl` 提供「下载错误明细」并支持修正后直接重新上传导入。

`SyncConfirmDrawer.vue` 与 `PreProvisionAccounts.vue` 均使用 `VirtualTable` 承载数百至上千行配置与结果。顶部提供「开启账号前缀」开关（渠道已配 `usernamePrefix` 如 Gitee 时默认开启并复用，未配前缀时默认关闭、开启后前端生成 6 位随机小写字母数字前缀并支持刷新/编辑，仅作用于新建账号且不覆盖手工编辑的行），并同排支持覆盖初始密码（渠道列表接口仅下发 `hasDefaultPassword` 布尔标识、不下发明文默认密码，单行资料气泡支持独立设置密码）。上方提供带说明与高亮应用动作的「批量设置平台组织与角色」卡片工具栏（支持覆盖/追加应用到全部或当前筛选行），行内移除「应用到空行」仅保留「移除」；主列表不在页头或详情气泡暴露渠道默认密码，仅在勾选已同步用户后由底部操作栏统一提供「批量修改密码」（受 `system/User:update` 按钮权限及运行时校验控制，需确认新密码并通过二次确认弹窗后按 500 条分片调用 `/_reset-password`）。`preProvisionExternalUsers` 按 500 条分片提交，失败项可单独重试。`syncExternalOrganizations`、`syncExternalRoles` 开启后优先按大小写敏感完全匹配复用平台已有组织与角色，不存在时按权限自动新建（新角色不自动获得平台权限）。

**本轮验证**：`node --test tests/thirdPartyPreProvision.test.mjs tests/thirdPartyUserSync.test.mjs tests/thirdPartyUserSyncModel.test.mjs tests/thirdPartyLoginModel.test.mjs tests/thirdPartyLoginForm.test.mjs tests/thirdPartyButtonPermissions.test.mjs` **157/157 通过**（覆盖流式 NDJSON 导入与服务端错误边界、三语文案键与占位符一致、随机 6 位前缀与渠道前缀复用、批量与单行密码提交、500 条分片改密及含手工录入平台账号列表在内的全链路 `VirtualTable` 接入）；`vue-tsc` 对本次改动文件 0 诊断；`vite build -- --module-name authentication-manager-ui` 隔离构建通过（6.88s）；`git diff --check` 通过。模块无独立 lint 脚本；真实浏览器虚拟滚动大样本渲染与前后端联调待环境验收（PR: https://github.com/jetlinks-v2/authentication-manager-ui/pull/229）。

已绑定且可选的用户可「调整权限」。`views/system/User/preProvision.ts` 用 `boundOrgIds` 和 `boundRoleIds` 预填，按 `update_grants` 提交 `targetUserId` 和目标组织、角色集合，不更换绑定。清空选择可能移除可管理范围内的关联；范围外授权及不可分配角色保留。

**历史验证（非本轮）**：模块内 `node --test tests/thirdParty*.test.mjs` 改前 136/138，改后 145/146，仅 `tests/thirdPartyLoginMenu.test.mjs:35` 既有 `system/Apply` 菜单归属断言失败。登录模型、表单、用户同步和预创建定向测试 118/118 通过。`CHROME_CHANNEL=chrome node --test tests/thirdPartyPreProvision.browser.mjs` 在 960px、1440px 下 4/4 通过，覆盖五种鉴权、折叠映射区、编辑回显、跨页选择、失败重试和手工录入。浏览器使用模拟接口，真实租户与身份源仍需联调。

宿主 `vue-tsc --noEmit -p tsconfig.json` 退出码为 0，但 `--listFilesOnly` 未枚举源码；`vue-tsc --noEmit -p modules/authentication-manager-ui/tsconfig.json --pretty false` 退出码为 2，改前、改后均为 390 条诊断，日志逐字节一致，本次目标文件 0 条。仓外副本中 `vite build --outDir <仓外模块目录>/dist -- --module-name authentication-manager-ui` 通过。模块未配置独立 lint 脚本。

## 开放平台 · OAuth2 用户授权

在「开放平台 → 应用详情 → 接入凭据」填写与接入方请求完全一致的 HTTP 或 HTTPS 回调地址。按回车或失焦保存，按 Esc 撤销。地址保存在 `configurations.userAuthorization.redirectUri`，保存后可切换「OAuth2 用户授权」开关 `enabled`。启用期间须保留有效地址，停用时保留地址。修改用户授权后需重新授权。回调地址和跳转点独立保存。

## 开放平台 · 第三方平台跳转

### 配置和发布

在「开放平台 → API 应用详情 → 跳转配置」选择跳转点并填写 HTTP(S) 地址，可新增多行后一起发布。所有行共用顶部的「跳转点」和「跳转地址」列标题。每个应用在同一点位只能发布一个地址。没有可选点位时仍可新增行，已选的跳转点在下拉列表中显示为灰色，移除对应行后恢复可选。发布前需补全或移除空行。移除已发布的配置后再次发布即可撤下入口，取消则丢弃草稿。仅有 `application-center/ThirdPartyApplication:save` 权限的用户可修改。应用停用后，市场不再展示该应用。

`views/application-center/ThirdPartyApplication/Direct/Detail.vue` 打开 `ThirdPartyLinkDialog.vue`。`useDirectDetail.ts` 发布前读取最新应用，仅合并本次修改的 `configurations.thirdPartyLinks` 项，保留其他点位和 OAuth2 配置。原详情页点位 `application-center/ThirdPartyApplication` + `home` 已停用。存量地址显示为「未注册」，可改绑到新点位或移除，系统不会自动发布。

### 跨模块接入

在业务模块的 `register.ts` 中声明 `thirdPartyLinkPoints`。页面 `code` 和点位 `key` 共同标识一个入口，`name()` 返回当前语言的名称。`@jetlinks-web-core/utils/thirdPartyLinkPoints` 的 `getThirdPartyLinkPoints()` 汇总已注册模块，配置时无需先访问业务页面。可参考 [算法模型入口](../saas-manager-ui/README.md#算法模型目录的第三方入口)。

```ts
// register.ts 中的资源项，页面与注册项共用同一个 modelToolbarPoint
thirdPartyLinkPoints: {
  modelToolbar: { ...modelToolbarPoint, name: () => `${i18n.global.t('SaasRoute.applicationCenter')} / ${i18n.global.t('SaasRoute.modelLibrary')}` },
},
```

业务页面通过 `moduleRegistry.getResourceItem<Component>('authentication-manager-ui', 'components', 'ThirdPartyLinkButton')` 获取组件，传入 `<ThirdPartyLinkButton v-if="ThirdPartyLinkButton" :point="modelToolbarPoint" />` 即可。组件通过 `useThirdPartyLinkTargets` 加载当前点位，过滤无效地址。无可用应用时隐藏，单个显示「前往 + 应用名称」（如「前往自训练平台」），多个通过「前往第三方平台」按名称下拉选择，查询失败可重试。链接在新标签页打开，保留原地址参数，不追加令牌。

组件使用主账号会话查询跳转点，即使在项目路径下也不携带项目会话、租户域名、应用或组织范围。登录用户调用 `GET /application/sso/third-party-links?code=application%2Fability%2Fmodel&key=toolbar`，无需应用资产或接口权限。`result` 只包含已启用且已发布到该点位的 API 应用。每项的 `configurations` 只含命中链接。

```json
[{"id":"alpha","name":"自训练平台","configurations":{"thirdPartyLinks":[{"code":"application/ability/model","key":"toolbar","url":"https://alpha.example/models"}]}}]
```

### 验证范围

- 弹窗共用列标题后，两个组件通过样式检查和脚本打包。用 Vue 服务端渲染核对了单行、多行、移除首行及只读状态，有内容时均只显示一组列标题。
- 在 `ui/` 使用 Node 22.18.0。7 个变更 Vue 文件通过 `check:ui-style`，项目未提供独立 lint 脚本。本模块执行 `vue-tsc --noEmit -p tsconfig.json` 仍有 484 条既有诊断，修复前后输出一致。
- `pnpm -F jetlinks-web-core run build` 受 `edge-master-ui` 无法解析 `@device-manager-ui/api/device` 阻塞。使用 `pnpm -F jetlinks-web-core run build -- --exclude-modules edge-master-ui` 构建通过，包含认证和市场模块。
- `applicationOAuthAuthorization.test.mjs`、`thirdPartyButtonPermissions.test.mjs` 和 `thirdPartyLinks.test.mjs` 共 21 项通过，覆盖请求范围、业务失败重试、异常配置和保存校验。市场回归通过 4/5，原四栏断言遗漏已有的算法模型栏目。Node 内存模拟已检查跨模块发现、点位去重、配置合并与移除、零至多个应用、无效地址过滤及失败重试。
- 跳转入口和弹窗调整后，3 个组件通过样式检查，三语文案和排除 `edge-master-ui` 的生产构建通过。Node 模拟核对了无注册点位或全部选完时可新增行、已选项禁用、移除后恢复可选及空行阻止发布。在本模块运行 `node --test tests/thirdPartyLinks.browser.mjs`，使用模拟接口验证弹窗、只读权限、失败重试和新标签跳转，Chromium 和 Chrome 均通过。实际工具栏布局和后端联调待验证。

## 项目工作台

[工作台](views/project/Workbench/README.md) 与 [概览](views/project/Overview/index.vue) 是两个独立的项目入口。工作台菜单编码为 `project/Workbench`，路径为 `/workbench`。项目端沿用登录后的工作台入口，应用端和租户端不注册这条路由。

在本模块目录运行 `node --test tests/workbench*.test.mjs`，可检查菜单归属、兼容路由、页面权限和交互。

## 基础配置 · 自助注册默认角色移除（2026-12-17）

- **实际落点**：已删除 `views/system/Basis/RegisterDefaultRoleCard.vue`、`useRegisterDefaultRoles.ts` 与 `tests/registerDefaultRoles.test.mjs`，恢复 `views/system/Basis/index.vue`、`BasisSectionActions.vue`、`types.ts`，并仅移除三语文件中 `Basis.RegisterRoles.*` 24 条键；该次调整未改动 `Department/user`、`ThirdPartyBinding*` 及 `runtime-ui/`。
- **验证与状态**：在纯净隔离树下执行 `--localstorage-file` 下 `node --test tests/accountBinding.test.mjs tests/department*.test.mjs` 等定向测试 **22/22 通过**，`check:ui-style` 对 `Basis/index.vue` 与 `BasisSectionActions.vue` **2/2 通过**，根 `vue-tsc --noEmit -p tsconfig.json` 与 `--module-name authentication-manager-ui` 生产构建（26.17 秒）及 `git diff --check` 通过（模块级 `vue-tsc` 与全量测试历史基线失败未引入新增）；已直接合入 `2.21-prototype` 分支，未修改 `runtime-ui/`。

## 组织人员与职位

在组织树中查看组织详情，可复制组织路径和组织 ID。路径按可见的上级组织逐级拼接，无法确认完整路径时可直接用组织 ID 导入。岗位列表可在名称下复制岗位 ID。数据归属中的设备名称只跳转到当前已授权的设备详情菜单。入口见 `views/system/Department/index.vue`、`positions/index.vue` 和 `device/index.vue`。

「系统设置 → 组织与用户 → 组织管理」提供人员和职位入口。组织内可维护人员档案、关联账号和资质。职位详情复用人员列表，可为当前职位新建人员，或通过姓名和已关联账号查找已有档案并增加任职。新增人员可从有权查看的组织和职位中多选。编辑时仅调整当前组织的任职，保留其他组织的职位。

`views/system/Department/person/` 通过 `api/system/person.ts` 对接 `POST /person/_query/detail`、人员写入及资质接口。账号候选使用 `POST /user/detail/_query` 返回的 `linked` 标明关联状态，建档可选多个未关联账号。关联或解绑成功后，`PersonUsersDrawer.vue` 通过 `changed` 通知 `index.vue` 按当前分页和筛选条件刷新成员的登录账号及状态。删除人员后刷新当前列表。职位列表使用 `POST /position/_counts` 批量查询人员数量。账号编辑使用 `GET /user/detail/{userId}/_edit` 回填直接绑定的组织、角色和职位；用户管理列表和导出也只展示直接绑定的角色，人员岗位派生角色只参与登录鉴权。

### 用户管理直绑角色展示修正

- 目标：用户管理列表和编辑用户表单统一只展示用户直接绑定的角色；人员岗位派生角色继续参与登录鉴权，但不进入用户管理的角色展示和编辑提交。
- 影响范围：认证后端用户列表详情装配、`views/system/User/components/EditUserDialog.vue` 的编辑回显契约及人员账号回归测试；不修改人员岗位页面、岗位角色配置、运营端 `ui/` 或权限派生逻辑。
- 实现：后端用户管理列表和导出按用户直绑角色批量装配；运行端列表继续渲染接口返回的直绑角色，编辑弹窗继续从 `_edit` 接口回填直绑角色。普通用户详情和登录鉴权保留人员岗位派生角色。
- 账号关联成功或解绑后刷新当前成员行，保留当前分页、筛选条件和账号状态展示。真实环境可通过 `/person/_query/detail` 返回的 `accounts` 核对关联结果。

发布时同步 [认证后端 PR #424](https://github.com/jetlinks-v2/authentication-manager/pull/424) 及网关的人员、资质和关系查询路由。在已有环境同步组织管理菜单权限，为角色配置人员查询、维护、删除及账号关联操作，并授予相应资产范围。若 SaaS 宿主注册了 `hide-department-position`，需随宿主发布移除该注册项才能显示职位页签。

可在模块目录执行 `node --experimental-webstorage --localstorage-file=<临时文件> --test tests/departmentUserPermissions.test.mjs tests/departmentPositionCondition.test.mjs tests/personQualificationForm.test.mjs tests/userRoleSelection.test.mjs tests/menuSettingOwners.test.mjs`。在目标环境使用受限账号复核跨组织任职、账号关联及资质文件。

### 组织管理原型对齐




- 组织与人员导入的 `DirectoryImportDialog.vue` 使用 `api/system/directoryImport.ts` 的 NDJSON 接口消费校验、写入及最终结果。表单保留预览确认流程，只有收到完整的 `complete` 和全部行结果后才确认成功，连接中断后重新核对数据。与认证后端 #433 配套发布。Chrome 组件及人员详情 6 项测试通过，覆盖未完成校验禁用确认、断流后不触发成功和正常刷新；Core `63a893d6` 隔离生产构建通过。本地旧 Core 类型检查仍有 456 项诊断，未命中本次导入 API 或弹窗。

- 人员分类对接统一目录：`person/usePersonForm.ts` 编辑时只在标签变更后提交可写选项及原始选择 `expectedTypeIds`，历史项只读。409 冲突保留输入，提示重新加载。60 项定向测试和 2 项 Chrome 组件测试通过，生产构建通过；vue-tsc 仍报 455 条既有诊断，未命中本次修改文件。未连接真实登录环境。

- `views/system/Department/components/LeftTree.vue` 的组织导出与导入共用后端表头；`DirectoryImportDialog.vue`、`api/system/directoryImport.ts` 提供组织和人员 CSV/XLSX 模板下载、文件校验、逐行预览、错误明细下载和确认结果。提交成功刷新对应范围的列表及计数。59 项定向测试和 `CHROME_CHANNEL=chrome node --test tests/directoryImport.browser.mjs` 通过（真实组件、模拟接口）。`pnpm -F jetlinks-web-core build -- --module-name authentication-manager-ui` 通过；无独立 lint，`pnpm exec vue-tsc --noEmit --pretty false` 仍有 455 条既有诊断，本轮文件无命中。真实登录环境尚待联调。
- 组织表格使用组织 ID，留空自动生成，不使用组织编码。成员工具栏的 `person/PersonExportButton.vue` 复用列表的 `buildPersonQuery`，通过 `POST /person/export.{format}` 导出当前筛选结果或其中跨页勾选的人员。保留人员 ID 可直接回导更新原档案，名称参考列不参与导入。两种模板各含两条示例，保留“示例”标记会自动跳过，仅示例时不可确认。导入上限为 5 MB、5000 行。上述 Chrome 测试已覆盖筛选、选中 ID、两种下载格式和示例跳过；后端往返测试见认证模块 `docs/plans/person-management.md`。

- 岗位绑定角色由 `views/system/Department/positions/PositionEditor.vue` 和 `Detail/index.vue` 通过 `PositionRoleSelector.vue` 复用用户管理角色树。全局角色按分组展示，应用角色按应用展示，已选应用角色显示应用名前缀。仍按角色 ID 多选和保存，保留已绑定但不在当前候选中的角色，不修改共享表单组件或后端权限。
- 岗位角色验证通过 48 项定向测试及认证模块生产构建。隔离浏览器用模拟数据验证新增、编辑回显、跨分支同名角色选择、受限角色保留及提交 ID。模块无独立 lint 脚本，`pnpm exec vue-tsc --noEmit --pretty false` 仍有 468 条诊断，包括原岗位详情页的类型问题。真实账号的角色目录与保存授权待联调。

- 上级岗位在 `views/system/Department/positions/index.vue` 的当前组织岗位表下方单列「上级组织已创建的岗位」。沿组织树从直属上级到根组织，复用 `api/system/positions.ts` 查询可见岗位，按岗位 ID 去重，同名提示来源组织。仅按实际组织归属展示，移除列表的「全公司通用」标签及 `PositionEditor.vue` 中对应的勾选项，不改后端字段或迁移历史数据。当前组织无岗位也显示有结果的补充区，切换组织清除旧结果，保持主表搜索、分页、计数和原详情入口不变。
- 点击上级岗位名打开右侧抽屉，展示名称、创建时间、说明、所属组织、绑定角色。按岗位 ID 通过 `api/system/person.ts` 分页读取有权查看的任职人员，展示总数、姓名、组织和状态。当前账号能直接查看该岗位所属组织且具备原有 `system/Department:update-position` 权限时，允许编辑岗位和增删绑定角色，通过岗位弹窗保存并刷新。其余情况仅展示获准读取的内容，不扩大查询和写入权限。通过 AncestorPositions.vue 和 AncestorPositionDrawer.vue 展示，useAncestorPositions.ts 处理组织路径、岗位去重、过期响应和人员分页。创建时间从 /position/_query/no-paging 按岗位 ID 补查。
- 上级岗位验证通过 32 项定向测试（含 tests/ancestorPositions.test.mjs）及运行端认证模块生产构建。隔离浏览器用模拟接口验证同名来源、抽屉、编辑保存归属、刷新、只读、关闭和 375px 宽度。模块无独立 lint 脚本，pnpm exec vue-tsc --noEmit --pretty false 仍有 470 条其他文件诊断，本次改动文件无诊断。真实账号的组织可见范围、角色选择和保存授权、主表空态布局仍待联调。

- 方案：沿用 `views/system/Department/` 左树右表的主从工作区。左树默认展开，用小箭头折叠，展示各组织及下级的在职人数；行悬停或键盘聚焦才显示更多操作，沿用现有编辑、新建子组织和删除权限。树区域填满可用高度、内部滚动，「新建组织」贴底，使用原型的无灰底虚线按钮。
- 左树工具栏：`components/LeftTree.vue` 的搜索框右侧使用等宽浅灰圆形按钮区分组织导入和导出，悬停或键盘聚焦时显示操作名称；导入保留新增权限校验，组织树为空时禁用导出。
- 右侧：仅保留「成员 / 岗位 / 数据归属」三个计数页签，使用紧凑分段样式和清晰的表格分隔线。组织资料仍通过具体组织的更多操作查看或编辑，保留原有资料授权与保存能力。`views/system/Department/` 下的 `person/index.vue` 和 `components/DepartmentToolbar.vue` 为搜索框预留 `22rem`，随可用空间扩展至 `36rem`，容器更窄时可收缩。操作区靠右、空间不足时换行，展开多条件不改变工具栏分行。
- 数量：左树复用 `/organization/_counts`，成员页签与在职计数一致，已离职单独统计。岗位数量按岗位表查询范围统计，数据归属合计使用空间、设备、产品各自的可见记录数；不受当前分页和临时搜索影响，切换组织或相应增删后更新。查询失败或无权限不显示为 0，禁止复制原型示例数字。
- 弹窗：`person/PersonForm.vue` 按原型重排姓名、联系方式、组织与岗位、人员标签、登录账号；复用可搜索的默认展开组织树，组织独立多选、不联动勾选下级，先选组织再开放现有上下级岗位候选。`positions/PositionEditor.vue` 和右侧新增、分配相关弹窗补齐空字段占位，保留岗位多角色及现有字段校验。
- 人员表单：新增和编辑在 `views/system/Department/person/PersonForm.vue` 共用「添加组织」树和可移除的组织标签，人员标签改用与岗位一致的可搜索、可清空多选下拉框。统一隐藏说明并保留已有值，开通和关联账号仅在新增时提供。新增时从具体组织进入默认选中该组织，从全部组织进入不预选。编辑沿用原组织校验、岗位联动和保存范围。30 项定向测试与模块生产构建通过，隔离浏览器用模拟数据验证新增和编辑的标签搜索、多选、回显、移除与清空。无独立 lint 脚本，pnpm exec vue-tsc --noEmit --pretty false 仍有 468 条其他文件诊断，人员表单无诊断。未在真实环境保存。
- 岗位新建、编辑弹窗与详情基本信息通过 `positions/PositionTreeField.vue` 复用 `person/PersonSelectionField.vue` 的标签和添加按钮。组织树单选必填，角色多选，保留角色分组及不可编辑的已绑定角色。详情编辑原本没有编码的岗位无需补填编码。未换组织仍走 `_save`；换组织时 `api/system/positions.ts` 调用 `PATCH /position/{原组织ID}/_move`，目标组织使用请求体的 `orgId`。依赖认证服务同步更新。人员页签以已保存组织为准。
- 岗位选择验证：59 项定向测试及 `pnpm -F jetlinks-web-core build -- --module-name authentication-manager-ui` 通过。用已安装的 Chrome 设置 `CHROME_CHANNEL=chrome` 后执行 `node --test tests/positionEditor.browser.mjs`，真实弹窗配模拟接口验证了组织默认值、必填、换组、角色搜索与移除、保存请求、冲突保留和重试。模块没有独立 lint 脚本。`pnpm exec vue-tsc --noEmit --pretty false` 仍有 455 条其他文件诊断，改动文件无诊断。真实登录环境的详情页、列表刷新及权限联调待验。
- 数据归属：`property/index.vue` 将空间、设备、产品分段切换与当前分类的筛选同排，分配和批量操作放右侧。设备、产品用现有 `dim-assets` 查询区分已分配与未分配：已分配限制在当前组织或可见组织集合；未分配指没有组织绑定的可读资产，不把其他组织的已分配资产算进去。设备、产品在「全部组织」下先选目标组织，再打开原有分配弹窗；批量解绑或编辑权限须能确定共同的现有归属。设备的空间路径、所属组织和产品的设备数分别使用可读关系与产品详情数据；关系不可读时不推断归属。未新增会先绑定再解除原归属的非原子迁移操作。
- 设备详情跳转：`views/system/Department/device/index.vue` 点击设备名称时，按 `iot-user-device-list/Detail` → `iot-user/device/list/Detail` → `device/Instance/Detail` 顺序探测可用菜单，并通过 `menuStore.jumpPage` 以 `params.id` 传递当前行设备 ID（均不可用时仍以默认 `iot-user-device-list/Detail` 走宿主拦截）。已验证新默认菜单、旧菜单回退和缺少菜单时的拦截，认证与设备模块联合构建通过。实际项目仍需用有权账号从「组织架构 → 数据归属 → 设备」点击名称，核对详情中的设备 ID。
- 边界与验证：只改运行端认证模块，不调整全局导航、运营端、后端接口或登录授权。45 项专项测试和模块生产构建通过；模块类型检查仍有其他文件的诊断，本节涉及的组织管理文件没有诊断。已登录运行端验证组织树高度、三页签计数、更多菜单、资料入口和人员弹窗初始状态；后续运行端连接中断，最终的数据归属、岗位工具栏及跨组织多选需在服务恢复后做页面复验，不提交真实数据。

#### 分配空间

- 入口：在 `views/system/Department/property/index.vue` 中仅让设备、产品沿用前置组织弹窗。`property/components/Spaces.vue` 的工具栏和行操作共用一个分配弹窗。全部组织下，上方单选组织，下方选空间，选定组织后才开放空间树；已有具体组织时直接展示空间树。
- 选择与提交：`property/components/useSpaceOwnership.ts` 复用现有空间树，支持搜索和跨层多选，父子独立勾选。已直接分配的节点禁选，保留层级及可选子节点。切换目标组织清空旧选择，行操作首次确定组织时预选可分配的当前空间。沿用现有绑定接口、权限与继承规则。
- 验证：组织管理及按钮权限等 29 项测试通过，覆盖切换组织、行预选、搜索后保留勾选、提交 ID 与成功刷新。运行端根目录执行 `pnpm build:modules authentication-manager-ui` 通过。Chrome 隔离加载实际 Spaces 组件和模拟数据，验证单弹窗、禁选父节点、跨层多选提交及固定组织直接展示树。模块 `vue-tsc --noEmit -p tsconfig.json` 仍有 All.vue、Customize.vue 等其他文件报错，本次修改的源码无诊断。模块和宿主未提供 lint 脚本，未执行独立 lint。登录环境的真实绑定和列表刷新待复验。

#### 人员详情维护证书

- 目标与范围：运行端认证模块 `views/system/Department/person/`。在 `index.vue` 将盾牌及证书数量链接指向同一人员详情的资质页签，姓名仍进概况。`Detail/index.vue` 支持刷新定位及原路径返回，沿用查、改、删权限。
- 布局：沿用人员摘要和页签，在 `PersonQualificationPanel.vue` 中展示「证书」卡片、记录或「还没有证书」、通栏虚线「＋ 添加证书」。点击后原位展开，右下角取消或添加。
- 点击「资质详情」直接弹窗展示证书照片和历史详情。`usePersonQualifications.ts` 通过 `api/system/person.ts` 按文件 ID 鉴权读取当前图片，支持翻页和放大，关闭或切换时释放图片。
- `PersonQualificationForm.vue` 的新增和编辑统一只显示资质、有效期至、编号（选填）和资质照片（选填）。`usePersonQualifications.ts` 提供当前人员的资质名称候选，也可手动输入。
- `usePersonQualificationForm.ts` 编辑保存时原样保留历史分类、颁发方、有效期开始和说明，沿用原附件回填和日期校验。新选截止日期按当天结束保存，未修改时保留原时间。长期有效的资质可改为指定日期，已有截止日期时因更新接口忽略空值而禁用「长期有效」。
- 在本模块执行 `node --test tests/personQualificationForm.test.mjs`，6 项通过。Chrome 使用本地数据在 960px 和 1920px 下核对了表单字段顺序、附件回填、提交内容和取消事件，未连接真实后端。模块无独立 lint 脚本，`pnpm exec vue-tsc --noEmit -p tsconfig.json` 仍有其他文件的类型错误，两个表单文件无诊断。本次局部修复未运行宿主生产构建，需要时在运行端根目录执行 `pnpm -F jetlinks-web-core build --outDir <仓外目录>`。

#### 人员详情入口与未分配组织位置

- 组织树：在 `views/system/Department/components/LeftTree.vue` 中把「未分配组织」作为可见树列表最后一行，与节点一起滚动；仅「新建组织」固定在底部。未分配仍沿用原有统计和筛选，不参与组织总数、组织数据和导出；不改变默认展开、搜索和节点菜单。
- 人员详情：姓名链接通过 `index.ts` 的 `system/Department` 扩展路由打开 `views/system/Department/person/Detail/index.vue`，不另加全局菜单。扩展路由显式懒加载详情组件，避免运行端自动扫描缺少该页面时只显示标题。概况展示人员标签、所属组织、岗位、账号与联系方式，已分配但不可见的组织不会被标为未分配。列表盾牌和证书数量链接均以 `tab=qualifications` 直达详情资质页签，按权限维护证书。返回恢复组织与在职/离职筛选；从岗位详情进入时返回该岗位的人员页签。列表铅笔仍打开原有编辑弹窗，保存行为不变。
- 数据与权限：概况复用 `GET /person/{personId}/detail`，资质复用按人查询；详情按既有人员查看权限和后端数据范围控制，直接进入链接不绕过鉴权。工号、入职日期、合同到期、主兼职组织、直属上级及「手上的事」不使用原型样例、备注推断或假数量；只在有明确配置或业务来源时接入，本次不改后端、任务模块或审批逻辑。
- 验证：`tests/personDetail.test.mjs` 与组织、资质及权限相关测试共 65 项通过，覆盖隐藏路由、直达与返回、过期请求、详情只读权限和列表编辑入口。目标模块 Vite 构建通过（本次进程临时跳过缺少 `@assistant-ui/tap/standalone-shim` 的无关 AI 插件，未修改 Vite 配置）；模块 `vue-tsc --noEmit -p modules/authentication-manager-ui/tsconfig.json` 仍有其他代码的类型诊断，详情、成员、左树和路由入口无诊断，无独立 lint 脚本。运行端未登录，短树/长树实屏、铅笔弹窗及受限账号回归待登录复核。
- 白屏修复复验：30 项人员详情、组织及权限相关测试通过。缺少自动扫描入口时，使用真实注册配置装配路由并渲染详情正文；本地 Vite 已返回修复后的路由和详情组件，入口文件没有类型诊断。文档中心页头顺序测试在分支原版入口上也失败，不属于此改动。未重跑生产构建，登录后的真实人员数据待复核。

## 组织资料扩展

contracts/organization.ts 公开语义点位 entity:org:information。业务模块按 core 的 entityFormExtensions/fieldRenderers 契约贡献字段组，无需修改组织页面；后端授权元数据决定可读字段与可写能力。接入方式见 [实体表单扩展](../../jetlinks-web-core/src/entity-form/README.md)。

views/system/Department/information/ 统一展示基础资料、声明式依附表和动态 schema。身份模型 entityEdit 是唯一资料保存委托，逐字段 edit 必须与它匹配且指向可用动作；其他委托字段仅展示，不推导第二个保存入口。对象类型为 org，资产权限类型为 organization，菜单为 system/Department。parentId/sortIndex 仍在原组织弹窗维护；创建与结构修改沿原组织 API，一次合并已授权创建值或扩展补丁。已有组织未修改扩展草稿时，扩展元数据加载或失败可省略扩展内容，继续原结构修改；创建与待提交扩展草稿仍需有效元数据。实例 sourceOperations 决定依附组的 create/update 阶段，空字段不表示不存在。

人员为默认页签，其他页签按版本和注册结果展示；各版本通过组织节点的更多操作打开资料。关闭资料弹窗或离开路由时检查未保存的草稿。菜单 view/add/update 增加 relation 传输权限，部署时应同步菜单权限定义；原组织 owner 和 schema 授权仍独立校验，不自动授予真实用户数据权限。

## 应用列表卡片英文文案精简与状态防换行

运行时 `runtime-ui/modules/authentication-manager-ui` 应用列表卡片精简冗余 `application` 英文文案并防止底部状态折行：`locales/lang/en.json` 将 `ProjectApplication.list.open` 调整为 `Open`、`ProjectApplication.create.businessApplication` 调整为 `Business`、`ProjectApplication.create.thirdPartyApplication` 调整为 `Third-party`（中文与日文保持不变）；`views/application-center/ProjectApplication/components/ApplicationCard.vue` 为 `.application-card__footer` 内 `j-badge-status` 补充单行不换行与省略样式，避免状态圆点与文字断行。不修改运营端 `ui/`、后端接口及权限逻辑。

验证：`node --test tests/applicationTypeFilter.test.mjs tests/applicationListCreatePermission.test.mjs tests/applicationDetailTabs.test.mjs tests/projectApplicationCredentialSync.test.mjs tests/projectApplicationExternalAccess.test.mjs` 49/49 通过（覆盖英文新文案与单行状态样式断言）；`en.json` 解析与 `git diff --check` 通过；`vue-tsc` 对 `ApplicationCard.vue` 无诊断；`vite build --outDir /tmp/jetlinks-app-card-copy-build -- --module-name authentication-manager-ui` 生产构建通过（43.35s）。真实浏览器页面效果待刷新验收（commit / PR: pending）。

## 应用详情用户管理增量单应用角色绑定

状态：已按方案 A 实施并完成自动化测试与模块构建验证；真实登录环境联调待验收（commit / PR: pending）。

- **目标与范围**：优化运行时 `runtime-ui/modules/authentication-manager-ui`「应用管理 → 应用详情 → 用户管理」的角色分配，改用角色维度增量接口并保证成员在当前应用下仅保留唯一应用角色，不覆盖用户原有的项目/平台角色、其他应用角色、组织、岗位及资料。不修改运营端 `ui/`、后端 Java 代码、「绑定用户」弹窗、成员「解绑」接口及系统「用户管理 / 角色管理」页。
- **关键实现落点**：
  - `api/application-center/businessApplication.ts`：新增 `bindBusinessApplicationRoleUsers`（`POST /role/{roleId}/users/_bind`）、`unbindBusinessApplicationRoleUsers`（`POST /role/{roleId}/users/_unbind`）与 `queryBusinessApplicationUserRoles`（`POST /business-application/{id}/user-roles/_query`）。
  - `views/application-center/ProjectApplication/applicationUserService.ts`：移除对全量更新接口 `PUT /user/detail/{userId}/_update` 的依赖；新增分页 `loadBusinessApplicationUserRoles`，`loadBusinessApplicationUsers` 合并数据库直查结果覆盖当前应用角色子集以消除认证缓存滞后（保留 `currentUser` 资产范围外兜底及非当前应用角色）；`updateBoundBusinessApplicationUser` 保留 `admin` 与本人拦截并校验目标角色归属当前应用，先增量绑定新角色再逐一增量解绑当前应用旧角色（清空时仅解绑），同步收敛历史多应用角色。
  - `views/application-center/ProjectApplication/useProjectApplication.ts`、`Detail/index.vue`、`Detail/components/UserManagement.vue`：增加按 `(applicationId, userId)` 维度的保存中状态 `updatingUserIds` 与防重入保护；失败不弹成功提示，部分写入失败后回刷服务端真实状态；历史多应用角色成员重选当前展示角色也可收敛为唯一角色。
  - `baseMenu.json`：`application-center/ProjectApplication` 的 `manage-user` 按钮在 `role` 权限下补充 `save` 动作。
- **验证结果**：
  - 定向回归 `node --test tests/projectApplicationIncrementalUserRole.test.mjs tests/projectApplicationUserRoleGuard.test.mjs tests/applicationTypeFilter.test.mjs tests/applicationDetailTabs.test.mjs tests/menuSettingOwners.test.mjs` 38/38 通过，相邻回归 `node --test tests/applicationRolePermissionScope.test.mjs tests/projectApplicationCredentialSync.test.mjs tests/projectApplicationExternalAccess.test.mjs tests/systemRoleApplications.test.mjs tests/userRoleSelection.test.mjs` 111/111 通过（共 149/149 通过），覆盖首次增量绑定、切换角色、清空角色、保留平台/项目及其他应用角色、历史多应用角色收敛、绑定失败保护、解绑部分失败回刷、非本应用角色拦截、行级防并发、`admin`/本人拦截与菜单 `role:save` 声明。
  - `node node_modules/vue-tsc/bin/vue-tsc.js --noEmit --pretty false -p modules/authentication-manager-ui/tsconfig.json` 仍有既有工作区基线诊断（885 行），本次改动的所有文件无类型诊断；工作区无独立 lint 脚本。
  - `runtime-ui/jetlinks-web-core` 执行 `node --max-old-space-size=8192 ../node_modules/vite/bin/vite.js build --outDir /tmp/jetlinks-app-user-role-build -- --module-name authentication-manager-ui` 生产构建通过（33.78s，保留既有分块体积警告）；`baseMenu.json` 与三语 JSON 解析、`git diff --check` 通过；改动 SFC 行数均未超 300 行（`Detail/index.vue` 294 行、`UserManagement.vue` 176 行）。
- **待验收与风险**：已部署环境若账号仅授予 `manage-user` 而未授予 `manage-role`，需同步初始化菜单或补授 `role:save`；角色切换为先绑后解两步请求（非单事务），真实登录环境对带平台/项目角色的成员执行绑定、切换与清空后需复核原有角色完整保留。

## 应用成员禁止修改本人角色

运行时「应用管理 → 应用详情 → 应用成员」禁止当前登录用户修改自己的应用角色：`views/application-center/ProjectApplication/Detail/components/UserManagement.vue` 通过 `useUserStore().userInfo?.id` 识别本人，将本人角色下拉框设为禁用并通过 Tooltip 提示原因（三语键 `ProjectApplication.user.selfRoleDisabled`），`updateRole` 同步拦截；`useProjectApplication.ts` 与 `applicationUserService.ts#updateBoundBusinessApplicationUser` 在请求边界二次拦截本人及 `admin` 的角色变更。不修改接口、菜单权限、后端与运营端 `ui/`。

验证：`node --test tests/projectApplicationUserRoleGuard.test.mjs tests/applicationTypeFilter.test.mjs tests/projectApplicationExternalAccess.test.mjs tests/projectApplicationCredentialSync.test.mjs tests/applicationDetailTabs.test.mjs` 43 项全部通过；`vue-tsc` 对改动三文件无诊断；`pnpm --config.verify-deps-before-run=false -F jetlinks-web-core build --outDir /tmp/jetlinks-self-role-guard-build -- --module-name authentication-manager-ui` 生产构建通过（26.30s）；`git diff --check` 通过。真实登录环境联调待验收（commit / PR: pending）。

## 新增用户的用户名限制

`/system/ou/user` 的新增弹窗在 `views/system/User/components/EditUserDialog.vue` 本地校验用户名：输入或粘贴半角 `@` 时保留原文并提示，修正前不请求用户名校验接口，也不提交新增。此规则不限制全角 `＠`，不影响编辑历史账号。

验证：`node --test tests/userRoleSelection.test.mjs` 通过，覆盖本地提示、未失焦提交、修正后保存及历史账号编辑；中英日提示渲染、模块构建与定向样式检查通过。模块 `vue-tsc --noEmit -p tsconfig.json` 仍有既有类型错误（539 → 538，无新增）；未连接真实后端写入账号。

## 可配置帮助点位覆盖

文档管理搜索栏调整：`views/system/DocumentManagement/index.vue` 左侧沿用设备列表左树的 `a-input` 与前置搜索图标，右侧为清空入口，不使用独立搜索按钮；右侧条件搜索与批量操作共同铺满内容区，搜索框自适应剩余宽度，窄屏允许换行。表格容器复用 `pro-table__no-padding` 去掉内边距，与内容区对齐。原筛选和批量操作逻辑保留。验证：`node --test tests/documentManagement.test.mjs` 23 项通过，页面脚本、模板和 Less 编译及差异空白检查通过；本次仅调整搜索控件与布局，未重跑全量类型检查或生产构建，模块未配置独立 lint。浏览器工具不可用，实际宽窄视口布局及批量模式仍待页面验收；需要完整构建时在 runtime-ui 执行 `pnpm -F jetlinks-web-core build -- --module-name authentication-manager-ui`。

文档管理按实际菜单和模块注册表生成目录，不在页面中固定一级分组。`documentHelpPoints.ts` 在模块启动时登记角色权限、用户应用角色、API 授权、开放平台凭证与订阅、应用模板、访问日志及系统日志的帮助点位；对应业务组件挂载 `DocumentHelp`，点位不依赖先打开业务页面才能被管理页发现。

同一运行时的补充入口为 `../rule-engine-manager-ui/documentHelpPoints.ts`（规则编排与场景联动）、`../notify-manager-ui/documentHelpPoints.ts`（通知渠道、模板与记录）、`../datasource-manager-ui/documentHelpPoints.ts`（连接与数据命令）、`../data-collector-ui/documentHelpPoints.ts`（通道、采集器、采集点与周期）。分组名称以当前账号的真实菜单为准，菜单未映射的点位沿用“其他页面”规则。

新增点位只声明位置和中英日名称，不初始化或覆盖 `document-help` 配置正文，不改变已有 `code + key`。帮助内容仍在文档管理中配置；未配置或禁用的业务帮助入口继续隐藏。已有必要的字段提示和校验反馈保留，不以未配置的帮助替换它们。

配置内容可选用 `.document-help-guide` 紧凑指南样式：`header` 标题、一句用途、必要的 `ol` 操作步骤和 `.document-help-guide__link` 文档入口，不添加装饰性层级示例或重复标签。样式由 core 的 `DocumentHelp/MarkdownPreview.vue` 提供，仅作用于显式使用该类的正文，不改变普通 Markdown、配置结构及启禁逻辑。正文与文档链接仍由管理页配置，不在业务组件硬编码；外链沿用安全清洗并在独立窗口打开，正式交付需配置客户可访问的文档地址。

气泡正文必须以当前运行时已检出的业务实现为依据；历史文档只作参考，不能替代新增表单、提交服务与测试的核验。`project/Overview + quickGuide.space` 的中文样板采用“创建空间、绑定设备”两步，不再要求先建立类型；文档链接暂作为文档中心入口，不将未复验的旧文章标为当前完整指南。更换业务模块版本后应重新核对正文，但不得自动覆盖已有配置、翻译或启用状态。

各模块的 `tests/documentHelpPoints.test.mjs` 校验模块启动注册、重复注册稳定性、三语标签、菜单归属、实际组件挂载和模板编译；帮助内容与显隐仍由 core 的 `tests/documentHelp.test.mjs` 覆盖。

当前验证边界：点位与公共帮助定向测试、相关业务回归、28 个变更组件的脚本/模板/样式编译及样式门禁已验证；数据采集扩展回归中的两项 WebSocket 大整数精度测试失败，相关解析实现未在此功能中修改。五个模块的完整类型检查仍未通过，不能据此声明整仓质量门禁通过。可在 runtime-ui 根目录运行 `node node_modules/vue-tsc/bin/vue-tsc.js --noEmit --incremental false --pretty false -p modules/<模块名>/tsconfig.json` 复核对应模块。

完整生产构建与跨模块登录验收仍待完成；单点样板验证不代表全部点位已经配置或完成验收。联合构建命令为 `pnpm --config.verify-deps-before-run=false -F jetlinks-web-core build -- --module-name authentication-manager-ui,rule-engine-manager-ui,notify-manager-ui,datasource-manager-ui,data-collector-ui`，应先保护工作区已有改动，再在隔离的构建环境中执行。

## 用户管理应用角色选择与显示调整

运行时标准系统页 `/system/ou/user` 的新增/编辑弹窗按角色管理左树组织下拉：**全局角色 → 角色分组 → 角色**（默认分组优先），以及 **应用角色 → 应用名称 → 角色**。无可见分组的全局角色直接列在全局根下。应用归属优先于普通分组，同一角色只展示一次；应用名称缺失或不可读取时，角色以原名直接列在应用根下，仍可选择。没有候选的分支不展示。

实现归属：`views/system/User/roleSelectionTree.ts` 复用 `views/system/Role/roleScope.ts` 的导航分类和分组排序，由 `components/ApplicationRoleSelector.vue` 渲染。`useApplicationRoleSelection.ts` 沿用现有角色、角色分组和应用查询，不逐个应用请求。应用角色的搜索和已选标签继续使用“应用名称-角色名称”，用户列表与筛选项不变。

兼容与权限：分类节点只能展开；新增/编辑仍按 `roleIdList` 提交原角色 ID，不改变应用成员关系。保留管理员和项目所有者只读、已有不可见角色不可移除，以及角色/分组查询失败时锁定选择的行为。不改消防应用页、运营端 `ui/`、角色管理页面行为、菜单权限和后端接口。

验证：模块内运行 `node --test tests/userRoleSelection.test.mjs tests/systemRoleApplications.test.mjs`，44/44 通过，覆盖分组顺序、同名与重复角色、应用名称缺失、跨应用多选、编辑回显与移除、提交载荷和不可见绑定保护。中英日文案键、两处 Vue 文件定向样式检查和 `git diff --check` 通过。工作区未配置独立 lint。

在 `runtime-ui` 执行 `pnpm -F jetlinks-web-core build --outDir /tmp/jetlinks-user-role-tree-build -- --module-name authentication-manager-ui` 可复现定向构建，已通过（23.60 秒，保留既有构建警告）。`node node_modules/vue-tsc/bin/vue-tsc.js --noEmit --pretty false -p modules/authentication-manager-ui/tsconfig.json` 仍未全绿；修改前后均为 538 条既有诊断，忽略位置后无新增。真实登录环境的受限账号候选及保存持久化仍待验收，未向真实后端写入用户或角色关系。


对象目录的用户副标题由 `objectPresentations.ts` 经 `register.ts` 注册为已授权行中的 `username`；主行继续显示姓名。保留真实账号的完整用户名以区分同名账号，缺失时隐藏副标题，不新增查询或依赖本体模块。

组织通过同一注册入口声明 `directory.mode: tree`，复用 `api/system/department.ts#getTreeData_api` 的不分页组织树，不请求成员统计；树的展开、保留祖先搜索及选择由消费方处理，目录行只显示图标与名称。该接口沿用组织原权限范围，身份模块不依赖本体模块，也不根据图关系拼装组织层级。

## 组织管理 · 用户页签

以下为原用户页签组件的调整记录。当前 `views/system/Department/index.vue` 默认展示人员页签，不再直接挂载原用户页签。

`views/system/Department/user/index.vue` 保留新增、绑定和解绑成员，移除通过文件批量关联第三方账号的入口及 `api/system/department.ts` 中对应的接口。组织导入、资产导入和原有第三方账号绑定功能不变。

成员与账号绑定定向测试 15/15 通过，两个组织页面的 Vue SFC 编译、样式检查、`ui` 根 `vue-tsc` 和 `authentication-manager-ui` 生产构建通过。`tests/thirdPartyLoginMenu.test.mjs:31` 的菜单归属断言在修改前后均失败。未对真实企业身份源进行浏览器联调。

## 统一应用与接口分组详情摘要

当前实现：`ProjectApplication/Detail`、`ThirdPartyApplication/Direct/Detail.vue` 与 `ApiGroup/Save/index.vue` 的现有详情使用 core `DetailHeader` 摘要模式、`DetailMetaItem` 和 `StatusTag`。保留并统一 56px 对象图标，ID/时间采用相同语义图标；说明与 ID、时间在同一摘要行内按可用宽度换行，不再强制独占一行。保留返回入口、业务动作、权限、名称/说明自动保存及失败重试。接口分组仅调整带 ID 的详情分支，不新增主导航，不改创建表单。

摘要同行验证：操作区只占名称行右侧，摘要使用图标右侧完整宽度；1920/1280px 普通说明同行，768/390/320px 随空间自动换行。长说明、缺失字段、中英文、保存失败及重试检查通过；core 21 项回归、严格组件类型检查、5 个文件样式检查与认证模块构建通过。浏览器使用模拟业务数据，真实登录环境待验收。

返回入口调整：三类详情的返回按钮从摘要内部移至卡片上方的独立 `PageChrome`，使用共享 `PageBack` 显示左箭头与返回列表文字，保留各页面原有跳转目标；加载和未找到详情时仍可返回。接口分组新增分支保留原返回方式。

返回调整验证：三页在中英文、1920/1280/390/320px、PageChrome 原地及头部传送模式下的 48 组位置/原跳转目标检查通过；缺失详情仍有返回入口，新增分支无重复返回。24 项认证回归、公共组件类型检查、样式门禁与三个相关模块联合构建通过；浏览器业务数据与导航服务为替身，真实登录环境待验收。

业务应用主导航改为 `PageChrome flush` / `SlantedTabs`，正文首次访问才挂载、切换后保留实例，并在应用 ID 变化时清理访问记录；保持设置表单 ref 与页头保存动作关联，头部移入 PageChrome 后仍保留加载遮罩。开放平台继续使用原主导航和条件卸载策略，避免保留凭据明文。其他正文与内层页签保持现状。

验证：应用页签/同步凭据/外部接入的 24 项测试通过；认证模块单独构建、三个相关模块联合构建和样式门禁通过。浏览器以真实页面/保存 hook 配合模拟接口确认名称与说明保存失败保留草稿、重试后消除反馈；接口分组无 ID 时仍显示原新增表单；真实业务应用页的替身正文面板首次访问挂载，切卡返回保留草稿和实例。ID 复制保留完整 19 位字符串；长模板名不撑出卡片，业务应用长说明展示三行并提供完整 Tooltip。定向检查中改动页面/hook 无类型诊断，全模块依赖仍有既有诊断。独立浏览器被登录页拦截，六个真实 ID 的权限/后端联调、真实凭据清理仍待验收；命令与公共契约见 core `src/components/DetailHeader/README.md`。

运行时工作台 `visDashboard/Base/shared/navigation.ts` 的消息通知快捷入口使用 `system/MessageNotification/Channels`，统一进入 `/system/notification/channels`；按当前菜单授权显示。迁移范围与验证见 [通知模块说明](../notify-manager-ui/README.md#旧菜单退役与个人中心入口统一)。

第三方应用模板的 RSA keyId、公钥保存在 `configuration.credential`，可在关闭通知时独立维护，用于应用凭据主动获取与加密交付。通知开关只维护 `configuration.notification.address`；读取兼容旧 notification 内的 RSA 字段，保存时迁移为统一 credential，关闭通知不会删除公钥。通知 HMAC Secret 也可独立设置：keyId 默认自动准备，也可填写第三方预设的 keyId/Secret，接收端配置后通过专用接口保存切换；未设置时继续原派生算法，普通模板保存不读写 Secret。前后端须配套发布，后端需先增加两个可空通知凭据字段；旧后端不支持新 RSA 配置或自定义通知凭据，回滚需恢复配置格式与接收端信任凭据。

`authentication-manager-ui` provides account, organization, permission, system application, and related management pages for the operations UI.

第三方登录菜单（`baseMenu.json` 中的 `system-third-party-login`，owner 为 `cloud`）需声明应用管理查询权限 `application/query`，供 `api/system/thirdPartyLogin.ts#queryThirdPartyApplications` 调用 `/application/_query`。更新菜单定义后需同步已保存菜单及相应授权；验收时使用仅拥有该菜单的账号确认应用列表可查询，实际登录环境权限效果待验证。

### 开放平台与第三方登录按钮权限

`/open/third-party-application` 的 `views/application-center/ThirdPartyApplication/Direct/{List.vue,useDirectApplications.ts}`，以及 `/system/third-party-login` 的 `views/system/ThirdPartyLogin/{index.vue,useThirdPartyLogin.ts}`，均已绑定各自菜单的 `save`（新增、编辑、启停）与 `delete` 按钮权限。覆盖工具栏、空态和行操作；入口与提交函数再次检查当前授权，第三方登录编辑详情请求结束后也检查授权。删除保留仅停用记录可删的限制，权限检查未通过时不提示操作成功。不新增按钮 ID，不改接口、菜单定义、详情页或运营端。

验证：模块内执行 `node --test tests/thirdPartyButtonPermissions.test.mjs tests/thirdPartyLoginMenu.test.mjs tests/thirdPartyLoginModel.test.mjs tests/thirdPartyLoginForm.test.mjs`，30 项中 29 项通过，新增的 11 项权限回归全部通过，覆盖只读、仅保存、仅删除、跨菜单授权隔离、权限撤回、详情加载期间撤权及两页 SFC 编译。旧 `thirdPartyLoginMenu.test.mjs` 中查找 `system/Apply` 菜单的断言失败；从修改前 `92269b0` 导出该测试及所读文件独立运行，同样为 5 项通过、1 项失败。未修改这项历史菜单断言。

在 runtime-ui 执行 `pnpm -F jetlinks-web-core build --outDir /tmp/jetlinks-third-party-button-permissions-build -- --module-name authentication-manager-ui`，生产构建通过（26.86 秒）；`git diff --check` 通过。`pnpm exec vue-tsc --noEmit --pretty false -p modules/authentication-manager-ui/tsconfig.json` 未通过，共 538 项诊断，四个改动代码文件均无诊断；修复模块类型问题后重跑同一命令。工作区、宿主和本模块无独立 lint 脚本。真实角色的仅查询／仅保存／仅删除授权、页面禁用态及后端拦截仍需登录环境联调；未操作真实应用数据。本轮按用户要求在当前分支本地提交，未推送。


## 文档管理（已实现，待运行环境联调）

文档管理菜单使用与平台设置同级子菜单一致的 `icon-yuandian` 圆点图标，不单独显示书本图标。已有环境需同步已保存的菜单图标配置后刷新页面。

列表使用说明：在 `views/system/DocumentManagement/index.vue` 的右侧范围标题下复用信息提示条，说明自动扫描文档帮助埋点、统一配置帮助内容与启用状态，以及禁用后对应页面隐藏帮助入口和文档。提示仅在“全部”（`scope === 'all'`）显示，其他分组隐藏，沿用中英日国际化，不改变扫描、保存或启禁逻辑；验证页面编译及分组切换时的提示显隐。

提示条验证：`node --test tests/documentManagement.test.mjs` 11 项通过；在 `runtime-ui/` 执行 `pnpm -F jetlinks-web-core build -- --module-name authentication-manager-ui` 通过（42.29 秒），保留分块体积警告。真实运行时页面确认提示位于“全部”标题下、筛选工具栏上，蓝色信息样式及换行正常，原 16 个埋点继续显示；`git diff --check` 通过。本次仅增加提示和三语文案，未重复全量类型检查，工作区无独立 lint 脚本。

显隐调整验证：真实页面逐一切换“已配置”“未配置”及六个页面分组，提示均隐藏；切回“全部”后恢复显示。此次仅增加模板条件，使用实际页面编译及九次分组切换验证，未重复全量构建与类型检查。

### 文档正文三语配置

当前实现与范围：运行时文档配置支持中文、English、日本語正文，配套接通编辑、预览、保存与业务帮助展示。`views/system/DocumentManagement/` 和 `api/system/documentHelp.ts` 负责配置管理，`runtime-ui/jetlinks-web-core/src/api/document.ts` 与 `src/hooks/useConfiguredDocumentHelp.ts` 负责配置契约和按界面语言展示。

参考与交互：参照公告正文编辑的 Ant Design 语言页签，在 Markdown 编辑器上方独立展示中文、English、日本語（`zh/en/ja`），语言选择不占用编辑器格式工具栏。三语保留独立编辑器和草稿，切换不丢内容，预览当前编辑语言，一次保存所有语言；保存期间禁用语言页签，启用状态仍按点位统一控制。

页签位置调整验证：文档管理 23 项定向回归、页面模板/脚本/样式编译及 `git diff --check` 通过。此次仅移除工具栏语言插槽、恢复编辑器上方原生页签，不改变三语草稿和保存链路；未重复全量构建或类型检查，真实页面外观待验收。

存储与兼容：沿用现有 `GET/POST /system/config/document-help` 配置 Map，增加可选的 `i18nMessages.content.{zh,en,ja}`，保留 `content` 作为兼容默认正文。旧正文在打开配置抽屉时的界面语言编辑框中回显，该语言正文修改时同步默认正文，不自动认定旧正文属于中文或生成翻译。业务帮助优先当前界面语言，兼容 `zh-CN/zh_CN` 等主语言写法，缺译时回退默认正文；切换语言直接解析已加载配置，不重复请求。任一语言或默认正文非空即为已配置；全部清空才移除配置。编辑、单点启禁与批量启禁均保留其他语言及其他点位内容。

实现边界：core 统一正文解析与配置状态判断，管理页沿用同一规则进行保存和启禁；原静态说明、HTML 清洗、帮助点位身份与权限保持原有链路。不改运营端 `ui/`、公告、应用模板及各业务点位，不增加自动翻译、专用后端接口或存储迁移，不提交聚合仓库子模块指针 PR；线上 JSON 写回仍按下一节单独待定。

存储契约核查：本地 `common-component:2.20.0-SNAPSHOT` 依赖源码的 `SystemConfigManagerController#saveConfig` 接收 `Map<String,Object>`，`SimpleConfigManager#setProperties` 原样保存，`ConfigEntity.properties` 使用 JSON 编解码，未筛除嵌套语言字段；本轮无需修改后端。此为本地依赖事实，部署版本与实际保存回读仍需环境验收。

三语交付入口：core 实现 `622424d`，延续 [Web Core #243](https://github.com/jetlinks-v2/jetlinks-web-core/pull/243)；管理实现 `c1bf007`，延续 [认证 #165](https://github.com/jetlinks-v2/authentication-manager-ui/pull/165)。两者目标均为 `2.20`，保持 Draft，不新增聚合仓库指针 PR。

验证结果：认证模块 `node --test tests/documentManagement.test.mjs tests/quickGuideView.test.mjs tests/documentCenter.test.mjs` 38 项、core `node --test tests/documentHelp.test.mjs` 16 项通过，覆盖三语草稿切换与失败保留、配置 Map 序列化回读、语言归一及缺译回退、全部清空、仅翻译有内容、单点/批量启禁保留翻译、helper 保存刷新及原静态说明。`pnpm --config.verify-deps-before-run=false -F jetlinks-web-core build --outDir /private/tmp/jetlinks-document-help-i18n-build -- --module-name authentication-manager-ui` 通过（34.26 秒），保留原分块体积警告；`pnpm --config.verify-deps-before-run=false exec vue-tsc --noEmit -p modules/authentication-manager-ui/tsconfig.json --pretty false` 仍有 543 项工作区诊断，本次帮助及配置管理边界无诊断。未配置独立 lint 脚本；真实浏览器三语切换、预览与部署配置服务保存回读待验收，保持 Draft。

### 在线 JSON 存储方案（待确定文件写入入口）

目标：保留文档管理页面编辑和预览，读取线上 JSON，保存时写回同一文件；帮助内容不再保存到数据库。沿用 `code/key/content` 标识与 Markdown 清洗、渲染规则。

当前能力核查：本地 2.20 io-component 依赖源码中的 `POST /file/upload` 新建文件；`PUT /file/update/{id}` 只更新属性；系统文件上传使用 `CREATE_NEW`，已有文件不能覆盖。现有上传接口不能直接完成同一 JSON 的内容更新，此结论来自依赖源码，未验证运行中服务。

范围与步骤：确定支持覆盖的文件写入入口（复用部署已有可写文件地址，或增加最小受控 JSON 文件读写接口）。之后改接管理页和 helper 的读写链路，更新对应文档。当前复用系统配置，不存在本次新增的专用后端 Entity、Service、Controller 或数据表需要删除。

边界与待决项：浏览器可修改 JSON 内容，但服务器必须提供写入能力才能覆盖线上文件；普通静态 GET 地址不代表支持保存。保留运营端 `ui/`、文档中心浮窗、静态说明/链接及 Markdown 清洗规则。文件存放位置、稳定地址和写入权限待核查后确定；已存数据库内容若需保留，应先导出，当前未读取或删除部署数据。

验证：覆盖线上 JSON 读取、修改后重新读取、保存失败保留草稿和原文件、权限及原帮助功能；前端定向测试、类型检查和模块构建，后端干净编译。多人覆盖与部署持久性按所选文件服务的实际能力说明，不默认增加额外存储机制。

已确认方案：运行时「系统设置 → 平台设置 → 文档管理」采用左侧范围筛选、右侧埋点表格。左侧复用空间、设备页的 `AutoTree`，开启 `show-line={showLeafIcon:false}`，通过节点标题展示名称与数量；右侧分组标题按侧边菜单显示从一级菜单到当前页面的中文路径，不定制 title 插槽或覆盖树样式；顶部并列全部 / 已配置 / 未配置，下方按实际菜单的一级目录、二级目录、页面及登记的位置分组组织树，例如“概览 → 快速上手”。具体按钮/埋点仅在右侧表格展示，左树不展示；目录只保留含埋点的分支，页面无菜单映射时归入“其他页面”。目录、页面和位置分组显示去重后的点位数量，选中后汇总对应点位。搜索名称、路由 code 或埋点标识时保留其所属分组路径，匹配目录时保留整个分组子树。点位由模块启动时显式注册，扫描读取所有已加载模块的注册清单，不依赖先访问业务页面。右侧支持筛选、配置与真实 helper 气泡预览。

范围：`runtime-ui/modules/authentication-manager-ui` 负责页面、菜单、概览六个点位注册、全局搜索移除文档扩展；`runtime-ui/jetlinks-web-core` 提供点位注册和配置内容渲染；后端 auth 复用既有系统配置能力持久化并校验保存权限，本次没有后端模块代码变更。读取与保存沿用同一 scope 的既有 GET/POST 接口，平台级配置不绑定当前项目。沿用现有文档中心入口，不改运营端 `ui/`，不修改文档站或 API Key。

步骤与验证：先确定 code + key 唯一标识和接口字段，再配套实现配置保存 / 列表合并 / helper 读取。帮助说明保存 Markdown，链接直接嵌入说明，不提供单独文档地址；HTML 输出净化后渲染。默认正文及所有语言正文均为空时视为未配置。验证扫描不覆盖内容、保存失败保留草稿、保存后刷新和 helper 重开显示新内容、菜单筛选不再发起文档搜索、未授权用户不能管理但能读取帮助。最后运行定向回归、类型检查、模块构建与真实浏览器验收，回填结果。

主页搜索仅检索功能菜单：已移除关键词搜索组件 `DocumentSearch.vue`、`useDocumentSearch.ts`、`api/system/document.ts` 及专用文案；这些是开发过程中放弃的前端搜索方案，本次交付不包含后端搜索代码删除。顶栏文档中心浮窗、`DocumentHelp` 的平台配置说明与静态内容继续保留，core 三语占位文案仅说明功能搜索。

清理验证：core `node --test tests/documentHelp.test.mjs` 11 项通过，auth `node --test tests/documentCenter.test.mjs` 9 项通过，覆盖平台配置帮助、静态说明与文档浮窗。运行时前端旧文档搜索请求、hook 及函数无残留引用，三语 JSON 与差异空白检查通过；模块构建 `pnpm -F jetlinks-web-core build -- --module-name authentication-manager-ui` 通过；`pnpm exec vue-tsc --noEmit -p modules/authentication-manager-ui/tsconfig.json --pretty false` 仍有 577 项工作区诊断，修改的帮助组件及 API 无诊断。未配置独立 lint 脚本；服务未重启，真实页面待部署后复验。

启用状态与批量操作：配置列表继续扫描完整注册表，已配置/未配置筛选依据默认正文或任一语言正文是否非空；表格展示功能位置、埋点 key、所属页面、配置状态和操作，状态显示未配置/已启用/已禁用，正文只通过预览查看；保存 `{code,key,content,enabled,i18nMessages?}`，支持禁用保留各语说明和再次启用。业务 helper 在挂载时预加载配置，仅在当前语言解析有正文且启用时显示问号；静态说明和管理页预览保持可用。保存后通知已挂载 helper 更新。支持勾选批量启用/禁用及启用全部已配置文档，批量接口一次更新单条 Map；未配置项不可勾选。左右布局、表格零水平内边距与上留白对齐数据字典页面。提前加载正文，避免首次悬停从加载文案切换到正文造成位置跳变。验证未配置/禁用隐藏、扫描保留、编辑保存和状态切换，以及真实页面首次 hover。

## 文档中心浮窗

顶栏入口复用公共壳层的紧凑尺寸变量：窄屏仅显示书本图标，保留完整可访问名称；阅读浮窗按视口扣除两侧边距限制宽度，避免小屏左侧越界。

目标与范围：运行时 `runtime-ui/modules/authentication-manager-ui` 在右上角语言切换右侧提供书本图标与“文档”，点击后以无蒙层右侧浮窗嵌入文档站。浮窗复用 `JlDrawerShell`。阅读时使用嵌入页自带的“在文档中心打开”入口，加载失败时可在提示区重试或在新标签页打开配置的文档中心地址。iframe 使用文档站的 `embed=1` 模式，并携带当前语言，暂不传版本。

实现：`index.ts` 在原公告注册之外，向 `layout/headerRight` 的 `Language` 节点后插入入口。`components/DocumentCenter/index.vue` 负责浮窗和 iframe 展示，`useDocumentCenter.ts` 负责状态与配置地址；文案走现有 locale。auth 的 `system.config.scopes` 中为 `paths` 增加 `document-url`，前端读取既有 `useSystemStore().systemInfo.paths['document-url']`，不新增接口，不向文档站传递平台 Token。

滚动策略：文档浮窗使用 `Teleport to="body"` 挂载，并为本实例设置 `getContainer=false` 与固定定位，绕过底层抽屉 Portal 的自动整页滚动锁。保留背景滚动条、背景交互及文档内部独立滚动，不修改 body 样式，不修改 `JlDrawerShell` 的公共默认行为；固定定位避免浮窗随长页面滚动。其他普通抽屉仍管理自己的滚动锁，文档浮窗关闭或卸载不能解除它们的锁定。

滚动稳定性验证：`tests/documentCenterLayout.test.mjs` 覆盖真实组件的 Teleport、属性透传及普通抽屉默认值；与文档中心、文档管理、点位及公共帮助测试共 54 项通过。隔离 Chrome 使用真实文档组件、公共抽屉和 Ant Design Vue，配置及文档正文为本地测试替身；修改前复现顶部横移 10px，修改后长短页面的顶栏坐标、滚动条占位、关闭时滚动位置均保持不变，反复开关、背景操作、iframe 独立滚动、普通抽屉叠加与浮窗卸载检查通过。组件脚本/模板/样式编译、样式门禁和差异检查通过。完整类型检查仍有 539 项诊断，文档中心与公共抽屉无诊断；完整生产构建未重跑，当前登录环境仍需刷新后验收。

本地部署：`runtime/authentication-service/src/main/resources/application.yml` 声明 `${SYSTEM_CONFIG_PATHS_DOCUMENT_URL:}`，本机被忽略的 `application-local.yml` 设置 `SYSTEM_CONFIG_PATHS_DOCUMENT_URL` 为 `http://192.168.33.76:4313/s/9169ec06-15dd-4253-b132-415b264918fc`。修改文件需重启 auth 并刷新前端；数据库已有同名配置优先于默认值。其他部署需显式提供自己的文档地址。

初版验证结果：

- 模块目录 `node --test tests/documentCenter.test.mjs` 5/5 通过，覆盖配置地址、非法/缺失配置、关闭重开、配置变化、失败重试，以及实际模块注册与共享 VNode 合并后的语言/文档/通知/用户顺序。
- 在 `runtime-ui/` 执行 `pnpm -F jetlinks-web-core build -- --module-name authentication-manager-ui` 通过；`git diff --check`、三种 locale JSON 校验通过。工作区未配置独立 lint 或 `check:ui-style` 脚本。
- `pnpm exec vue-tsc --noEmit -p modules/authentication-manager-ui/tsconfig.json --pretty false` 仍有 577 条工作区诊断，本次新增组件、hook 及修改的模块入口没有诊断；全量类型检查未通过。
- `mvn -pl runtime/authentication-service -DskipTests compile` 通过；实际 Spring Boot YAML Loader、Binder 与依赖中的 `ConfigScopeProperties` 验证 5/5 通过，覆盖空默认、本地地址解析、原有 6 个 paths 字段保留及环境变量覆盖。当前本机 `GET http://localhost:8100/system/config/paths` 已返回最终 `9169ec06` 地址。
- 隔离浏览器页面加载实际生产组件并从本机 auth 接口读取地址，确认真实文档渲染、浮窗关闭销毁、背景交互、未配置提示、左下外链与 iframe 地址一致；外链能打开文档站。随后在真实运行时 `http://192.168.32.183:9200/#/overview` 验证书本图标与“文档”位于语言右侧，点击后实际渲染“物联网云平台”文档，底部链接可见。Vue 文件 76 行，hook 51 行。

正文嵌入：`useDocumentCenter.ts` 为中心首页和帮助文章 iframe 统一添加 `embed=1` 与 `language`，暂不携带 `version`（已有 URL 中的该参数也移除），保留其他查询参数与锚点。文档站当前无法将平台版本号解析为发布版本，携带 `version=2.20.0-SNAPSHOT` 会显示“未找到”，待上游支持匹配后再恢复。语言从当前 i18n locale 转为 `zh-CN/en-US/ja-JP`，切换语言时更新 iframe。帮助文章打开兼容配置为 `/s/{share}`、`/jetlinks/{share}` 或其文章页：按分享中心根路径校验结果，不把配置的文章路径当成中心根；仍拒绝外站和其他分享范围。验证：搜索与浮窗 14 项测试通过，目标模块构建通过（38.93 秒），`git diff --check` 通过。实际运行时 `192.168.32.183:9200/#/overview` 打开文档浮窗，iframe 地址仅携带 `embed=1&language=zh-CN`，已正常显示“物联网云平台”正文，不再显示“未找到”。本次删除版本读取与 URL 参数，沿用前次类型检查边界（577 项既有诊断，修改文件无诊断）。


状态：入口、浮窗、配置与图标已实施；正文嵌入参数已接入，前端按 Draft PR 进入评审。

## 运行时角色授权详情

### 普通角色菜单权限

运行时普通（全局）角色在「权限 → 菜单权限」中按归属展示「基础菜单」（`iot`）和「应用菜单」（`app`），基础菜单优先。无可编辑项的分组不显示；两组都为空时显示空态。切换页签不重新加载，表头全选只作用于当前组可编辑的菜单与按钮。右侧数据权限沿用同一份角色草稿，底部一次保存两组，不按页签分别提交。外层「权限 / 用户管理」、应用角色的模板授权、运营端和后端接口不变。

入口为 `views/system/Role/Detail/components/PermissionTree.vue`。`useGlobalRolePermissions.ts` 读取角色授权详情与不带应用 Scope 的当前用户有效菜单；`roleMenuPermissions.ts` 按 owner、菜单 ID 和按钮 ID 取可编辑范围。编辑时将混合归属的节点挂到最近的同 owner 祖先，避免跨页签连带授权；提交时按详情原树还原层级和 `parentId`，保留不可编辑菜单及按钮的授权状态。保存前重新核验两组范围；任一组有效权限变化时保留草稿、阻止提交并提示重新加载，返回顺序变化不触发拦截。

全局角色的数据权限不提供「所在应用」（`supportId: business_application`），单项、批量和默认值都排除该范围。判断依据为被编辑角色的归属，不区分操作者身份；`business_application` 资产本身仍可配置其他范围。已有「所在应用」授权在无关编辑后仍保留，显式改选才替换；取消相关菜单沿用现有撤销规则。应用角色的模板展示和继承不变。

新版巡检后端注册独立资产 `inspectionPoint` 并同步「巡检 → 基础配置 → 巡检点位」菜单后，角色页可以配置点位数据范围。角色加载时由 `roleAssetPermissions.ts` 保留此资产的候选及已存范围，编辑器沿用已有单选、批量设置和保存回读。旧版巡检仍提供任务和方案的数据范围。

公共编辑器的 owner 投影由运行时 core 提交 `8909938` 提供，更新本模块时需同步该 core 版本。

验证：模块内 `node --test tests/{globalRolePermissions,applicationRolePermissionScope,systemRoleApplications,roleAssetPermissions,menuAssetTypes}.test.mjs` 91 项通过，覆盖分组显隐、混合层级、全选隔离、隐藏授权、跨页签保存回显、范围复核及已有数据权限规则。Chromium 使用实际权限组件和 Ant Design Vue 控件、模拟授权接口，验证了双页签勾选、一次提交与重新加载回显。真实运行时角色页在未登录会话下跳转到登录页；仍需使用有 `app` 可授权菜单的测试账号核对后端候选，并在专用测试角色上保存和刷新验收。

目标构建通过（`runtime-ui/jetlinks-web-core` 内 `node --max-old-space-size=8192 ../node_modules/vite/bin/vite.js build --outDir <临时目录> -- --module-name authentication-manager-ui`）。模块无独立 lint 脚本；三语页签文案、测试脚本语法与 `git diff --check` 通过。`runtime-ui` 内 `node node_modules/vue-tsc/bin/vue-tsc.js --noEmit --pretty false -p modules/authentication-manager-ui/tsconfig.json` 仍有 538 条既有类型诊断，改动前后输出完全一致。

### 巡检与热力图旧资产声明兼容

交付：实现提交 `2e733bcb`；[PR #155](https://github.com/jetlinks-v2/authentication-manager-ui/pull/155)，目标分支 `2.20`。

范围为实际运行于 9100 的运行时前端 `runtime-ui/`。普通角色页加载授权详情后，通过 `roleAssetPermissions.ts` 清理菜单及策略中已退役的 `inspectionItem`、`inspectionRule`、`inspectionFinding`、`inspectionReport`、`aiHeatmapFloorRegion`。角色页保留服务端提供的 `inspectionPoint` 候选和策略。资产目录缺失时仍保留其他声明。

存量菜单初始化可能保留历史声明，角色页在展示和保存快照中清理这些退役类型。点位候选依赖服务端菜单已声明 `inspectionPoint`，点位数据范围须在目标角色中保存才会生效。回归入口为 `node --test tests/roleAssetPermissions.test.mjs`。点位范围保存载荷和回显、角色与菜单编辑共 31 项回归通过，认证前端定向构建通过。本地 9100 返回现行资产和新版过滤逻辑。模块类型检查仍有 538 条诊断，修改文件无诊断。真实角色保存后可通过重新打开权限页验收回显。

角色授权读取统一使用 core 的 `getMenuGrantDetail('role', roleId, query)`，对应 `GET /menu/{targetType}/{targetId}/_grant/detail`。`result.menus` 提供菜单及权限候选，顶层 `result.assetAccesses` 提供该角色的独立资产策略；不把候选列表作为已保存策略，不额外传候选展示域 `owner`。旧 `getPermissionTree_api` 仅保留菜单树返回结构的兼容适配。

`api/system/role.ts` 复用统一详情查询，`PermissionTree.vue` 校验两组数据都是数组后才启用保存；旧 tree 数组、缺少字段或请求失败均不能生成保存载荷。旧树适配器保留错误响应，不把失败转换成空菜单。范围限运行时前端，候选筛选与后端授权规则保持原行为。

验证：模块内 `node --test tests/roleGrantDetail.test.mjs` 的 6 项回归通过，覆盖真实 API、角色页 setup、共享编辑器与初始化角色流程；3 个改动 API 的定向 TypeScript 检查通过（沿用工作区配置并加载 Vue JSX 类型）。`runtime-ui` 中执行 `pnpm -F jetlinks-web-core build -- --module-name authentication-manager-ui` 对应的 Vite 模块构建通过，`git diff --check` 通过。未配置独立 lint 脚本；未运行全量类型检查，可执行 `pnpm exec vue-tsc --noEmit -p modules/authentication-manager-ui/tsconfig.json` 复核。尚未对真实后端写入；本地需检查角色加载请求、修改资产范围后保存及刷新回显，本次接口统一不等同于验证所有重复展示问题已修复。

## Application ownership filter

Delivery: [PR #119](https://github.com/jetlinks-v2/authentication-manager-ui/pull/119), targeting `2.20`.

The application list uses `createAssetOwnershipField` for `business_application`. `register.ts` registers organization and tenant capabilities from `ProjectApplication/ownershipSelectors.ts`; creator selectors search users by name or username and resolve selected IDs. Labels display name and username with the suffix after the last `@` removed. Context determines directory availability; the initial page load does not query Context or directories. Tenant targets accept IDs without a directory request.

Organizations use `OwnershipOrganizationTree.vue` and `useOwnershipOrganizationTree.ts`: independent checkbox selection, path labels, default root and selected-ancestor expansion, debounced local search and virtual rows. Clearing search restores expansion; stale responses cannot replace current selections. “Include descendants” submits the backend closure condition. Selected tags occupy at most two rows beside that control; `useSelectedTagOverflow.ts` reserves space for `+N`, whose popover shows all selections in the editor's stacking context.

内嵌 `option-extra` 模式将名称与操作放在同一行，预留操作区并保持统一行高；搜索路径可在名称下弱化显示。复选框与展开箭头保持对齐。树只承载插槽，权限与写入交由原资产接口。

空目录使用 Ant Empty 的简单图形；读取失败显示提示和重试按钮。重试复用原加载器，保留勾选、过期响应及卸载保护。组件沿当前 Vue 的真实文件名与 `defineOptions` 声明命名，不依赖旧 setup-name 转换。

## 菜单多资产表单兼容

状态：已实施，专项回归与模块构建通过；登录环境验收待执行。

目标与范围：运营端 `ui/modules/authentication-manager-ui` 的菜单新增、编辑表单支持选择多个资产类型。沿用现有详情页和 Ant Design Vue 表单；资产目录仍来自 `/asset/types`，菜单仍通过现有 `/menu` 接口保存。

字段与兼容规则：

- 表单字段、校验路径及提交主字段统一为 `assetTypes: string[]`。读取时与后端 `MenuEntity#getEffectiveAssetTypes` 保持一致：非空 `assetTypes` 优先，否则将旧 `assetType` 转为单元素数组；去重并保留目录中暂不可见的已有资产 ID，不合并两套字段以免恢复已取消项。
- 保存单个资产时同步 `assetType`，保留旧字段读取方的单资产兼容性；保存多个资产时显式提交 `assetType: ""`，避免旧值残留及隐式退化为某一个资产。切换为不支持或间接控制时提交 `assetTypes: []`、`assetType: ""`，继续沿用关联菜单的现有规则。
- `accessSupport` 回显兼容字符串及枚举对象；切换模式或切换菜单时重置本表单的资产/关联菜单状态，避免上一份草稿残留。

实施入口：`api/system/menu.ts` 声明新旧资产字段和资产目录返回类型；`views/system/Menu/Detail/BasicInfo/permissionForm.ts` 集中处理回显、草稿隔离与提交兼容；`Permission.vue` 使用现有 `a-select mode="multiple"`，按数组校验至少一项。`BasicInfo/index.vue` 合并载荷时优先采用权限表单结果，更新成功后刷新父级详情，避免随后编辑按钮时重新提交旧资产字段；更新失败保留草稿。中英文沿用现有翻译键提示可多选，本次两个 Vue 文件均未超过 300 行。

范围之外：不修改 `runtime-ui/`、公共权限组件、后端权限判定或数据库结构，不批量迁移菜单种子、已保存菜单和已有授权数据，不执行菜单初始化。

兼容边界：多选无法用旧标量字段完整表达，因此多选时清空旧字段，完整资产集合由当前已支持多资产的后端读取。现有仅含旧字段的数据无需预先迁移；真实保存后的回显及权限效果仍需登录环境验证。

验证结果：

- 模块目录执行 `node --test tests/menuAssetTypes.test.mjs`，10 项全部通过。使用真实 Vue SFC 的 setup/template、状态和保存编排，替换目录/保存 I/O 与渲染控件，并使用 Ant Design Vue 所依赖的 `async-validator` 校验模板规则；覆盖旧标量、非空数组优先、去重及不可见 ID 保留、空/标量输入拒绝、模式切换、菜单切换、POST/PATCH 字段、新旧字段冲突、成功刷新及失败保留草稿/重试。
- 在 `ui/` 执行 `pnpm check:ui-style -- --files modules/authentication-manager-ui/views/system/Menu/Detail/BasicInfo/Permission.vue modules/authentication-manager-ui/views/system/Menu/Detail/BasicInfo/index.vue`、`pnpm -F jetlinks-web-core build -- --module-name authentication-manager-ui`，均通过；生产构建转换 10,741 个模块，用时 18.83 秒，仍有现有 Rollup 输出选项、CSS 注释与大包提示。中英文 JSON 可解析且仅修改资产选择提示，`git diff --check` 通过。模块及工作区未配置 lint 脚本。
- `pnpm exec vue-tsc --noEmit -p modules/authentication-manager-ui/tsconfig.json --pretty false` 未通过，共 628 项工作区诊断；本次变更行和资产目录调用方没有诊断。`api/system/menu.ts` 的剩余诊断位于与 HEAD 一致、未改动的 `getOwnMenuThree` 泛型调用，完整类型检查仍需清理既有问题后重跑同一命令。
- 相邻回归 `node --test tests/menuSettingOwners.test.mjs tests/thirdPartyLoginMenu.test.mjs tests/applicationTemplateMenuPreview.test.mjs` 为 21/22 通过；唯一失败是 `thirdPartyLoginMenu.test.mjs` 仍期望开放平台父节点为 `application-center`，而当前 `baseMenu.json` 为 `platform/settings`，两份文件与 HEAD 均一致，本轮未调整菜单结构。

待验证：登录环境中打开旧菜单、选择两项后保存重开、删到一项、切换支持/间接/不支持，以及保存后的真实授权效果。本轮自动化测试没有写入真实菜单或授权数据；源码与虚拟组件回归不替代真实接口验收。

### 用户管理初始化菜单的关联资产范围

- 交付入口：实现提交 `1177515`；[PR #136：补齐角色及分组数据权限声明](https://github.com/jetlinks-v2/authentication-manager-ui/pull/136)，目标分支 `2.20`。

- 目标：仅授予用户管理菜单时，也能为新增、编辑用户所查询的角色与角色分组配置数据范围，避免只有 `user` 策略而缺少 `role`、`roleGroup` 策略。
- 实现范围：运行时模块 `runtime-ui/modules/authentication-manager-ui/baseMenu.json` 的 `system/User` 菜单已改为 `assetTypes: ["user", "role", "roleGroup"]`，并将旧 `assetType` 清空为 `""`。复用现有多资产菜单授权与后端 AssetsHolder 查询、绑定校验，新增/编辑按钮的功能权限保持原样。
- 范围之外：不改后端、用户编辑页面、其他菜单或 `ui/`，不写入真实菜单或授权数据。
- 生效与风险：已有环境需要同步初始化菜单，并在授权界面为角色及角色分组配置、保存“自己创建”策略，再刷新账号认证；增加资产声明本身不补齐已有独立策略或已授权菜单策略。角色分组同样受控，所属分组不可见时角色树中不会展示该分组下的角色。
- 验证结果：在运行时模块使用 Node 22 执行 `node --test tests/menuSettingOwners.test.mjs tests/menuAssetTypes.test.mjs`，25 项通过；菜单 JSON 可解析，执行实际 `baseMenu.ts` 转换确认资产数组及按钮定义完整保留。
- 待验证：本次未运行 lint、全量 typecheck 或生产构建；发布前可在 `runtime-ui/` 使用 Node 22 执行 `pnpm -F jetlinks-web-core build -- --module-name authentication-manager-ui`，并核对产物中的菜单声明。真实账号新增/编辑用户、角色候选及保存权限效果，仍需完成菜单同步及授权后在登录环境验收。

### 用户管理的组织候选范围

- 交付：实现提交 `272fd4b`；[PR #156](https://github.com/jetlinks-v2/authentication-manager-ui/pull/156)，目标分支 `2.20`。
- 目标与入口：在运营端 `ui/modules/authentication-manager-ui/baseMenu.json` 的 `system/User.assetTypes` 中补充 `organization`，保留 `user`、`role`、`roleGroup`，使只勾选用户管理时也能独立配置组织数据范围。
- 实施方式：复用现有多资产菜单授权编辑器、组织树接口的数据权限过滤和新增/编辑用户的组织资产保存权限校验；不调整页面、按钮功能权限、后端或其他前端工作区。
- 生效方式：已有环境需定向同步并保存用户管理菜单，再为角色配置、保存组织数据范围并刷新账号认证；新增声明不会自动补齐已有组织策略，也不会自动授予组织管理菜单。
- 验证：菜单 JSON 可解析，和 Git 基线对照仅增加该资产；通过 esbuild 执行实际 `baseMenu.ts`、共享 `useMenuAssetPermissionEditor` 和菜单设置工具，确认只勾选用户管理时显示组织候选、用户与组织范围独立、授权快照携带组织策略，旧菜单定向同步后保留按钮及排序配置。脚本仅替换部署上下文，不写入服务端数据；差异空白检查通过。
- 验证限制：`node --test tests/menuAssetTypes.test.mjs` 在 Node 25.1.0 下因测试宿主将 Vue 的 `module.exports` 导出用作 `new Function` 参数而报 `SyntaxError: Arg string terminates parameters early`，尚未进入用例。本次仅调整 JSON 配置和说明，未运行全量类型检查及生产构建，工作区无 lint 脚本；需要完整门禁时，在 `ui/` 执行 `pnpm exec vue-tsc --noEmit -p modules/authentication-manager-ui/tsconfig.json --pretty false` 与 `pnpm -F jetlinks-web-core build -- --module-name authentication-manager-ui`。真实登录环境的组织候选过滤与越权组织提交仍待完成菜单同步及授权后验收。

### 组织管理的用户操作权限

目标与范围：仅调整运行时 `runtime-ui/modules/authentication-manager-ui/baseMenu.json` 的 `system/Department` 菜单，使仅获组织管理授权的账号可在授权范围内新增、绑定和解绑用户。沿用现有页面按钮、用户/组织接口及后端 AssetsHolder 校验，不修改页面代码、运营端、后端权限模型或真实环境的授权数据。

实现入口：`baseMenu.json` 的 `bind-user` 与 `bind` 按钮补齐后端额外检查的 `user/save` 与 `organization/save`，查看按钮补充角色筛选查询权限，`bind-user` 补充新增用户表单所需的角色/角色分组查询权限。组织菜单关联资产为 `organization`、`user`、`role`、`roleGroup`，清空旧 `assetType` 并沿用已有多资产授权配置。`views/system/Department/user/index.vue` 保持原有权限标识：新增用户和绑定用户共用 `bind-user`，单条/批量解绑共用 `bind`。

生效与兼容：发布后同步已保存菜单，重新保存对应角色/用户的功能授权与各资产数据范围，再刷新登录认证。现有 `bind-user`（绑定用户）授权继续同时控制新增用户与绑定用户，解绑继续沿用 `bind`（资产解绑）授权，不新增按钮标识。绑定、解绑需要目标用户的数据权限和目标组织的保存权限；新增用户关联的组织、角色也必须在允许范围内。菜单声明不会自动创建或扩大已有授权策略，`user/save` 是现有后端要求的用户保存功能权限。

验证结果：在模块目录使用 Node 22 执行 `node --test tests/departmentUserPermissions.test.mjs tests/menuSettingOwners.test.mjs tests/menuAssetTypes.test.mjs`，28 项通过，覆盖实际菜单转换及同步保存载荷、原有模板权限标识和现有菜单多资产回归。`git diff --check` 通过，组织用户页面与 HEAD 一致。在 `runtime-ui/` 执行 `pnpm -F jetlinks-web-core build -- --module-name authentication-manager-ui` 通过（2 分 39 秒），产物包含 JS 与 manifest，`dist/baseMenu.json` 与源码 JSON 完整一致；存在 Baseline 数据过期和大 chunk 提示。工作区和模块未配置 lint 脚本；执行 `pnpm exec vue-tsc --noEmit -p modules/authentication-manager-ui/tsconfig.json --pretty false` 未通过，存在 627 项工作区类型诊断，未命中本次菜单配置。

待验证：真实账号仅授组织管理时的允许/拒绝行为、单条及批量解绑效果待登录环境验收；菜单声明与模板契约检查不替代实际接口权限验证。

## 用户表格行操作

交付入口：代码提交 `6cc39dc3174ee51afbef68291efbcb1109914823`；[PR #109：完善角色分组权限与列表操作](https://github.com/jetlinks-v2/authentication-manager-ui/pull/109)，目标分支 `2.20`。

目标与范围：`views/system/User/index.vue` 的操作列复用运行时 core 的 `TableActions` / `TableActionsItem`，编辑、重置密码行内显示，启用/禁用和删除收进更多面板并显示文字；操作列宽为 100，移除页面显式的横向 scroll 配置。保留现有权限、状态判断、确认弹窗及业务回调；不修改接口、共享组件或运营端页面。

实施：用全局注册的子项包裹原有权限按钮并标记常用项，面板操作复用既有翻译键。四个按钮的权限、回调、确认配置、禁用条件和 Tooltip 与改动前一致，已通过模板 AST 比对。

验证：与 `2.20` 模板 AST 对照确认四个按钮的权限、禁用条件、Tooltip、确认配置与回调保持一致，并核对编辑/重置密码为常用项；脚本、模板和 scoped LESS 编译通过。`pnpm -F jetlinks-web-core build -- --module-name authentication-manager-ui` 生产构建通过（11,758 个模块，39.79 秒），`git diff --check` 通过。模块和工作区未配置 lint 脚本；在 `runtime-ui` 执行 `pnpm exec vue-tsc --noEmit -p modules/authentication-manager-ui/tsconfig.json --pretty false` 仍有 605 项诊断，将 4 个改动 Vue 文件与 `baseMenu.json` 替换为 `2.20` 基线内容后，忽略行号位移的完整诊断一致，无新增类型错误。整体类型检查仍未通过，清理既有错误后需重跑同一命令；登录后的更多面板、键盘操作、状态确认与启用用户禁止删除的真实交互尚待验证。

### 重置本人密码后的会话处理

`views/system/User/components/EditUserDialog.vue` 通过 `views/system/User/useUserPasswordReset.ts` 提交密码重置。按目标用户 ID 与当前登录用户 ID 判断是否为本人；提交时复用 core 的 `beginLogoutRequest` 协调并发 401。成功后跳过 `views/system/User/index.vue#onUserSaved` 的列表、角色刷新，清除当前会话的本地 token 和验证缓存，不清空整个 localStorage，也不补发退出请求。

跳转规则：core `src/router/index.ts#jumpLogin` 提供 `source-page` 模式，仅本人重置调用。`localStorage.getItem('pFrom')` 是目标地址，不是用来拼登录 URL 的前缀。有有效 HTTP(S) 来源页面时直接返回该页，保留路径、查询和 hash，不追加项目编码、登录路径、token 或旧页面的 `redirect`；无值、空白或不可用时保留当前运行入口路径并进入登录页，不清理独立的平台主账号会话。仅 hash 不同的来源页通过重新加载进入，不复用旧路由状态。重置他人密码保持当前会话并正常刷新；重置失败或取消验证不主动清 token 或跳转。不改普通退出、公共守卫、运营端或后端接口。

验证：模块 `node --test tests/userRoleSelection.test.mjs` 16/16、core `node --test tests/loginNavigation.test.mjs tests/loginEntry.test.mjs tests/captchaVerify.test.mjs` 50/50 通过，覆盖本人/他人、失败/取消、重复提交、并发 401、来源回跳/回退及独立会话保留。`pnpm --config.verify-deps-before-run=false -F jetlinks-web-core build -- --module-name authentication-manager-ui`（临时 `--outDir`）生产构建通过；未配置独立 lint。`pnpm --config.verify-deps-before-run=false exec vue-tsc --noEmit -p modules/authentication-manager-ui/tsconfig.json --pretty false` 仍有 539 项诊断；弹窗涉及的三处诊断均在未改代码，新 hook 和本次路由文件无诊断。core 的 `tests/relogin.test.mjs` 另有 9 项因现有测试桩缺 `router/login-session` 未能运行。真实登录态下的密码重置及落地页面待测试账号验收。

## 系统角色页接入应用角色

本次调整已完成：移除角色详情页共用的“所属应用 · 角色”提示及闲置文案、样式，页签直接展示各自内容；保留应用权限范围、模板继承和用户管理行为。

状态：已实施，范围为运行时本模块 `views/system/Role`、`components/ApplicationRolePermissions`、应用详情角色组件、`baseMenu.json` 和中英日语言资源。`/system/ou/role` 沿用双栏与表格，接口及数据结构沿用现有约定。

导航与查询：左侧保留“全局角色 → 分组”，新增“应用角色 → 当前账号可见的业务应用”，包括普通业务应用与第三方应用，不查询开放平台 API 应用。应用根仅展开收起，各应用为可选叶子，没有子分组、重命名或删除入口；选中应用时隐藏底部新增分组。`RoleLeft/useRoleNavigation.ts` 独立加载分组与应用、提供失败重试，搜索同时匹配分组名和应用名。`roleScope.ts` 用全局、分组、应用联合类型及带类型的节点 key 隔离同 ID；全局保留 `applicationId isnull`，分组追加 `groupId`，应用使用 `applicationId eq`，用户搜索以独立 AND 条件组追加。`RoleRight/useRoleTable.ts` 切换范围时保留筛选、重置分页、关闭旧弹窗并清空旧行，沿用 ProTable 的取消及过期请求隔离。筛选工具栏在双栏可用宽度内收缩，避免新增按钮被挤出。

历史全局角色的分组回显由 `RoleRight/components/useRoleForm.ts` 处理。编辑已归属 `default_group` 的角色时，即使分组查询未返回该项，已选值仍显示“默认”，下拉候选仅来自当前账号的分组查询。编辑时仅在主动换组后提交新的 `groupId`，原本未分组的角色可保留空归属。角色页和用户角色选择回归（`node --test tests/systemRoleApplications.test.mjs tests/userRoleSelection.test.mjs`）49 项通过，认证模块生产构建通过。模块未配置独立 lint；在本模块运行 `vue-tsc --noEmit -p tsconfig.json --pretty false` 修改前后均为相同的 538 项既有诊断。真实受限账号的弹窗回显与保存仍待环境联调。

角色与授权：`RoleRight/components/useRoleForm.ts` 让应用角色只填写名称、说明，创建提交当前 `applicationId`，编辑不提交该字段；保存后留在当前应用并刷新。删除沿用现有接口与确认，应用角色不提供复制，全局操作保留。普通应用进入原有 `system/Role/Detail` 权限配置页，保留菜单权限与数据权限双栏、返回和保存操作。`Detail/useRoleDetail.ts` 根据角色真实的 `applicationId` 解析应用与模板，直接访问、刷新和切换角色均隔离过期响应，失败可重试且不会退回全局授权。`Detail/Permission/useRolePermission.ts` 按归属分流保存，与应用详情 `RoleManagement.vue` 共用 `components/ApplicationRolePermissions/useApplicationRolePermissions.ts` 和 `MenuAssetPermissionEditor`。菜单限定当前应用，并继续与用户和模板权限取交集；数据权限只读展示模板与赋权人共同可下授的范围，不显示编辑器默认策略。策略名称沿用授权目录，应用范围显示为“当前应用的数据”。保存前重新读取当前应用菜单、模板及用户授权，仅提交已选菜单在双方上限内的资产策略，并使用应用角色专用授权接口；第三方应用隐藏菜单授权入口，模板读取失败禁止保存，切换角色或卸载后忽略旧请求。应用详情保留原有菜单授权布局。

详情加载边界：`views/system/Role/Detail/useRoleDetail.ts` 仅在 `system/Role/Detail` 且路由包含有效角色 ID 时查询详情（包括重试）。返回列表或跳往其他路由时清除详情状态并忽略旧请求结果，不再请求 `/role/`；列表查询和授权接口不变。

角色用户：全局与应用角色详情均提供“用户管理”页签，各页签直接展示对应内容。`Detail/User/useRoleUsers.ts` 为原有用户表格和 `Detail/components/AddUserDialog.vue` 共用查询、选择与绑定操作；应用角色的已绑定列表和候选均查询当前应用成员，并将角色条件与用户搜索独立 AND 组合，候选排除已绑定用户和 admin。新增、单个解绑和批量解绑复用角色关系接口，仅增删当前角色绑定，保留其他角色及应用成员关系；操作沿用 `system/Role:update` 权限，失败可重试，切换或卸载后不刷新旧范围。全局角色继续使用原有用户查询接口。

权限生效：`system/Role` 补齐应用和模板查询，编辑按钮补齐应用保存及模板授权读取依赖，资产类型增加 `business_application` 和角色用户操作所需的 `user`。既有环境需同步菜单、重新保存对应功能授权与资产数据范围并刷新认证；声明不会自动扩大已有账号权限，仍由后端校验数据权限。

返回列表回归验证：`node --test tests/systemRoleApplications.test.mjs tests/globalRolePermissions.test.mjs tests/roleAssetPermissions.test.mjs` 39 项通过，覆盖无 ID 返回、跳往带同一 ID 的其他详情、无效 ID 重试及旧响应隔离。扩展运行 `tests/applicationRolePermissionScope.test.mjs` 后合计 56/57 通过，唯一失败是既有的模板资产策略断言（缺少 `space` 项），该用例不加载本次修改的 hook。模块生产构建及 `git diff --check` 通过，无独立 lint 脚本。模块类型检查 `pnpm exec vue-tsc --noEmit -p modules/authentication-manager-ui/tsconfig.json --pretty false` 在修改前后均为相同的 538 条既有诊断，待清理后重跑。真实登录态尚未复验：在权限分配页通过菜单返回时，Network 应出现 `POST /api/role/_query/`，不应出现 `GET /api/role/`。

验证结果（2026-11-17）：

- 移除提示后，详情页脚本、模板及 scoped LESS 编译、中英日 JSON 解析与闲置文案引用检查通过，模块生产构建再次通过（29.80 秒），`git diff --check` 通过。本次仅删展示内容，沿用下述行为测试与类型基线，未重复执行完整类型检查和浏览器验收。
- 在模块目录执行 `node --test tests/systemRoleApplications.test.mjs tests/applicationRolePermissionScope.test.mjs tests/roleAssetPermissions.test.mjs tests/menuAssetTypes.test.mjs`，59 项全部通过，覆盖树层级、应用操作限制、同 ID、查询隔离、搜索保留、分页与过期响应、失败重试、CRUD 载荷、表单重复提交及卸载、详情页真实归属及页签、路由切换隔离、应用菜单过滤与模板继承展示、用户页签、应用成员查询边界、角色绑定载荷、失败重试和保存期间切换；原有授权用例继续通过，覆盖模板限制、第三方应用、读取失败、保存期间切换角色及应用详情共享授权行为。
- 模块构建通过。在 `runtime-ui/jetlinks-web-core` 执行 `node --max-old-space-size=8192 ../node_modules/vite/bin/vite.js build --outDir /tmp/jetlinks-role-app-validation/build -- --module-name authentication-manager-ui`；保留既有构建警告。工作区和模块没有独立 lint 脚本，`git diff --check` 通过。
- 在 `runtime-ui` 执行 `node node_modules/vue-tsc/bin/vue-tsc.js --noEmit --pretty false -p modules/authentication-manager-ui/tsconfig.json`，完整类型检查仍未通过；最初修改前 543 项、修改后 541 项，修复角色表格原有的 2 项；恢复权限页前后均为 541 项；补齐用户页签后为 540 项，消除原用户页筛选回调的 1 项隐式 any，忽略行号位移后没有新增诊断。清理既有错误后需重跑同一命令。
- 本地登录页面验证了全局与应用切换、应用空列表、导航搜索、应用根折叠展开、从全局第二页切换后回到第一页、筛选条件保留、新增/编辑表单不显示分组、删除确认；新增按钮在 1280px 窗口可见。应用授权入口已改回原有详情页，检查了当前应用菜单、勾选后的只读继承策略、刷新归属保持及全局角色原有权限/用户分配页签。应用用户页签、空列表、应用成员候选、勾选与取消以及全局用户列表和候选已完成浏览器回归。表单及删除确认均取消，未提交真实角色或授权数据。

待验证：当前登录态为管理员，尚未提供受限账号；菜单同步后需验证可见应用范围、按钮授权和后端拒绝行为。应用角色 CRUD、用户绑定/解绑与授权持久化、本次抽取后应用详情的实际浏览器授权保存仍待登录环境验证；行为测试不替代实际接口验收。

## 角色表格行操作

目标与范围：`views/system/Role/RoleRight/index.vue` 的操作列复用运行时 core 的 `TableActions` / `TableActionsItem`，前两个按钮“编辑”和“权限配置”常驻，“复制”和“删除”收进更多面板并展示既有操作文字。保留权限、禁用状态、回调和删除确认；不修改操作定义、接口、共享组件或其他页面。

实施：循环项使用权限 key 与图标组成的唯一稳定 key，区分两个同为 `update` 权限的操作；按索引标记前两项为常用项，间距交由共享组件处理，仅更多面板展示操作文字。业务处理逻辑与样式保持原样，操作列宽调整为 120。

验证：模板 AST 核对按钮权限、禁用与确认回调，且 `getActions` 操作定义与 `2.20` 基线保持一致；循环 key 区分两个 update 操作，脚本、模板及 scoped LESS 编译通过。模块生产构建通过（11,758 个模块，39.79 秒），`git diff --check` 通过。模块未配置 lint 脚本；完整类型检查仍有与基线一致的 605 项诊断，无新增错误，待清理既有类型问题后重跑上述模块检查命令。登录后的更多面板、复制弹窗及删除确认交互尚待验证。

## 角色分组树节点图标

目标与范围：仅调整 `views/system/Role/RoleLeft/index.vue` 的角色分组树标题，父节点使用现有图标 `icon-jiaose`，叶子节点（包括编辑中）使用 `icon-moren`。不改树数据、接口、权限、选中/展开、编辑/删除或其他前端工作区。

实施：在现有标题插槽添加图标并保持文字、操作入口与行内编辑布局；使用运行时已有的 `AIcon` 和图标资源，不新增组件或图标文件。风险是图标与树线、标题及行内输入框的间距；验证以本地角色管理页面可见的父/叶节点图标、交互检查、模块构建和 diff 检查为准。

验证：本地 `http://localhost:9200/#/system/ou/role` 的父节点和叶子节点分别显示 `icon-jiaose`、`icon-moren`，点击“默认”后叶节点正常选中，再切回“全局角色”正常选中；`pnpm -F jetlinks-web-core build -- --module-name authentication-manager-ui` 通过（10,799 个模块，38.33 秒），`git diff --check` 通过。构建仅保留现有的 Rollup output option、CSS 注释与大包提示；未触发节点编辑/删除的后端写入验证。

节点操作显示：`views/system/Role/RoleLeft/index.vue` 的编辑、删除入口使用带 Tooltip 的小尺寸图标按钮，操作容器默认 `display: none`，鼠标悬浮当前节点时切换为 `display: flex`。名称使用剩余宽度并允许在操作出现时收缩；自定义分组操作不再额外限制管理员身份，默认分组仍隐藏操作，保留点击隔离与原有回调。`baseMenu.json` 的 `system/Role` 菜单声明 `role-group/save`、`role-group/delete`，关联资产为 `role`、`roleGroup`；实际操作仍受后端功能权限与资产数据范围校验。已有环境需同步菜单、保存对应授权并刷新认证，菜单声明不会自动补齐已有数据策略。

`views/system/Role/Detail/components/AddUserDialog.vue` 将筛选放入表格 `headerLeftRender`，使用 `ConditionFilter` 的 `search` 事件根分组载荷传递条件，并复用其事件类型；查询保留排除已绑定用户与 admin 的限制。`views/system/User/components/EditUserDialog.vue` 的组织选择不再依赖组织管理菜单是否可见，admin 用户的字段禁用规则保持原样。范围仅限运行时本模块，不调整接口、后端权限或运营端。验证覆盖菜单转换和同步、默认分组保护、用户筛选与绑定载荷；真实账号权限、组织候选和悬浮交互仍需登录环境验收，源码与边界替身检查不替代实际接口验证。

验证结果：上述 5 个定向验收切片、三个 SFC 的脚本/模板/样式编译、UI 样式门禁和差异空白检查通过，模块构建通过（12,011 个模块，53.57 秒）。`node --test tests/menuSettingOwners.test.mjs tests/menuAssetTypes.test.mjs tests/departmentUserPermissions.test.mjs` 中 10 项通过，另两个测试文件分别因宿主未处理 `application-scope` 导入及缺少 `localStorage` 失败，待完善测试宿主后重跑。工作区未配置独立 lint；在 `runtime-ui/` 执行 `pnpm exec vue-tsc --noEmit --pretty false -p modules/authentication-manager-ui/tsconfig.json` 仍有 609 条诊断（包含用户弹窗原有字段/校验等 5 条诊断），新增筛选回调的隐式 `any` 已修正，完整类型检查待清理相关问题后重跑。

## 组织树节点图标

目标与范围：仅调整 `views/system/Department/components/LeftTree.vue` 的组织树节点标题。当前展示树中有子节点的组织使用 `icon-zuzhiguanli`，无子节点的组织使用 `icon-zuzhi`；搜索重建树产生的空 `children` 数组仍按叶节点显示。不修改组织接口、树数据、筛选、选中/展开、权限按钮或其他前端工作区。

实施：在现有标题插槽的文字左侧复用 `AIcon`，用 `children?.length` 选择图标，沿用局部间距 token 并保持省略文本的收缩能力。风险集中在长名称、操作按钮同排时的宽度；验证本地页面图标与展开/选中表现、模块构建及 diff 检查。

验证：本地 `http://localhost:9200/#/system/ou/department` 的父节点显示 `icon-zuzhiguanli`、叶子节点显示 `icon-zuzhi`，展开父节点后子节点图标仍按其子级判断；随后恢复原有折叠与选中状态。`pnpm -F jetlinks-web-core build -- --module-name authentication-manager-ui` 通过（10,799 个模块，27.51 秒），`git diff --check` 通过；构建仅有既有的 Rollup output option、CSS 注释与大包提示。未触发编辑、删除或导入等写入操作。

## 组织树搜索结果展开

目标与范围：`views/system/Department/components/LeftTree.vue` 搜索组织名称时，保留命中节点的完整父级路径并自动展开，使深层组织直接可见；仅涉及运行时 `authentication-manager-ui` 的树搜索，不修改接口、权限、节点操作、路由或运营端前端。

实施：复用现有 `expandParentNodes` 补齐全部祖先，并将父级 ID 去重后同步到 `expandedKeys`；移除仅补回直接父级的 `dig`。清空搜索沿用原有全量刷新与展开重置，搜索后仍可手动折叠节点。

验证：在 `http://192.168.35.97:9201/#/system/ou/department` 搜索“三级”，直接显示展开的“一级组织 → 二级组织 → 三级组织”；搜索“组织”同时显示两个顶层组织及命中的子级；无匹配显示空态，清空恢复全量折叠树，手动折叠二级组织可隐藏三级节点。`pnpm -F jetlinks-web-core build -- --module-name authentication-manager-ui` 通过（11,521 个模块，57.77 秒），`git diff --check` 通过。模块未配置 lint 脚本；`pnpm exec vue-tsc --noEmit -p modules/authentication-manager-ui/tsconfig.json` 修改前后均有 605 项既有诊断，忽略本组件行号偏移后输出完全一致，无新增诊断。全量类型检查仍未通过，剩余风险为既有类型问题；清理后需重跑同一命令。本次不修改组织数据，未创建四级及更深的节点进行页面验证。

## 组织树底部操作菜单

目标与范围：仅调整 `views/system/Department/components/LeftTree.vue` 的顶层操作布局。参考 `modules/jetlinks-space-ui/views/space/AreaManagement/components/AreaTreePanel.vue` 的底部点击式菜单：移除标题栏的批量导入图标，点击底部“新增”按钮后显示“批量导入”和“新增”。沿用现有弹窗、文案和新增权限；不改树节点操作、接口、树数据、搜索或其他前端模块。

实施与风险：复用 Ant Design Vue 的 `a-dropdown` / `a-menu`，将导入和新增分别接到现有 `batchImportVisible` 与 `openDialog()`；新增菜单项继续按 `system/Department:add` 控制可见性。检查无新增权限时仍可打开原有不受该权限限制的导入入口，以及菜单在树底部向上弹出。

验证方式：执行模块构建与 `git diff --check`；如有本地登录态页面，再检查底部菜单及两个弹窗的点击交互。

验证结果：本地 `http://localhost:9200/#/system/ou/department` 显示底部“新增”按钮，点击后菜单向上弹出“批量导入”和“新增”；分别点击可打开原有导入和新增弹窗，关闭后未提交数据。`pnpm -F jetlinks-web-core build -- --module-name authentication-manager-ui` 通过（10,823 个模块）；`git diff --check` 通过。模块未配置 lint 脚本；`pnpm exec vue-tsc --noEmit -p modules/authentication-manager-ui/tsconfig.json` 被工作区既有的 637 项诊断阻断，其中本组件的 3 项均位于本次未改动的树选择、展开键类型和删除回调代码。未验证无新增权限账号的菜单显示状态；其可见性沿用 `usePermission` 的 `system/Department:add` 判断。

交付入口：提交 `96cf99b`；PR https://github.com/jetlinks-v2/authentication-manager-ui/pull/97。

概览页的系统公告组件（`visDashboard/Base/Announcements/ProjectHomeAnnouncements.vue`）隐藏标题右侧及空态的整个“更多”入口，包括文字与箭头；公告条目点击打开详情的交互保持不变。`shared/HomeWidget.vue` 的其余组件仍显示原有入口。两个组件的 Vue 模板和脚本编译检查通过，未运行整仓构建。

SaaS 概览公告使用 [notify-manager #81](https://github.com/jetlinks-v2/notify-manager/pull/81) 的独立接收接口 `/system/bulletin/received`，按 `deployTime` 排序，通过 `bulletinId/publishVersion` 读取对应发布版本的详情；类型支持字符串及自定义值。确认状态按 API 服务、认证账号和发布批次保存在本机，只有点击“我知道了”才确认，关闭不确认，重发版本重新未读，并同步同浏览器的其他标签页。未读数量由后端按本地已读批次的补集计数，不用当前列表或本地历史条数推算。该实现与配套前端 PR #118 共享本机确认契约，不提供跨设备同步；接收接口未部署时保留失败与重试，不回退旧通知查询。

## 角色、组织与数据字典左侧树布局统一计划

状态：已实施并验证；组织树导入入口的后续调整见上方“组织树底部操作菜单”。

目标：将“系统设置 > 组织与用户 > 角色管理”、“系统设置 > 组织与用户 > 组织管理”和“系统设置 > 平台设置 > 数据字典”的左侧树，统一为资源中心“设备管理 > 产品列表”分类树的垂直结构：标题、搜索框、可滚动树列表、底部新增操作。组织管理的标题行使用 `space-between`，在右侧保留现有批量导入入口；数据字典右侧保留下载和导入入口。

影响范围与 owning module：仅 `runtime-ui/modules/authentication-manager-ui` 的 `views/system/Role/RoleLeft/index.vue`、`views/system/Department/components/LeftTree.vue`、`views/system/Dictionary/components/Left/index.vue`、中英文 locale 资源及本文档。参考锚点为 `runtime-ui/modules/device-manager-ui/views/device/Product/components/ProductCategoryTree.vue`。不修改 `ui/`、`runtime-ui` 其他模块、接口、权限、树数据与筛选契约、树节点编辑/删除操作、路由或共享组件。

实施步骤：

1. 为两个左树组件补齐与产品分类树一致的纵向容器、标题和搜索区；树区域保持弹性撑满并独立滚动。
2. 将角色管理原有“新增角色组”操作移到树底部，保留管理员可见性、创建逻辑和选中/展开行为。
3. 将组织管理原有“新增组织”操作移到树底部；标题行左侧显示组织标题，右侧以 `space-between` 保留批量导入按钮，继续使用既有导入弹窗和权限/调用逻辑。
4. 将数据字典的新增操作移到树底部，并将既有下载、导入操作收纳到标题右侧，继续使用原有权限和上传/下载逻辑。
5. 复用 Ant Design Vue 组件和全局样式 token；为新增标题和文字化入口补齐中英文 i18n key，仅调整局部布局与样式，不新增页面组件或业务逻辑。

验证：中英文 locale JSON 均可解析，目标文件 `git diff --check` 通过；`pnpm -F jetlinks-web-core build -- --module-name authentication-manager-ui` 在角色与组织改造后通过（10,786 个模块，31.64 秒），在数据字典改造后再次通过（10,788 个模块，36.26 秒）。构建保留既有 Rollup output option、CSS 注释和大包提示；未启动登录态页面进行浏览器交互回归。批量导入继续调用原有弹窗，角色新增仍只对管理员显示；数据字典的新增、下载、导入、选择和节点编辑/删除入口保持既有调用。

## 运行时运维中心日志与应用模版表格工具栏布局计划

状态：已实施并验证。

目标：统一运行时运维中心“日志管理 > 访问日志 / 系统日志”与“应用模版”的表格顶部插槽布局，跟随“接入组件 > 网络组件”：左侧页面标题，右侧搜索和该页面已有的顶层操作。

影响范围与 owning module：仅 `runtime-ui/modules/authentication-manager-ui` 的 `views/system/Log/Access/index.vue`、`views/system/Log/System/index.vue`、`views/application-center/Template/index.vue`。参考实现为 `runtime-ui/modules/device-manager-ui/views/link/Type/index.vue`。不修改 `ui/`、后端接口、权限定义、查询字段、表格列、行操作、路由、共享样式或 locale 资源。

实施步骤：

1. 三个 `j-pro-table` 使用 `headerLeftRender` 放标题容器和已有 i18n 标题；使用 `headerRightRender` 放右侧工具栏。
2. 将三个页面已有的 `ConditionFilter` 移到右侧工具栏；应用模版页面保留“新增应用模版”权限按钮，与搜索置于同一 `a-flex` 操作组。
3. 访问日志和系统日志保持只读：右侧只放搜索，不新增创建、删除、导出或清理等缺少业务契约的顶层按钮；详情行操作、筛选条件和请求参数保持不变。
4. 标题和工具栏样式仅写在对应页面内，保持网络组件的视觉层级和间距；不改动 `j-pro-table`、`ConditionFilter`、共享样式或任何共享核心组件。

风险 / 待确认：若“按钮操作”要求日志页新增导出、清理或其他顶层能力，须先明确操作行为、权限与接口契约；当前计划以保留其现有只读语义为准。用户已明确本次不改业务逻辑，也不因访问日志页超过 300 行而拆分组件。

验证方式：检查三页的标题、筛选回传、应用模版新增权限按钮和日志详情行操作；执行 `pnpm -F jetlinks-web-core build -- --module-name authentication-manager-ui`、Vue 文件行数检查和 `git diff --check`。若既有构建问题阻断验证，记录实际错误、待执行命令与剩余风险。

验证结果：三个页面均使用一组 `headerLeftRender` 与 `headerRightRender`，访问日志和系统日志的筛选条件仍分别回传 `search-access`、`search-system`，应用模版仍调用原有 `table.handleSearch` 与 `table.openCreateDialog`。`pnpm -F jetlinks-web-core build -- --module-name authentication-manager-ui` 构建通过，`git diff --check` 通过。访问日志 362 行、系统日志 288 行、应用模版 179 行；按本次确认范围不拆分既有访问日志页面。

## System Bulletin Ownership

公告接收列表的类型直接采用接收接口顶层 type，并由现有 normalizeBulletinType/resolveAnnouncementTypeLabel 兼容旧枚举、快照和当前语言；不将 provider 分类“公告”作为内容类型。register.ts 在接收源的 typeFilter 中声明查询列 type，选项与公告编辑页共用 BULLETIN_TYPE_VALUES，core 通过这一通用声明生成筛选，实际类型条件由 receivedDataSource.ts 原样传给接收查询接口。列表和筛选的类型值、文案保持同源，不新增类型接口、后端枚举或本地已读规则。按用户要求直接修正，本轮未运行页面复现、自动检查或构建；更新前端资源即可，无后端重启要求。

System bulletin pages, API contracts, types, notification detail rendering, and provider constants are owned by `views/system/Announcement/`; user-facing copy follows this module's locale convention. The shared web core only exposes generic notification-provider and detail-component registration points; it does not identify `SystemBulletin` or call bulletin APIs. SaaS modules may contribute menu binding metadata, but they do not implement bulletin pages or APIs.

### 系统公告原型对齐计划

状态：已按确认原型完成前端实现；真实后端数据和浏览器交互仍需联调确认。

目标与 owning module：公告页面和通知处理继续由 `ui/modules/authentication-manager-ui/views/system/Announcement/` 维护；运营端入口仍为“运营中心 > 资讯与公告 > 系统公告管理”。SaaS 运营人员在新增/编辑时选择 SaaS 端、一个或多个区域，二者可同时选择且至少选择一项；前端只保存范围，不展开区域项目。按新原型调整管理列表、轻量筛选栏和新增/编辑弹窗，不复制页面到 `saas-manager-ui`。

方案档案：采用“标准管理表格页”，因为运营人员的第一任务是按标题/摘要和发布状态定位公告并执行轻量 CRUD。首屏不再重复展示页面标题，调整为 `独立筛选面板（标题或摘要、状态、重置） -> 独立列表面板（左上新增 + j-pro-table）`，两个面板使用统一间距形成清晰分隔；列表保持 6 个主要信息列：标题（第二行摘要）、状态、弹窗提醒、创建时间、发布时间、操作。状态用 `j-badge-status`，新增是唯一主视觉动作，不增加 KPI、说明 banner、卡片台账或侧栏。搜索层按原型和窄改旧页采用固定轻量筛选/`ProSearch` 例外：只有关键词与状态两个固定条件，无保存搜索、远程选项或路由回显需求；不采用更重的 `ConditionFilter` 表达式交互。

编辑方案：新增/编辑继续使用完整弹窗，因为标题、摘要、弹窗提醒、Markdown 正文、投递范围和“保存草稿 / 保存并发布”存在跨字段校验及两种提交结果。标题和摘要同排，弹窗提醒与 SaaS/区域范围位于正文前，正文复用 Web Core 的 `MarkdownEditor`，底部提供取消、保存草稿、保存并发布。公告类型必填且新增时不预填默认值，在 `others.popup` 保存弹窗标记，并在 `others.deliveryScope` 保存 SaaS 与区域选择。

明确不做：不新增公告主表、投递任务表或副本映射表，不修改 `runtime-ui/`，不恢复接收用户、接收组织或发布人字段，不在前端查询或选择项目，不复制原型中的示例公告数据，也不引入新的页面级通用组件。

实施步骤：恢复摘要字段的编辑、保存和标题下摘要展示；增加“弹窗提醒”列；将筛选栏与列表拆成两个 `ContentPanel`，把新增按钮移到列表工具栏左侧，并加强标题与摘要的字号、字重层级；正文使用 Markdown 编辑器；增加 SaaS 复选框和区域多选，校验至少一项；保存成功后按提交意图调用 SaaS 公告编排接口；将页面标题、筛选文案、状态、按钮和提示同步到中英文 i18n；更新公告契约测试并执行样式、类型/构建和目标交互验证。

风险与待确认：当前后端 `SystemBulletinService` 的更新和删除都限定 `state=unpublished`，因此原型里“已发布公告直接编辑、删除”仅改前端会产生无效操作。推荐保持有效生命周期：未发布显示编辑/立即发布/删除，已发布显示查看/撤回；其余布局和字段按原型实现。若必须让已发布公告也能编辑或删除，需要另行扩展后端状态规则。现有通知一次性弹窗仍不是跨标签页/跨设备的原子领取，本次不处理该问题。

实现结果：`ManagementView.vue` 去掉重复的页面标题，用两个 `ContentPanel` 分隔筛选区与列表区；模块内 `AnnouncementListFilters.vue` 只维护关键词、状态和重置交互，查询仍由列表页负责。新增按钮位于列表工具栏左侧；公告标题使用 `--fs-20` 和 700 字重突出展示，第二行摘要保持常规字号与字重；两者通过局部 `:deep` 选择器命中 `j-ellipsis` 实际渲染的内部元素。列表同时增加弹窗提醒列，行内动作遵循未发布可编辑/发布/删除、已发布可查看/撤回的生命周期。`AnnouncementEditorDialog.vue` 复用 `MarkdownEditor` 保存单份 Markdown 字符串正文，关闭文件上传工具栏，保留标题和摘要的国际化兼容，并增加 SaaS/区域范围选择。`api.ts` 将 `others.deliveryScope` 与 `others.popup` 一次保存，保存并发布及列表发布/撤回统一调用 `/saas/bulletin/**`；旧的用户/组织发布弹窗与辅助逻辑已删除。

验证结果：本次操作级范围契约测试 5/5 通过，覆盖保存范围、发布/撤回 Body 映射、运行时 ID 归一化以及保存并发布的串行和失败状态；列表发布定向断言 1/1 通过，UI 样式门禁通过。范围保存/编排、Markdown 正文、登录首次弹窗、接收数据源与实时提示的既有定向前端测试 14 项通过；完整公告套件仍有当前工作区既有的多语言编辑器和 `system/NoticeRule` 项目运行时菜单断言不一致，不属于本次 Body 契约范围。使用 Vite 7 程序化兼容入口的模块生产构建此前通过，转换 11,083 个模块；本次未重复执行完整构建。完整 `vue-tsc` 仍因工作区既有诊断退出（1,312 行），公告目录命中 0 条；旧发布范围文件删除后未保留公告类型诊断。`index.vue` 为 139 行，`git diff --check` 通过。登录态页面、控制端到区域 Runtime Command 以及真实双账号铃铛/弹窗仍待部署联调。

### 公告类型字符串化与展示计划

目标与 owning module：公告类型的前端契约统一为普通字符串。运营人员在 `views/system/Announcement/components/AnnouncementEditorDialog.vue` 的新增/编辑弹窗中输入公告类型，默认值为 `default`、必填且最长 64 个字符；`api.ts` 保存字符串并在编辑时原样回显。管理列表增加“公告类型”列，右上角铃铛的公告卡片增加类型标签。

影响范围：公告页面、API 类型、通知文本装配和中英文 i18n 继续由 `ui/modules/authentication-manager-ui/views/system/Announcement/` 维护；共享 `jetlinks-web-core` 只为 `NoticeItem.vue` 增加业务中立的可选标签展示字段，不识别 `SystemBulletin`、不调用公告接口。该改动属于既有页面的单字段与单卡片展示调整，不改变页面壳层、筛选结构或主交互方案。

明确不做：不修改 `runtime-ui/`，不新增类型字典选择器、类型筛选或公告表，不改变 SaaS/区域投递、发布、撤回、铃铛已读和首次登录弹窗语义，也不把自定义类型强制映射为新的图标或颜色；未知类型继续使用现有默认公告图标。

实施与验证：将 `AnnouncementRecord`、`AnnouncementDraft` 和通知详情中的 `type` 收敛为字符串，移除保存时固定 `{ value, text }` 的逻辑；新增类型输入、列表列和铃铛卡片标签，并同步中英文占位文案。更新公告契约测试和通用通知卡片测试，检查修改后的 Vue 文件行数，执行公告定向测试、样式门禁、模块生产构建及 `git diff --check`。部署联调需验证自定义类型经过 SaaS 保存、Runtime Command 和项目副本后仍保持一致。

### 系统公告发布与接收链路适配计划

目标与 owning module：以 `notify-manager` PR #81 的发布投递、接收查询和 `/system/bulletin/received` 实时推送为后端事实源；`authentication-manager-ui` 保留当前系统公告管理原型，只适配“保存并发布”、右上角铃铛独立公告数据源和登录后首次弹窗。后端测试分支使用 `notify-manager` PR #81，前端测试分支使用本模块 PR #118；共享 `jetlinks-web-core` 只补业务中立的数据源扩展能力，不识别系统公告。

明确不做：不修改 `runtime-ui/`，不恢复公告类型或定向用户/组织选择，不再写入或读取通用 `/notifications` 收件箱，不把本地确认描述为服务端跨设备已读，也不提交、推送或创建新的 PR。SaaS 端和每个区域项目内仍是两套公告数据，前端不直接创建项目副本。

实施步骤：后端 `_save` 在事务完成后返回公告 ID，前端“保存并发布”串行执行 `_save` 与 `/saas/bulletin/_deploy`；保存数据中的 `others.deliveryScope` 只负责编辑回显，发布和撤回将当前范围转换为 `{ all, runtimes: [{ id, projects: [] }] }` Body 交给 SaaS 后端编排区域副本。铃铛查询、未读统计、已读确认和实时刷新继续使用 `/system/bulletin/received`；登录处理器只查询该独立数据源中未确认且 `others.popup=true` 的公告，弹窗关闭后按 `公告ID + publishVersion` 写入当前服务和账号隔离的浏览器确认记录；保留当前管理列表和 i18n 交互。

风险与验证：接收视图不保存服务端已读状态，因此“首次弹窗”只能保证同账号、同浏览器、同发布版本一次，跨浏览器或清理存储后会再次弹出。`notify-manager` 副本命令测试 2 项、`saas-manager` 编排测试 6 项、`tenant-notify` 可信上下文测试 24 项通过；`notify-manager` 数据库集成测试已完成编译，但本机无可用 Docker，Testcontainers 在进入业务断言前停止。前端定向测试和生产构建通过，公告目录无类型诊断。真实区域 Runtime Command、数据库自动升级及双账号浏览器联调仍须在完整部署环境验证。

公告正文保存和发布均要求非空：编辑器以当前中英文内容为准，至少一种语言有非空白正文才允许保存，不使用隐藏的旧正文或默认模板回填清空结果。后端在保存和发布入口执行相同的正文约束；已有空草稿的发布按钮禁用。

The notification-provider registration also declares the generic messageCategory = announcement metadata. The shared message center discovers the bulletin inbox from this registration even when the subscription channel list omits it. Inbox records are queried through the existing current-user notification endpoint, and the existing text/detail handlers remain in use; no bulletin API or provider constant is imported into core.

The announcement editor loads its supported types from `POST /system/bulletin/type` through `getAnnouncementTypes`; it does not call the legacy `/dictionary/s_bulletin_type/items` dictionary endpoint.

### Bulletin Tenant Data Access

Announcement management must declare `systemBulletin` as its menu asset type and enable data access, so service grants can apply the existing `tenant` (所在租户) policy. The repair pairs this menu declaration with the notify-manager bulletin entity's support for the framework-managed `tenantId` extension; management queries continue to use the existing AssetsHolder boundary. Verify that saving a tenant grant includes `systemBulletin`, and that project A can read its bulletin while project B cannot.

Existing deployments must synchronize the updated menu metadata, save the service's tenant data-access grant again, and use service configuration's “同步到订阅” action to refresh the affected projects' existing subscription snapshots. Saving the service grant alone does not update existing project policies. Historical bulletins without `tenant_id` need an explicitly verified project assignment before backfill; the publisher alone cannot establish ownership when an account belongs to multiple projects.

Validation: the menu grant regression and related bulletin tests pass (9 tests), the module production build passes, and the backend bulletin suite passes (21 tests). A local probe using the real tenant listener, entity asset supplier and tenant holder allows project A to read its bulletin and denies project B. Live management-list queries against deployed project sessions remain to be verified after the menu and subscription updates; the module has no lint script, and the workspace typecheck remains blocked by unrelated existing diagnostics.

### Bulletin Type Icons And Realtime Dialog

Goal: give the six built-in bulletin types one icon vocabulary, and open a centered announcement dialog as soon as the frontend receives a bulletin.

- `views/system/Announcement/bulletinTypeIcon.ts` owns the type-to-icon map (`default`, `maintenance`, `incident`, `release`, `security`, `policy`) and falls back to `NotificationOutlined` for unknown, historical or missing values. Icons only mark the content topic; they never carry severity or colour level.
- `views/system/Announcement/realtimeNotification.ts` routes both realtime arrivals and bell-record clicks directly to `openAnnouncementDetail`, with a centered, closable dialog and no right-corner tip. `我知道了` keeps the existing read confirmation and badge refresh; closing the dialog alone does not mark it read.
- Announcement dialog plan: keep `components/NotificationDetail.vue` as the shared renderer and scope the new skin to `.announcement-notification-modal`. The modal-content padding is cleared so the primary-colour header fills the complete top edge and both sides; it displays the localized announcement title and publication time above a separately scrollable Markdown body. The fixed footer uses compact right-aligned buttons; login popups place an unread-announcement count action beside confirmation. The generic Ant modal title is omitted to prevent duplicate headings; the bell and message-center embeds retain their compact metadata layout. Login confirmation, realtime read confirmation, APIs and Markdown compatibility stay unchanged. The shared Vue file remains below 300 lines; current verification is recorded with the login behavior below. Authenticated visual verification remains required for final browser spacing and long-content scrolling.
- `noticeListLoader.ts` decorates bell records with the business-neutral `noticeIcon` field, and `components/NotificationDetail.vue` shows the same icon in the announcement detail shared by the bell, the realtime dialog and the message center.
- Shared core exposes generic hooks through `noticeRealtimeHandler.ts`; the bulletin handler returns `true` to suppress the generic tip. Ordinary notifications retain their existing tip, and `NoticeItem.vue` renders `noticeIcon` when present. Core still contains no `SystemBulletin` name, bulletin API or bulletin copy.

The shared announcement handler and detail component apply to both UI checkouts. Reuse the existing localized content and explicit confirmation; realtime arrivals open the detail dialog, ordinary providers keep their existing tip, and only confirmation marks a bulletin as read.


### Base Menu Merge Compatibility

Goal: preserve the remote `system > platform/settings` menu restructuring while restoring the project-runtime announcement and subscription-management menus lost when `baseMenu.json` was resolved from the remote side during merge `8be1eb9`.

Scope: update only `baseMenu.json`, the focused menu ownership regression in `tests/systemBulletinOwnership.test.mjs`, and this section. Keep the remote menu hierarchy, URLs, ordering, permissions, and unrelated menu entries unchanged. Do not restore the pre-merge file wholesale or revive the remote-deleted iot `system/NoticeRule` entry.

Current ownership: `authentication-manager-ui` owns the `system/Announcement` page and notification integrations but no longer contributes an operations menu binding. `saas-manager-ui` contributes the single `owner: iot` entry under `operation/information`; runtime subscription-management history in this section does not change that current announcement boundary.

Validation: `baseMenu.json` parses successfully; aside from the restored NoticeRule and the runtime-required Announcement owner, the file canonically matches remote parent `44bcfd9`, while both cloud menu contracts match the pre-merge project-runtime semantics. The focused Node menu/announcement suite passes all 19 tests, the production build passes with 10,222 transformed modules, the built `dist/baseMenu.json` matches the source, and `git diff --check` passes. Authenticated project-runtime menu synchronization remains pending because no usable logged-in runtime context was verified in this task.

## Access Log User Filter

Access logs can be filtered by login username in `views/system/Log/Access/index.vue`. The displayed request user reads `context.username`; the filter sends a `json_value` condition on the `context` JSONB column, with `value.path: 'username'`, the selected comparison operator, and the normalized input value. The other filters, API path, backend, and menu remain unchanged.

## Project Owner Role Editing Guard

The system user edit dialog keeps profile fields editable for project owners while disabling the role selector when the stable runtime user type is `projectOwner`. The guard accepts the user-list `typeId` and the detail response enum object so list and detail response shapes behave consistently. It reuses the existing `FormItemRole` disabled contract, which also hides the add-role action and prevents tag removal. This guard still applies after the later position-entry change described below. The module production build (`pnpm -F jetlinks-web-core build -- --module-name authentication-manager-ui`) and `git diff --check` passed for the original guard change.

## System Two-column Layout Unification

The page-level left/right shells under `views/system/` now use the shared `EqualHeightColumns` component. Every matching page uses a `18.75rem` left track and `1fr` right track, with no outer padding, column divider, or hand-written flex/absolute/calc width compensation.

Owning pages and shared page bodies:

- `views/system/Department/index.vue`
- `views/system/Role/index.vue`
- `views/system/Dictionary/index.vue`
- `views/system/Calendar/index.vue`
- `views/system/Platforms/Api/index.vue`
- `views/system/Apply/Save/index.vue`

The scope excludes ordinary horizontal form rows, table/card rows, dialogs, drawers, and internal component layouts that do not define a page-level left/right shell. Business requests, permissions, routing, tabs, forms, and selection state remain unchanged.

The Calendar tag and calendar-content components no longer impose their own column width or divider. `views/system/Platforms/Api/index.vue` is the shared page body for Platforms, Platforms/Setting, Apply/Api, and Apply/View, so those consumers inherit the same two-column tracks and removal of the former mode-specific outer padding.

`views/system/Platforms/Setting/index.vue` also removes its redundant wrapper padding so the shared API body is not re-indented by that direct consumer.

Verification: all touched Vue SFC script/template blocks compile, the seven page entries expose the expected `EqualHeightColumns` tracks, the static scan finds no legacy page-level divider or flex/absolute/calc width compensation (the Region tree mask retains its business overlay positioning), `git diff --check` passes, and every touched Vue file remains below 300 lines. Build and TypeScript checks were intentionally not run by request.

## Department Tab Extensions

The Department page uses the shared `EqualHeightColumns` shell for its organization tree and content area, and lazy-loads its User and Property tab content. The Position tab is hidden by the page itself. Other UI modules can control the Property tab through `getRegisterComponents`: register a `hide` action against `system/Department:department-tabs` with target `property`; omit that action to keep the tab visible.

```ts
const getRegisterComponents = () => [
  {
    targetPage: 'system/Department',
    targetModule: 'department-tabs',
    target: 'property',
    mode: 'hide',
    code: 'hide-department-property',
  },
]
```

`getRegisterComponents` is evaluated during application startup. To show the Property tab, conditionally omit its `hide` action; runtime changes after startup require reloading the application registry. Position entries contributed by the registry are filtered from this page.

Scope is limited to `views/system/Department/index.vue` and the existing shared layout and component registry contracts. It does not change Department APIs, permissions, routes, or the community-edition User-only fallback. Verification covers the two-column slot mapping, lazy component loading, registry-driven tab filtering, active-tab fallback, and the touched Vue file line count.

Verification: the edited Department SFC passes a local script/template syntax compilation and remains below 300 lines. Build and TypeScript checks were not run for the layout follow-up by request.

## 组织与用户页面职位内容屏蔽计划

状态：已按“不删除代码，只做代码屏蔽”保留原实现，并完成可执行验证。

目标：组织管理与用户管理菜单页面不再展示职位相关页签、字段、表格列和筛选项；组织管理右侧用户表改为展示及筛选角色；用户管理新增用户时不再出现“蓝色标签由职位关联不可编辑”的提示或相应的角色禁用规则。

影响范围与 owning module：仅 `runtime-ui/modules/authentication-manager-ui` 的 `views/system/Department/index.vue`、`views/system/Department/user/index.vue`、`views/system/Department/util.ts`、`views/system/User/index.vue`、`views/system/User/components/EditUserDialog.vue`、组织页复用的 `views/system/Department/positions/Detail/AddUserDialog.vue` 及本文档。独立的职位管理菜单、职位详情、后端接口与职位绑定数据不在本次修改范围内；不改 `ui/` 或其他运行时模块。

实施步骤：

1. 保留组织管理页的职位组件、页签配置和筛选传递代码，通过条件或注释屏蔽职位入口，默认选中用户页签。
2. 将组织右侧用户表的职位列与职位条件替换为角色列与角色条件，沿用用户详情中的 `roleList` 和现有角色查询接口；保留当前组织用户查询的成员范围，避免隐藏职位入口时改变已有用户是否出现在表格中。
3. 用户管理表格的职位列及筛选通过注释屏蔽并保留原实现；两个菜单页面的新增用户弹窗隐藏职位选择，其中职位详情自己的新增用户入口仍保留职位选择。
4. 用户管理弹窗保留职位输入、联动函数、查询和关联提示的原实现，以注释屏蔽职位联动导致的角色禁用和蓝色标签提示。编辑已有用户时仍回传原有职位 ID，避免后端全量绑定逻辑把隐藏的职位关系清空；角色选择继续遵守管理员、项目所有者等既有只读限制。
5. 同步更新本节、组织页签扩展和用户页签筛选说明；保留的职位子页代码不再通过组织管理页签进入。

风险 / 待确认：后端开启职位自动关联角色时，用户从角色选择中移除的职位继承角色仍可能因保留原职位绑定而再次出现；本次仅取消前端“不可编辑”规则，不调整后端授权模型。角色列以用户详情返回的角色为准。

实现入口：`Department/index.vue` 屏蔽职位页签并默认选中用户；`Department/util.ts` 与 `Department/user/index.vue` 使用 `roleList` 列及 `id$in-dimension$role` 筛选，原职位列和筛选代码保留并注释；`User/index.vue` 注释屏蔽职位列及筛选分支；`User/components/EditUserDialog.vue` 注释屏蔽职位输入和职位联动的禁用、提示、查询，但编辑时继续提交详情中的职位 ID；组织页复用的 `Department/positions/Detail/AddUserDialog.vue` 只在职位详情入口展示职位选择和关联提示。

验证结果：上一轮本地 `http://localhost:9200/#/system/ou/department` 只显示用户页签，用户表显示角色列及角色筛选，筛选候选项可正常加载；该页新增弹窗没有职位字段或职位关联提示。`http://localhost:9200/#/system/ou/user` 的表格及筛选没有职位项，新增弹窗没有职位字段或蓝色标签提示。本次改为注释或条件屏蔽后，复核原职位列、表单、联动函数、查询和路由处理仍保留，页面屏蔽逻辑继续有效；模块生产构建通过（10,832 个模块，35.74 秒），`git diff --check` 通过。构建仍有既有的 Rollup output option、CSS 注释和大包提示。模块没有 lint 脚本；`pnpm exec vue-tsc --noEmit -p modules/authentication-manager-ui/tsconfig.json` 仍因工作区的 612 项现有诊断退出，目标文件诊断已按原代码位置复核。页面验证只打开、关闭弹窗，未提交用户数据；编辑时保留职位 ID 与职位详情弹窗保留职位选择通过代码路径检查，仍需在有相应测试数据时做提交回归。

交付入口：实现提交 `99303a2`；[PR #102](https://github.com/jetlinks-v2/authentication-manager-ui/pull/102) 从 `codex/2.12-uat-next-hide-position` 申请合入 `2.12-uat-next`。

## Department User Role Filter

组织成员列表 `views/system/Department/user/index.vue` 的角色单元格直接展示 `formatRoleNames` 及既有空值文案，移除内层 `j-ellipsis` 包装；脚本和角色名称表达式与基线一致，查询与角色筛选规则保持原样，组件编译检查通过。

The Organization Management User tab maps the Role condition to the backend `UserDimensionTerm` contract in `views/system/Department/user/index.vue`:

- `为空` (`isnull`) uses `id$in-dimension$role$not$any`, generating `NOT EXISTS` for a Role-dimension binding.
- `不为空` (`notnull`) uses `id$in-dimension$role$any`, generating `EXISTS` for a Role-dimension binding.
- Exact and multi-value matching use `id$in-dimension$role`; `not` and `nin` use the `$not` relation variant for selected-role exclusion.

`ConditionFilter` supplies the required non-empty placeholder for null-state terms; the `$any` query extension deliberately ignores that value. The user table retains the existing organization membership query, including users associated through a Position. Scope is limited to the runtime UI adapter and does not change the user API, data model or backend binding rules.

## Department Position Role Filter

The retained Department Position subpage code keeps selected-role filtering on the existing `id$position-role$position` contract, although Organization Management no longer displays its Position tab. For `为空` and `不为空`, the runtime UI removes only the role-null condition from the request, loads all position details for the selected organization, filters their returned `roles` arrays, and restores normal pagination. The user API, role model, position API, and other position pages remain unchanged.

## Department Position Parent Filter Label

The Parent Position filter keeps IDs as its query value and uses `loadSelectedOptions` to resolve selected positions from the same organization-position tree used by the selector. The tree request is shared for the active page and is invalidated after a position is created, updated, or deleted, preventing duplicate organization-tree and position-list requests when filter conditions change. The selector and filter token therefore both render the complete hierarchy (for example, `Root Organization / First-level Organization / Position`) instead of an ID; no API contract, data model, or backend behavior changes.

## System Management List Layout

The `views/system/` list pages that combine `ConditionFilter` with `j-pro-table` use the shared `PageHeader` list shell: the page title stays on the left, filtering and the primary create action stay on the right, existing batch actions remain in the table toolbar, and dropdown-based batch actions stay grouped.

These list pages also use `FullPage hasPadding` so their table content keeps the same page inset. `views/system/Announcement/components/ManagementView.vue` is the explicit later exception: it owns a two-panel search/list shell, so the route layout does not wrap it in another `ContentPanel`.

The Role page uses the shared `EqualHeightColumns` shell for its role-group selector and role list, with the system-wide `18.75rem` / `1fr` tracks and no outer padding or divider.

Scope is limited to the matching `index.vue` files outside `Apply`, `Basis`, and `NoticeRule`. The change does not alter request parameters, permissions, route registration, API contracts, or batch-action behavior. Implementation verification covers filter-to-table query flow, primary and batch action placement, module build diagnostics, and touched Vue file line counts.

Verification:

- All 12 matching Vue files contain one `PageHeader`, one `ConditionFilter`, and one `j-pro-table`; their SFC templates and `script setup` blocks compile independently.
- The production build passes from `jetlinks-web-core` with the programmatic Vite entry documented below.
- The module-wide Vue type-check still exits non-zero because of pre-existing shared-core and legacy-module diagnostics; it reports no new `PageHeader`, list-title i18n, or shared list-layout contract error.

## 平台管理与用户管理列表工具栏布局计划

状态：已实施并验证。

目标：将“系统设置 > 平台管理”的权限管理、菜单管理、公告管理，以及“系统设置 > 组织与用户 > 用户管理”的列表表头统一为网络组件的结构：左侧显示对应列表标题，右侧放条件搜索和该页面原有的顶层操作。

影响范围：仅 `views/system/Permission/index.vue`、`views/system/Menu/index.vue`、`views/system/Announcement/components/ManagementView.vue`、`views/system/User/index.vue`、现有中英文 locale（仅在缺少标题键时）和本文档。保留接口、查询参数、树展开、权限控制、导入导出、弹窗、行操作、路由及共享 `j-pro-table`、`ConditionFilter` 实现。

实施步骤：

1. 四页分别在 `headerLeftRender` 渲染现有 i18n 标题，`headerRightRender` 渲染搜索与已有顶部操作。
2. 权限管理保留新增与批量导入/导出；菜单管理保留新增与管理员菜单配置；公告管理保留新增；用户管理保留新增与导入/导出，均与搜索同行右对齐。
3. 沿用网络组件的标题层级和间距，只添加页面内必要的响应式样式；不添加无业务契约的操作或统计信息。

菜单树由 `CorePagination` 单独按一级菜单分页。`views/system/Menu/index.vue` 将本页根节点及其 `children` 交给表格展开，不再由表格内部分页；切页不请求接口。`views/system/Menu/useMenuRootPage.ts` 用完整树计算新增排序，与页脚的总数分开。 Chromium 回归（运行时根目录 `tests/runtimePaginationSurfaces.test.mjs`）使用 16 个一级菜单复现旧页脚数量为 2；修复后始终只有 1 个，第一页 12 项、第二页 4 项，切换 24 条后显示全部 16 项。展开子项、翻页、换容量合计只查询一次。模块构建通过；模块 `vue-tsc` 修改前后均为 539 条诊断，无新增，未配置独立 lint。

菜单配置跳转：`views/system/Menu/index.vue` 的管理员菜单配置按钮使用 `menuStore.jumpPage('system/Menu/Setting')`，通过菜单映射解析目标路由并携带运行时项目上下文；已移除不再使用的 `useRouter` 实例。管理员可见性与目标页面保持原约定。

跳转调整验证：页面 Vue SFC 模板/脚本编译、`pnpm -F jetlinks-web-core build -- --module-name authentication-manager-ui`（55.12 秒）与 `git diff --check` 通过。模块未配置 lint 脚本；`pnpm exec vue-tsc --noEmit -p modules/authentication-manager-ui/tsconfig.json` 报告 605 项工作区类型诊断，本页 3 项均位于与 HEAD 一致的子菜单排序代码，改动位置无诊断。未进行登录态点击验证，菜单配置页面在项目运行时的实际导航仍需页面回归确认。

风险与验证：现有文档中的 “System Management List Layout” 描述已由本次实际页面实现校正：四页均按标题左置、工具右置的表格插槽布局呈现。筛选参数、菜单树展开、各权限按钮及用户导入导出行为保持原实现；`pnpm -F jetlinks-web-core build -- --module-name authentication-manager-ui` 和目标文件 `git diff --check` 均通过。构建仍报告工作区既有的 Rollup `input` 配置、CSS `//` 注释及大包提示。

## 菜单配置的 owner 边界

### 占位目录导致全量保存失败：修复计划（待确认）

- 目标与证据：管理员保存 `/menu/iot/_all` 时不再提交模块挂载用的空目录。当前 `notify-manager-ui/baseMenu.json` 的 `system` 节点仅有 code、owner 和 children；`Setting/utils.ts#flattenMenus` 为其补出 `id: system`，`createMenuDrafts` 按 ID 合并后将其与真实“系统设置”同时保留。使用真实菜单 JSON 和当前转换函数，排除附件中的异常节点后仍能重新生成无 name 的 `id: system`，与附件第一条一致。后端 `MenuEntity.name` 对应非空列，`DefaultMenuService#saveOwnerMenuAll` 删除旧菜单后保存全量载荷；尚未取得目标服务异常堆栈，具体数据库错误待核实。
- 影响范围：M 级，owning module 为 `runtime-ui/modules/authentication-manager-ui`；实现集中在 `views/system/Menu/Setting/utils.ts` 及必要的加载/同步调用点，回归补入 `tests/menuSettingOwners.test.mjs`。
- 实施步骤：在构造草稿和同步权限前识别本地无 ID、无 name 的挂载占位目录，按同 owner、同 code 的唯一真实目录解析父级，不生成独立菜单；保留真实菜单按 ID 合并的规则、服务端已有 parentId、显示状态与排序；用通知模块真实定义覆盖已有环境及首次加入通知菜单的保存载荷。
- 范围之外：不修改后端接口、表结构、公共 core、`ui/` 或通知模块页面，不按 code 合并具有独立 ID 的真实菜单，不直接执行目标环境的全量菜单保存。
- 风险与兼容：占位目录缺少真实目标或存在多个同 owner/code 目标时不能猜测父级，需阻止无效载荷并明确报告；跨 owner 引用、隐藏系统菜单、已保存通知菜单及部分 owner 保存失败仍沿用现有语义。
- 验证计划：执行 `node --test tests/menuSettingOwners.test.mjs tests/menuAssetTypes.test.mjs`，覆盖空目录不入载荷、新通知菜单正确挂载、真实同 code 不同 ID 不丢失及 owner 隔离；在 `runtime-ui/` 执行 `pnpm exec vue-tsc --noEmit -p modules/authentication-manager-ui/tsconfig.json --pretty false` 和 `pnpm -F jetlinks-web-core build -- --module-name authentication-manager-ui`，区分既有诊断与新增问题。模块未配置独立 lint。真实后端保存、刷新回显及服务堆栈仍待联调；当前尚未实施修复。

当前行为：`views/system/Menu/Setting/` 将菜单配置拆成项目菜单（`iot`）与应用菜单（`app`）两个 Tab，默认进入项目菜单。仅涉及运行端本模块；后端、初始化流程和运营端保持原实现。

实现入口：页面 `index.vue` 负责 Tab、菜单树及反馈，`useMenuSetting.ts` 维护两个 Tab 的独立草稿与交互生命周期，`menuSettingService.ts` 编排查询与按 owner 保存，`utils.ts`、`menuTree.ts` 负责纯数据转换。查询通过 `api/system/menu.ts#getMenuDefinitions` 调用现有 `/menu/_query/no-paging`，同时读取 `iot`、`app` 和空 owner，避免树查询在缺少跨 owner 祖先时丢节点；本地模块定义直接按 ID 合并，避免同 code、不同 ID 的候选串选或丢失。

保存与同步统一展开节点后按 owner 分别调用 `/menu/{owner}/_all`，每份载荷只含对应 owner 的平铺节点并保留 `parentId`，防止接口递归覆盖不同 owner 的子菜单。本地定义的 owner 不随勾选、拖拽或提交改变；空 owner 兼容为 `iot`。已有菜单保留勾选和排序，新候选默认未选中；个人中心、消息订阅及其子菜单等未展示的系统定义随对应 owner 保留提交。权限同步按菜单和按钮 ID 补充权限动作，并保留当前草稿的选择、层级和排序。

模块可在菜单定义的 `removeOnSync` 声明该节点已退役的功能权限及资产类型。菜单配置按节点 ID 应用声明，提交时剥离同步元数据。巡检计划和排班在两种 owner 下通过此机制移除旧巡检岗位声明。

用 `node --test tests/menuSettingOwners.test.mjs` 验证两种归属的旧巡检岗位权限清理及其他授权保留。发布后在已有环境执行「同步系统菜单权限」，重新读取计划和排班菜单确认旧项已移除。

失败与兼容：所有 owner 请求成功后才提示成功并刷新，部分失败保留草稿并提示失败 owner；接口之间没有整体事务，不执行自动回滚。本次不迁移历史 `cloud` 数据，遗留前端 `cloud` 定义由配置维护者改为 `iot`。

验证：模块内执行 `node --test tests/menuSettingOwners.test.mjs tests/thirdPartyLoginMenu.test.mjs tests/applicationTemplateMenuPreview.test.mjs`，22 项全部通过，其中 15 项 owner 配置回归覆盖分栏、ID 隔离、新菜单选中/取消选中的保存回显、跨 owner 父子引用、隐藏系统菜单保留与个人中心去重、拖拽层级/环、权限同步及部分失败重试。隔离浏览器使用真实页面、Vue 和 Ant Design Vue，替换请求为测试数据，验证默认项目 Tab、应用 Tab、新页面默认未选中、选中后跨 Tab 保留草稿，以及部分保存失败时保留草稿和确认框、显示失败 owner；未写入真实后端。

在 `runtime-ui` 执行 `pnpm -F jetlinks-web-core build -- --module-name authentication-manager-ui` 通过（11,141 个模块，18.13 秒），保留既有构建配置、CSS 注释及大包提示；`node ../ui/scripts/check-ui-style.mjs --files modules/authentication-manager-ui/views/system/Menu/Setting/index.vue` 和模块 `git diff --check` 通过。页面为 94 行，新增 hook、service 和纯转换文件均低于 300 行。模块未配置 lint 脚本；`pnpm exec vue-tsc --noEmit -p modules/authentication-manager-ui/tsconfig.json --pretty false` 仍有 590 项既有诊断（修改前 599 项，忽略行号变化无新增诊断，配置页及新增逻辑均无诊断），完整类型检查尚未通过。

剩余验证：尚未执行真实后端写入、登录态拖拽及刷新回显联调。可在 `runtime-ui` 执行 `pnpm -F jetlinks-web-core dev --port 9201` 后，以管理员登录目标环境验证两份 owner 载荷的持久化结果；修复工作区既有类型问题后重跑上述类型检查命令。本次不自动修复数据库中的历史归属或跨 owner 的原始父子配置。

## System Basis Navigation Layout

运行时基础配置通过 `views/system/Basis/Form.vue` 使用 core 的 `PlatformSettingsEditor`，与初始化页共享外观设置、草稿预览、地图和接口基础地址卡片。设置页外观和地图按区块页内编辑、取消和保存，接口基础地址继续逐项保存；`system/Basis:update` 控制编辑；字段注册由 core 公共入口提供，原 `fieldRegistry.ts` 兼容转导出。SaaS 自定义域名继续追加到外层 `system/basis:basic`。

已有 `front.layout`、`layoutVariant`、`headerTheme` 以及扩展配置在保存时保留。当前页面不再提供菜单布局和主题编辑器；共享 system store 仍按既有规则应用布局，缺失或非法值回退 `side`。契约与验证结果集中维护于 [core 页面说明](../../jetlinks-web-core/src/views/README.md#基础配置与初始化共享布局)。

## Application Center

### 「开放与集成」初始化查询权限

`baseMenu.json` 在「开放与集成」根节点 `application-center`（`/open`，owner 为 `iot`）绑定 `open_api` 的 `query` 动作。运行时 `jetlinks-web-core/src/views/init-home/Menu/index.vue` 初始化菜单时会保存该配置。已初始化的环境可在菜单管理为该节点补充权限。

授权影响：按现有规则，角色获授该根菜单时会获得 `OpenApi → 查询`，可访问部署中由此权限控制的摄像头信息、实时视频地址和告警查询接口。

验证：以模拟后端检查初始化的 `PATCH /menu/iot/_all` 载荷，确认只有目标节点新增 `open_api/query`；菜单和应用权限相关回归通过。真实回显待在注册了 `open_api` 的新环境完成初始化后，通过菜单管理核对「OpenApi → 查询」的勾选状态。

运行时工作区无独立 lint 命令。模块类型检查仍有工作区诊断，复验命令为 `node node_modules/vue-tsc/bin/vue-tsc.js --noEmit -p modules/authentication-manager-ui/tsconfig.json`。安装声明的 `mathlive` 依赖后，在 `jetlinks-web-core` 目录重跑 `node ../node_modules/vite/bin/vite.js build -- --module-name authentication-manager-ui` 验证模块构建。

### API Application Implementation Plan

Status: implemented; verification complete with backend build blocked by the workspace's unavailable parent artifact.

Goal: add a complete API application workspace matching the approved prototype: credential list and search, create, enable/disable, copy and delete, API permission grants, credential-signed API debugging, and application-scoped access logs with detail and export. Search uses the shared `ConditionFilter` component.

Owning module and scope: the primary owner is `ui/modules/authentication-manager-ui`, under `views/application-center/ApiApplication/`, its typed `api/application-center/apiApplication.ts` boundary, `baseMenu.json`, and the existing Chinese/English locale resources. If the selected `授权应用` values cannot be represented and enforced through the current application/grant contracts, only a narrow supporting contract and tests in `modules/authentication-manager` may be added after that gap is verified. `runtime-ui/` is outside this change.

Interaction profile: use the standard management-table page because operators need to find credentials, compare key operational fields, copy secrets, and run repeated row actions. Keep create in the table toolbar, expose the most common row actions directly, and place permission, debugging, logs, and destructive actions in the row action area or `更多`. Use `JlDrawerShell` for the three focused workspaces and `EditDialog` for creation.

```text
+ ConditionFilter ----------------------------------- [新增API应用] +
| 密钥名称 | AppKey | AppSecret | 创建时间 | 状态 | 操作/更多          |
+-------------------------------------------------------------------+
                         | 权限设置 | 接口调试 | 接口日志
                         v
              + JlDrawerShell focused workspace +
```

Implementation steps:

1. Add the menu/route entry, typed models, response normalization, and request wrappers. The list queries the active `ApplicationEntity` contract with `provider = internal-standalone` and the bitmask-membership condition `integrationModes in$any [apiServer]`, then appends terms emitted by `ConditionFilter`; it does not use the deprecated `/api-client` model.
2. Implement the paged list with prototype columns for name, description, AppKey, masked AppSecret, creation time, status, and actions. Add deliberate copy feedback, enable/disable confirmation where appropriate, deletion confirmation, loading/empty/error states, and post-mutation refresh.
3. Implement the create dialog with name, description, and multi-select `授权应用`. Generate the AppKey/AppSecret through the supported application contract, persist an `internal-standalone` API-server application, and create full API-group grants by default as described by the prototype.
4. Implement permission settings from `/open/api/group/**` and `/open/api/spec/**`: grouped APIs, group-level and operation-level selection, selected counts, existing-grant echo, save progress, and refresh after success. Only granted specifications are exposed to the debug workspace.
5. Implement API debugging by adapting the existing API explorer/test capability instead of copying it. The request must be signed with the selected API application's AppKey/AppSecret and support method, path/query/header/body input plus request/response status, headers, body, timing, loading, and failure states.
6. Implement API logs from `/logger/access/_query`, constrained by `context.openApiClientId = AppKey`. Provide keyword, status, and date filters; method/path/IP/status/duration/time columns; request/response detail; paging; and export using the existing project export mechanism.
7. Keep request orchestration outside presentation components, put all operator-visible copy in `locales/lang/zh.json` and `locales/lang/en.json`, reuse shared JetLinks/Ant Design components, and split new or substantially edited Vue files so each remains at or below 300 lines.

Explicit exclusions: do not modify `runtime-ui/`, revive `ApiClientController` or other deprecated `/api-client` code, invent quota/traffic metrics, add an admin dashboard shell, duplicate the existing API explorer, or refactor unrelated Application Center pages.

Risks and confirmation gates:

- `授权应用` must affect real runtime access, not just form metadata. Before implementation, verify whether existing API group asset access and application dimensions can enforce the selected business applications. If not, add the smallest transactional backend binding contract in `modules/authentication-manager` and cover it with tests.
- AppSecret stays masked by default and is only revealed/copied through an explicit action; the implementation must avoid placing it in URLs, logs, or persistent browser state.
- The existing API test page uses the signed-in operator session. The new debugger must prove that requests are made with the selected API application signature and that ungranted APIs cannot be selected.
- Confirm that access logs retain and can query `context.openApiClientId`; if the environment lacks the field or query support, record the backend gap before widening scope.

Implementation result and key locations:

- `api/application-center/apiApplication.ts` and `views/application-center/ApiApplication/useApiApplication.ts` define the typed CRUD, business-application, API-group grant, OpenAPI, and access-log boundaries. The list uses `ConditionFilter` terms plus `provider = internal-standalone` and `integrationModes in$any [apiServer]`; no deprecated `/api-client` controller is used.
- `views/application-center/ApiApplication/index.vue` provides the paged credential ledger, masked AppSecret, copy/reveal action, status action, delete guard, and post-mutation reload. `CreateDialog.vue` uses `EditDialog`, normalizes its multi-select value to a valid string array so an empty selection cannot render or submit as a blank item, and persists generated credentials with selected business-application IDs.
- `PermissionDrawer.vue`, `DebugDrawer.vue`, and `LogDrawer.vue` use `JlDrawerShell`. Permission selection echoes and saves group/operation grants; debug requests are limited to granted specs and sign same-origin requests with `X-Client-Id`, `X-Timestamp`, and `X-Sign`; logs filter on `context.openApiClientId`, show detail, and generate a CSV from the existing query endpoint.
- `baseMenu.json` and both locale files register the route, resource actions, and synchronized Chinese/English copy. New Vue SFCs are all below 300 lines and `runtime-ui/` remains untouched.
- `modules/authentication-manager` extends `ApplicationSaveRequset` with optional `businessApplicationIds`, checks `business_application:save`, binds the API application's system user to that dimension transactionally, clears authorization cache after commit, and removes bindings when the API application is deleted. `ApplicationSaveRequsetTest` covers generated/preserved AppKey behavior and grant target binding.

Verification: `baseMenu.json` and locale JSON parse successfully; all new SFCs compile in the `authentication-manager-ui` production build (`9954 modules transformed`, build passed); focused `vue-tsc` output has no diagnostics for `ApiApplication`; new Vue files remain at or below 300 lines; and `git diff --check` passes. The API-application query regression now shares one fixed-term builder across both request paths and uses `integrationModes in$any [apiServer]`; the create dialog also normalizes the authorization multi-select before rendering and submission. `pnpm -F jetlinks-web-core build -- -- --module-name authentication-manager-ui` passed again with `9954 modules transformed`. Full workspace `vue-tsc` remains non-zero on pre-existing `jetlinks-web-core` diagnostics. The focused backend test was added, but Maven cannot reach its compile/test phase because the workspace does not contain `jetlinks-parent` and the configured Nexus returns HTTP 401; the Java diff was reviewed against existing `DimensionUserBindUtils`, `AssetsHolder`, and `TransactionUtils` call patterns. Authenticated browser smoke testing remains pending because the local dev page redirects to login.

### Application Template Url Plan

Status: implemented after confirmation. Verification for this pass is limited to JSON parsing, static scans, scoped diff whitespace checks, and Vue SFC line counts; build and `tsc` were skipped by request.

Goal: let operators maintain an application template introduction URL through `templateUrl`, then open that URL from the ProjectApplication create template list's detail action.

Owning module and scope: `ui/modules/authentication-manager-ui`. The change is limited to `views/application-center/Template/Save/`, `views/application-center/ProjectApplication/Create/`, the business-application/application-template API types, `applicationModel.ts`, and existing Chinese/English locale resources. It does not change backend Java code, `saas-manager-ui`, or `runtime-ui`.

Implementation:

1. Add editable `templateUrl` to the application template summary area with a 64-character limit and existing `InputEditable` behavior.
2. Preserve `templateUrl` when normalizing application templates for ProjectApplication creation.
3. Change the template list "detail" action to open `templateUrl` in a new tab when configured, while retaining the existing local preview modal for templates without a URL.

Verification result:

- `Template/Save` edits and saves `templateUrl` with the existing `InputEditable` interaction and 64-character validation.
- `ProjectApplication/Create` normalizes `templateUrl` from the business application template entity and opens it in a new tab from the template detail action when configured.
- Old templates without `templateUrl` keep the existing local preview modal fallback.
- `locales/lang/zh.json` and `locales/lang/en.json` parse as valid JSON.
- Touched Vue SFCs stay below 300 lines. Build and `tsc` are intentionally not run per the task constraint.

Risks: `templateUrl` relies on the existing backend template field being returned by the list/detail APIs. Authenticated browser smoke testing remains pending.

#### 运行时模板介绍侧滑改造

状态：已按确认方案完成。创建应用时，模板详细介绍参考原型 `https://jetlinks-ai-new.ez7268-453.workers.dev/midhub/open/industry`，在同一弹窗内部从右侧滑入，返回后继续填写。

范围与入口：仅运行时 `runtime-ui/modules/authentication-manager-ui` 的 `views/application-center/ProjectApplication/Create/`、必要的模板读取类型／转换、现有 locale 和本文档；不修改运营端 `ui/`、后端接口、权限配置规则或创建提交载荷。

实现与交互：

1. `TemplateSelector.vue` 的「详细介绍」统一打开当前创建弹窗内部的右侧滑入内容区，替换嵌套 Modal 和自动打开 `templateUrl` 的分支。原创建表单保持挂载，返回时保留名称、描述、图片、模板选择及滚动位置；预览不自动选择模板。
2. `Create/TemplatePreview.vue` 复用 `SlantedTabs` 承载「文档介绍／权限」两块内容。文档通过现有 `getApplicationTemplate` 读取模板 `i18nDocument`／`document`，复用只读 `MarkdownEditor`；权限读取现有 `/business-application-template/{id}/menus` 的已配置菜单及按钮。`Create/templatePreviewModel.ts` 复用模板配置的授权标志归一化，兼容扁平 `parentId` 与嵌套 `children`，保留已授权子菜单的父级路径，通过 Ant Design Collapse／Tree 只读展示菜单，在所属菜单右侧用 Tag 回显已授权按钮；不展示资产策略编辑。空内容、加载失败及重试分别反馈，不把失败当作未配置。
3. `Create/useTemplatePreview.ts` 管理预览状态和按需请求，文档与菜单独立加载，模板切换和关闭后忽略过期响应；移除原菜单名称的全局缓存，避免跨预览沿用旧配置。返回按钮、关闭及 Escape 的预览态行为均先回到模板选择，表单态继续沿用关闭弹窗行为。使用同一弹窗标题和底栏，背景表单暂时 inert，入场聚焦预览、退场归还触发按钮焦点；不叠加第二层遮罩或弹窗。窄屏内容在当前容器内滚动，侧滑尊重减少动画设置。

按钮权限回显修复（S，已完成）：`Create/templatePreviewModel.ts` 保留已有归一化结果中的已授权按钮 ID 与国际化名称；`Create/TemplatePreview.vue` 的折叠标题与树节点共用局部 `TemplatePreviewMenuRow.vue`，在所属菜单同一行右侧以只读标签展示按钮，覆盖顶层菜单和任意层级子菜单。沿用 `normalizeGrantedMenus` 对 `buttons`／历史 `actions` 和授权标志的兼容；未授权菜单仅作为父级路径保留时不展示其按钮。范围限运行时预览、现有回归测试和本文档，不调整接口、授权配置或权限写入。

按钮右侧布局调整（S，已完成）：仅调整 `Create/TemplatePreviewMenuRow.vue` 的布局样式，菜单名在左、按钮标签在同一行右侧，按钮较多时在右侧区域换行；保留现有权限数据与只读交互。组件 script／template／scoped-style 编译与 `git diff --check` 通过，真实页面确认空间配置、空间态势、监控墙的按钮组与菜单名同排，按钮组右边缘与所在行对齐。本轮样式调整未重复运行数据回归、全量类型检查或生产构建，沿用下方此前的验证结果。

菜单行分隔调整（S，已完成）：仅在 `Create/TemplatePreview.vue` 的菜单树每行增加 `1px solid var(--line)` 底部边框，保留菜单与按钮的对齐和权限数据。组件共 138 行，script／template／scoped-style 编译与 `git diff --check` 通过；真实页面确认 11 个菜单行均有底部分隔线，包含无按钮的菜单行。本次纯样式调整未重复运行数据回归、全量类型检查或生产构建。背景微调（S，已完成）：分组内容区改用已有的浅色 `var(--bg-2)`（`#FAFAFA`），增强与行分隔线的区分。SFC 解析与 scoped-style 编译通过；真实页面确认背景为 `rgb(250, 250, 250)`，行边框仍为 `1px solid rgb(236, 239, 243)`，对比效果已核对。

按钮回显验证：现有预览回归测试共 8 项通过，新增覆盖按钮授权过滤、国际化名称与 ID 回退、不同菜单相同按钮 ID、历史 `actions`／授权标志、未授权父级路径和输入不变性。两个相关 SFC 的 script／template／scoped-style 编译通过（`TemplatePreview.vue` 134 行、`TemplatePreviewMenuRow.vue` 60 行），`git diff --check` 通过；9201 真实页面确认「空间配置」展示查看／新增／编辑／删除／导入，「空间态势」展示查看／操作，「监控墙」展示查看／新增／编辑／删除，无按钮的菜单正常保留。重新执行下方 `vue-tsc` 命令仍有 569 条诊断，预览相关文件无诊断，完整类型检查尚未通过；本次未重跑生产构建，工作区未配置独立 lint 脚本。

模板卡片样式修正（S，已完成）：以用户补充的选中／未选中对照图为准，仅修改 `Create/TemplateSelector.vue`。单卡改为 88px 高的横向布局：左侧 44px 模板图标，右侧依次为名称、单行省略描述、带文档图标的详细介绍链接；使用 12px 圆角和 8px 卡片间距，移除独立底栏和箭头。选中卡片使用整卡浅蓝底、蓝色边框及右上角实心勾选标记，未选中卡片使用白底浅色边框且不显示空心选择圈。保留两列及窄屏单列规则、整卡选择、侧滑预览和现有数据来源，不调整接口或创建表单。

卡片样式验证结果：`TemplateSelector.vue` 共 194 行，通过当前 core 依赖的 `vue/compiler-sfc` 完成 script／template／scoped-style 编译，`git diff --check` 通过。真实页面测得卡片为 302.5×88px，描述为 `nowrap`／`ellipsis`；已验证左侧安防卡片选中、右侧养老卡片未选中的对照效果，并保存截图。点击储能卡片的详细介绍并返回后，安防卡片仍选中，触发按钮焦点正常恢复。此次局部展示修改未重复完整 typecheck／build，下方完整构建和类型检查结果来自此前侧滑改造阶段；工作区未配置独立 lint 脚本。40rem 以下单列样式保持原规则，本轮未重复窄屏实测。

复用判断：当前 core `JlDrawerShell` 基于独立的 `a-drawer` 浮层和头尾结构；本次需要替换同一 Modal 的内容并保留表单，因此使用局部过渡容器组合已有页签、Markdown 和 Ant Design 菜单树／折叠组件，不修改公共抽屉。

验证结果：

- `node --test tests/applicationTemplateMenuPreview.test.mjs` 的 8 项回归通过，覆盖菜单层级与同名不同 ID、父级路径与未授权叶节点过滤、已授权按钮归属和名称、历史按钮字段与授权标志、国际化文档和原文回退、独立失败／空态及重试、快速切换的过期响应、关闭后的请求失效和重开默认页签；使用真实转换函数与 Vue hook，仅替换请求 I/O 和无关环境边界。
- 侧滑改造阶段的三个相关 SFC 的 script/template/scoped-style 编译通过（当时创建入口 175 行、模板选择 156 行、预览 93 行），中英日 JSON 与 `git diff --check` 通过。工作区和模块未配置独立 lint 脚本。
- 在 `runtime-ui/` 执行 `pnpm --config.verify-deps-before-run=false exec vue-tsc --noEmit -p modules/authentication-manager-ui/tsconfig.json --pretty false`，修改前后均为 569 条既有诊断，归一化行号后完全一致，无新增错误；完整类型检查仍需清理历史诊断后重跑。
- 在 `runtime-ui/jetlinks-web-core` 执行 `pnpm --config.verify-deps-before-run=false exec vite build --outDir /tmp/jetlinks-template-preview-build -- --module-name authentication-manager-ui` 通过，转换 12,062 个模块，耗时 1 分 16 秒，保留原有构建告警。
- `9201` 真实页面确认文档正文、文档空态、权限菜单空态、带分组的菜单树和折叠正常；页面始终只有一个可见 dialog。返回按钮、关闭和 Escape 保留名称、描述、已选模板及表单滚动位置，退场后恢复详细介绍按钮焦点；键盘打开其他模板预览不会更改已选模板。1280px 桌面、768px 和 390px 视口均无文档或内容面板横向溢出，临时视口已恢复，浏览器无 error 日志。

未覆盖：真实请求失败由自动化边界测试覆盖，未在浏览器注入网络故障；减少动画由样式规则处理，未切换系统偏好验证。未向后端提交真实创建、图片上传或权限变更；Git commit 与 PR 尚未生成。

### Project Application Members And Roles Layout Plan

Status: implemented and verified after confirmation.

Goal: align the ProjectApplication member and role tabs with the approved prototypes. The member tab uses a compact title/action row, one local keyword search, and a full-width member table without title commentary. The role tab uses a narrow role list beside the existing menu editor; the right-side data-permission pane stays hidden here, and role asset permissions inherit the application template menu response's `assetAccesses` snapshot.

Owning module and scope: `ui/modules/authentication-manager-ui`. The planned code changes are limited to `views/application-center/ProjectApplication/Detail/components/UserManagement.vue` and `RoleManagement.vue`, plus this document. Existing ProjectApplication APIs, stores, routes, locale resources, permission-editor contracts, backend modules, and `runtime-ui/` remain unchanged.

Interaction profile:

1. Member tab: keep the existing application-detail carrier and the existing client-side keyword filter, because the prototype calls for one fixed search over already-loaded users with no route echo, remote options, or saved-search workflow. Render the title and add action on one row, then the search and full-width table; keep role selection, empty state, and user creation behavior intact. The row action unbinds the member from the business application instead of toggling the user's global enabled state.
2. Role tab: use the master-detail workspace profile. Put `角色列表` and `新增` in the left panel header, render compact role rows with member counts, and keep role edit/delete actions local to each row. Put the selected role name/count and save action above the existing `MenuAssetPermissionEditor` on the right.
3. Remove the extra member subtitle and role-page title/subtitle from the rendered layout. Do not add banners, KPI blocks, nested cards, new copy, or another permission implementation.

Risks: active-role selection, permission request race protection, and permission save behavior remain unchanged. Authenticated browser verification is still pending, so final visual spacing should be smoke-tested with representative member and role data after deployment.

Verification result: both Vue SFC script/template/scoped-style compilations pass; the programmatic Vite production build for `authentication-manager-ui` passes with 9954 transformed modules. Full workspace `vue-tsc` remains nonzero on 665 lines of existing shared diagnostics, while the focused ProjectApplication and business-application API scan reports no diagnostic. The touched Vue files remain below the 300-line gate (`UserManagement.vue` 134 lines and `RoleManagement.vue` 289 lines), locale JSON parsing and `git diff --check` pass, and static assertions confirm the redundant member subtitle and role-page heading are no longer rendered.

Follow-up verification for member unbinding: locale JSON parsing and scoped `git diff --check` pass; static scans confirm the member table no longer renders the `职位` column or user enable/disable row action, and the only member-removal request added under ProjectApplication is `/business-application/{applicationId}/users/_unbind` with no `/saas` path in the touched files. `UserManagement.vue` is 134 lines and detail `index.vue` is 230 lines. Build and `tsc` were not run per the task constraint; SFC parser verification is pending because the current install does not resolve `@vue/compiler-sfc` from this module.

运行时应用详情的成员表格（`runtime-ui/modules/authentication-manager-ui`）：`UserManagement.vue` 的姓名、账号、组织、手机号、邮箱及未分配角色统一使用 core 的 `comm.table.empty`（未配置 / Not Configured）。角色空值只在选择框展示层转为 `undefined` 以启用 placeholder，提交仍使用原有角色 ID 和清空规则。

验证：真实 Vue SFC 搭配 Ant Design Vue Table/Select 及 core 中英文资源的 8 组 SSR 场景通过，覆盖空字符串、null、undefined、已有值、数据不被展示文案污染和管理员角色禁用；改动前源码可复现空角色 placeholder 断言失败。`node --test tests/applicationRolePermissionScope.test.mjs tests/projectApplicationExternalAccess.test.mjs` 共 19 项通过，模块 Vite 生产构建通过（30.57 秒）。在 `runtime-ui` 执行 `pnpm exec vue-tsc --noEmit -p modules/authentication-manager-ui/tsconfig.json --pretty false`，修改前后均为 614 条既有诊断，无新增；未配置独立 lint 脚本，`git diff --check` 通过。登录后的真实应用详情及英文长文案布局仍待通过 `pnpm dev` 复核。

### Project Application Detail Action Plan

Status: implemented and statically verified.

Goal: complete the ProjectApplication detail actions, restore the application icon uploader's neutral idle appearance, and hide application timezone configuration from operators.

Owning module and scope: `ui/modules/authentication-manager-ui`. The change is limited to `views/application-center/ProjectApplication/`, its business-application API wrapper, and existing Chinese/English locale resources. It does not change `runtime-ui/`, backend contracts, application routes, template selection, or the stored/default timezone value.

Implementation:

1. Add the standard business-application delete API/store flow and expose a confirmed destructive action in the detail summary header; return to the application ledger after successful deletion.
2. Keep using the shared `ImageUpload` component, but override its public `borderStyle` contract so the ProjectApplication icon field uses a neutral idle border instead of the component's default primary-colored border.
3. Remove timezone display/editing and timezone submission from `ApplicationSettings.vue`; preserve the existing normalized timezone value when other application settings are updated.
4. Verify locale JSON, Vue/TypeScript syntax, delete route wiring, absence of the timezone control/save field, touched Vue line counts, and the focused module build when the workspace permits it.

Risks: deletion relies on the standard `DELETE /business-application/{id}` CRUD contract exposed by `BusinessApplicationController` through `AssetsHolderCrudController` and remains protected by a confirmation prompt. Authenticated browser/API smoke testing is still pending because this session has no confirmed logged-in project/backend context.

Verification result:

- Chinese and English locale JSON parse successfully; focused TypeScript syntax transpilation passes for the business-application API and ProjectApplication store.
- The four touched Vue SFCs pass script, template, and scoped-style compilation. Their line counts are `Create/index.vue` 208, detail `index.vue` 204, `ApplicationSummary.vue` 161, and `ApplicationSettings.vue` 261.
- Static contract checks confirm the detail header wires the confirmed delete action to the standard delete route and that `ApplicationSettings.vue` contains no timezone display, draft, option, or save field.
- The programmatic Vite production build for `authentication-manager-ui` passes with 9938 transformed modules. The legacy CLI wrapper still fails before compilation because Vite 7 rejects the forwarded `--module-name` option; the documented programmatic entry avoids that existing tooling incompatibility.
- Full workspace `vue-tsc` remains nonzero on existing shared-core diagnostics, while a focused diagnostic scan reports no error in the touched ProjectApplication or business-application API paths. `git diff --check` passes for the touched files.

### 应用管理类型分流与第三方标准接入

第三方打开接口的请求配置：`getBusinessApplicationRedirect` 将 `applicationScope: false`、`tenantDomain: false`
放在 `request.get` 的第三个参数，仅该身份授权请求不继承来源页面的应用、租户选择，保留原项目登录凭证。
后端仍校验目标应用启用状态、最新成员关系及 Token 固有权限限制。第二个参数是查询参数，误放会形成
`_redirect?applicationScope=false`，不能关闭范围；仅关闭应用范围时，项目页面附带的租户范围仍会令签发 Code 返回 403。

应用管理使用同一创建入口，通过模板 provider 区分普通业务应用与第三方应用，不新增后端应用类型或无模板创建接口。实际前端模块为 runtime-ui/modules/authentication-manager-ui；开放平台 API 应用仍使用独立 /api-application 模型。

应用卡片类型展示与筛选（已实现）：

交付：实现提交 `9494f0a2f46b297d1d2a31b3440d510ee8c262f9`；[PR #154](https://github.com/jetlinks-v2/authentication-manager-ui/pull/154)，目标分支 `2.20`，包含本文的应用模板类型列与筛选。

- `/open/application` 卡片在模板名同一行显示“业务应用 / 第三方应用”，顶部 `ConditionFilter` 提供应用类型的“属于 / 不属于”筛选。`applicationModel.ts#getApplicationProviderOptions` 为 `components/ApplicationCard.vue` 和 `useApplicationList.ts` 提供同一组选项及中英文文案；历史空 provider 归为业务应用，未知 provider 保留原值。沿用现有卡片壳层、行高和截断样式。
- 类型来自关联模板，应用实例没有 `provider` 列。`applicationModel.ts#buildApplicationTerms` 递归将虚拟类型条件转换为标准 `templateId` 的 `in/nin`，保留 AND/OR 分组及名称、状态、归属条件；无匹配模板时利用必填 `templateId` 的 `isnull/notnull` 表达空集合，避免空 IN 被忽略。后端实体、接口、菜单权限及运营端 `ui/` 保持原有契约。
- `useProjectApplication.ts` 在类型查询前加载完整模板列表；与初次加载共用在途请求，失败传递到现有列表错误态并释放请求以供重试，不误判为空结果。等待模板期间切换或清空筛选时，旧查询不会再请求或替换新列表；没有类型条件时保留原有并行加载。继续复用应用菜单已有的模板查询权限及现有 API。
- 验证：`node --test tests/applicationTypeFilter.test.mjs` 的 10 项通过，覆盖中英文卡片内容 SSR、真实列表字段与搜索选项、两类模板及空/未知类型、空集合、嵌套分组、失败重试、清空筛选、请求共享及响应顺序；API 与无关展示外壳使用边界替身。原有 `projectApplicationExternalAccess.test.mjs` 的 18 项通过，该脚本通过临时无空格工作区软链接入口和 `--preserve-symlinks-main` 运行，规避既有 `URL.pathname` 对路径空格的处理问题。模块定向生产构建通过（12,041 个模块，51.54 秒；通过 `--outDir` 将产物写入临时目录，命令入口为 `pnpm -F jetlinks-web-core build -- --module-name authentication-manager-ui`），`git diff --check` 通过；卡片组件为 218 行。`pnpm exec vue-tsc --noEmit --pretty false -p modules/authentication-manager-ui/tsconfig.json` 最终分支与最新 `origin/2.20` 基线均有 570 项诊断，归一化行号后完全一致，修改文件无诊断；清理基线后需重跑。工作区没有独立 lint 脚本。真实后端的组合筛选、清空结果及窄屏显示仍待在 `pnpm dev` 对应的 `/open/application` 页面验收。

- 创建第三方实例时仅选择 provider=third-party 的模板及填写基本信息，不配置出站 OAuth2、通知 Token 或实例 callback。
- 模板配置复用 redirectUri、externalParameters 和 notification.address/keyId/publicKey。平台生成 Code 并拼接跳转参数；第三方通过平台现有 /oauth2/token 和 /authorize/context 获取委托身份。
- RSA keyId/publicKey 统一保存在 credential，支持凭据主动获取和加密交付。通知 HMAC keyId/Secret 默认由平台／模板材料派生，也可在现有配置区独立编辑；状态和受控查看仍复用 `/notification-signature` 与 `/_reveal`，专用 PUT 保存自定义凭据，不进入普通模板草稿。实例访问凭据轮换不改变模板通知签名。
- 实例详情保留基本信息、用户和角色。第三方角色只维护基本资料及成员关联，不加载菜单授权区域；普通业务应用的菜单权限编辑保持原行为。
- 成员、角色及关联查询复用 /user/detail/business_application/{id}/_query、带 applicationId 条件的 /role/_query 和 /business-application/{id}/user-roles/_query。通知使用 application.user.bound/unbound 与 application.sync.changed 的 members/roles 提示，不消费独立 Callback 快照协议。
- 可靠任务、记录与重投沿用已有模板 /business-application-template/{templateId}/delivery 契约及模板权限，不新增实例运维 API，也不以接口失败后的另一套路径兜底。

主要实现入口为 ProjectApplication/Create、ProjectApplication/Detail 及 Template/Save。普通配置由 useApplicationTemplateParameters 管理，通知签名的查看和独立编辑由 useTemplateNotificationSignature 管理，ExternalParameterConfig 展示。Secret 只保留在弹窗短期内存，关闭、切换模板或离开页面即清理。后端复用已有模板快照缓存及失效机制。编辑与清理已通过模板边界测试及生产构建，完整类型检查仍有基线诊断；未执行登录环境浏览器验收。Python 示例保留本地，不随产品仓库交付。

### Video Gateway Binding Interaction Plan

Status: multi-gateway selection implemented and statically verified. Build and `tsc` were skipped by request.

Goal: bind video access by selected media gateway `deviceId` values. In the binding drawer, checkboxes in the left gateway list support multi-selection; clicking or checking a gateway makes it the current right-side preview. The channel table only previews that gateway's video channels and does not expose row checkboxes, select-all, or selected-channel counts.

Owning module and scope: `ui/modules/authentication-manager-ui`. The change is limited to the ProjectApplication video binding drawer, its camera service/store contract, related i18n copy, and this module document. Backend Java code, `runtime-ui/`, the IoT device picker behavior, and channel-level asset authorization are out of scope.

Implementation steps:

1. Keep the existing shared resource-picker drawer, but make table row selection configurable. Camera mode adds a checkbox before each left-side gateway, keeps the current gateway independently for right-side read-only preview, and submits all checked gateways; device mode retains its current multi-select, select-all, and selected-count behavior.
2. Treat camera `boundIds` as unique gateway `deviceId` values, exclude already-bound gateways from candidates, and submit the checked gateway IDs on confirmation.
3. Query bound channels through their correlated `deviceId` asset scope, and bind/unbind `/assets/*/device` with the gateway `deviceId` consistently.
4. Update Chinese and English copy so binding and unbinding clearly describe gateway-level impact, including removal of all channels under a gateway when it is unbound.
5. Keep every bound-camera card preview at a fixed `10.5rem` height, prevent grid-row stretching from changing it, and crop images with `object-fit: cover` so missing channel names/serials and mixed source resolutions do not produce uneven preview heights.

Risks and confirmation points:

- The backend authorizes media channels through the related device asset. Selecting one gateway therefore makes all of its channels visible; exact per-channel authorization is not representable without a backend channel asset/binding capability.
- Unbinding from any channel card removes the containing gateway binding and consequently all channels under that gateway from the application.
- The right-side `ConditionFilter` remains available only to filter the current gateway's channel preview and does not affect the checked gateway IDs submitted for binding.

Verification result:

- `ResourcePickerDrawer.vue`, `ResourcePickerTable.vue`, `VideoConfiguration.vue`, and detail `index.vue` pass Vue SFC parse, script compilation, and template compilation.
- `types.ts`, `applicationCameraService.ts`, and `useProjectApplication.ts` pass TypeScript syntax transpilation without type-checking.
- `locales/lang/zh.json` and `locales/lang/en.json` parse as valid JSON.
- Static contract assertions confirm all checked gateways are submitted, preview state remains independent from multi-selection, the channel table is preview-only, already-bound gateway IDs are excluded, and bound lookup/bind/unbind all use `deviceId`; the IoT device picker retains its existing selected-resource path.
- Static style assertions confirm the camera grid aligns cards from the row start, the preview container locks its height/min-height/max-height/flex-basis to `10.5rem`, and absolutely positioned images fill it with `object-fit: cover`; missing channel names or serials cannot stretch the preview.
- `git diff --check` passes for the touched files. Vue line counts are `ResourcePickerDrawer.vue` 285, `ResourcePickerTable.vue` 142, `VideoConfiguration.vue` 155, and detail `index.vue` 255.
- Build and `tsc` were not run, as requested. Browser interaction and authenticated API smoke testing remain pending.
- Commit and PR: pending.

### Detail Optimization Plan

Status: implemented after confirmation. Verification for this pass is limited to JSON parsing, static API-path scans, and Vue SFC line counts; build and `tsc` were skipped by request.

Goal: align `views/application-center/ProjectApplication/Detail/` with the current application detail prototype by adding video configuration, supporting application users and binding existing project users, switching application roles to the same role CRUD endpoints used by `views/system/Role`, and confirming that newly created applications bind the current creator.

Owning module and scope: `ui/modules/authentication-manager-ui`. The implementation is limited to the operations UI and existing backend APIs under authentication, project-side console members, assets, and media channel query. `runtime-ui/`, new backend Java endpoints, unrelated system pages, generated artifacts, and global application menu scope behavior are out of scope unless a confirmed backend gap blocks the requested behavior.

Prototype and interface findings:

- Prototype `https://jetlinks-ai-new.ez7268-453.workers.dev/midhub/app/user-app/app-2` shows a `视频配置` tab between `物联设备配置` and `用量信息`. The tab renders a camera card grid with preview image, online/offline status, camera name, per-card `设置`, and a `绑定摄像头` action. Binding opens a right drawer with gateway grouping, name/serial search, candidate camera list, selected count, and confirm. Settings opens a small dialog showing preview image, status, name, PTZ support, and `解除绑定`.
- Role backend facts: system role management uses `POST /role/_query/`, `POST /role`, `PATCH /role`, and `DELETE /role/{id}`. `RoleEntity.applicationId` is create-only (`updatable = false`), so application role queries should add an `applicationId` exact term and application role creation should submit `applicationId`; updates must not modify it.
- User backend facts: existing project users can be bound incrementally through `POST /business-application/{applicationId}/users/_bind` and unbound through `POST /business-application/{applicationId}/users/_unbind`. The project-side picker queries `POST /user/detail/_query` in the current project context and appends an `id nin` term for users already bound to the application.
- Application create backend facts: `BusinessApplicationService.handleCreated` already binds the persisted `creatorId` to the new business application dimension, so the UI should not add a duplicate frontend-side creator binding unless authenticated smoke testing proves the event path is not reflected in the detail page.
- Video backend facts: the bind drawer queries gateways through `POST /media/device/_query`, then queries channels only after a gateway click through `POST /media/device/{gatewayId}/channel/_query`. `MediaChannelController` correlates channel permission to `DeviceAssetType.device` via `deviceId`, and no separate media-channel asset type is present. Therefore ProjectApplication must bind, query, exclude, and unbind the selected gateway `deviceId`; submitting `MediaChannelEntity.id` to `/assets/bind/device` is not a valid device-asset binding and returns 403.

Implementation steps:

1. Add typed API wrappers for application user candidates, role CRUD with `applicationId`, paged device details, media gateways and per-gateway channels, and reusable asset binding/unbinding where needed.
2. Extend ProjectApplication state with camera resources and lazy paged user candidate loading. Keep request orchestration in `useProjectApplication.ts` or small services, not inside Vue components.
3. Add a video configuration tab and component matching the prototype at a restrained Ant Design/detail-workspace density: camera card grid, bind drawer reusing the existing resource-picker style where possible, settings dialog, empty/loading states, bind and unbind feedback. Camera binding selects the left-side gateway `deviceId`; the right-side channel table is preview-only.
4. Refactor user management so `绑定用户` selects current project users and binds the selected IDs through the incremental business-application member endpoint. Bound-member row actions use the business-application unbind endpoint; status editing is no longer exposed from the member table.
5. Refactor role management data operations to use the system role CRUD endpoints. Query and creation carry `applicationId`; update uses `PATCH /role`; delete uses `DELETE /role/{id}`; the existing permission editor endpoints remain unchanged.
6. Verify application creation by relying on backend creator binding and refreshing the application detail after creation/load; update this document if an authenticated smoke test shows a timing or missing-membership gap.
7. Keep all user-visible copy in `locales/lang/zh.json` and `locales/lang/en.json`, and keep touched/new Vue files at or below 300 lines by splitting dialog/card services as needed.

Risks and confirmation points:

- Runtime video permission remains device-correlated because no channel-level asset type was found. Binding one gateway exposes all of its channels; strict channel-level authorization would require a backend channel asset or binding endpoint.
- Member removal uses the dedicated business-application unbind endpoint and does not update the user's global enabled state or replace other application memberships.
- Deleting a role through the system role delete endpoint is global role deletion, matching the requested interface but broader than simply removing it from this application.

Verification result:

- `locales/lang/zh.json` and `locales/lang/en.json` parse as valid JSON.
- Static scans find no legacy role wrappers (`/role/business_application`, `/role/_create`, `/role/{id}/_update`) in the application-center implementation.
- Static scans confirm the ProjectApplication picker queries current-project users through `/user/detail/_query`, appends `id nin` for already-bound application members, submits selected IDs through `/business-application/{applicationId}/users/_bind`, and unbinds row-level members through `/business-application/{applicationId}/users/_unbind`.
- Static scans confirm the device drawer uses `/device/instance/detail/_query` with the fixed provider exclusion, descending creation-time sort and required detail context, while the camera drawer cannot call the channel endpoint before a gateway is selected.
- Video binding contract scans are covered by the focused Video Gateway Binding Interaction Plan above; its final static verification result is recorded there.
- Detail-page style follow-up removes gray panel backgrounds from the summary, tab container, section cards, table cells, resource picker grouping, role sidebar, and video placeholders through page-scoped styles.
- Touched and new Vue SFCs in `Detail/` remain below 300 lines. This member-unbind follow-up leaves `UserManagement.vue` at 134 lines and detail `index.vue` at 230 lines. Build and `tsc` are intentionally not run per the task constraint; authenticated picker, unbind, and binding smoke testing remain pending.

### Goal And Scope

The operations UI provides an application ledger, creation flow, and single-application workspace for project administrators. The page keeps the approved `资产卡片台账页` and `对象详情工作区` interaction profile while using the authentication-manager business-application contract as its only data source.

Owning module: `ui/modules/authentication-manager-ui`. The application menu Scope requires a narrow shared change in `ui/jetlinks-web-core`; `runtime-ui/`, backend behavior, generated artifacts, and unrelated management pages remain out of scope.

### Delivered Contract

- Applications: standard CRUD under `/business-application`; list queries always include the current `projectId`. Creation no longer submits `projectId`; `templateId` is create-only and is omitted from updates.
- Templates: list and menu preview use `/business-application-template` and `GET /business-application-template/{id}/menus`. Disabled templates remain visible but cannot be selected for creation.
- Application template management: `application-center/Template` manages `/business-application-template` directly in the project-side UI. Its Save page loads candidate menus from `POST /menu/user-own/tree`, asset type names from `GET /asset/types`, grantable asset permissions from `POST /menu/asset-accesses/grantable`, and scope strategy options from `GET /dictionary/asset-scope-strategy/items`; it does not use SaaS runtime or region selection. Internal-application template grants continue to filter the dedicated `open-api` capability; external-application roles use all menu owners available to the current operator and still intersect them with the template ceiling.
- Enums: backend `{value,text}` values are normalized centrally; comparisons and submissions use `value`, while the page displays `text`.
- Application creation: the application ledger opens a centered create dialog with icon upload, 30-character name validation, 100-character description validation, and a two-column template selector. Disabled templates remain visible but locked. Backend `BusinessApplicationService.handleCreated` binds the persisted creator to the new application dimension, so the UI does not perform a duplicate creator-binding request.
- External application opening: before starting membership or role admission, the open action checks `externalUrl`. An external application without a configured URL stays on the current page and prompts the operator to enter the external link; Runtime applications and configured external applications keep their existing flows.
- External application opening verification: the focused Node suite passes all 11 cases, including configuration echo, the missing-link short circuit, configured external URL flow, role selection, failed URL loading, and unchanged Runtime access; the `authentication-manager-ui` production build passes with 10,906 transformed modules.
- Users: bound users are queried through `/user/detail/business_application/{applicationId}/_query` and batch-hydrated through `/user/detail/_query`. Entering a ProjectApplication detail page ensures the current signed-in user is bound to that business application; opening an application also requires the user to hold one of the application's roles, auto-binding the single available role or asking the user to choose when multiple roles exist. `绑定用户` queries current project users through `/user/detail/_query`, filters already-bound IDs with `id nin`, and binds selected IDs through `/business-application/{applicationId}/users/_bind`; row-level `解绑` posts the selected user ID to `/business-application/{applicationId}/users/_unbind`; existing-user role updates omit `businessApplicationIdList`, so they preserve all memberships.
- Roles: application roles now use the same system role APIs as `views/system/Role`: `POST /role/_query/` with an `applicationId` exact term, `POST /role` with `applicationId` on creation, `PATCH /role` on update, and `DELETE /role/{id}` on deletion. Updates do not resend `applicationId` because it is create-only.
- Application role permissions: menu and button candidates intersect `POST /menu/user-own/tree` (`owner=app`) with the linked template and current application. Both runtime role entries save the selected menus with the intersection of the operator's grantable asset scopes and the application template's policies. Saving replaces the role's previous scopes. The application-detail tab keeps its existing menu layout. Third-party applications keep their role-only display without this menu editor.
- 设备绑定：绑定列表使用目标类型为 `business_application` 的 `dim-assets` 条件；选择器通过 `/device/instance/detail/_query` 分页查询所有接入方式的设备，不再排除网关、视频等设备，不添加分类侧栏，保留名称/ID 条件、已绑定 ID 排除、创建时间倒序及既有详情上下文。打开选择器不查询 `/assets/bindings/device`；确认时通过 `/assets/bind/device` 提交所选 `assetIdList` 和 `read`、`save`、`delete`、`share` 权限，解绑沿用 `/assets/unbind/device`。
- Video: opening the camera drawer queries gateways through `/media/device/_query` only. Checkboxes in the left list select multiple gateway `deviceId` values for binding, while the most recently clicked or checked gateway independently drives the right-side preview. No channel query is issued until a preview gateway is active; the right-side table then pages `/media/device/{gatewayId}/channel/_query` without row checkboxes. Bound-camera lookup filters `/media/channel/_query/no-paging` by `dim-assets` on `deviceId`; already-bound gateway IDs are excluded from the left list. Confirm submits all checked gateway IDs through `/assets/bind/device`, and unbind submits the containing gateway `deviceId` through `/assets/unbind/device`.
- Membership mutation boundary: application member addition uses the incremental `/business-application/{applicationId}/users/_bind` endpoint, and row-level member removal uses `/business-application/{applicationId}/users/_unbind`. Role deletion still uses the global generic role endpoint and remains explicitly confirmed.
- 应用详情页签：`runtime-ui/modules/authentication-manager-ui` 保留“应用设置”“应用成员”“应用角色”，恢复“设备绑定”入口。复用 `ProjectApplication/Detail/components/DeviceBinding.vue`、`applicationDeviceService.ts` 及现有 `/assets/bind/device`、`/assets/unbind/device` 接口，以 `business_application` 和当前应用 ID 分配设备；`ProjectApplication/Detail/useApplicationDeviceBinding.ts` 在进入设备页签后加载绑定列表，绑定或解绑成功后刷新，切换应用时清理上一应用的列表与选择器。操作复用已有 `application-center/ProjectApplication:bind-device` 权限。实现仅涉及本模块的详情入口、设备交互状态和中英文文案。
- Application identity: the Runtime application's detail summary (`views/application-center/ProjectApplication/Detail/components/ApplicationSummary.vue`) displays a copyable `application.id` tag after the description. Reuse `AppTag` and the typography copy control; copying includes only the instance ID. The component script/template/scoped styles, locale JSON parsing, UI style check and `git diff --check` pass. The `authentication-manager-ui` production build passes with Node 22 (2m 40s), retaining large-chunk warnings. Browser verification remains pending because the browser debugging connection was interrupted; reopen the application detail at the Runtime UI server and check that the tag appears and copies only the ID. No separate lint script is configured; full typecheck was not rerun for this local display change.
- Application settings: `应用基本信息` is read-only by default and switches the whole section into edit mode. Its edit, cancel, and save controls are shown in the detail header action group immediately before `删除` while the settings tab is active; the settings card no longer renders its own top-right actions. Icon, name, description, default language, and timezone are saved in one update; the application link remains read-only. `ApplicationSettings.vue` copies the displayed URL with `vue-clipboard3`, like the device detail ID button, including on intranet HTTP pages without `navigator.clipboard`. The timezone is stored as `configuration.timezone`, defaulting to `Asia/Shanghai` for existing records. Clipboard verification: both configured and third-party links round-trip through copy/paste in Chromium on HTTP without the native Clipboard API. The module builds and its detail/access tests pass. Module typecheck (`vue-tsc --noEmit -p modules/authentication-manager-ui/tsconfig.json` from `runtime-ui`) retains the same 538 diagnostics; no standalone lint script is configured. The deployed instance was not changed.
- Menu data access: `application-center/ProjectApplication` exposes `business_application`, `user`, `role`, and `device` as assignable asset types. Application templates and `assets-bind` remain functional permissions rather than asset types.

### 运行时应用角色：应用详情与系统权限页

应用详情和系统角色页通过 `components/ApplicationRolePermissions/useApplicationRolePermissions.ts` 保存应用角色。菜单和按钮受当前应用、模板和赋权人的菜单范围约束。应用详情保留菜单勾选布局，系统角色页只读展示共同的数据权限范围。全局角色、第三方应用及运营端沿用各自的流程。

**资产授权规则**

- 加载和保存前均重新读取当前赋权人可下授的范围（`POST /menu/asset-accesses/grantable`）和应用关联模板的资产策略（`GET /business-application/{id}/menus` 的 `assetAccesses`）。`views/application-center/ProjectApplication/applicationRolePermissionScope.ts` 按资产类型计算两者的交集。模板范围可下授时保留其配置，赋权人范围较窄时按服务端提供的范围优先级收窄。无法确认包含关系时不扩大授权。
- 旧角色的普通资产策略、历史菜单范围和编辑器默认值不限制本次交集。双方均允许 `aiAgent` 的 `tenant` 范围时，即使旧角色仅有 `creator`，重新保存后也会更新为 `tenant`。仅打开页面不会写入。任一方缺少普通资产所需范围时，页面提示并排除关联菜单。
- 消息渠道 `notifyConfig` 和消息模板 `notifyTemplate` 按双方交集计算，具体资产策略优先于通配策略。`applicationRolePermissionScope.ts` 的 `selectNotificationAccess` 只在交集内采用公共编辑器的部署首选值。没有匹配首选值时，回显和保存使用双方允许的模板范围，必要时按赋权人上限收窄。例如前端为 SaaS、双方仅允许 `ignore` 时保存 `ignore`，私有化前端遇到仅允许 `tenant` 的模板时保存 `tenant`。不根据管理员身份补造任何权限。
- 视觉告警和物联告警均关联 `notifyConfig`。应用角色先按已选菜单生成提交内容，再由 `findMissingNotificationScope` 检查所需通知策略。模板没有提供策略、可下授目录缺项或范围无法匹配时分别提示相关菜单和资产，保留勾选并停止写入。取消关联菜单后仍能撤销授权。全局角色及模板编辑器的固定范围校验保持不变。
- `GET /business-application/{id}/roles/{roleId}/menus/_grant/detail` 提供原菜单归属、勾选状态和固定通知历史。应用详情通过 `views/application-center/ProjectApplication/roleMenuBindings.ts` 分页读取实际绑定用于回显，分页查询失败时使用授权详情。授权详情或可下授范围读取失败时停止提交。
- `PUT /business-application/{id}/roles/{roleId}/menus/_grant` 同时提交勾选的菜单、按钮和完整的顶层 `assetAccesses`，菜单级权限与顶层策略一致。仅提交最终勾选菜单涉及的资产类型，撤销时保留菜单的 `owner`，取消最后一个关联菜单时移除相应策略。全量清空时提交 `assetAccesses: []`。

**验证与上线**

- 在本模块执行 `node --test tests/{applicationRolePermissionScope,applicationTemplateMenuConfig,systemRoleApplications,globalRolePermissions,roleAssetPermissions,menuAssetTypes,applicationDetailTabs,applicationTemplateMenuPreview}.test.mjs`，136 项通过。在 `runtime-ui/jetlinks-web-core` 执行 `node --test tests/fixedNotificationScope.test.mjs`，11 项通过。两组均无失败或跳过，覆盖双方分别较窄、旧角色重新授权、缺少 `aiAgent`、通知范围收窄、禁用和缺失范围、私有化部署、撤销及重试。中、英、日三份文案的 JSON 解析及占位符核对通过。
- 使用实际授权 hook、API 封装与权限编辑器模拟 HTTP 响应，覆盖 AI 工作台、空间管理、客流分析、告警中心共 11 个菜单和 18 个按钮。验证两处告警菜单共用一条顶层 `notifyConfig` 策略。开发服务上使用浏览器加载实际模块并传入测试数据，确认双方仅允许 `ignore`、模板为 `org` 或 `tenant` 时，菜单级范围与顶层一致。实际部署方式由前端构建配置决定，页面标题不能单独用来判断。
- 在 `runtime-ui` 执行 `pnpm -F jetlinks-web-core build --outDir <临时目录> -- --module-name authentication-manager-ui`，构建通过，仍有 CSS、打包配置、循环依赖及分块体积告警。模块没有独立 lint 脚本，`git diff --check` 通过。`pnpm exec vue-tsc --noEmit --pretty false -p modules/authentication-manager-ui/tsconfig.json` 未通过，修改前后均为 536 条诊断，输出完全一致，改动文件无诊断。
- 本次仅修改运行时前端，未更改后端、应用模板或线上角色。发布后需在具备相应可下授权限的账号下重新保存目标角色，刷新子账号认证并核验 `GET /ai/agent/deploy/pagePoint/projectAiSearchHub` 能否返回可用的 `agentId`。若应用模板缺少 `aiAgent`，应先配置允许的范围。真实落库、部署查询和对话尚未联调。

### 项目应用角色菜单与资产权限（ui）

目标与范围：本节对应 `ui/modules/authentication-manager-ui` 的应用详情角色配置。角色授权限制为模板、当前用户可授权范围、最终勾选菜单的交集；本次仅调整 UI 模块，`runtime-ui`、后端和公共编辑器保持既有行为，不迁移已有角色。

- 实现入口：`views/application-center/ProjectApplication/applicationRolePermissionScope.ts` 负责菜单、按钮与资产策略交集及撤销载荷；`views/application-center/ProjectApplication/Detail/components/useApplicationRoleManagement.ts` 负责加载、保存前刷新与请求隔离；同目录 `RoleManagement.vue` 显示被排除页面提示。
- 加载与保存前均重新读取模板、用户菜单，并通过现有 `/menu/asset-accesses/grantable` 查询菜单交集的可授权策略。用户菜单的资产候选不代表授权上限；接口失败停止提交，成功的空数组表示没有可授权策略。
- 顶层与菜单级 `assetAccesses` 统一从模板策略与可授权 `supportId` 的交集生成，再限定到已选菜单的资产类型，保留模板扩展配置。多个页面共用的类型保留到最后一个关联页面取消；模板原本没有策略时仍明确清空。
- 模板原有非空策略取交后为空时自动排除关联页面并提示；多资产页面任一必需策略无交集即排除，祖先仍可作为导航层级保留。保留原始角色菜单的 owner 撤销标记，确保首次加载即失去全部交集也能清除旧绑定。
- 保留保存去重和角色、应用切换及卸载期间的请求隔离。使用现有应用角色授权接口，后端校验继续生效；无接口结构变更。
- 验证：在模块内执行 `node --test tests/applicationRolePermissionScope.test.mjs tests/applicationTemplateMenuConfig.test.mjs tests/applicationTemplateMenuPreview.test.mjs tests/applicationDetailTabs.test.mjs`，50 项通过（角色权限 27 项），覆盖四页面交集、共用资产、策略配置保留、空交集自动排除、原始绑定撤销、失败重试与请求竞态。使用真实 Vue、公共编辑器与业务 API 包装，仅替换 HTTP、通知和应用上下文。
- 工程检查：在 `ui` 执行 `pnpm check:ui-style -- --files modules/authentication-manager-ui/views/application-center/ProjectApplication/Detail/components/RoleManagement.vue` 通过；`pnpm exec vue-tsc --noEmit --pretty false -p modules/authentication-manager-ui/tsconfig.json` 修改前后均为 690 条既有诊断，归一化位置后完全一致，修改文件无诊断。`pnpm -F jetlinks-web-core build -- --module-name authentication-manager-ui` 验证时增加 `--outDir` 输出到临时目录，构建通过（11,204 模块，19.76 秒，保留分块体积提示）。多语言 JSON 与占位符、`git diff --check` 通过；角色组件 144 行，模块无独立 lint 脚本。
- 剩余验证：当前没有已登录的项目页面可用于真实后端联调，需复验“新增角色确定 → 权限加载 → 保存”，检查提交与刷新结果只包含有效交集。创建角色请求本身不携带 `assetAccesses`，不能仅凭授权保存修复断言原始报错消失。清理工作区既有类型诊断后需重跑上述 typecheck；保存前读取与提交之间再次发生权限变化仍由后端校验拒绝。

### Application Menu Scope

应用角色分组权限：`baseMenu.json` 为 `application-center/ProjectApplication` 的 `manage-role` 按钮补充 `role-group` 的 `save`、`delete` 动作，并在该菜单的 `assetTypes` 中加入 `roleGroup`，使应用角色管理具备角色分组写入权限和对应的数据权限配置入口。其他已有菜单权限与资产类型保持原样；实际服务端鉴权及资产范围仍需使用真实账号联调。 菜单 JSON 与权限增量契约校验通过，确认除这两处新增配置外，其他菜单字段与 `2.20` 一致；应用权限范围与组织职位相关的 8 项既有回归通过。

External applications (`configuration.openMode=external`) use the third-party entry instead of Runtime startup context: the application-center list, detail and home cards request `POST /business-application/{id}/external-url` with the existing project authentication, then navigate directly to the returned URL. Backend PR #365 validates application access, resolves the latest template parameters through parameter Providers and combines them with the configured entry URL; the broader third-party application Provider architecture is tracked in PR #359. The application settings page reads and saves `externalUrl` through the standard application CRUD API. The Header switcher remains on the shared Runtime application path. The following Runtime startup rules apply only to internal applications opened from the application center.

External URL validation: `applicationConfiguration.ts` supplies the HTTP/HTTPS URL check shared by the application settings form and the final external navigation. Settings reject invalid links before emitting a save; invalid URLs returned by the backend show the existing access-failed message and close the reserved window. URLs must explicitly begin with `http://` or `https://`; Runtime application settings keep their existing behavior. The focused Node suite (`node --experimental-strip-types --test tests/applicationTemplateParameters.test.mjs tests/projectApplicationExternalAccess.test.mjs`) passes all 21 cases, including the real settings component's validation/save flow and navigation with HTTP/HTTPS, script/data/file protocols and relative or malformed addresses. From `runtime-ui`, `pnpm -F jetlinks-web-core build -- --module-name authentication-manager-ui` passes (10,903 modules, 18.66s), retaining existing build warnings. `pnpm exec vue-tsc --noEmit -p modules/authentication-manager-ui/tsconfig.json` reports 628 workspace diagnostics, none in the three changed implementation files; locale JSON parsing and `git diff --check` pass. The module has no lint script. Browser interaction and live backend integration remain pending.

Template parameter configuration: `views/application-center/Template/Save/ExternalParameterConfig.vue` adds a local parameter section to the existing configuration pane; `useApplicationTemplateParameters.ts` owns its draft and save flow. The frontend shows the parameter section and loads `GET /business-application-template/parameter-providers` only after the template detail identifies the top-level `provider=third-party`; templates without that provider do not request the endpoint. Store `{ name, provider, configuration }` entries in the template's `configuration.externalParameters` and preserve unrelated configuration fields. The `fixed` provider edits `configuration.value`; other providers accept a JSON configuration object. Empty lists explicitly clear all parameters. Rules apply on the next application opening and are never copied to, or overridden by, application instances.

Parameter verification is included in the 21-case suite above: provider-gated discovery, save/echo/clear, duplicate or incomplete parameters, invalid configuration, custom-provider data retention, provider-load retry and save failure. Templates without a provider, with `official`, or with an unrelated provider make no parameter-provider request; `third-party` loads the choices.

Opening and switching applications use `application.id` as both the pathname code and the `project_<application.id>` storage key. The shared access utility copies the active project's `token`, `apiUrl`, `domain`, `runtime`, and project `id` through `setProjectStorage`; it changes only the storage `name` to the application name, stores `scope: <application.id>`, and does not request a new token. `applicationScope=<application.id>` remains a per-tab menu bootstrap scope. For the current hash router it is written after the route hash (for example `/<application.id>/#/?applicationScope=<application.id>`); non-hash and legacy links remain readable.

When the project-side independent package runs with `VITE_APP_ENVIRONMENT=''`, project storage is intentionally disabled. In that mode the same shared access utility still supports same-origin application switching by writing only the hash route `applicationScope` query and reusing the normal session token; custom cross-Origin application domains still require project storage/bootstrap context and are rejected instead of leaking token state through a generic URL.

Same-Origin targets are written before navigation. A custom domain on another Origin receives a one-time `applicationAccess` startup query; `jetlinks-web-core/src/main.ts` consumes it before router/session initialization, writes the target Origin's project storage, restores the copied token for the initial router check, and immediately removes the sensitive startup query. The target URL still uses `/<application.id>/`, so the custom domain is recognized as a project-side application rather than an external tenant page.

When the application runtime is opened from a stored application context, `jetlinks-web-core/src/package.ts` reads `project_<application.id>.scope` and adds `X-Application-Scope` to all axios and NDJSON requests. The project entry never writes storage scope, so project-level APIs continue without this header. An explicit empty `applicationScope` query clears only the per-tab menu bootstrap value.

Hash-aware application access verification: the application access, business-application context, application-scope, and project-runtime tests pass; the `authentication-manager-ui` production build also passes with 9948 transformed modules. Workspace-wide `vue-tsc` remains nonzero because of the pre-existing implicit `any` in `jetlinks-web-core/src/store/businessApplication.ts`, while the new route-query code has no targeted diagnostics.

The related shared code is limited to:

- `jetlinks-web-core/src/utils/application-scope.ts`: URL creation and per-tab Scope resolution.
- `jetlinks-web-core/src/utils/application-access.ts`: project storage copying, application runtime URLs, and cross-Origin startup consumption.
- `jetlinks-web-core/src/main.ts`: consume cross-Origin application startup before router/session initialization.
- `jetlinks-web-core/src/store/businessApplication.ts`: switch applications through the shared access contract and reload under the new pathname code.
- `jetlinks-web-core/src/api/system/menu.ts`: optional menu-request header.
- `jetlinks-web-core/src/store/menu.ts`: resolve the current tab Scope when menus are queried.

### UI And Code Boundaries

- `api/application-center/businessApplication.ts`: typed application, template, generic user/role, and asset request boundary.
- `api/application-center/applicationTemplate.ts`: project-side application template CRUD, menu grant, scope strategy, menu candidate, asset type, grantable asset permission, and tag request boundary.
- `views/application-center/ProjectApplication/applicationModel.ts`: response envelope, enum, list, menu, and view-model normalization.
- `views/application-center/ProjectApplication/applicationDeviceService.ts`: bound-device loading and fixed-contract candidate device pagination.
- `views/application-center/ProjectApplication/applicationUserService.ts`: application member lookup, batched detail hydration, safe creation, and existing-member updates that omit the full-replacement application list.
- `views/application-center/ProjectApplication/applicationRoleService.ts`: system role CRUD orchestration for application-scoped roles.
- `views/application-center/ProjectApplication/applicationRolePermissionScope.ts`: internal template-ceiling and external current-operator permission candidate normalization.
- `views/application-center/ProjectApplication/applicationCameraService.ts`: bound-channel loading, media gateway discovery, per-gateway channel pagination, and device-asset permission filtering for video configuration.
- `views/application-center/ProjectApplication/useProjectApplication.ts`: remote state and mutation orchestration.
- Ledger/create/detail components: loading, empty, validation, confirmation, submit, and post-mutation refresh behavior.
- The ledger follows the project-application card design: the header carries a `ConditionFilter` whose name and status fields submit the component's standard `terms` model alongside the primary add action, followed by a responsive application card grid. The grid contains application records only; the header and empty-state add actions require `application-center/ProjectApplication:add`. Each card shows icon, name, status, template, description, creation time, edit/status actions, and the primary open action. Application cards reuse `jetlinks-web-core/src/components/CardBox/index.vue` (see 应用列表卡片改为 CardBox 壳层 for the bottom toolbar); unsupported gateway/camera metrics and the template filter are not rendered.
- `views/application-center/Template/`: template ledger, create dialog, tag sidebar, and Save workspace. The Save workspace keeps the top summary as a detail display, followed by document and permission tabs; third-party templates additionally expose configuration and API authorization tabs. The permission tab reuses `MenuAssetPermissionEditor` with asset permission batch selection and writes scope strategy to `assetAccesses[].options.scopeStrategy`.
  Third-party templates also expose optional `configuration.platformId` in the existing redirect configuration form. An empty value uses the template ID at runtime; regions with identical application IDs should use different platform IDs. Saving preserves unrelated configuration, and only users with update permission can edit the field.
- `baseMenu.json`: visible name “应用管理” and backend resource actions required by the page.
- `locales/lang/zh.json` and `locales/lang/en.json`: synchronized user-visible copy.

Unsupported prototype surfaces were removed: fake quotas and metrics, channel-level camera asset binding, direct-device switching, and the device/video tabs from the application detail workspace. No `/project-application*`, `project_application`, or `X-Project-Application-Id` compatibility contract is used; the internal route and source folder name remain unchanged to avoid breaking existing bookmarks and menu codes.

Every created or substantially edited Vue file remains at or below 300 lines.

### 系统日志列表与详情样式

`views/system/list-page.less` 为表格右侧筛选区补充 `40rem` 最小宽度；`views/system/Log/components/logDetailSections.css` 为访问日志与系统日志共用的详情折叠区增加分组间距、圆角和浅色标题背景，恢复内容区的默认左右内边距。查询、日志数据展示和详情展开逻辑保持原有契约；窄屏筛选区与详情折叠面板的最终视觉效果仍需人工验收。

### 应用模板列表操作

名称入口权限（已实施，S 级）：本模块 `views/application-center/Template/index.vue` 和 `useApplicationTemplateList.ts` 的名称入口复用编辑按钮已有的 `application-center/Template:update`；无授权时名称展示普通文本，导航函数实时复核授权，阻止撤销授权后继续打开详情。新增成功后仍关闭弹窗并刷新列表，仅有新增权限时不再自动进入编辑详情。有编辑权限时保持原详情路由及模板 ID，不新增菜单权限或后端接口，不修改运营端。

名称入口验证：模块内执行 `node --test tests/applicationTemplateListPermissions.test.mjs tests/applicationTemplateParameters.test.mjs`，24/24 通过；其中新增 5 项覆盖其他权限不能替代编辑权限、正常跳转、授权撤销/恢复、新增后导航，以及真实名称模板渲染为普通文本/链接，新增用例在修复前全部失败。页面 Vue 脚本/模板编译、差异空白检查通过。在 `runtime-ui/jetlinks-web-core/` 执行 `node --max-old-space-size=8192 --max-semi-space-size=64 ../node_modules/vite/bin/vite.js build --outDir /tmp/jetlinks-template-name-build -- --module-name authentication-manager-ui`，生产构建通过（26.51 秒），保留既有构建警告。在 `runtime-ui/` 执行 `node node_modules/vue-tsc/bin/vue-tsc.js --noEmit --pretty false -p modules/authentication-manager-ui/tsconfig.json`，修改前后均为 538 项诊断，忽略行列号后新增/减少均为 0，本次两个源码文件无诊断；完整类型检查未通过，工作区、core 及模块均无独立 lint 脚本。扩展执行 `node --test tests/applicationTemplateBasicInfo.test.mjs` 被未修改的 core `DocumentHelp/MarkdownPreview.vue` 引入 `md-editor-v3/lib/style.css` 时的 esbuild 输出路径错误阻断，需修复该测试打包配置后重跑；未改动该测试及其源码。真实账号的鼠标/键盘交互尚未验收，部署后需确认仅查看/新增授权时名称不可点击、编辑授权后正常跳转。日志为 `/tmp/jetlinks-template-name-tests-passed.log`、`/tmp/jetlinks-template-name-tests.log`、`/tmp/jetlinks-template-name-build.log` 及 `/tmp/jetlinks-template-name-types-{before,after}.log`；未推送。

应用类型筛选与卡片展示：本模块 `views/application-center/Template/useApplicationTemplateList.ts` 为现有 `ConditionFilter` 独立配置 `provider` 搜索字段，选项复用“业务应用”（`official`）和“第三方应用”（`third-party`）的中、英、日文资源；默认使用 `in` 多选条件，请求提交类型编码，模板表格列保持不变。`views/application-center/ProjectApplication/components/ApplicationCard.vue` 在模板名称旁展示类型标签，读取应用模型中由关联模板确定的 `provider`，历史空值按业务应用展示，未知值使用现有空值占位。仅修改运行时应用模板搜索及应用管理列表卡片，不改创建弹窗、后端接口、权限或运营端。

应用类型验证（2026-11-07）：在 `runtime-ui` 执行 `pnpm -F jetlinks-web-core build --outDir /tmp/app-type-build-20261107 -- --module-name authentication-manager-ui` 通过（28.43 秒），保留既有大分块等告警；`node node_modules/vue-tsc/bin/vue-tsc.js --noEmit --pretty false -p modules/authentication-manager-ui/tsconfig.json` 修改前后均有 609 条既有诊断，忽略行号后无新增，三个修改文件无诊断。工作区与模块无独立 lint 脚本，`git diff --check` 通过。独立浏览器预览挂载真实 `ConditionFilter`、列表 hook 和 `ApplicationCard`，以接口替身验证两种类型、名称／状态组合筛选、清空、三种语言、空值／未知值、模板异步更新及 320px／380px 卡片类型与模板名称无重叠，共 15 项通过；手工点击类型单选、多选和清空，查询分别提交 `third-party`、两种类型数组和空条件。此验证不替代登录后完整页面与真实后端结果验收，需在 `/infrastructure/app-template` 和应用管理页补充真实筛选结果／空结果联调；修复既有类型问题后重跑上述 typecheck。

运行时应用模板页 `/infrastructure/app-template` 的状态列仅展示状态，复用产品列表 `modules/device-manager-ui/views/device/Product/index.vue` 的 `j-badge-status`，以 `enabled → processing`、`disabled → error` 映射呈现蓝色／红色状态标签。沿用应用模板文案和字符串／枚举对象归一化，标签外观由现有表格公共样式提供，不另写样式。`views/application-center/Template/index.vue` 的操作列复用 core `TableActions`，编辑图标保留行内入口，启用／停用与删除放入更多面板；分别使用菜单已有的 `update`、`action`、`delete` 权限码，并复用现有中英文资源。`useApplicationTemplateList.ts` 移除开关的临时乐观状态，取消确认时保留原状态，接口成功后更新状态并刷新，加载状态在请求结束时释放。后端接口、菜单定义、运营端 `ui/`、产品列表和其他模板配置保持原有契约。

验证（2026-10-29 交付复核）：页面 Vue 脚本与模板、日志 CSS/Less 编译通过；使用真实 Vue 响应式和平台边界替身的定向检查覆盖确认取消、启用／停用成功、请求失败、请求期间状态、loading 释放和成功刷新。`node --test tests/systemLogPresentation.test.mjs tests/accessLogPresentation.test.mjs` 回归通过（15/15）。在 `jetlinks-web-core` 使用 Vite `build` API 和 `process.argv.push('--module-name', 'authentication-manager-ui')`，将输出目录指定为 `/tmp/codex-authentication-manager-ui-delivery-build-20261029`，模块生产构建通过（11,900 个模块，1 分 40 秒），保留输出选项、CSS 与大分块等现有告警。`git diff --check` 通过；工作区和模块未配置 lint 脚本。在 `runtime-ui` 执行 `node node_modules/vue-tsc/bin/vue-tsc.js --noEmit --pretty false -p modules/authentication-manager-ui/tsconfig.json` 报告本次修改文件之外的 617 项类型诊断，修改的页面、hook 及 `TableActions` 没有诊断，需处理项目类型错误后重跑。

此前真实 `9200` 页面七行均展示蓝色只读状态标签，页面无开关；已有更多面板与停用／删除确认、取消验证，取消后仍保留七条模板及原状态。本次交付复核未重跑浏览器或提交真实启停、删除；成功提交、接口失败及停用模板的启用分支仍待后端联调，定向检查中的平台边界替身不代表真实接口验证。

### 新增应用模板的图标与基础图片

当前行为：`/infrastructure/app-template` 的新增和详情基本信息编辑共用表单，均展示图标、基础图片及必填说明（最多 512 字符，支持多语言）。图标沿用 `icon`，基础图片使用可空地址字段 `coverImage`，两项媒体配置均选填。颜色页签沿用「纯色」，通过调色板选色立即更新图标草稿和预览；基础图片选择后直接上传原图，不进入裁剪，支持 JPG/PNG、2 MB 以内文件及预览、清除。历史空说明仅在保存基本信息时要求补齐；独立图标入口仍可便捷编辑图标。

文案调整：移除 `ApplicationTemplateIconEditor.vue` 对颜色页签名称的覆盖，复用 core 既有的「纯色」多语言文案，保留即时选色逻辑。中英文 JSON 解析、Vue SFC 编译及 `git diff --check` 通过；`9201` 新增弹窗实测显示「纯色」。此次仅恢复名称，沿用下述类型检查与构建证据。

实现落点：`views/application-center/Template/components/ApplicationTemplateCreateDialog.vue` 承载两种模式；`ApplicationTemplateIconEditor.vue` 通过 core `IconValueEditor` 的 `color` 插槽复用模块已使用的 `colorpicker-v3`，保留 `color:<颜色>[:标签]` 格式。`useApplicationTemplateCreate.ts` 管理创建、必填及长度校验；`Save/useApplicationTemplateBasicInfo.ts` 管理编辑草稿、实际变更字段与多语言合并。`useApplicationTemplateMedia.ts` 共用上传状态与回显，沿用 `FileUpload`、`uploadByRequest` 和平台文件服务，将 `result.accessUrl` 写入 `coverImage`，不将文件 ID 当作地址。图标最大 256 字符、基础图片地址最大 1024 字符；清除已有图片显式提交空字符串。

边界：编辑中的应用类型和模板编码继续只读，第三方跳转地址仍在配置页维护；两类 Provider 共用新增媒体和说明字段。上传、图标裁剪和图标库打开期间禁止父弹窗提交和关闭；取消恢复已保存值，失败保留草稿，旧保存响应不能覆盖新模板。上传结束或图片变化后重建控件，清空内部预览缓存。校验失败只显示字段反馈，不误报为服务端保存失败。保持其他页签草稿、应用卡片、权限及运营端 `ui/`；本轮未修改后端结构，既有 `coverImage` 契约见 `modules/authentication-manager/README.md` 的「应用模板图标与基础图片」。core 的默认颜色输入继续保留，只有模板通过插槽使用调色板。

自动验证：在本模块运行 `node --test tests/applicationTemplateBasicInfo.test.mjs`，26 项全部通过；core 的 `node --test tests/iconValue.test.mjs` 6 项通过，共 32 项。覆盖新增／编辑字段、说明必填与隐藏语言长度、即时选色、颜色标签保留、媒体回显和清除、失败／取消／保存锁／目标切换、默认颜色编辑器与自定义插槽。`runtime-ui/` 中运行 `pnpm exec vue-tsc --noEmit -p modules/authentication-manager-ui/tsconfig.json --pretty false`，最后有 569 条既有诊断，无新增；相较 570 条基线，仅另一处应用卡片相关诊断随工作区现有改动消失。完整类型检查仍需清理既有问题后重跑。`jetlinks-web-core/` 中运行 `pnpm exec vite build --outDir <临时输出目录> -- --module-name authentication-manager-ui` 通过（12,057 个模块，3 分 26 秒），保留既有输出选项、CSS 注释和大包告警；随后的小范围错误反馈与浮层样式修正经定向回归、类型检查、SFC／CSS 编译和实际页面复核。中英文 JSON 与 `git diff --check` 通过；工作区未配置独立 lint 或样式门禁脚本。

浏览器验收：登录后的 `9201` 页面确认「调色板」展示主题色、渐变色阶、标准色及更多颜色，选色后图标预览立即改变；新增说明为空时阻止创建并提示「请输入说明」。详情编辑回显已保存的图标和基础图片，展示必填说明，类型与编码只读；空说明保存仅显示字段校验，清除图片、修改说明后取消，再打开恢复原图片和说明。验证草稿已取消，未提交真实模板变更，真实 HTTP 保存仍由配套后端联调补充。基础图片原图上传（480×270、600×240）、预览、换图缓存、清除，以及原有两类 Provider／390×844 布局沿用上一轮证据；本轮未重跑窄屏和实际文件上传。

### 应用模板详情布局

接口错误提示去重：`Save/useApplicationTemplateDetail.ts` 和 `Save/useApplicationTemplateMenuConfig.ts` 的详情加载、权限选项加载、权限加载及保存失败均由 Web Core 请求层的右上角 notification 展示，不再调用 `onlyMessage` 重复弹出居中错误。保留成功反馈、本地校验、权限页错误状态与重试、保存失败草稿及 loading 复位；公共请求层和其他业务页面保持原行为。

去重验证：本模块执行 `node --test tests/applicationTemplateBasicInfo.test.mjs tests/applicationTemplateMenuConfig.test.mjs tests/applicationTemplateParameters.test.mjs`，57 项通过；`git diff --check` 通过。在 `runtime-ui` 执行 `node node_modules/vue-tsc/bin/vue-tsc.js --noEmit -p modules/authentication-manager-ui/tsconfig.json --pretty false`，与空菜单修复后的基线均为 543 项既有诊断，归一化行列号后完全一致，两个修改的 hook 无诊断；完整类型检查仍需清理既有问题后重跑。工作区和模块无独立 lint 脚本。在 `runtime-ui/jetlinks-web-core` 执行 `node --max_old_space_size=8192 ../node_modules/vite/bin/vite.js build --outDir /tmp/jetlinks-template-error-notification-build -- --module-name authentication-manager-ui`，生产构建通过（56.65 秒），保留既有构建告警。真实 403 场景本轮未重新触发，仍需在对应账号验证仅显示统一 notification；未提交真实配置或授权变更。

目标与范围：运行时 `runtime-ui/modules/authentication-manager-ui/views/application-center/Template/Save/` 对齐设备详情页 `modules/device-manager-ui/views/device/list/components/IotDeviceDetailView.vue`，按「返回按钮 → 模板信息 → SlantedTabs → 页签内容」排列。本次为 S 级局部布局调整，不改运营端 `ui/`、公共布局、接口、菜单、权限和保存逻辑。

实现：`index.vue` 复用 `PageChrome` 将返回入口、独立摘要卡和贴合式 `SlantedTabs` 放到布局内容面板上方；`TemplateSummary.vue` 移除内嵌返回按钮和多余底部间距。文档、配置及条件展示的授权页签继续共用原有活动项和内容实例，避免布局迁移重置编辑状态。

顶部摘要与统一编辑：`TemplateSummary.vue` 参考同一原型将图标放在左侧，右侧内容依次为「名称、状态、模板 ID」「应用类型、模板编码」「说明」，操作区居右提供编辑和原有启停按钮。名称、说明移除单项编辑入口，统一由右侧编辑按钮打开列表新增所用的 `components/ApplicationTemplateCreateDialog.vue`，该组件已扩展编辑模式；图标继续在摘要区域独立点击编辑，也与基础图片一起进入基本信息弹窗；说明在新增和基本信息编辑中均必填。顶部与基本信息编辑中均不提供模板地址字段，不实现原型中的眼睛图标。空说明显示「未配置」，长名称、ID、编码和说明支持换行。

实现范围：仅运行时 owning module 的 `views/application-center/Template/Save/`、列表新增弹窗组件、相关中英文资源、定向回归及本文。`useApplicationTemplateBasicInfo.ts` 维护名称／说明多语言、图标及基础图片草稿，并为独立图标入口保留单独草稿；两种编辑共用提交锁与媒体操作锁。复用新增弹窗的编辑模式保持应用类型和模板编码只读，第三方跳转地址继续在配置页维护，列表新增字段和创建载荷沿用原有规则。图标入口在 `Save/index.vue` 复用 `ApplicationTemplateIconEditor` 独立编辑。两种编辑均保留原有字段长度校验，取消丢弃对应草稿，保存成功关闭，失败保留，模板切换及卸载后忽略旧响应。`useApplicationTemplateDetail.ts` 的 `updateBasicInfo` 使用原更新接口局部合并改动，保留配置对象引用、文档草稿和其他翻译，避免整体重载重置其他页签。

业务边界与风险：模板编码和应用类型目前在详情没有修改入口，本次不扩大可编辑字段，也不迁移或清除历史模板地址数据；第三方应用配置页的 `configuration.redirectUri` 仍是独立的应用跳转地址，保持现有行为。共享弹窗仅增加编辑模式，创建流程、其他页签、后端字段、更新接口、菜单权限、公共组件和运营端 `ui/` 保持原有规则。用户取消 300 行限制继续有效，按职责组织弹窗与状态，不按行数拆分。

验证：`node --test tests/applicationTemplateBasicInfo.test.mjs tests/applicationTemplateApiGrants.test.mjs tests/groupAssetHint.test.mjs tests/applicationTemplateMenuConfig.test.mjs tests/applicationTemplateParameters.test.mjs tests/applicationTemplateSignature.test.mjs tests/applicationTemplateMenuPreview.test.mjs tests/applicationRolePermissionScope.test.mjs` 的 76 项全部通过；新增 17 项使用真实 Vue 状态、公共多语言输入 hook 及 SFC／Vue SSR，覆盖基本信息与独立图标编辑的取消、空提交、长度校验、失败保留、重复提交保护、切换模板／卸载保护、其他页签草稿保留，以及共享弹窗的新增／编辑模式、类型编码只读、图标和跳转配置归属、两类模板创建载荷。仅替换 API、i18n 和基础展示控件边界，不代表真实后端写入联调。Vite 模块生产构建通过（12,116 个模块，33.30 秒，输出到 `/tmp/jetlinks-app-template-basic-info-final-build`）；中英文 JSON 与 `git diff --check` 通过。`pnpm exec vue-tsc --noEmit -p modules/authentication-manager-ui/tsconfig.json --pretty false` 仍有 633 项既有诊断，忽略行号后与上一轮基线一致，无新增错误；工作区和模块没有 lint 脚本。浏览器复核时本地 `9200` 及同工作区 `9201` 开发页面均为空白，本次真实页面的布局、弹窗及桌面／窄屏交互仍待页面恢复后验收；未提交真实基本信息、图标或状态变更。

语言切换：`DocumentPane.vue` 将独立的中英文页签头改为编辑器工具栏右侧的紧凑切换，位置在预览／全屏按钮之前，复用已有语言文案、各语言独立草稿和编辑器实例。公共 `runtime-ui/jetlinks-web-core/src/components/MarkdownEditor/` 通过 `md-editor-v3` 的公开 `defToolbars` 扩展点提供通用 `toolbar-right` 插槽，并在组件 README 说明自定义索引和只读入口；默认使用方保留当前工具栏。插槽存在时右侧操作区保持完整宽度，窄屏由左侧格式工具承接横向滚动；只读预览与空内容继续保留语言切换入口。保存载荷、权限、后端及运营端 `ui/` 保持原有契约。

语言切换验证：本地页面实际输入中英文草稿后互切，切到配置再返回，两个草稿与所选语言均保留；临时输入已清理。通过真实公共组件的浏览器场景核对关闭上传、无分隔符、自定义索引、只读预览、只读空内容和默认工具栏；全屏工具栏中的语言控件可见且可切换。980px 窄屏下右侧语言与预览操作全部位于工具栏内，键盘可滚动访问左侧格式按钮，无页面横向溢出。最终 Vite 模块生产构建通过（12,113 个模块，33.53 秒，输出到 `/tmp/jetlinks-app-template-toolbar-build`），`git diff --check` 通过；上述类型检查与修改前均为 633 项既有诊断，忽略行号后完全一致，无新增错误。工作区和模块未配置 lint 脚本，完整类型检查仍需清理既有问题后重跑。

配置与权限拆分：同一 owning module 的 `views/application-center/Template/Save/index.vue` 将 `ExternalParameterConfig` 独立留在第三方模板的「配置」页签，将两类模板共用的 `ConfigPane` 移至「权限」页签。业务应用显示「文档 → 权限」，第三方应用显示「文档 → 配置 → 权限 → 接口授权」；业务应用隐藏没有信息配置内容的「配置」页签。`locales/lang/zh.json`、`en.json` 同步提供权限标签；组件、hook、草稿和保存回调继续复用，运营端 `ui/`、后端、权限规则、路由与 API 契约保持原有行为。

拆分验证：真实 `9200` 页面分别核对业务模板与第三方模板的页签顺序、信息配置与菜单权限归属、接口授权入口；第三方信息草稿和菜单勾选在配置／权限间互切后保留，业务模板菜单与数据范围在文档／权限间互切后保留。临时输入和勾选均已还原，未提交真实配置或权限变更。`node --test tests/applicationTemplateMenuConfig.test.mjs tests/applicationTemplateParameters.test.mjs tests/applicationTemplateSignature.test.mjs` 的 23 项回归全部通过；后两份测试使用 `fileURLToPath` 处理本工作区含空格的路径。公共 `MarkdownEditor` 的条件类名改用 `md-editor-v3` 所声明的字符串类型，消除对象类名引发的类型诊断。最终模块构建通过（12,113 个模块，49.12 秒，输出到 `/tmp/jetlinks-app-template-tab-split-build`），中英文 JSON 与 `git diff --check` 通过；模块类型检查仍有 633 项既有诊断，忽略行号后与前一轮基线完全一致，无新增错误。工作区和模块未配置 lint 脚本，完整类型检查仍需清理既有问题后重跑上述 `vue-tsc` 命令。

配置页原型对齐：参考 `https://jetlinks-ai-new.ez7268-453.workers.dev/midhub/ops/template/tpl-1` 的配置页，`ExternalParameterConfig.vue` 默认显示「查看配置」，右上角「编辑配置」进入表单；顶部取消／保存栏固定在内容区内，长表单滚动时仍可操作。查看态复用 Ant Design `Descriptions` 承载单列标签／值、细分隔线和含操作的签名字段，编辑态使用全宽字段、浅色关联配置区域及参数行，沿用本地布局 token。所有空字段和空参数显示「未配置」，不用双连字符占位；平台标识留空仍由后端按模板 ID 处理。

状态与业务边界：运行时 owning module 的 `views/application-center/Template/Save/useApplicationTemplateParameters.ts` 继续管理原有草稿、重置、校验和保存，仅补充进入编辑、取消还原、保存成功退出、失败保留以及切换模板退出编辑。`useTemplateNotificationSignature` 的独立查看／设置弹窗与保存契约继续保留，普通配置页只显示 Secret 掩码，不自动请求明文；RSA 不随通知开关隐藏或清空。业务应用页签、菜单与资产权限页、接口授权、后端接口和运营端 `ui/` 保持原有行为；新展示文案同步维护在中英文资源中。

原型对齐验证：真实 `9200` 页面核对查看／编辑布局、通知条件字段、参数添加、跨页签编辑草稿保留、空地址校验、取消还原及签名独立弹窗取消；滚动至参数区后保存栏仍位于内容区顶部，页面无横向溢出，也没有双连字符占位。临时草稿已清理，未提交真实配置或密钥。上述三份模板回归共 31 项全部通过，新增覆盖取消还原全部字段、保存成功／失败、保存期间取消保护、切换模板、只读用户无法进入编辑、Secret 掩码不自动查看及通知关闭时保留 RSA；展示测试使用真实 SFC 与 Vue SSR，仅替换基础控件和 i18n 边界。成功保存与接口失败由 hook／API 边界回归覆盖，未进行真实后端写入联调。最终模块构建通过（12,113 个模块，57.60 秒，输出到 `/tmp/jetlinks-app-template-config-prototype-build`），中英文 JSON、文案引用与 `git diff --check` 通过；模块类型检查仍有与拆分页签基线一致的 633 项既有诊断，忽略行号后无新增错误。工作区和模块未配置 lint 脚本，完整类型检查需清理既有问题后重跑上述 `vue-tsc` 命令。

验证：本地 `9200` 页面在 1462px、1000px 视口下均按四段顺序排列，无页面横向溢出；文档／配置切换后保留已选文档语言，返回列表和重新进入详情正常，PageDown 滚动由内容区承接。Vite 模块生产构建通过（48.69 秒，输出到 `/tmp/jetlinks-app-template-layout-build`），保留既有构建告警，`git diff --check` 通过。工作区和模块未配置 lint 脚本；在 `runtime-ui` 执行 `pnpm exec vue-tsc --noEmit -p modules/authentication-manager-ui/tsconfig.json --pretty false`，修改前后均有 633 项既有诊断，忽略行号后完全一致，本次两个 Vue 文件均无诊断。完整类型检查仍未通过，需清理工作区既有问题后重跑该命令。

权限页原型对齐：参考同一原型的「权限」页，`views/application-center/Template/Save/ConfigPane.vue` 默认查看菜单与操作授权摘要及资产数据权限；右上角「编辑权限」进入编辑，顶部取消／保存栏固定在内容区内。桌面端为左右贴合的菜单与数据权限两栏，各自滚动；窄屏改为上下分区。查看态展开菜单层级、展示纯文本授权摘要，空值使用「未配置」；编辑态展示菜单／按钮勾选、单项范围及右侧批量配置。影响范围仅为运行时 owning module、现有中英文资源及相关回归，不修改运营端 `ui/`、后端、路由、菜单定义或其他权限编辑页。

实现入口：`useApplicationTemplatePermissionView.ts` 只维护展示派生、菜单展开及批量草稿，通过公共 `MenuAssetPermissionEditorContext` 执行实际授权联动，复用已注册的 `EqualHeightColumns`、Ant Design 控件与本地布局 token。公共权限组件的只读态仍为禁用控件，本页单独组织摘要视图，不改变其他使用方。`useApplicationTemplateMenuConfig.ts` 保存加载时的完整候选和策略，取消时恢复内存草稿，成功保存后退出编辑，失败保留草稿，切换模板清理编辑状态；旧模板的异步保存不会重载新模板。只读用户无法进入编辑或保存，保存期间禁用修改、重复提交和取消；加载失败提供原地重试。`index.vue` 仅向面板传入该权限状态。

业务边界：右侧继续按现有资产类型聚合，保存仍由 `buildFullMenuGrantTree` 与 `buildTemplateAssetAccesses` 生成完整菜单树及资产策略；菜单候选、项目范围裁剪、受保护项、默认范围和字典选项沿用当前规则。批量权限范围只使用公共编辑器计算的可授权交集，批量策略只使用当前可用字典值；应用前重新校验，菜单变化后失效的范围不会套用到新资产。查看／编辑、批量应用和取消仅修改内存草稿，最终保存仍调用原接口。

权限页验证：`node --test tests/applicationTemplateMenuConfig.test.mjs tests/applicationTemplateParameters.test.mjs tests/applicationTemplateSignature.test.mjs tests/applicationTemplateMenuPreview.test.mjs tests/applicationRolePermissionScope.test.mjs` 共 45 项通过，使用真实 Vue 状态、公共权限编辑器及模板 hook，替换 API／消息边界；新增覆盖取消还原完整候选与各类权限、成功／失败、保存期间保护、模板切换、只读、加载重试、父子与操作联动、批量交集和失效候选。真实 `9200` 页面核对业务／第三方模板的查看与编辑、单项范围、批量应用、文档／配置页签切换保留草稿及取消还原；1156px 下两栏等高且独立滚动，880px 下改为上下分区，滚动到资产区后顶部取消／保存仍可用，无页面或面板横向溢出。临时草稿均已取消，未提交真实权限变更；成功保存和失败保留由 API 边界回归覆盖，真实后端写入仍待联调。模块生产构建通过（12,114 个模块，55.22 秒，输出到 `/tmp/jetlinks-app-template-permission-prototype-build`），中英文资源与 `git diff --check` 通过；类型检查仍为 633 项既有诊断，忽略行号后与配置页基线一致，无新增错误。工作区与模块没有 lint 脚本，完整类型检查需清理既有问题后重跑上述 `vue-tsc` 命令。

接口授权页原型对齐：参考同一原型的「接口授权」页，以单个模板的授权查看和维护为主任务，沿用现有详情工作区。默认按分组展示名称、分组 ID、已授权数量及已授权操作；操作名称和说明居左、编码居右，未授权分组只展示分组行。右上提供「接口分组管理」与「编辑授权」；编辑态展示全部候选操作及分组全选／半选，顶部操作为分组管理、刷新、撤销全部授权、保存。模板分支的折叠面板与组内全选／清空链接改为连续分组列表；长列表独立滚动，窄屏操作栏换行。原有授权语义与资产范围说明移至标题和分组的信息提示中，不重复占用列表行。

实现入口与状态：仅运行时 owning module 的 `views/application-center/ThirdPartyApplication/Direct/GrantPanel.vue`、`useDirectGrants.ts`、相关中英文资源和 `tests/applicationTemplateApiGrants.test.mjs`。现有 hook 管理模板查看／编辑状态及展示派生；保存成功回到查看，保存失败保留编辑草稿，刷新重新加载已保存授权、丢弃草稿并保持编辑态。查看或保存期间禁止修改与重复提交，保存期间禁止刷新；切换模板清理编辑状态，旧保存响应不会重载新模板。离开接口授权页签仍按原有条件卸载，返回时重新加载并默认查看。复用 `PageActions`、Ant Design 控件和当前页面样式 token，未新增公共组件或依赖；共享组件的 API 应用表格分支、其他页签、运营端 `ui/`、后端、路由及授权接口契约保持原有行为。

风险与业务边界：原有可授权操作校验、历史不可用操作、目录不可见授权保留、资产范围说明和全量替换载荷保持现有规则；分组全选仅增加当前可授权项，取消整组才显式撤销已有项。「撤销全部」仍经原确认调用原接口（含不可见授权），不改为仅清空草稿；普通保存仍经原确认提交。仅第三方模板展示该页签，业务模板的页签规则不变。

接口授权验证：`node --test tests/applicationTemplateApiGrants.test.mjs tests/groupAssetHint.test.mjs tests/applicationTemplateMenuConfig.test.mjs tests/applicationTemplateParameters.test.mjs tests/applicationTemplateSignature.test.mjs tests/applicationTemplateMenuPreview.test.mjs tests/applicationRolePermissionScope.test.mjs` 共 59 项通过。新增 11 项使用真实 Vue 生命周期、授权 hook 和分组转换，仅替换 API／消息／平台上下文边界，覆盖默认查看、候选与半选、历史不可用项、显式整组撤权、全量载荷的多资产范围及隐藏授权保留、刷新、保存成功／失败、提交保护、旧模板保存响应和 API 应用原有行为。真实 `9200` 页面核对查看／编辑、单项和整组勾选、数量联动、刷新确认与草稿恢复、切换文档后返回查看；1156px 与 880px 下页面和面板均无横向溢出，窄屏顶部操作换行。临时草稿已还原，未提交真实授权变更；真实后端保存／撤销全部写入仍待联调，由 API 边界回归验证载荷与状态。

质量验证：交付前基于最新 `2.20`（`27ef904`）重新执行本节八份模板相关回归，76 项全部通过；中英文资源与 `git diff --check` 通过。模块生产构建通过（11997 个模块，1 分 2 秒，产物放在仓库外的临时目录），保留既有构建告警。`pnpm exec vue-tsc --noEmit -p modules/authentication-manager-ui/tsconfig.json --pretty false` 仍有 615 项诊断；以相同工作区依赖读取 `27ef904` 的模板源码作基线对比，忽略行列号后完整诊断一致，无新增错误，包括 `GrantPanel.vue` API 应用分支既有的表格 record 类型诊断。工作区和模块没有 lint 脚本，完整类型检查需清理既有问题后重跑上述命令。本次交付未重跑真实页面，配置与授权的真实后端写入仍待联调；文档工具栏插槽所需的 `jetlinks-web-core` PR #223 已合并到 `2.20`。

### 应用模板数据权限候选一致性

- 菜单权限声明：`baseMenu.json` 的 `application-center/Template` 查看按钮补充 `menu/query`，编辑按钮补充 `menu/grant`，供模板权限配置查询与授权使用。发布后需同步已保存菜单及对应角色授权，再使用受限账号验证查看、编辑与保存；仅更新前端菜单定义不会自动修正既有授权。
- 空候选加载：`views/application-center/Template/Save/useApplicationTemplateMenuConfig.ts#loadEditor` 在当前用户没有 `owner=app` 的候选菜单时跳过 `/menu/asset-accesses/grantable`，按空候选继续初始化并显示已有空状态，避免空数组请求导致 400。非空菜单及真实请求失败沿用现有流程；后端接口、授权规则和公共编辑器保持原行为。
- 空候选验证：真实 `9201` 页面使用仅有应用模板菜单的账号，修复前权限 Tab 显示 HTTP 400，修复后刷新并切换权限 Tab，正常显示「当前项目没有可授权的应用菜单」。本模块执行 `node --test tests/applicationTemplateMenuConfig.test.mjs tests/applicationTemplateMenuPreview.test.mjs tests/applicationRolePermissionScope.test.mjs`，35 项通过；`git diff --check` 通过。在 `runtime-ui` 执行 `node node_modules/vue-tsc/bin/vue-tsc.js --noEmit -p modules/authentication-manager-ui/tsconfig.json --pretty false`，修改前后均为 543 项既有诊断，归一化行列号后完全一致，修改的 hook 无诊断；完整类型检查仍需清理既有问题后重跑。工作区和模块无独立 lint 脚本。在 `runtime-ui/jetlinks-web-core` 执行 `node --max_old_space_size=8192 ../node_modules/vite/bin/vite.js build --outDir /tmp/jetlinks-template-empty-menus-build -- --module-name authentication-manager-ui`，生产构建通过（1 分 17 秒），保留既有构建告警；本轮未提交真实授权保存。
- 从项目进入 runtime-ui 时，应用模板的数据权限候选以当前项目菜单为上限，首次配置、保存回显及重新打开保持一致。模板接口补齐的候选不会额外引入「全部数据」；项目菜单本身允许 `all` 时仍正常提供该选项。
- 实现归属：`runtime-ui/modules/authentication-manager-ui/views/application-center/Template/Save/useApplicationTemplateMenuConfig.ts`。模板菜单在进入 `normalizeGrantedMenus` 前复用 `menu-config.shared.ts` 的 `filterGrantedMenuAssetAccessesByMenuScope`，已选资产权限在进入编辑器前复用 `filterAssetAccessPoliciesByMenuScope`，防止公共编辑器合并回显时扩大项目候选。公共权限编辑器、应用角色、后端接口、菜单定义及运营端 `ui/` 未改动。
- 历史模板若已选择当前项目菜单不支持的范围，编辑器回退到当前合法的默认选项，在用户下次保存时持久化；读取模板不自动写回。`options.scopeStrategy` 从原始策略独立回显，因此过滤越界选项不会重置数据范围策略。
- 回归：在本模块执行 `node --test tests/applicationTemplateMenuConfig.test.mjs tests/applicationRolePermissionScope.test.mjs tests/applicationTemplateMenuPreview.test.mjs`，8 项通过。新增用例使用真实 Vue 状态、权限编辑器与模板 hook，仅替换接口及消息边界，覆盖新模板保存与重载、历史越界值回退、范围策略保留、多资产候选隔离，以及项目允许 `all` 的反例；修改前已复现保存后追加 `all` 的断言失败。
- 构建：在 `runtime-ui/jetlinks-web-core` 执行 `node --max_old_space_size=8192 --max-semi-space-size=64 -e "process.argv.push('--module-name','authentication-manager-ui'); import('vite').then(({ build }) => build({ build: { outDir: '/tmp/jetlinks-app-template-permission-build' } }))"` 通过，转换 11,783 个模块，耗时 1 分 17 秒；仍有模块插件加载、浏览器映射数据、CSS 注释和大包提示。`git diff --check` 通过，工作区和目标模块没有 lint 脚本。
- 浏览器：当前项目模板完成真实「保存配置 → 刷新 → 重新打开配置」验证，14 类资产保存前后均无「全部数据」，候选及「所在租户」选中值一致。新模板的创建流程、历史越界值和其他允许 `all` 的项目通过聚焦回归覆盖，未新增实际业务数据进行验收。
- 类型限制：在 `runtime-ui` 执行 `pnpm exec vue-tsc --noEmit -p modules/authentication-manager-ui/tsconfig.json` 仍有 599 项工作区诊断，修改的 `useApplicationTemplateMenuConfig.ts` 无诊断；例如未修改的 `menu-config.shared.ts:200` 存在泛型 `permissions` 属性错误。需处理工作区类型问题后重跑该命令；整站生产构建未执行。

### Verification

- Device/camera binding verification confirms that opening either picker never references `/assets/bindings/device`; confirming a selection submits one `/assets/bind/device` object with `assetIdList` and the `read`, `save`, `delete`, and `share` permissions.
- This drawer-query change is verified with JSON parsing, focused Vue SFC parsing, TypeScript syntax transpilation, static request-contract scans, Vue line counts, and `git diff --check`. Build and `tsc` are intentionally not run for this pass.
- Targeted Vue diagnostics report no new errors in the application-center API/page and application-Scope files. The full module check still exits non-zero because of pre-existing shared-core and legacy-module diagnostics.
- Application-Scope checks cover a plain tab, query bootstrap, reload restore, explicit clear, absolute domain, host with port, and relative URL behavior.
- `baseMenu.json`, `locales/lang/zh.json`, and `locales/lang/en.json` parse as valid JSON.
- The application-ledger, create-dialog, and settings Vue files compile in the module production build and remain below 300 lines. The list/create/settings prototype comparison was performed in the browser; local authenticated interaction remains pending because the development page redirects to login.
- The application-template management files pass focused JSON parsing, route/menu boundary review, i18n key coverage, SFC tag scanning, TypeScript syntax transpilation, and line-count checks. Per task scope, build and `tsc` were not run; authenticated backend calls for `/business-application-template/{id}/menus`, `/menu/user-own/tree`, `/menu/asset-accesses/grantable`, `/asset/types`, and `/dictionary/asset-scope-strategy/items` still need environment smoke testing.
- The application-management menu asset types match the application, user, role, and device interfaces consumed by the page. This menu-only update was checked by JSON parsing and boundary review; build and `tsc` were intentionally not run.
- The application-role permission editor now re-queries `/menu/user-own/tree` on each load and no longer depends on the menu store initialization state or `menuResultCache`. `git diff --check` and the full `pnpm build` pass; the build transforms 22883 modules with only existing asset, dynamic-import, CSS-comment, and chunk-size warnings. The module-target build argument is rejected by the current Vite CLI, so validation used the root full-build script. `RoleManagement.vue` remains below the 300-line limit at 292 lines; authenticated role-permission interaction remains pending.
- Historical external-role scope tests covered cross-owner menus and `open-api`; the current third-party role display skips menu permission editing. Current internal-role intersection, template asset inheritance and save verification are documented in the runtime role-permission section above.
- The target implementation contains no legacy application API path, dimension type, header, or direct-device setting.
- The current three-tab detail plus ledger/create/settings optimization passes locale JSON parsing, `git diff --check`, focused unsafe-member-mutation scans, Vue line-count checks, and a production build with 9954 transformed modules. The ledger search now reuses `ConditionFilter` and sends its normalized `terms` directly to the application query. Module `vue-tsc` still exits non-zero on the pre-existing implicit `any` in `jetlinks-web-core/src/store/businessApplication.ts`; no `ProjectApplication` file reports a diagnostic.
- The settings-action placement follow-up passes focused SFC parsing through `vue/compiler-sfc`, scoped diff whitespace checks, and Vue line-count checks (`Detail/index.vue` 223 lines, `ApplicationSummary.vue` 203 lines, `ApplicationSettings.vue` 247 lines). Build and `tsc` were intentionally not run for this pass by request.

Run the production build command for this module from `ui/jetlinks-web-core`:

```bash
node --max_old_space_size=8192 --max-semi-space-size=64 -e "process.argv.push('--module-name','authentication-manager-ui'); import('vite').then(({ build }) => build())"
```

### 应用列表封面与详情布局

应用操作权限约定：在 `views/application-center/ProjectApplication/` 中，列表卡片和详情共用已有按钮权限。编辑 `update` 同时控制进入详情和保存设置，删除 `remove` 与启停用 `action` 可在列表独立授权。无编辑权限时直达详情返回列表，撤销编辑权限时退出详情。卡片底部“打开应用”沿用应用自身的访问校验。独立创建页在创建成功时按当前编辑授权选择详情或列表。

权限验证：模块内运行 `node --test tests/applicationDetailTabs.test.mjs tests/applicationListCreatePermission.test.mjs tests/applicationRolePermissionScope.test.mjs tests/applicationTypeFilter.test.mjs tests/projectApplication*.test.mjs`，81 项通过，覆盖独立授权、卡片操作、创建后跳转、直达与历史导航、详情撤权及在途请求。认证模块定向生产构建通过。运行时全量模块类型检查 `pnpm exec vue-tsc --noEmit --incremental false -p modules/authentication-manager-ui/tsconfig.json` 在修改前后均有 538 项诊断，归一化行号后相同。无独立 lint 脚本。扩展回归 `node --test tests/application*.test.mjs tests/projectApplication*.test.mjs` 有 147 项通过，模板测试 `applicationTemplateBasicInfo.test.mjs` 因 esbuild 未配置 Markdown 预览 CSS 输出路径而未能启动。未使用真实角色登录验收。

新增入口调整（已实施，S 级）：仅调整本模块 `/open/application` 的 `views/application-center/ProjectApplication/index.vue`、`useApplicationList.ts`、对应中英日文案和 `baseMenu.json` 已有新增按钮名称。顶部改为“新增应用”，复用 `application-center/ProjectApplication:add`，顶部与空状态均使用 `j-permission-button`；`openCreate` 与 `action=create` 快捷入口实时校验相同授权。授权撤销时关闭并卸载新增弹窗，未授权路由动作只清除一次性参数并保留其他查询条件，不打开弹窗。栅格中的创建卡片及专属样式、无用导入和三语 `createCard` 词条已移除。不新增权限码、不改后端、详情或运营端；原 `add` 授权继续生效，权限配置中的名称按既有菜单同步流程更新。

新增入口验证：模块内执行 `node --test tests/applicationListCreatePermission.test.mjs tests/applicationTemplateListPermissions.test.mjs`，11/11 通过，其中新增 6 项覆盖独立新增授权、其他权限不能替代、路由快捷入口、撤销授权、删除内联节点、两个按钮及弹窗接线和三语文案；新增测试在实现前全部失败。页面 Vue 脚本/模板/scoped CSS 编译、四个 JSON 解析及差异空白检查通过。在 `runtime-ui/jetlinks-web-core/` 执行 `node --max-old-space-size=8192 --max-semi-space-size=64 ../node_modules/vite/bin/vite.js build --outDir /tmp/jetlinks-app-list-build -- --module-name authentication-manager-ui`，模块构建通过（26.42 秒），保留既有构建告警。在 `runtime-ui/` 执行 `node node_modules/vue-tsc/bin/vue-tsc.js --noEmit --pretty false -p modules/authentication-manager-ui/tsconfig.json`，修改前后均为 538 项诊断，忽略行列号后新增/减少均为 0，本次页面和列表 hook 无诊断；完整类型检查未通过。工作区、core 和模块无独立 lint 脚本。`tests/applicationTypeFilter.test.mjs` 已补 auth store 替身，但执行仍被该测试既有的 PNG loader 缺失阻断，待修复测试配置后用 `node --test tests/applicationTypeFilter.test.mjs` 重跑；未为此扩大到图片或卡片实现。真实账号浏览器验收尚未执行，需核对顶部及空状态按钮授权、列表仅展示应用卡片、快捷入口与撤销权限后的弹窗行为。证据见 `/tmp/jetlinks-app-list-{tests,tests-red,type-filter,build,types-before,types-after}.log`；未推送。

列表页标题由 `views/application-center/ProjectApplication/index.vue` 使用 `ProjectApplication.list.title` 读取 `locales/lang/` 下的中、英、日文案，中文显示「应用列表」。三语标题渲染、Vue 单文件组件编译、认证模块生产构建和差异空白检查均通过。工作区未配置独立 lint。在 `runtime-ui/` 运行 `node node_modules/vue-tsc/bin/vue-tsc.js --noEmit --incremental false --pretty false -p modules/authentication-manager-ui/tsconfig.json`，结果为 538 条既有诊断。筛选回归在临时补齐 PNG 加载器后仍有 1 项既有卡片标签断言失败，修复测试配置和断言后可在模块目录重跑 `node --test tests/applicationTypeFilter.test.mjs`。

列表图片优先级修复（S，已完成）：运行时 `ProjectApplication/components/ApplicationCard.vue` 复用 `applicationModel.ts#applicationImage`，按应用配置图片 → 模板 `coverImage` → 默认封面的顺序显示；卡片正文内边距统一使用 `var(--space-4)`。失效图片沿用现有默认封面 fallback。

详情图片免裁剪（S，已完成）：`ProjectApplication/Detail/components/ApplicationSettings.vue` 复用 core `FileUpload` 与现有 `uploadByRequest` 直接上传原文件，保留 JPG/PNG、2 MB 校验、草稿回显及保存字段，取消 256×256 裁剪。相邻 `useApplicationImageUpload.ts` 仅在上传成功后使用 `result.accessUrl` 更新图片，失败保留原图，取消编辑后忽略旧上传结果；`Detail/index.vue` 在上传期间显示保存等待状态，避免提交旧图片地址。共享上传组件和其他页面保持原行为。

顶部图标局部调整（S，已完成）：`ApplicationSummary.vue` 从 `@jetlinks-web-core/components/IconValue` 导入 `IconValueView`，展示关联模板 `icon`，沿用模板详情的 56px 尺寸、12px 圆角与名称缺省值；下方应用图片及编辑回显保持原规则。组件契约、SFC 编译、类型增量和真实页面回显已验证。

详情图片局部调整（S，已完成）：详情设置统一显示「应用图片」。`applicationModel.ts#applicationImage` 供列表封面、设置查看和编辑回显共用：应用自身图片地址（沿用现有 `icon` 字段）优先，其次模板 `coverImage`，都未配置时显示现有默认封面；旧字体图标不作为图片地址。查看态复用 Ant Design Vue Image 的默认图片 fallback，并以 contain 保留完整图像。编辑态使用 FileUpload 直接上传原图，`ApplicationSettings.vue#imageModel` 的 getter 提供继承图片，setter 只在上传后更新 `draft.icon`，避免仅保存其他字段时把模板封面固化到应用。详情专属中英文／日文文案同步更新。

目标与范围：运行时 `modules/authentication-manager-ui` 的 `/open/application` 列表与 `/open/application/Detail/:id` 详情。`9201` 开发服务实际运行于 `runtime-ui/jetlinks-web-core`；本轮 M 级方案已确认并实施，只调整运行时应用展示，不改变运营端 `ui/`、后端接口与数据库、公共组件、路由、菜单、权限或模板编辑流程。

列表复用 Ant Design Vue Card 的封面布局，顶部为图片，正文展示名称、类型和单行描述。右侧 `TableActions` 收纳编辑、启停和删除，底部复用 `j-badge-status` 展示状态及进入应用按钮。卡片主体和编辑菜单进入详情。更多菜单及底栏点击与卡片点击隔离。`ProjectApplication/index.vue` 的栅格统一行高，仅展示应用卡片。封面保持 2.1:1 比例并裁剪填充，名称与描述通过现有省略组件截断。

卡片删除沿用详情页带应用名称的二次确认。`ProjectApplication/useApplicationDeletion.ts` 共用删除请求、提交中状态与成功提示。卡片删除成功后按当前筛选刷新列表，详情删除成功后返回列表。

封面规则：`api/application-center/businessApplication.ts` 的模板返回类型接收可空 `coverImage`，`views/application-center/ProjectApplication/applicationModel.ts#normalizeTemplate` 去除地址首尾空白后传给 `types.ts` 的模板视图。`components/ApplicationCard.vue` 通过 `applicationImage` 优先读取应用 `icon` 中的图片地址，未配置图片或为旧字体图标时使用关联模板的 `coverImage`，两者都缺失／为空时使用 `assets/application-cover.png`；图片加载失败继续由 Ant Design Vue Image 的 fallback 显示同一默认封面。模板 `icon` 不作为列表封面。缺失模板时，`useApplicationList.ts` 的展示兜底补齐 `layout`，保持 `ApplicationTemplate` 类型完整。默认封面沿用已有建筑插图，描述优先应用、其次模板，状态展示后端枚举 text，类型沿用 provider 规则。

详情参考同模块 `views/application-center/Template/Save/index.vue`，采用「独立返回入口 → 应用摘要卡 → SlantedTabs → 内容区」。`ProjectApplication/Detail/index.vue` 通过 `PageChrome` 承载返回入口、摘要和贴合式页签，下方 `FullPage` 承接滚动；复用原有 `a-tabs` 内容容器并隐藏其导航头，保留设置、成员、角色的懒挂载及切换后实例，`?tab=roles` 继续直达角色页。`Detail/components/ApplicationSummary.vue` 使用 `ContentPanel`，按名称／状态／可复制应用 ID、模板／创建时间、说明分行组织，窄屏操作区自动换行。编辑、取消、保存、同步接入信息、启停、删除和打开应用沿用原有业务处理；返回文案同步到中英文资源。相关 Vue 文件均保持在 300 行以内。

验证结果：

- 卡片删除验证。`9201` 页面已验证更多菜单、带名称的删除确认和取消后保留卡片。模拟请求覆盖重复提交拦截、成功后按当前筛选刷新、忽略旧查询结果和失败后重试。三个改动组件的脚本与模板编译以及 `git diff --check` 通过。使用运行时 `origin/2.20` 锁定的基础框架 `9580b76`、`vue-clipboard3@2.0.0` 和本模块改动，在临时工作区的 `jetlinks-web-core` 目录执行 `node --max_old_space_size=8192 ../node_modules/vite/bin/vite.js build --outDir "$build_output" -- --module-name authentication-manager-ui` 并指定临时输出目录，生产构建通过，转换 12,222 个模块。原工作区的模块 `vue-tsc` 仍有 547 条诊断，改动源码无诊断。修复工作区类型问题后，可在 `runtime-ui` 重跑 `node node_modules/vue-tsc/bin/vue-tsc.js --noEmit -p modules/authentication-manager-ui/tsconfig.json --pretty false`。工作区未配置独立 lint 脚本。
- 交付复核（2026-11-16）：本次应用图片、模板权限与错误提示改动基于 `origin/2.20` 的 `43ba5ea`，通过 `codex/application-images-template-permissions-2.20` 分支交付。在 `runtime-ui/jetlinks-web-core` 执行 `node --max_old_space_size=8192 ../node_modules/vite/bin/vite.js build --outDir /tmp/authentication-manager-ui-pr-2.20-build -- --module-name authentication-manager-ui`，最终生产构建通过（12,165 个模块，1 分 17 秒），保留既有构建告警；三个改动 SFC 的 script/template/style、四份 JSON 解析及差异空白检查通过。复用本文详情免裁剪、图片优先级及模板错误提示去重的验证记录，其中模板定向测试 57/57 通过；最后仅卡片样式发生变化，已由本次编译和构建覆盖。复核已有类型日志与基线均为 543 条诊断，归一化行列号后完全一致，改动文件无诊断；完整类型检查未通过，待清理既有问题后在 `runtime-ui` 重跑 `node node_modules/vue-tsc/bin/vue-tsc.js --noEmit -p modules/authentication-manager-ui/tsconfig.json --pretty false`。工作区无独立 lint 脚本。真实图片上传保存、受限账号权限保存及 403 提示去重仍待登录环境验收，菜单定义发布后需同步既有菜单和角色授权。
- 详情免裁剪验证：执行实际设置 SFC、`FileUpload`、上传工具和上传 hook，模拟文件服务确认原文件字节／文件名保持不变、访问地址回填并进入保存载荷、上传期间阻止保存、失败／异常响应保留原图、取消后重开忽略旧结果，以及类型和 2 MB 校验。两个改动 SFC 的 script/template/style 编译、差异空白检查通过，分别为 297／282 行。模块类型检查沿用下条 `vue-tsc` 命令，前后均为 543 条既有诊断，归一化行号后完全一致，改动文件无诊断；完整类型检查仍未通过。`runtime-ui/jetlinks-web-core` 中执行 `node --max_old_space_size=8192 ../node_modules/vite/bin/vite.js build --outDir /tmp/jetlinks-application-image-original-build -- --module-name authentication-manager-ui` 通过（12,165 个模块，1 分 29 秒），保留既有构建告警；无独立 lint 脚本。`9200` 浏览器提示会话过期，真实选图、预览及保存尚待重新登录后验收；本轮未上传或保存真实业务数据。
- 列表图片优先级验证：真实 `9200` 页面中「wusl-测试」封面已从默认图片切换为应用配置图片，与详情图片地址一致，16 张卡片图片均加载成功。执行实际 `applicationImage` 确认应用图片优先、应用图片缺失／空白／旧字体图标时继承模板、两者均缺失时默认兜底五种情况；当前真实列表没有非空模板封面的继承样本。卡片 SFC 的 script/template/style 编译与 `git diff --check` 通过。`runtime-ui/` 中执行 `node node_modules/vue-tsc/bin/vue-tsc.js --noEmit -p modules/authentication-manager-ui/tsconfig.json --pretty false`，修改前后均为 543 条既有诊断，归一化行号后完全一致，修改文件无诊断；清理既有问题后可重跑同一命令。`runtime-ui/jetlinks-web-core` 中执行 `node --max_old_space_size=8192 ../node_modules/vite/bin/vite.js build --outDir /tmp/jetlinks-application-card-image-build -- --module-name authentication-manager-ui` 通过（12,165 个模块，43.93 秒），保留原有输出选项、CSS 注释和大包告警。工作区无独立 lint 脚本；未上传或保存真实应用配置，失效远程图片的 fallback 未另外构造样本。
- 顶部模板图标验证：`ApplicationSummary.vue` 的 script/template/scoped-style 编译及差异空白检查通过，组件为 194 行。真实 `9201` 测试应用详情顶部正常显示模板图标，下方「应用图片」继续显示模板封面。模块 `vue-tsc` 与上一轮均为 569 条既有诊断，归一化行号后完全一致，摘要组件没有诊断；完整类型检查仍未通过。本轮局部组件替换未重跑完整生产构建，上一轮构建结果见下一条；独立 lint 脚本未配置。
- 详情图片验证：上一轮两个 SFC 的 script/template/scoped-style 编译、三种语言 JSON 及差异空白检查通过，设置组件为 289 行。真实 `9201` 测试应用的设置图片加载为 276×132 的模板图片，编辑预览也显示同一张图片。一次性执行真实 model 与设置 SFC 的脚本，验证应用图片优先、空白值／旧字体图标继承模板封面、双空值、编辑回显不改草稿、保存其他字段不固化封面、上传更新草稿及取消还原，均通过；没有提交真实保存或上传文件。`pnpm --config.verify-deps-before-run=false exec vue-tsc --noEmit -p modules/authentication-manager-ui/tsconfig.json --pretty false` 修改前后均为 569 条既有诊断，归一化行号后完全一致。`runtime-ui/jetlinks-web-core` 中执行 `pnpm --config.verify-deps-before-run=false exec vite build --outDir /tmp/jetlinks-detail-image-build -- --module-name authentication-manager-ui` 通过（2 分 7 秒），保留原有构建告警；独立 lint 脚本仍未配置。图片失效 fallback 沿用 Ant Design Vue，未构造真实失效文件或做真实上传保存。
- 三个 Vue 文件的 script/template/scoped-style 编译、中英文 JSON 解析及 `git diff --check` 通过。使用真实 `normalizeTemplate`、卡片 SFC、Vue SSR 和 Ant Design Vue 组件进行一次性渲染检查，覆盖模板封面与应用／模板图标同时存在、首尾空白、历史字段缺失、显式 null 及空白地址五种情况，均通过；只隔离无关的全局 i18n 和装饰组件，不请求后端，不新增持久测试文件。
- 在 `runtime-ui/jetlinks-web-core` 执行 `pnpm --config.verify-deps-before-run=false exec vite build --outDir /tmp/jetlinks-app-cover-detail-build -- --module-name authentication-manager-ui` 通过，转换 12,057 个模块，耗时 3 分 56 秒；保留现有输出选项、CSS 注释及大包告警。工作区和模块没有独立 lint／样式门禁脚本，按相邻模板详情和现有 token 核对样式。
- 在 `runtime-ui/` 执行 `pnpm --config.verify-deps-before-run=false exec vue-tsc --noEmit -p modules/authentication-manager-ui/tsconfig.json --pretty false`，修改前 570 条、修改后 569 条诊断；归一化行号后无新增诊断，减少的是列表 fallback 缺少 `layout` 的类型错误。完整类型检查仍未通过，清理既有问题后需重跑同一命令。
- `9201` 浏览器验证通过：1452px 桌面下四段布局、三页签切换、返回列表、角色深链；设置名称临时草稿跨页签保留，取消后恢复原值。768px 下设置页文档宽度与滚动宽度均为 768、无横向溢出，第三方应用操作可换行，角色内容可滚动。当前五张应用卡片均正常显示默认封面；没有提交真实配置、启停、删除、授权或接入信息同步。

未覆盖与既有阻塞：首轮列表样本均回退到默认封面，非空模板封面已由渲染检查及本轮详情真实样本覆盖；真实失效远程图片的 fallback 仍待实际样本验证。原回归命令 `node --test tests/projectApplicationCredentialSync.test.mjs tests/projectApplicationExternalAccess.test.mjs tests/applicationTypeFilter.test.mjs` 在修改前即无法执行：前两项用 URL `.pathname` 生成含 `%20` 的文件系统路径，后一项未配置 PNG loader；本轮没有将这些脚本报告为通过，修复测试环境后可重跑。远端参考页面当前需要登录，本次布局以本地同名模板详情实现为准。

交付复核（2026-11-12）：本模块以 `origin/2.20` 的 `0de2f96` 为基线，使用 `codex/application-center-template-preview-2.20` 分支交付当前模板预览、图标与基础图片编辑、应用列表及详情布局改动。模板调色板依赖 [Web Core PR #237](https://github.com/jetlinks-v2/jetlinks-web-core/pull/237) 提供的 `IconValueEditor` 颜色插槽，需配套合并与发布。模块目录执行 `node --test tests/applicationTemplateBasicInfo.test.mjs tests/applicationTemplateMenuPreview.test.mjs tests/applicationTemplateParameters.test.mjs`，53/53 通过；中英文／日文 JSON 解析及差异空白检查通过。`runtime-ui/jetlinks-web-core` 中执行 `pnpm --config.verify-deps-before-run=false exec vite build --outDir /tmp/authentication-manager-ui-2.20-delivery-build -- --module-name authentication-manager-ui` 通过（1 分 23 秒），保留已有构建告警。`runtime-ui/` 中执行 `pnpm --config.verify-deps-before-run=false exec vue-tsc --noEmit -p modules/authentication-manager-ui/tsconfig.json --pretty false` 未通过，共 576 条诊断；本次新增预览、媒体编辑组件没有诊断。工作区无独立 lint 脚本，完整类型检查仍需清理相关问题后重跑；真实模板保存、图片上传与失败回退、应用操作的联调限制沿用上文。

## 项目概览归属迁移

私有化概览采用独立布局，展示关键指标、首次接入引导或快捷入口、应用、消息与 AI 事件趋势、告警、设备与通道、节点运行状况。模块与菜单授权决定展示和取数范围；引导状态未知时不判为已完成，失败保留未知与重试。私有化不展示 SaaS 套餐、续费、扩容、公告和帮助。

私有化复用资源聚合服务、应用准入、Echarts、设备模块公开的只读监控 hook 和规则模块公开的动态告警等级字典。视频统计与视频资源页使用同一全部来源范围，插件及扩展来源纳入“其他”；今日趋势省略未结束小时，但合计保留当前全部数据。最近告警进入来源列表；目标页未支持单条深链前不拼装无效详情参数。物联卡携带 `type=device` 下钻，SaaS 与私有化共用同口径设备过滤，未指定类型仍进入全部设备。完成引导且无创建权限时隐藏空快捷卡。

SaaS 管理员概览将项目摘要固定在画布上方，最近访问、资源概况、今日概况、套餐用量、应用、公告及帮助按授权装配到 `DashBoardCanvas`。画布使用 `editable=false`、`layoutEditable=true`、`previewMode=false`，开放拖拽缩放并保留真实取数，不开放组件增删和配置。布局按账号、项目、API、应用、容器宽度档及可见组件集合隔离保存；有效个人布局优先，数据刷新不重置坐标，窄屏切为单列。

资源概况仅包含已授权的设备、视频通道、边缘节点与数据看板，不查询空间、场景、算法或 AI 任务统计；今日 AI 识别事件沿用独立授权及既有口径。今日统计固定同次刷新时间，昨日为全天；下钻到业务页时沿用目标页筛选，不传尚未支持的日期参数。

项目摘要只显示真实项目名称与路径编号。名称通过 `api/projectSummary.ts` 读取 `/authorize/me` 的 tenant 维度；缓存存在项目 ID 时严格匹配，否则只接受唯一 tenant，不猜第一个项目或使用品牌标题。资料随账号、项目、API 与页面启停隔离，失败可重试。当前接口不提供项目到期时间，日期保持隐藏，不使用服务 `remainingTime` 代替；不展示版本标签、集团名或“已过期”状态。

最近访问从首次进入概览后开始监听成功到达且有授权的页面，排除概览及路由名含 `Save`、`Create`、`Editor`、`Setting` 段的页面，不回溯监听前历史。记录按账号、项目、API、应用保存在本机，最多 18 项、显示最近 6 项；查询参数使用白名单，不保存令牌。空历史展示已授权起点，不伪造访问时间；权限撤销即过滤旧记录。

续费、升级到企业版与申请扩容均为本地演示：校验后关闭弹窗并提示保存成功，不调用提交接口、不持久化申请、不改写套餐或到期时间。扩容优先使用可扩容的真实额度；空数据、失败或全部不限额时使用独立标识的原型示例，不写入真实套餐卡片。帮助入口使用 `useSaasUtilities.ts` 中的正式文档链接。

概览迁入本模块，保留最新菜单契约 project/Overview、/overview、owner=cloud。页面落点 views/project/Overview，六组件落点 visDashboard/Base，独立查询 api/overview.ts；同步迁移概览菜单、文案及验收脚本。project-side-ui 的其他页面保持不变。迁移后验证菜单单一归属、组件发现范围、相对引用、编译及公告/告警测试。

浏览器核验最新服务端菜单为 `project/Overview`、`/overview`，页面最终落在 `views/project/Overview`；`index.ts` 保留不保留旧菜单别名。BaseMenu 仅迁移概览条目，其余最新系统/开放与集成层级保持不变。旧 overview.theme/types 实际仅被运维任务详情使用，已归位 project-side-ui 的任务详情 theme 目录，避免它反向依赖概览模块。

## 资源中心仪表盘组件

正式入口 `/resources/dashboard` 绑定现有菜单 `resources/Dashboard`，实现说明见 [资源中心仪表盘说明](docs/resource-center-dashboard.md)。SaaS 按真实授权显示资源摘要、消息、地图、节点和视觉任务；节点 1–3 台使用表格，超过 3 台使用排行，零台显示空态。

各摘要与业务面板是独立 `DashBoardCanvas` 组件，支持拖拽、缩放和本机个人布局保存。当前缓存键为 `resource-dashboard:saas:v9:<摘要>`，覆盖账号、项目、API、应用、容器宽度档及可见组件集合，保留旧 v8 缓存；刷新数据不覆盖个人几何。私有化入口继续使用 `LegacyResourceDashboard.vue` 的原画布与布局缓存，不接入新版采集、流量辅助面板。

## 第三方应用运行时入口

`baseMenu.json` 的 `application-center/ThirdPartyApplication` 是独立菜单，页面位于 `views/application-center/ThirdPartyApplication/index.vue`，当前开放平台菜单统一展示当前运行时的 API 应用，详情 ID 为 applicationId；直接登录与 SaaS 跳转只沿用既有请求上下文，不因登录来源改查控制面的项目接入关系。原 `ApiApplication` 页面的 internal-standalone/apiServer 模型保持不变。

菜单 `application-center/ThirdPartyApplication` 统一显示为“开放平台”（英文 Open Platform）；本模块通过已有 `getMenuFilters` 入口按精确 code 同步 `name/i18nName`，已保存菜单无需为本次改名重新初始化。菜单 ID、路由和权限不变，`system/Apply` 的“第三方应用”名称不调整。同一入口的新增按钮、列表名称、详情/返回、编辑表单、操作提示和成功消息按应用对象命名（如新增应用、应用名称、应用详情和返回应用列表），中英文同步；真实 API 应用 ID、OAuth2 技术字段及接口数据模型保持不变。列表复用 `pro-table__no-padding` 去掉表格外层内边距，并移除行链接的水平 padding，使筛选栏、表格和分页外沿一致，表头与单元格文字对齐。本次仅完成源码、JSON 和差异核对，页面仍由用户人工验收。

列表局部调整方案：采用与运行时设备列表一致的紧凑表格工具栏，首屏为 `[ConditionFilter 搜索条件 | 新增应用] → [应用表格、状态、行操作] → [分页]`；沿用 `ConditionFilter`、`j-pro-table` 与全局 `TableActions` / `TableActionsItem`，移除独立标题说明区和行内“应用详情”文字按钮。编辑铅笔直接打开应用编辑弹窗，复用新增表单回填并修改名称、描述；编辑时不显示新增应用提示，保存仅提交这两个字段，成功后关闭弹窗并刷新列表，失败保留输入。应用名称保留详情入口；更多菜单仅按当前状态提供启用或禁用，复用既有更新接口与确认提示，成功后刷新列表。不复制设备统计、分类、侧栏、批量或删除操作，不改公共组件、权限、路由及后端契约。已完成源码与差异核对，`git diff --check` 通过；启用/禁用沿用二次确认、提交中禁用及失败提示，成功后关闭更多面板并刷新列表。工具栏对齐、编辑入口和真实启停操作仍待用户在现有运行环境人工验收；未运行浏览器、构建、类型检查、lint 或测试。

### 应用详情行内自动保存与布局调整

- 目标：取消详情基本信息的独立保存按钮，名称与说明直接就地编辑，沿用平台输入类编辑器的失焦自动提交约定；只在值实际变化时请求，不按每个按键提交。
- 范围：仅运行时 `authentication-manager-ui` 的 `views/application-center/ThirdPartyApplication/Direct/Detail.vue`、`useDirectDetail.ts`、`GrantPanel.vue`、`useDirectGrants.ts`、共用业务组件 `Detail/CredentialPanel.vue` 及所需中英文文案。保留已完成的列表编辑弹窗，不修改平台公共组件、模块依赖、权限、接口或后端；凭据面板的精简模式范围已获用户确认。
- 推荐方案：对象详情工作区。复用已核验导出的 `ContentPanel`、`Editable`、`MetaChip`、`PageActions`、`SlantedTabs`、`SectionCard` 及现有 Ant Design Vue Textarea 和确认按钮；顶部为应用图标、可编辑名称/说明、状态与动作，下面沿用平台主 Tab，顶部摘要展示可复制的应用 ID 与创建时间，接入凭据、接入说明与接入调试分别承载配置、协议说明和在线验证。只展示真实字段，不为填满空间堆统计卡、功能快捷入口或装饰 Banner；不新增侧栏、筛选壳层或重复编辑字段。
- 组件边界：名称复用平台 `Editable`，直接点击名称进入输入态，不再显示独立编辑图标；说明沿用平台已有 Ant Design Vue 多行输入框并在失焦时保存，保留说明中的换行，不为此修改只支持单行的公共编辑器。摘要按 `ProjectApplication/Detail/components/ApplicationSummary.vue` 对齐返回、图标、名称与状态、说明和创建时间；摘要常态收紧为两行，名称与状态在首行，说明与创建时间在次行，长说明保留多行、窄屏按可用空间换行，创建时间自身保持单行；复用同一套 `ContentPanel` / `MetaChip` 和标准按钮，用 `PageActions` 统一操作区间距及分隔线，不引入业务应用的模板数据、权限码或特有动作。删除入口仅在应用为 `disabled` 时显示：启用时只展示“禁用”，禁用后展示“启用”和“删除”；启用/禁用沿用平台默认中性按钮，只有删除使用危险色；仅调整前端可见性，沿用现有确认、请求和提交状态。说明采用无边框单行高度展示，可自动展开为多行编辑；保存交互不变。详情切卡复用设备详情的 `PageChrome flush` + `SlantedTabs`：摘要面板与页签移到内容面板外，露出平台页面背景，选中页签与下方白色内容面板贴合，不单独覆盖页签背景或焦点态；摘要使用 `ContentPanel fill`，内容区沿用设备详情的纵向留白。主导航保留 basic、grants、subscriptions，新增 guide、debug；basic 展示接入凭据；沿用既有条件挂载与明文密钥清理，不保留 Direct 的独立 oauth 页签，不修改项目应用页签。订阅列表沿用设备消息日志页的 `ConditionFilter` + `j-pro-table` 网格排布，搜索操作栏、错误提示与表格之间统一使用 `var(--space-4)` 间距，表头使用相同主题背景与次级文字 token；覆盖样式仅限本详情作用域，不修改共享订阅组件、其他订阅入口或接口逻辑。接口授权页不再显示 API 应用分组下的资产范围说明；模板授权说明保持不变，不改变现有授权数据、资产范围保留和保存行为。开放平台接口授权复用平台角色权限页的双列表格交互：表头复选框批量选择表内分组，行复选框控制整组并呈现半选，右列配置具体操作；移除开放平台分组卡片、组内全选/清除按钮、分组管理/刷新及重复的撤销全部入口；不单独展示分组 ID，唯一保存按钮放到表格下方右侧，仅实际变更时可用。模板授权仍保留原分组布局与链接操作；不修改公共组件。
- 实施步骤：先替换详情壳层和字段展示，再把名称/说明接到现有更新接口，保存成功仅合并已提交字段并同步摘要，不重新加载整个详情；保留启停、删除、接口授权、凭据与订阅的原有能力和提交方式。仅基础文本字段采用自动保存。
- 关键交互与风险：字段附近仅在保存中或失败时显示反馈，不再常驻“已自动保存”提示；名称仍不能为空，失败保留输入且不伪装成功，不增加自动重试。关注失焦时的请求竞态、切换应用后过期请求回写、以及保存文本期间启停/删除的相互影响。视觉沿用平台主题、字体、间距与圆角 token，摘要为唯一主视觉锚点，窄屏自然堆叠。
- 验证结果：按用户确认的方案完成实现。已核对平台组件的导出、props / slots、字段提交与过期响应处理、中英文文案引用和改动范围，`git diff --check` 通过；以上仅为源码与差异检查，不等同于编译或页面验收。未运行浏览器、构建、类型检查、lint 或测试，也未启动/重启服务。布局与窄屏效果、名称/多行说明的失焦保存及真实接口失败反馈、主 Tab 和启停/删除操作仍由用户在现有环境人工验收。


#### 接入凭据展示边界

- Direct 详情使用 `Detail/CredentialPanel.vue` 的 `compact` 模式，只展示凭据状态、Client ID、Client Secret、Token 地址及已有凭据操作；项目应用 `Detail/ProjectDetail.vue` 不传 `compact`，维持默认布局。
- 名称、说明、应用状态、可复制应用 ID 和创建时间留在已有顶部摘要，凭据页不重复展示。查看/隐藏/复制密钥、轮换、撤销及未启用时的启用流程不变，离开凭据页清理明文密钥。
- 接入说明已独立到主导航，不再嵌入凭据卡片，也不再保留普通下划线子 Tabs 或 cURL / Node.js 脚本展示。
- 用户明确“自动启用先不改”：创建时仍默认禁用、空接口授权，凭据仍由用户手动启用；不修改后端认证、授权或创建流程。

#### 接入说明与在线调试重设计（已实现，待页面验收）

- 任务级别与目标：M。用户要求重新设计接入信息架构、统一平台切换样式，并以页面在线调试替代常驻脚本；用户已确认推荐方案，实施在线获取 Token、接口调用和回调验签；不扩展真实回调发送，也不修改创建时自动启用。开发过程中不向真实业务接口发送测试请求。
- 推荐方案：沿用“对象详情工作区”。面向当前应用的集成开发者，将获取凭据、配置权限、阅读说明、执行调试分开，不再让“基本信息”同时承载配置与长文档。顶部名称/说明行内编辑、应用状态与应用 ID 保留；原“基本信息”改为“接入凭据”，另增“接入说明”和“接入调试”。主导航统一复用设备详情 `PageChrome` + `SlantedTabs`。
- 首屏与调试骨架：

```text
[应用名称 / 状态 / 应用 ID / 说明 / 启停操作]
[接入凭据 | 接口授权 | 数据订阅 | 接入说明 | 接入调试]

接入凭据：凭据状态、Client ID / Client Secret / Token 地址、原有密钥操作
接入说明：调用接口的三步流程 + 接收事件的简短步骤；协议细节按需展开
接入调试：[凭据校验 | 接口调用 | 回调验签]（平台分段切换）
           [左：当前任务的输入、显式执行按钮] [右：状态、耗时、结果 / 修复提示]
           窄屏改为上下排列，不横向溢出
```

- 方案档案：主筛选无，侧栏无；内容为单应用凭据分区、精简说明及请求/响应调试区。编辑梯度保持头部轻量字段行内编辑，凭据显式操作，调试参数就地填写且只点击执行后发请求。沿用 `ContentPanel`、`SectionCard`、`PageActions`、`MetaChip`、`SegmentPanel` / Ant Design Vue Segmented、表单与结果展示组件；局部切换参考设备接入调试，不再使用普通下划线 Tabs。单分区尽量不超过八个核心输入，详细协议和原始响应折叠；主动作紧邻输入，结果为当前任务唯一反馈焦点。
- 接入说明：移除 cURL / Node.js 长脚本块，保留开发者需要的参数含义、Token 使用、原始正文、签名字段顺序和编码规则。默认以“准备凭据 → 配置授权 → 在线验证”“配置订阅 → 实现回调 → 校验报文”呈现；就近进入对应配置或调试任务，不将协议字段表铺满首屏，也不在凭据页重复说明。
- 在线调试建议范围：① 凭据校验：Client ID 自动带入，用户输入 Secret 或显式选择使用当前凭据后，按现有 OAuth2 表单接口获取 Token，展示成功/失败和有效期。② 接口调用：选择当前应用已授权接口，带入真实方法/路径，填写参数/正文；使用应用 Token 发起真实请求并展示状态码、耗时、响应及具体失败原因，不虚构请求 Schema。③ 回调验签：输入实际请求头和原始正文，按已核验的 HMAC-SHA256 规则在本地校验，区分应用/凭据匹配、时间窗与签名结果；不把报文格式化后再计算。
- 安全与范围：Secret / Token 仅保留在本页会话内存，不落库、不写浏览器持久存储，离开调试或切换应用清理；不在进入页面时自动查看密钥。不夹带管理员登录凭据做应用请求，不开放携带应用凭据请求任意外部域名；只对当前平台及所选接口执行，写入/删除类真实请求需明确提示并确认，不后台自动重试、不自动扩大授权。创建时自动启用仍不改；保留已有凭据与授权操作。
- 已核验能力与待确认边界：凭据查询/显式 reveal、OAuth2 client_credentials、接口分组的授权与方法/路径目录已有接口；目录不等同于完整参数 Schema。当前应用订阅控制器的 `_validate` 仅校验候选配置，不实际发送事件。“回调验签”不等于“实际向接收地址发送测试事件”；后者需要另行确认服务端投递、权限和审计边界，不能用浏览器模拟或配置校验冒充端到端联调。当前网关路径解析及专用应用请求与管理会话隔离需在实现时核对，不修改公共请求组件来绕过问题。
- 不借鉴清单：不新增统计卡、装饰 Banner、分组管理、刷新入口、额外全局保存、长期请求历史或独立调试工具页面；不增加依赖，不复制设备专用功能，不修改项目应用凭据页、平台公共组件或现有认证/授权规则。
- 备选（不推荐作为主结构）：首次接入向导，骨架 `[准备凭据 → 接口授权 → 在线验证 → 完成]`，每步一个表单区，使用 Steps / SectionCard / PageActions，阶段状态作为锚点、底部下一步为主操作，字段密度不超过十二个；不加统计或长期运维信息。它适合一次性开通，但会增加后续反复调试、轮换凭据的步骤，因此保留直接跳转的对象详情工作区更合适。
- 实现落点：`Direct/Detail.vue` / `useDirectDetail.ts` 接入五个主 Tab 和说明到调试的定位；`AccessGuide.vue` / `useAccessGuide.ts` 展示步骤及折叠协议；`AccessDebug.vue` / `useAccessDebug.ts` 承载模式切换、凭据读取、Token 生命周期、授权目录选择、请求与结果；`accessDebugUtils.ts` 处理参数构造和响应脱敏；`callbackSignature.ts` 使用 Web Crypto 对原始字节执行完整验签；`api/application-center/applicationDebug.ts` 是当前页面专用传输，不修改公共请求组件。
- 局部修正：说明页两列按标题、步骤和协议区共享行轨道，使文案换行及单侧协议展开时入口仍对齐；调试两侧卡片等高，空结果居中，窄屏保持上下自然排列。密钥查看响应不含 `state`，仅更新明文密钥，不再覆盖查询得到的凭据状态，避免已启用后仍显示未启用并禁用获取 Token。仅改 Direct 页面，不改凭据接口、公共组件或自动启用逻辑。已核对密钥响应字段与局部源码，差异及新增文件空白检查通过；未执行构建、类型检查、lint、测试或浏览器操作，文案换行、协议展开、窄屏和使用当前凭据后的提示/按钮仍待用户人工验收。
- 调试表单：回调请求头使用固定名称/值列表，复用说明页七个签名请求头定义，标出必填项，平台域允许留空；默认提供独立本地示例，切换“真实回调”后填写实际报文。接口选择使用下述常驻 Controller 目录，复用已有归类、`ConditionFilter` 与本地搜索；仅展示已授权接口，无法归类的接口单独列出，不扩大授权或自动发送请求。
- 验证结果与边界：已完成源码、组件引用及差异核对；119 个本次区域文案引用在中英文中均存在，JSON 可解析，`git diff --check` 通过。已核对请求仅复用当前运行时 API 地址及租户路由头，使用 `credentials: omit`、禁止重定向、仅带应用 Bearer Token，不走会注入管理员 Token 的默认拦截器；异步结果按操作代次隔离，退出调试会取消等待并清理敏感状态。未运行构建、类型检查、lint、测试或浏览器，也未真实获取 Token、调用业务接口或发送回调。当前网关可达性/CORS、授权目录实际返回、页面切换与窄屏、Token 过期与失败提示、原始文件验签及其他凭据入口隔离，仍需在现有环境人工验收。

#### 调试易用性调整（首轮已实现，抽屉选择由下节方案替代）

- 目标与范围：解决 JSON 错误反馈滞后、回调验签无可运行样例、长说明挤压布局和接口选择拥挤。仅改本模块 `ThirdPartyApplication/Direct` 的调试表单、选择器、局部签名工具、相关长说明展示及中英文文案；不改后端、公共组件、接口授权范围、创建时自动启用或接口分组业务。接口分组页仅作为现有样式与归类实现的参考。
- 推荐方案：保留主详情与“输入 / 结果”双栏；接口选择移入平台 `JlDrawerShell`，主表单只保留已选接口摘要和选择入口。抽屉复用 `ConditionFilter`、Ant Design Vue 表格、`SpecIdentity` 以及已有 Controller 归类；左侧 Controller 名称/服务/接口数，右侧真实接口单选，底部固定选择操作。正常行使用平台背景，只有当前项高亮，不将整个 Controller 列表表现为已选。接口数独立对齐，不与长名称挤在一起。

```text
调试主区：[已选接口摘要 | 选择接口] → [参数与 JSON 正文 | 调试结果]
选择抽屉：[平台搜索] → [Controller 列表 | 接口单选列表] → [已选摘要 | 取消 / 使用此接口]
回调验签：[示例自测 | 真实回调] → [请求头与原始正文 | 验签结果]
```

- 信息密度与编辑梯度：主表单不常驻大目录；选择草稿只在确认时回填，取消不清除原参数。长名称、路径和说明限制所在列宽；应用长描述与 ID/创建时间分行，提示仅常驻一句话，详细解释按需展开。窄屏改上下布局，表格和编辑区各自限高滚动，操作栏不被说明挤走；不通过增大整页高度或写死文案高度对齐。
- JSON 校验：请求类型为 `application/json` 时复用平台 `MonacoEditor` 的 JSON 编辑能力，并在字段处及时显示语法错误，错误时禁止发送；提交仍校验一次，不把语法检查当成服务端参数 Schema 校验。当前 API 回调正文为 JSON，同样做字段级语法校验，但不使用会自动格式化的编辑器；原文输入参与验签，文件模式直接使用原始字节，另提供只读 JSON 结构预览。
- 回调默认样例：默认进入明确标识的“示例自测”，在浏览器准备独立示例身份/密钥、完整请求头、JSON 正文、当前时间、事件 ID、签名及 300 秒示例容差，用户可直接开始验签；不读取真实 Secret，不发送事件。签名仅在显式生成新样例时更新，修改正文后应能看到验签失败，不能边输入边重签掩盖错误。“真实回调”继续使用当前应用凭据和用户捕获的报文，两类结果明确区分；示例容差不代表平台或接收端配置。
- 状态锚点与不借鉴清单：已选接口摘要、字段错误和单一结果区持续可见；保留搜索与已授权接口边界，空目录/无匹配/加载失败分别反馈。不复制分组管理的批量授权、多选或保存接口，不新增统计卡、永久调试历史、真实回调投递或自动读取凭据。
- 备选：保留内嵌选择器并放大为 Controller / 接口双栏，无抽屉；但会继续挤占参数和结果空间，不推荐。
- 实现落点：`DebugApiPicker.vue` / `useDebugApiPicker.ts` 承载抽屉选择、草稿确认和分页定位；`AccessDebug.vue` / `useAccessDebug.ts` 接入平台 JSON 编辑器与即时校验；`CallbackDebugForm.vue` / `useCallbackDebug.ts` 独立管理示例与真实回调、原文和文件输入；`callbackSignature.ts` 复用同一签名算法生成示例及验签；`Detail.vue` 将描述与 ID / 创建时间分行。未修改后端、公共组件及其他并发工作。
- 已按用户确认的完整方案实现。后端 `ApplicationEventPayloadWriter` 确认当前 API 回调正文为 JSON；真实正文需要语法提示，但不得格式化或重新编码后用于验签。公共 MonacoEditor 会在初始化及外部赋值时自动格式化，因此只用于接口请求编辑；回调保留原文输入并提供独立 JSON 预览，文件模式保留原始字节，不修改公共编辑器。
- 验证边界：本轮仅进行源码、文案与差异检查；不执行构建、类型检查、lint、测试、浏览器或真实请求。JSON 修正/禁止发送、示例通过与修改失败、真实报文不变、抽屉选择/取消/分页定位以及长文案/窄屏仍待用户在现有环境人工验收。
- 源码核对结果：本轮涉及的 131 个静态及展开后的动态文案键在中英文中均存在，两个 JSON 文件可解析且无重复键；相对导入、局部文件空白与 UTF-8/CRLF 检查通过，本次范围 `git diff --check` 通过。上述结果不代表页面运行或实际联调验收通过。

#### 接入示例与原型式接口调试（M，已实现，待人工验收）

> 本节保留初版常驻接口目录的实现背景；当前接口选择布局已按下节“接口调试去侧栏方案”调整，其余接入示例、接口文档与调试能力不变。

- 目标与用户：面向应用接入开发者，把仅罗列字段的 Token 规则改为可理解、可复制的完整示例；按用户提供原型将接口调试改为主从工作区，选择接口时同时阅读真实接口文档。已按用户确认方案实现，以常驻接口目录替换上一节的抽屉选择器。
- 范围与不做项：仅调整本模块 `ThirdPartyApplication/Direct` 的 `AccessGuide.vue` / `useAccessGuide.ts`、`AccessDebug.vue` / `useAccessDebug.ts`、`DebugApiPicker.vue` / `useDebugApiPicker.ts`、本地调试类型与中英文文案。保留详情头、主 Tab、凭据校验和回调验签；不改后端、公共组件、接口授权、接口分组管理、自动启用，不增加依赖或真实自动请求。
- 已核实文档链路：`api/application-center/apiApplication.ts` 的 `queryApiGroups` 已使用 `specification=true`；后端 `ApiGroupService.queryDetail` 查询并返回接口元数据，`SimpleOpenApiInfo` 已含 `provider`、`specification`、`apiDoc`。其中 `apiDoc` 为 Markdown 使用说明，`specification` 的格式由 provider 决定。前端目前仅展示方法、路径和名称；可以从已加载且已授权的接口数据读取文档，无须新建后端文档接口。具体接口的文档、参数 Schema、example/default 是否完整仍以实际返回为准，不能推断所有接口都有文档。
- 推荐方案档案：`主从详情工作区`，仅替换“接口调用”分区。主筛选复用 `ConditionFilter`；左侧为按已有 Controller 归类的接口目录，名称与方法/路径分层展示，长名称和路径自动换行，只有接口项可选，分组只折叠和定位。右侧为当前接口摘要、参数输入、接口说明/参数说明及请求结果。点击目录项即切换，不再经过选择抽屉与二次确认；只切换界面，不自动执行接口。仍只显示当前应用已授权目录，不复制原型中未授权接口的锁定列表。

```text
[凭据校验 | 接口调用 | 回调验签]
[平台搜索 / 接口目录]  [当前接口名称、方法、路径]
[▾ Controller      ]  [参数输入与发送] [接口说明 / 参数文档]
[  GET 名称 + 路径 ]  [响应结果      ] [请求 / 响应示例    ]
[  POST 名称 + 路径]  窄屏文档移至下方，目录可收起
```

- 信息密度与交互：左侧保持窄目录，不再用双表承载选择；右侧不套总卡片再嵌套多层卡片，首屏即可选择接口和输入参数。复杂参数/返回模型及长说明按需展开，响应区未执行时只保留紧凑提示。参数原位填写，“发送请求”为唯一主动作，紧邻请求参数；接口切换不把旧响应标成新接口结果，保留现有 JSON 校验和写操作确认。当前接口用方法标签与弱选中背景表达，不借鉴原型单侧彩色竖线，不新增统计、Banner 或编辑接口文档的功能。
- 核心组件：复用已核验的 `SegmentPanel`、`ConditionFilter`、`SectionCard`、`CodeBlock`、`MonacoEditor`、Ant Design Vue 表单/表格/分组导航；沿用平台字体、间距、按钮和选中态。接口元数据只读，不为它增加名称或状态编辑入口；应用头部现有行内编辑保持不变。文档展示已核验并复用平台 `MarkdownEditor` 的 readonly 模式及当前 Swagger Operation 结构；未复制其他业务模块私有渲染器或引入新库。
- Token 示例：将三行字段串改为“请求地址和方法 → 表单请求示例 → JSON 成功响应 → 携带 Bearer Token 调用”的顺序；代码块可复制，说明就近展示。明确 Token 请求是 `application/x-www-form-urlencoded`，不是 JSON；响应直接读取 `access_token`，`expires_in` 单位为秒且以实际响应为准。Client ID / Secret / Token 使用清晰占位符，不自动读取真实密钥，不把样例当作真实响应。
- 文档来源补充：已从当前 `common-component:2.20.0-SNAPSHOT` 源码核对 `SwaggerOpenApiResource`：`swagger` 的 specification 是单个 OpenAPI Operation，不含 components。引用模型复用既有 `/open/api/spec/{appId}/expands/_query`，按资源服务 ID 和 group 精确选取 components；不查询任意外部 `$ref`。模型缺失、未知 provider 或解析失败就近提示，不伪造字段。
- 文档展示：优先按用途展示已有接口说明、参数名称/位置/类型/必填/说明以及真实请求/响应示例；只呈现接口文档实际提供的字段。文档缺失或当前 provider 无法解析时明确说明可用范围，不伪造参数、必填规则、默认值或成功响应，也不自动请求外部文档地址。文档阅读与真实请求发送分离，文档内容不得触发业务操作。
- 本次局部展示调整：目录及当前接口摘要复用本模块接口分组的 `SpecIdentity` 方法配色，不修改该组件；目录长文本完整换行，参数表隐藏未知类型/空说明的横杠占位及“可选”，保留“必填”。仅调整局部展示，不改变接口选择或参数规则；页面效果待用户人工验收。
- 备选：保留现有抽屉仅补说明与示例，改动较小，但用户仍需频繁打开选择器，不能满足原型中持续切换接口并对照文档的体验，因此不推荐。
- 实现落点：`AccessGuide.vue` / `useAccessGuide.ts` 提供 Token 表单请求、JSON 响应和 Bearer 调用示例，使用当前网关地址及已有租户路由头，真实密钥仍为占位符；`AccessDebug.vue` / `DebugApiPicker.vue` / `useDebugApiPicker.ts` 承载主从布局、搜索和 Controller 目录。`DebugApiDocument.vue` / `useApiDebugDocument.ts` / `apiDebugDocument.ts` 展示只读 Markdown、参数表、真实示例和可展开模型定义；局部 `applicationDebug.ts` 复用既有模型元数据查询，不改真实请求传输的身份隔离。默认展示第一个已授权接口，不自动发送业务请求；在调试模式间切换保留目录和当前选择。
- 验证结果与边界：已核对源码链路、引用及差异，本轮 140 个静态和展开后的动态文案键在中英文中均存在，JSON 可解析且无重复键；本次涉及文件的相对/模块别名导入、UTF-8/CRLF、空白及 `git diff --check` 检查通过。未读取线上接口数据，未执行构建、lint、类型检查、测试、浏览器或真实请求。目录搜索/切换、真实模型返回/循环引用、无文档、长路径/长说明、窄屏和 Token 示例复制仍待用户人工验收。
- 同轮授权报错仅做源码定位：`ApiGroupGrantService.fullGrant` 在删除旧授权前检查完整授权集合；`error.api_grant_permission_denied` 同时用于赋权人功能权限不足及分组/操作/接口映射失效，单凭该文案不能确定具体条目。前端保留原有不可用授权项并参与全量提交，所以灰色已选项也可能影响保存；此次未修改授权规则、角色配置或后端。

#### 接口调试去侧栏方案（M，已实现，待人工验收）

- 目标与现状：平台已有主菜单，调试页再常驻 17rem 接口树会挤压请求与文档；Controller 默认全部展开，长路径换行后列表密度失衡。改为“对象详情工作区 + 顶部原位接口切换”，不再通过加宽或裁切侧栏修补。
- 影响范围：仅本模块 `ThirdPartyApplication/Direct/AccessDebug.vue`、`DebugApiPicker.vue`、`useDebugApiPicker.ts` 及必要中英文文案。应用详情头与主 Tab、平台菜单、后端、公共组件、接口分组管理、授权规则、Token 和回调验签逻辑均不变。
- 推荐方案档案：主筛选统一使用平台 `ConditionFilter`，Controller、接口名称、路径等均通过组件内的字段条件筛选，不再并排放置独立 Controller 下拉框；平时只显示当前接口名称、彩色方法标签和完整路径，以及“切换接口”。点击后原位展开全宽紧凑列表，不弹窗、不新增侧栏；点接口名称即切换并收起，保留搜索和分组条件。无可选接口或加载失败时在同一区域显示现有空态、错误和授权入口。
- 信息密度与组件：接口列表按名称、方法/路径、所属 Controller 三列组织，每页 8 条，列表体有最大高度并内部滚动，筛选与分页不随记录滚走。复用已核验的 `ContentPanel`、`ConditionFilter`、`SectionCard`、`PageActions`、本模块 `SpecIdentity` 和 Ant Design Vue 表格/选择器/按钮，不修改这些组件。列表承担精确接口定位而非管理 CRUD，不增加批量操作、编辑、已选清单或二次确认。
- 内容承载与动作：当前接口下方保留“请求及结果 / 接口文档”两栏，根据实际内容区域宽度切换为上下布局，不能仅按浏览器宽度判断而忽略平台菜单。接口完整名称和路径在当前摘要展示，不依赖鼠标悬浮；长文本不撑破容器。仅“发送请求”为主操作，位置与确认机制不变，选择接口不自动发送请求。

```text
[当前接口名称                              切换接口]
[PATCH /device/instance/{deviceId}/relations        ]
[选择区：按需展开，平台统一搜索（含 Controller）     ]
[接口名称 | 方法及路径 | Controller      分页/限高   ]
[请求参数及发送                 | 接口说明与参数文档]
[请求结果                       |                  ]
```

- 实现落点：`DebugApiPicker.vue` 将当前接口摘要和原位选择区放在同一 `ContentPanel fill` 内，限高表格替代接口树；`useDebugApiPicker.ts` 管理展开、Controller 筛选、搜索、每页 8 条分页及选择后的焦点回归。`AccessDebug.vue` 移除常驻侧栏与重复摘要，通过基于内容宽度的 CSS Grid 自动调整两栏，保留选择区实例以保存切换调试模式时的筛选状态。没有新增依赖或接口。
- 不借鉴项与确认结论：不保留第二套常驻树导航，不使用狭窄长下拉承载接口，不引入营销卡片或统计块；用户已确认“顶部原位展开选择、选后收起”，按此实施。保留调用原有切换逻辑对参数和响应的处理，不额外引入草稿恢复。
- 验证结果与边界：已完成相关源码、相对引用、文案和差异检查；页面实现已完成，构建、lint、类型检查、测试、浏览器及真实请求均未执行。菜单展开/收起后的排版、长名称/长路径、大量接口分页、搜索无结果、接口切换与焦点、加载失败和窄窗口效果待用户在当前运行环境人工验收；此处不将源码检查视作运行验收。

- 调试间距调整（本轮已实现，待人工验收）：仅在 `Direct/AccessDebug.vue` 与 `Direct/CallbackDebugForm.vue` 的分段面板实例复用 `fill`、`padding` 和 `background` 配置，关闭空标题占位、取消重复内边距及背景，分段与内容间距统一为 `--space-3`（0.75rem）；不改公共组件、请求、Token 或验签逻辑。已完成源码、组件属性透传与差异检查；未执行构建、类型检查、lint、测试或浏览器操作，实际间距与窄屏效果待用户在现有运行环境人工验收。

#### 应用调用日志（已实现，待现有环境人工验收）

- 目标与授权：用户已同意补充最小后端审计信息，并要求切换开发分支、提交和推送，不创建 PR。记录可信 `context.applicationId`，前端只按当前应用 ID 查询；保留现有 `creatorId`、`context.userId`、Token、认证用户、功能权限和日志数据权限。不再使用应用创建人近似日志归属。
- owning module：后端为 `jetlinks-ultimate/jetlinks-components/logging-component`，修改 `LoggingUtil#fillingLog` 和 `TimeSeriesAccessLoggerService` 的上下文元数据，不新增业务模块依赖或实体顶层字段；前端仅为本仓库 `runtime-ui/modules/authentication-manager-ui`，保留前述接入调试间距修复，不修改运营端 `ui/` 或公共前端组件。
- 实施步骤：从认证结果保留的 `api-client` 维度读取应用 ID 并写入访问日志上下文；为该子属性注册字符串查询元数据；复用现有 `context` 的 `json_value` 条件（`path=applicationId`、`termType=eq`）查询；将 `Direct/useApplicationLogs.ts` 的固定条件改为 `context.applicationId = application.id`，用户筛选整体嵌套 AND，缺应用 ID 不请求；修正中英文提示并保留现有日志权限控制。
- 已确认的交互：现有五个 Tab 后增加“调用日志”，复用 `ConditionFilter`、紧凑分页列表、右侧单层无遮罩详情和 HTTP 状态标签；不再单设刷新按钮，保留筛选及分页查询。调试结果“查看调用日志”只携带接口、方法、请求前后一分钟时间窗口；Token 获取、本地回调验签不显示该入口。不增加菜单、统计、图表、重放、导出或自动轮询。
- 身份与历史边界：应用 Token 与创建人登录 Token 不一定相同；应用调用可使用创建人的数据身份，同时仍保留独立应用维度。新增字段只记录可信服务端身份，不采信请求头/参数自报应用 ID，不记录 Secret 或 Token。历史无应用标识的日志不反推补关联；多人共享应用凭据仍不能区分具体自然人。
- 验证结果：后端执行 `mvn -nsu -s <本机settings.xml> -Dmaven.repo.local=D:/maven-out/repository -pl logging-component -Dtest=LoggingUtilTest,LogTimeSeriesQueryTest,SerializableAccessLogTest test`，编译成功，15 项测试通过且无跳过；覆盖同一执行用户的不同应用、普通用户不采信客户端应用 ID、组织绑定与链路信息保留、匿名请求、应用上下文存储/读取及查询元数据。JaCoCo 行覆盖率：`LoggingUtil` 43/45（95.56%），`TimeSeriesAccessLoggerService` 41/43（95.35%），本次新增生产行均已覆盖。前端按用户约束仅做源码和差异核对，未运行 lint/typecheck/build、自动测试、浏览器或服务启停；真实页面和实际时序存储的过滤效果待部署本次后端组件后人工验收。
- Git 边界：后端组件仓库与前端模块仓库使用 `codex/open-platform-call-logs-20261028`；保留切分支前的所有提交和无关工作区改动，不提交本次新生成的文档，不创建或回复 PR。

##### 调试反馈修正（已实现，待人工验收）

- 目标与证据：用户反馈调试结果后的“查看调用日志”带条件查不到，清空条件可以查到；结果位于请求表单下方，必须滚动后才知道请求已完成。已确认原实现 `useApplicationLogs.ts` 给路径预加 `%`，而 `ConditionFilter/utils.ts#normalizeOutputTermValue` 会转义已有 `%` 并自动加通配符，导致查询包含字面 `%` 的路径；时间标签显示“当天”不能单独证明底层时间范围丢失，修正时核对实际构造值并保留毫秒时间窗口。
- 影响范围与不做项：M 级，仅本前端模块 `ThirdPartyApplication/Direct` 的日志快捷条件、调试布局/状态、必要的中英文文案及本 README；不修改后端、应用身份、Token、权限、公共组件或运营端 `ui/`，不增加重试、轮询、导出或新的业务操作。
- 已确认方案档案：`solutionName=对象详情工作区内的请求—结果并排调试台`；`primaryFilterSurface=保留现有 ConditionFilter`；`contentSurface=顶部接口选择、下方左右请求/结果双栏`；`detailCarrier=结果常驻，接口文档通过单层 JlDrawerShell 按需查看`；`editMode=原位编辑现有请求字段，保持写接口二次确认`；`coreComponents=现有 DebugApiPicker/DebugApiDocument、SectionCard、CodeBlock、JlDrawerShell 与 Ant Design Vue`；`actionPlacement=发送请求移到请求区标题操作位，查看调用日志保留结果区标题操作位`；`densityTarget=两主区并排、结果状态在顶部、正文独立限高滚动`；`sidebarMode=只读文档单层侧栏`；`confirmationMode=用户已确认`。
- 首屏骨架：上方“所选接口 / 方法 / 路径”；下方“请求参数 [查看接口文档] [发送请求] | 调试结果 [查看调用日志]”；左侧 Path/Query/Body，右侧请求中/完成/失败、HTTP 状态与耗时、响应正文。发送开始立即呈现等待状态，窄屏顺排并在发送时定位结果；不只依赖 Toast 或让结果继续堆在表单下面。
- 条件修正：快捷入口按真实请求路径做等值匹配，方法等值，保留请求前后一分钟范围；筛选模型只保存业务值，不手工添加 `%`，时间条件明确显示到秒。应用 ID 固定条件和用户条件整体 AND 不变。截图中的原始时间戳/空耗时改用本地表格列插槽复用现有格式化方法，不改公共表格实现。
- 风险与不借鉴清单：接口文档从常驻右栏改为按需查看是本轮用户已确认的主要交互变化；响应状态只表达 HTTP/传输结果，不将 HTTP 200 自动解释成业务成功。不采用每次自动弹出结果抽屉（打断连续调参），不新增统计、装饰卡、接口侧边导航或重新设计整页详情壳层。
- 实施结果：`AccessDebug.vue` 的接口调用模式改为左请求/右结果，发送按钮移至请求标题操作位并保留写接口 Popconfirm；`DebugApiDocument` 复用于单层无遮罩只读文档侧栏。结果正文独立限高滚动，请求中与 HTTP 响应状态即时展示，窄屏发送后定位并聚焦结果且尊重减少动态效果设置。新请求开始先清除旧响应和旧日志快捷条件，避免校验/网络错误时误读上一次结果；模式切换、重置与发送时关闭文档侧栏。`CallLogs.vue` 的时间、耗时和动作采用列插槽，继续复用现有格式化函数。
- 源码与差异检查：已核对原始路径等值、HTTP 方法、前后一分钟毫秒范围、时间到秒的预览/提示、固定应用归属与用户条件嵌套 AND；核对 SectionCard/actions、JlDrawerShell、表格列插槽及 ConditionFilter 的实际组件契约。修改的 Vue 文件均低于 300 行，差异格式检查通过，未修改公共组件或后端。前端 lint/typecheck/build、自动测试、浏览器和服务操作均按用户约束未执行，不声称页面已验收；本轮后端未变，不重复执行已有后端测试。
- 待人工验收与交付边界：在现有环境验证调试后带条件定位同应用同路径同方法的日志、可读时间与耗时、请求中/成功/失败状态、长响应、文档侧栏和窄屏结果定位。本轮在现有 `codex/open-platform-call-logs-20261028` 分支提交推送；继续遵守不创建 PR、不丢弃已有改动、不提交新生成文档的约束。

##### 应用国际化、日志权限与接口分组底色修复（已实施，待人工验收）

- 目标与归属：修复开放平台应用详情文案缺失、调用日志查询返回 `access-logger.query` 权限不足，以及接口分组列表重复底色；仅涉及 `runtime-ui/modules/authentication-manager-ui`，已按用户确认的方案实施。
- 实施结果：`locales/lang/zh.json`、`en.json` 从 `14441634^` 恢复被公告提交误删、仍由应用详情及其关联页签使用的 26 个语言键，`ja.json` 补齐同名日语键；`views/application-center/ApiGroup/index.vue` 的已有 `ContentPanel` 配置 `background=false`、`padding=0`，取消重复面板底色及内边距，保留公共外层标准留白；`j-pro-table` 移除 `scroll=false`，与设备列表使用相同的默认横纵滚动和表格结构，有数据与空态统一沿用公共表头、背景、行分隔线及悬停样式，保留原有工具栏、表格根内边距为 0 及分页配置；`baseMenu.json` 的 `application-center/ThirdPartyApplication` 顶层 `permissions` 增加 `access-logger/query`，供该菜单初始化时绑定调用日志查询权限。
- 边界与已有环境：不修改公共组件、后端 Java、其他前端或应用资产数据权限，未执行菜单初始化或实际业务写入。新环境使用更新后的菜单种子；已有环境需通过菜单配置的“同步系统菜单权限”保存新定义，再刷新认证信息或重新登录，单改本地种子不会更新数据库菜单或已有授权。
- 源码检查结果：三语言 JSON 均可解析且无重复键，应用相关各恢复相同的 26 个键，接口分组相关各恢复/补齐 37 个键；中英文恢复值与历史原文一致，既有键值、UTF-8 和 CRLF 保持不变。应用页面的完整字面量文案键均可解析，新增键均有源码引用。菜单 JSON 解析及与原结构的增量比对通过，仅增加日志查询权限，保留原有权限和应用资产声明。列表样式以 `device-manager-ui/views/device/Instance/index.vue` 实际使用的同一全局 `JProTable` 为依据：设备页未关闭 `scroll`，组件默认转为 `{ x: '100%', y: '100%' }`；接口分组此前显式关闭滚动，改变了表头与表身的组织方式。现恢复相同默认结构，并移除局部表格背景、空态悬停及空态底边线覆盖。有数据和空态均使用公共 Ant Design Table 主题，默认行分隔线继续保留，不给接口分组增加单独的去线规则；未复制设备卡片模式、字段或额外布局，定向差异格式检查通过。
- 接口分组文案恢复：`ApiGroup/Save`、授权项编辑、`SpecPicker` 权限/详细配置/已授权接口页签及直接业务 hooks 实际引用的 37 个缺失键，中文和英文均从 `14441634^` 恢复原文，日语无历史原文则按现有术语补齐。覆盖名称/说明占位、权限资源及选择提示、保存/删除反馈和计数；静态及条件表达式引用无缺失，动态状态和字段名沿用已有键，新增译文非空且 `{field}`、`{name}`、`{actions}`、`{count}` 等插值变量集合一致；仅修改语言资源与本文，未调整页面、接口、权限或样式。
- 开放平台列表样式：`ThirdPartyApplication/Direct/List.vue` 同步采用透明且 `padding=0` 的局部面板与标准 `JProTable` 默认滚动，有数据和空态共同沿用平台公共主题；两页均取消局部面板默认 16px 与公共外层 16px 的叠加，只保留平台标准 16px 留白；保留原工具栏、列、分页、权限和行操作，仅完成源码与定向差异检查，页面效果待现有环境人工验收。
- 待人工验收项：未运行前端构建、lint、类型检查、测试、浏览器或服务操作。应用详情及相关页签、接口分组详情和接口选择器的中英日文案，初始化/同步后的日志权限和实际日志查询、接口分组列表底色仍由用户在现有运行环境人工验收；源码检查不代表页面或真实权限验收通过。
- 交付入口：功能提交 `2fbf5579`，合入基线 `2.20`；PR：https://github.com/jetlinks-v2/authentication-manager-ui/pull/149，待审核。

#### 接口授权表格化重设计（已实现）

已按用户确认实现，并取消开放平台授权页的“分组管理”和“刷新”。表格替代此前“分组卡片 + 选择本组全部操作 / 清除本组操作”的展示，不扩展到应用列表、其他详情页签或模板授权。

- 业务任务与推荐方案：沿用对象详情工作区，在“接口授权”页签内使用平台权限矩阵。以角色权限使用的 `jetlinks-web-core/src/components/MenuAssetPermissionEditor/MenuPermissionPane.vue` 为交互锚点，采用表头全选、分组复选框及半选态、行内操作权限复选框；不继续使用分组批量按钮和折叠卡片。
- 方案档案：主筛选不新增；内容为两列权限表格（接口分组 / 操作权限）；详情承载保留 `PageChrome flush` + `SlantedTabs`；编辑方式为表内勾选并显式保存；核心组件为现有 Ant Design Vue `a-table`、`a-checkbox`、`a-checkbox-group` 与平台 `PageActions`；不新增侧栏；确认模式为用户已确认并实施。这里是已有对象详情内的权限配置矩阵，不另建标准 CRUD 管理页。
- 首屏结构：保留应用摘要及原有页签，授权区顶部仅保留一行短说明；下方直接呈现权限表格，保存放在表格下方右侧。分组仅显示名称，不单独展示或复制 ID，权限项紧凑换行；表头与行复选框表达授权选中状态，不叠加计数卡、装饰 Banner 或重复摘要。

```text
[既有应用摘要与状态]
[基本信息 | 接口授权 | 数据订阅]
[简短说明]
+--------------------------+---------------------------------------+
| [ ] 接口分组（表头全选）  | 操作权限                              |
+--------------------------+---------------------------------------+
| [-] 分组名称             | [x] 操作一  [ ] 操作二  [ ] 操作三    |
+--------------------------+---------------------------------------+
| [x] 其他分组             | [x] 操作一  [x] 操作二                |
+--------------------------+---------------------------------------+
                                                           [保存]
```

- 影响范围与实现：仅 `views/application-center/ThirdPartyApplication/Direct/GrantPanel.vue`、`useDirectGrants.ts`、所需中英文文案及本文。选中状态使用 computed 派生，分组与表头切换仍复用原有 selectAll/update，保存继续使用原有 payload；开放平台分支已替换为权限表格并清理无用分组卡片样式和引用；模板授权保持现有布局与消费契约，不修改公共组件或共享菜单权限逻辑。
- 状态与操作规则：逐项、整组和表头批量勾选联动，部分授权显示半选。全选只增加现有可授权操作，不启用不可用操作；取消分组是显式清空该分组。保存继续使用现有全量替换接口，保留未编辑分组、目录暂不可见的历史授权以及已有资产范围，不扩大资产权限。开放平台移除重复的“撤销全部”入口，取消授权通过表头或分组复选框后统一保存；表格下方右侧仅保留一个主保存按钮，沿用原有确认和请求。按操作集合的实际差异启用按钮，不因选择顺序变化或先修改再恢复原状而允许重复保存；正常保存不发送无改动请求，只替换真实变化的分组。提交中禁用勾选与保存，失败保留当前选择，成功后重新加载回显实际授权。模板分支的顶部操作、撤销全部与保存语义保持不变。
- 不借鉴清单：不引入角色菜单的授权实体、ID 语义或接口，不将 API Group 伪装成菜单节点；不新增 UI 库、配色/字体体系、额外查询、自动保存、自动重试、统计卡或权限编辑弹窗。
- 对齐与长内容：权限表格采用固定列布局，操作单元格及复选组占满列宽；选项使用 auto-fill 等宽网格，确保不同分组在相同列宽下使用相同列轨道，不因权限数量或文案长度改变起始位置。分组名称、操作名称和多行说明允许换行，复选框固定到首行，窄屏仍由表格内部横向滚动承载；不使用绝对定位或依赖单条文案的偏移，不改变勾选联动、权限内容或接口契约。布局效果仍需用户在现有环境人工验收。
- 验证结果与剩余风险：已完成源码与差异核对，包括分组 ID 隐藏、开放平台重复撤销入口移除、底部唯一保存入口、实际选择差异与还原后禁用、表头/分组/单项选中状态、历史不可用操作的保留与显式撤销、未编辑及目录不可见分组和资产范围继续沿用原有 payload、中英文新增文案引用及模板分支隔离；`git diff --check` 通过。未运行浏览器、服务、构建、lint、类型检查或测试，以上不代表页面或真实接口验收通过。用户仍需在现有环境确认全选/取消、分组半选、单项勾选、改动后还原禁用、禁用项保留、底部保存确认与成功回显、失败保留选择及模板入口。没有提交或推送。


开放平台沿用平台的应用资产数据权限：菜单声明 `accessSupport: support`、`supportDataAccess: true`，现有种子中的单资产字段 `assetType: "application"` 继续兼容。菜单编辑页 `views/system/Menu/Detail/BasicInfo/Permission.vue` 当前统一绑定 `assetTypes` 多选数组，旧字段转换为 `["application"]` 回显；新数组优先，单选保存时同步旧字段，多选时显式清空旧字段，详见本文“菜单多资产表单兼容”。后端已有应用资产注册、实体资产注解及 `AssetsHolderCrudController`，不在前端添加创建人过滤。已保存菜单可在菜单管理中将“数据权限控制”设为“支持”并选择“应用”后保存，再按平台已有角色/组织授权流程设置范围；仅更新菜单种子不会修改数据库中的菜单及已有授权，不执行全量初始化。表单专项回归与模块构建结果见上方说明；初始化后的回显与真实权限过滤仍待登录环境确认。

菜单种子通过 `showPage: ["application"]` 匹配应用管理权限；侧栏从服务端 `/menu/user-own/tree` 读取已保存菜单，修改本地种子不会自动更新现有环境。已有环境应由菜单管理员按既有流程单独增加并授权该入口，不执行全量菜单初始化。通用接口授权使用 `api_group` 查询、授权权限，菜单种子已声明；SaaS 项目数据授权不使用 API Group 代替业务 scope，控制面操作的项目管理员身份仍由后端校验。

### 项目第三方接入前端纠偏（2026-09-24，历史页面说明）

已获用户授权，依据《第三方应用项目前端对接执行说明》的更新契约实施。范围仅本前端模块的第三方应用页面、局部 API、原菜单入口及中英文文案；不改 ui/、后端、公共请求封装，不迁移 test 等旧记录，不执行真实业务写入。

实施步骤与落点：

1. `api/application-center/thirdPartyIntegration.ts` 对接项目关系列表、available-applications、connect、authorization、state 五类控制面接口。使用既有控制面认证上下文，不改 baseURL 或全局代理。
2. `useProjectContext.ts` 从项目存储 id 读取项目 ID，不将 URL projectCode 当项目 ID。列表搜索、详情路由主键均基于接入关系；`index.ts` 保留显式详情组件映射。
3. `Detail/AuthorizationPanel.vue` 展示获批 scope 和资源类型、回显现有授权，携带真实 authorizationRevision 保存。停用关系不可编辑授权；冲突显示错误并保留草稿，不自动重提。`selected` 使用真实资源 ID；`all_current` 提交空 ID 数组，空资源授权不解释为全量授权。已移除本页面旧 API Group 授权面板及无引用的资产 support 查询封装。
4. 首次接入后分别展示关系状态与 API 应用状态。管理员显式点击“启用 API 访问”并填写原因，再通过关系 state 接口启用；成功后读取实际 API 应用状态，不自动签发凭据。停用、移除同样填写原因，不直接删除 API 应用。
5. `Detail/useThirdPartyDetail.ts` 核对项目、runtimeId 与 runtimeApplicationId，关联运行时不匹配、上下文缺失或应用读取失败时阻断凭据及订阅面板。`CredentialPanel.vue` 继续支持 OAuth2 元数据、启用、查看、隐藏、轮换及撤销。明文密钥不持久化，切换面板/项目后清除；已撤销凭据不展示旧 Client ID/密钥提示。异步返回不得恢复卸载页面的密钥或追加订阅刷新请求。
6. SaaS 项目详情按“基本信息 / 数据访问授权 / 服务端接入与凭据 / 数据订阅”组织。订阅继续采用内嵌列表与单层编辑抽屉，不新增投递执行能力，订阅前端现已按新对接说明展示 notRunning/starting/running/failed，未知状态不推断为已运行或投递成功。中英文文案同步补齐。

剩余边界与人工验收：

- `useResourceOptions.ts` 的指定资源选择目前仅支持 device，复用本模块现有 `/device/instance/_query`，支持名称查询、分页及已选 ID 回显。其他获批资源类型的 selected 查询契约未确认，界面明确提示不可查询，不猜测接口；已有 ID 保留回显，用户可显式选择 all_current 或删除该授权项。此部分不是全部资源类型选择器已完成。
- 控制面接口与运行时接口沿用现有请求入口。需在用户现有部署确认路由、控制面登录态、项目存储 id/runtime/token 及关联运行时可达性；源码契约匹配不代表环境已部署或页面验收通过。
- 原普通 API 应用（例如 test）不会自动迁入新列表；没有真实接入关系时显示空列表，不补造数据。
- 已完成源码调用链检查，中英文 JSON 与菜单 JSON 可解析，新增 91 对项目接入文案键一致、静态文案引用无缺失，本功能 Vue 文件均不超过 300 行，git diff --check 无差异格式错误；依照用户要求未运行 lint/typecheck/build、测试、浏览器或服务操作。真实项目接入、授权冲突、启停、凭据生命周期和订阅需用户在现有环境人工验收。无新增 commit / PR。

### 登录来源分流优化（历史行为，已由 2026-10-09 订阅主链替代）

用户已确认仅优化前端，不处理后端源码或部署。按现有部署模式、登录来源标记及项目运行入口选择流程：直接登录进入通用 api-application 管理；SaaS 项目入口保留项目关系与控制面校验，缺上下文不得回退通用接口。保留独立菜单，详情延续 Tab 布局，列表和详情分别按对象类型装载，凭据及订阅组件复用。

实施步骤：隔离入口与详情 ID 语义；补通用应用创建、接口组授权和生命周期；保持项目流程不变；按新契约更新订阅运行状态、父应用状态提示与国际化。仅做源码、JSON、差异检查，不构建、测试、操作浏览器或真实业务数据。

实施完成与边界：

- `useApplicationEntry.ts` 复用部署模式、getProjectRuntimeConfig/isProjectRuntime，并核对 SaaS 跳转已有 pFrom/pCode 来源标记。普通登录会清除 pFrom；不能仅因 URL 或缓存含 projectCode 就要求项目关系。私有化直接登录忽略旧项目缓存；无 SaaS 来源的直接登录使用通用流程及既有请求认证上下文。SaaS 来源与当前项目编码不匹配、项目会话缺失时只报错，不回退通用接口。业务应用 scope 不作为平台管理入口。详情导航写入 entry，入口不匹配时阻断并提供返回列表。
- `index.vue` / `Detail/index.vue` 仅按入口装载独立页面；原项目页面保留在 `ProjectList.vue` / `Detail/ProjectDetail.vue`。直接入口为 `Direct/List.vue`、`Direct/Detail.vue`，通用应用创建使用 api-application、空 integrationModes、disabled 状态和空 grants。保存后查列表，不猜测返回 ID。
- 通用详情支持基本信息编辑、API 应用启停及删除、OAuth2 凭据和事件订阅；不调用控制面的 connect/state，也不复用 apiServer 或 SaaS scope。通用 API Group 授权支持操作选择和显式撤销全部；全量保存保留未编辑、目录暂不可见的授权与现有资产范围，不自动补 business_application 范围。新增资产范围编辑尚未接入，不宣称设备资产授权已完整完成。
- 订阅 state 与 executionState 分开展示；父应用停用时允许存草稿，禁用订阅启用操作；目录失败不阻止保存已有草稿，切换渠道仍清空旧配置。http-hook 提示、应用身份目录语义及 Token scope 与后台订阅的区别均有中英文文案。未新增投递日志、统计、重试、补发或生产调用。
- 已做局部引用和国际化键的静态核对，中英文及菜单 JSON 可解析，Vue 文件均不超过 300 行，git diff --check 无差异格式错误。未做构建、类型检查、lint、测试或浏览器验收。待人工分别验收直接登录与 SaaS 跳转、会话缺失阻断、详情 ID、通用接口授权、OAuth2 凭据及订阅四态。本轮不核验后端分支或部署、不提交推送。

### 订阅新契约前端改造（2026-10-09）

依据桌面《第三方订阅后端需求与开发交接》第7、8节及当前认证源码，纠正前端将 SaaS 登录来源等同于订阅项目准入的实现。用户已确认实施，以下为本轮实际行为及验证边界；前两节记录的登录来源分流不再作用于订阅菜单。

- 目标与归属：仅本模块第三方订阅入口、订阅 API 类型、表单/详情/hook 及中英文文案。订阅以当前运行时的 API applicationId 为父对象，沿用既有请求地址、认证与资产上下文；可选 SaaS 授权由后端实际装配的 ApplicationAuthorizationCustomizer 校验，不由 pFrom/pCode、构建类型或 projectId 猜测。
- 已完成：①订阅入口解除强制项目接入关系分流与前置审核/准入检查，不新增 capability 探测或失败回退；②请求改为 name/description/scopes/channelProvider/channelConfiguration，范围逐项使用 eventTypes/configuration，按真实数据深复制回显；③渠道仅从后端 id 目录选择，为已提供的 http-hook 实现 endpoint/method/headers 表单，不继续读取 name/configMetadata；④列表及详情改读 scopes，保留四态运行状态，目录/校验/保存/启用失败留在页面且不丢草稿；⑤同步中英文与本说明。
- 不做：不修改后端、公共请求/登录代码或服务配置，不开发 SaaS 登记、安装、获批目录、首次接入、SSO 或能力查询接口；已有相关代码和其他未提交改动保留。不新增告警、Kafka、投递历史/统计、自动重试或真实业务写入。
- 风险：当前后端未提供 SaaS 装配能力查询契约，前端不能猜测模块是否引入；以现有通用订阅接口及后端权限结果为准。设备范围 configuration 当前为 {}，不臆造其他事件源字段或任意 Topic/脚本，既有非空配置原样保留。不把旧 eventTypes 契约作为兼容提交路径。
- 验证：已静态核对入口到 API 的调用链、请求五字段和 scopes 内字段、局部文件引用；中英文与菜单 JSON 可解析，文案引用无缺失，本功能 Vue 文件均不超过 300 行。git diff --check 未发现差异格式错误；新功能未跟踪文件另已检查局部引用与空白格式。按用户规则未运行构建、类型检查、lint、测试或浏览器，未启停服务；无 SaaS 与有 SaaS 授权扩展的真实部署均待人工验收。

关键落点与剩余边界：

- `index.vue`、`Detail/index.vue` 只加载当前运行时的通用列表/详情，`useApplicationEntry.ts` 只生成非敏感运行上下文 key，用于切换环境时卸载旧面板，不检查 pFrom/pCode、项目 ID、控制面 Token 或业务应用 scope。标准请求保留当前 Token、租户和资产上下文，不覆盖/绕过后端可选授权。既有 `ProjectList.vue`、`Detail/ProjectDetail.vue` 及其项目接入代码均保留，但不自动成为订阅入口的前置流程。
- `applicationSubscription.ts` 使用 scopes 数组及仅含 id 的渠道 DTO；`subscriptionForm.ts` 显式构造五字段并深复制配置，不提交顶层 eventTypes、单个 scope、服务端 ID/state/审计字段。旧 eventTypes 未作为兼容读取或提交路径。
- `useSubscriptionEditorForm.ts` 与 `SubscriptionEditor.vue` 支持多个范围；当前设备源配置为 {}，已有非空配置保留并在详情只读展示。其他事件源参数没有元数据编辑契约，不新增任意 JSON/Topic/脚本输入；未来渠道没有已确认的表单时明确提示，已有配置原样保留。
- `HttpHookFields.vue` 使用 Ant Design Vue 输入接收地址、POST/PUT/PATCH 和字符串请求头。切换渠道清空旧配置；请求头重名先提示，避免转换成对象时静默覆盖。端点安全、敏感请求头、事件权限及可选 SaaS 条件由服务端真实校验，不添加请求超时、重试或生产密钥默认值。
- `useSubscriptions.ts` 展示接口错误，不自动重试；`useSubscriptionPanel.ts` 统一页面编排；`SubscriptionValidation.vue` 复用展示 field/code/message。两个目录独立请求，失败明确提示；停用父应用可保留草稿，启用订阅仍须服务端完整校验。运行四态不是第三方接收成功，不增加投递历史/统计界面。
- 新增资产范围编辑仍是此前未完成项，不因本轮订阅契约修改而宣称已完成。没有提交或推送本轮代码。

### 人工接口分组管理前端实施（2026-10-09）

依据桌面《接口分组管理前端开发交接》及当前认证模块 ApiGroupController/ApiGroupEntity/ApiGroupOperationInfo/OpenApiSpecEntity 的只读核对。本轮属于单模块多文件功能开发（M），菜单落点与以下计划已获用户确认，前端功能已按该边界实现。

- 目标与归属：只在 runtime-ui/modules/authentication-manager-ui 新增人工 API Group 查询、新增、编辑、启停、删除，维护 Operation 和真实接口关联；保留现有第三方应用授权、订阅及所有用户修改。
- 已确认菜单：在当前“开放与集成”（application-center，owner=iot）下新增“接口分组管理”，code=application-center/ApiGroup，url=/open/api-group，showPage=[api_group]；菜单/按钮沿用运行时现有权限约定，query/save/delete 对应 api_group，接口选择需 api_spec:query。只维护本地种子，不全量初始化服务端菜单。
- 页面方案：采用标准查询表格与独立新建/编辑页，避免多层抽屉；复用 ConditionFilter、j-pro-table、Ant Design Vue 和现有权限按钮。列表展示稳定分组 ID、名称、枚举状态、描述、操作数量；编辑页维护基础信息、组内稳定 Operation ID、说明及关联接口，使用分页接口选择面板保留跨页选择和原关联回显。
- 步骤：①新增局部 typed API，对接 detail/_query、group 标准 CRUD、spec 分页查询/按真实 ID 批量回显；②实现分组管理与编辑回显，显式构造实体写入字段，保留分组/操作 options，排除 apiDetail、文档和审计字段；③实现接口多选及 appId/path/summary/permissionId 条件，展示 method/path/summary/来源服务/permissionId/actions，不把接口服务 ID 当第三方应用 ID；④关联接口自动汇总只读 assetTypes，不再配置 accessSupport/assetType；允许混合资产且不自动扩大已有数据范围；⑤增加菜单、按钮权限、子路由和中英文文案，原位更新本说明。
- 不做：不改 ui/、公共组件或新增模块依赖；后端仅调整已确认的自动资产归属，不自动生成分组或创建示例，不调用 /{appId}/_save 建绑定，不默认授权应用，不修改应用专属 assetAccesses、OAuth2 和订阅逻辑，不提交推送、改 gitlink 或操作服务。
- 风险/处理：原接口目录空或读取失败只展示真实错误；没有有效 permissionId/actions 的接口不可新选，旧不可见关联保留并明确提示。修改/删除操作、改关联、禁用/删除分组前提示影响已有应用权限，不自行撤销或迁移授权；资产归属来自接口元数据，不再调用资产目录构建手动配置，不通过任选类型或隐式降级绕过权限边界。编辑失败保留草稿。
- 验证：源码调用链、字段与枚举、跨页选择状态、JSON/i18n 和 git diff --check。按用户规则不运行构建、类型检查、lint、测试、浏览器或服务操作；真实 CRUD、权限可见性、菜单发布、保存后应用授权目录与订阅联调由用户在现有环境人工验收。

实施落点与当前结果：

- `api/application-center/apiGroupManagement.ts` 封装分组标准 CRUD、分页元数据查询和指定 ID 回显；新增消费真实返回实体 ID，更新校验 Boolean 结果，不调用应用绑定接口。
- `views/application-center/ApiGroup/index.vue` 为列表；`Save/index.vue` 为独立新建/编辑/只读详情。`useApiGroupEditor.ts` 编排草稿、自动资产归属、关联回显及确认保存；`OperationsEditor.vue` 展示稳定操作 ID 和真实关联；`SpecPicker.vue` / `useSpecPicker.ts` 维护跨页选择。已有操作 ID 不可修改，分组/操作 options 原样保留，保存显式排除详情、文档及审计字段。分组 options 与订阅 configuration 的草稿复制复用 `lodash-es` 的 `cloneDeep`，分组操作比较使用 `isEqual`，不通过 JSON 往返拷贝或字符串比较；保持原操作/接口 ID 排序规则及嵌套编辑隔离。本次仅源码与差异检查，未执行前端测试、构建或浏览器验收。
- 分组启停、删除与影响已有授权的编辑均有确认；空操作不能保存，元数据不可见的原关联保留并提示。资产属性只读展示，后端按关联接口自动汇总多资产类型；已有 AssetAccesses 与多条授权记录保留，不任意选取类型或隐式降级。
- `baseMenu.json` 新增“开放与集成 → 接口分组管理”，`index.ts` 注册 Save 子路由，按钮分别映射分组 query/save/delete 及接口 api_spec:query；`locales/lang/zh.json` 与 `en.json` 各提供 106 条分组管理对应文案。未修改现有授权、OAuth2、订阅或 SaaS 可选校验逻辑。
- 已做源码请求/保存字段及本地导入路径核对、菜单与语言 JSON 解析、中英文键对齐检查；本轮 Vue 文件均小于 300 行。未执行构建、类型检查、lint、测试或浏览器操作，也未启停服务、自动发布菜单或操作业务数据。真实 CRUD、授权可见性和页面交互仍待用户在现有环境人工验收；源码检查不等于运行验收。
- 现有环境由菜单管理员单独增加/发布新入口并配置按钮权限；本地菜单种子不会自动覆盖已保存菜单，不应全量重置菜单。未提交、推送或生成 PR。

### 接口分组列表操作

`views/application-center/ThirdPartyApplication/Direct/List.vue` 的配置状态和 `views/application-center/ApiGroup/index.vue` 的分组状态使用设备列表同款 `j-badge-status`，复用现有表格标签样式，启用为绿色、停用为灰色。状态文案、接口、权限和启停逻辑保持原有约定。

运行时 `views/application-center/ApiGroup/index.vue` 复用 `TableActions` / `TableActionsItem`，三个操作均标记为常用项，行内显示图标并在悬停时展示既有国际化文案。编辑/查看使用 `EditOutlined` / `EyeOutlined`，禁用/启用使用 `StopOutlined` / `PlayCircleOutlined`，删除使用 `DeleteOutlined`。权限按钮、忙碌状态、确认弹窗和业务回调保持原样；启停、删除的文字提示放在下方，避免遮挡上方确认框。`useApiGroupList.ts` 将固定操作列宽收敛为 120；不改接口、授权、菜单、公共组件或运营端。

验证：本地 `http://localhost:9200/#/open/api-group` 已确认三个图标、中文可访问名称及文字提示；禁用和删除均可打开原确认框并通过鼠标取消，记录仍在列表且保持正常状态，没有提交业务变更。`pnpm --config.verify-deps-before-run=false -F jetlinks-web-core build -- --module-name authentication-manager-ui` 最终生产构建通过（1 分 13 秒），`git diff --check` 通过，页面 95 行。工作区与模块无 lint 脚本；`pnpm --config.verify-deps-before-run=false exec vue-tsc --noEmit -p modules/authentication-manager-ui/tsconfig.json --pretty false` 因其他文件的 615 项诊断未通过，本次两个代码文件无诊断，清理工作区类型问题后需重跑同一命令。只读权限和已禁用分组的页面分支未切换真实账号或业务状态验证。

### 接口分组到应用授权链路核对（2026-10-09）

用户授权使用临时凭证进行当前运行环境只读联调，凭证不写入文件或输出。保持后端代码、配置及运行服务不动，不执行真实业务写入、浏览器、构建或测试。前端修正仅限本模块：①接口选择区区分原始目录为空与筛选无结果，禁止空选择确认；②应用列表与详情的 provider 判断保持一致，不因 integrationModes 非空拒绝详情；③应用上下文键复用当前请求 API 地址；④授权目录只新增选择启用且接口权限关联完整的操作，保留已有不可见授权及 assetAccesses，并提供分组管理入口。接口目录的数据供给缺口不能用 Swagger 假 ID、自动建组或前端自动授权掩盖。完成后原位记录只读结果及尚未验收的保存、OAuth2 换令牌与事件投递环节。

- 打开应用的 ReferenceError 已修正：useApplicationEntry.ts 的导入与调用统一为 getRequestBaseApi，复用当前实际请求地址；同时补齐上轮中断新增的 6 组中英文文案。用户已反馈接口目录恢复，先前空目录读数仅是修复前记录，不作为当前运行状态。此次只做源码/引用、语言 JSON 和差异检查，未执行浏览器、构建、类型检查或测试，保存授权与实际事件投递仍待联调。
- 分组编辑页的关联接口使用可检索的紧凑表格，表体限高 300px；选择器主表限高 320px，已选明细可展开并限高 240px，弹窗整体限高。仅约束展示与滚动，不截断或改变关联数据；页面效果由用户在现有环境人工验证。

### 接口分组详情工作区

- 当前实现与范围：仅重设计运行时认证模块的接口分组详情及本地授权项、接口选择组件；业务“操作”文案统一为“授权项”，“管理接口”改为“配置接口”。不改运营端、公共组件、菜单、路由、后端授权规则或依赖。
- 详情方案：复用应用模板详情的 `DetailHeader`、Ant Design Vue 描述列表及现有 `Editable`，不再自拼摘要卡。首屏为 `[返回 | 分组名称（行内）·状态 | 启停] / [分组 ID·说明（行内）] / [授权项筛选与导航 | 当前授权项·关联接口]`。左侧授权项选中态对齐平台 `QuickFilterSidebar`，使用主题色文字与 `accent-soft` 浅色底，不再使用灰底描边卡片；保留搜索、数量和禁用/切换逻辑。授权项、关联接口和已选接口筛选均复用平台 `ConditionFilter`；配置接口按钮与关联接口筛选同行，筛选与表格保持统一间距。本地包含筛选消费组件 `update:modelValue` 原始条件，远程筛选消费 `change.filter`，不把查询通配符误当搜索文本。详情头不再展示“关联资产（自动识别）”及内部类型编码，保留后台自动资产归属与授权逻辑；本次仅检查源码与差异，未执行构建、测试或浏览器验收。
- 已关联接口展示调整：默认复用本地 Controller/权限动作组件的只读视图，展示当前授权项已关联的资源、动作和接口数量，不把局部关联显示为完整授权。移除重复的“关联接口 + 数量”小标题，数量继续由左侧列表与表格展示；关联区域“权限概览 / 接口明细”和配置抽屉“按权限选择 / 详细配置 / 已选接口”均复用开放平台详情的 SlantedTabs 斜边页签，保留其斜边样式、懒挂载与已访问面板保留能力；白底区域通过组件已有样式变量将选中页签设为平台 accent-soft 浅蓝底，未选页签透明、内容面板保持 bg 底色，不额外添加整条灰底或修改公共组件。权限概览移除 Controller 汇总说明小字，保留筛选与表格的统一间距。权限概览与接口明细统一使用默认表格密度，表头和单元格留白一致；名称统一为平台字体、14px 中等字重，次级信息统一为 12px、20px 行高，方法与权限标签共用相同字号、内边距和高度。接口明细按“接口名称 / 请求方法与路径 / 来源服务 / 详情”分列展示，名称占 28%，来源服务列加宽至 240px，路径列利用剩余宽度；表格中的长名称、路径与服务名完整换行，连续长字符串可断行，行高随内容增长，保留窄屏横向滚动，避免截断或撑破表格。独立路径列使用平台正文样式，不再使用等宽字体。名称与路径仍复用本地 SpecIdentity；选择抽屉的候选接口表采用相同分列、列宽与横向滚动配置，已选接口改为独立核对页签，使用同字号、同密度的全宽表格，移除常驻右栏及灰底、小字差异化样式；数量仅在页签展示，全部取消放到底部左侧。候选和已选视图共享列展示与选择草稿，保留原筛选、分页及授权逻辑。请求方法统一使用 Ant Design Vue 彩色标签：GET 青色、POST 蓝色、PUT 橙色、PATCH 紫色、DELETE 红色、HEAD 靛蓝色、OPTIONS 金色，详情、候选与已选接口保持一致。提供“接口明细”页签，沿用平台筛选并改为分页表格；筛选或关联变化回到第一页。配置按钮在两种视图中都与筛选同行，无法归类的旧关联仍保留在明细中。只改本地展示与分页，不新增请求、不改变保存语义；源码/引用、中英文键与差异检查已完成，git diff --check 通过。未执行浏览器、构建、类型检查、lint 或测试，Controller 汇总、分页切换和筛选重置效果待用户在现有环境人工确认。
- 默认选择方案：`JlDrawerShell` 内使用“按权限选择 / 详细配置 / 已选接口”三个页签，已选数量始终显示在核对页签中，不再同时展示两份列表。默认参考角色权限配置，以真实 `appId + permissionId` 归并资源，用接口 Controller 标签展示名称，按真实 `actions` 显示动作复选框；选中资源或动作会选中其完整接口集合，而非当前分页。完整轻量目录复用现有 `/open/api/spec/_query/no-paging`，只读取身份、权限和标签字段，不载入 specification/apiDoc。没有有效映射的接口不可新选，资源目录与接口元数据不从菜单名称或 HTTP 方法推断。
- 权限动作显示：`usePermissionSpecs.ts` 和 `SpecDetails.vue` 共用 `useSpecActionLabel.ts`，不改变按页全选、组合动作、勾选和授权数据。中文词条已对照 2.20 后端源码和本地服务包盘点的 87 个内置动作；英文和未配置词条的自定义动作显示原始编码。现场已通过 `POST /open/api/spec/_query/no-paging` 无筛选响应核对 1,442 个接口、35 个不同动作编码，中文词条无缺失。权限列表来源服务（`appId`）有值时与权限标识并列显示，无值时只显示权限标识；本次现场目录均未返回 `appId`。未运行构建或浏览器验收。
- 开放平台与接口分组分页：开放平台应用列表、应用详情的数据订阅列表、接口分组管理列表和配置接口抽屉对齐「自动录像」的标准分页，显示当前记录范围、总数、前后翻页和每页条数，不显示数字页码，默认 12 条/页。远程表使用 ProTable 默认分页，抽屉本地表复用同一 `JPagination`。保留筛选、全选本页、跨页勾选和删除后页码校正；抽屉外只读详情沿用原配置。
- 选择边界：多动作接口按完整动作组合单独显示，避免勾选查询时隐式加入额外写入动作。详细配置保留逐接口分页筛选，已选接口使用草稿的本地筛选与分页；三个页签共用真实接口 ID 集合，支持半选、跨页选择、已选检索及移除；抽屉底部左侧提供“全部取消”，复用选择更新逻辑清空所有已选 ID，不受分页和筛选影响，保存中或无已选项时禁用。清空只修改抽屉草稿；编辑已有授权项时允许保存空接口集合，确认后提交当前项的 apiSpecIds: []，保留授权项及其他授权项的配置。新增授权项仍要求至少选择一个接口；未变更、保存中及无权限的禁用规则不变，切换/取消不保存。旧不可见关联继续保留。修正接口名称列与表格 `summary` 汇总插槽同名导致的底部假提示，改用 `identity` 插槽；通过 `alertShow=false` 隐藏重复“已选择 / 取消选择”提示条，不屏蔽真正不可见接口的告警。
- 编辑与保存：分组名称/说明和授权项名称/说明就地保存；已有授权编码只读。新增授权项与选择接口仍在同一抽屉，新分组可先配置授权项再随创建提交。每次名称/说明保存仅提交对应字段，授权项维护仅提交 operations，保留未修改项、既有编码、options 和不可见旧接口关联；权限、状态确认与关联影响确认不变。关联保存后刷新服务端推导的资产归属，刷新失败单独提示；字段失败保留编辑值并支持手动重试。
- 实现入口：`Save/index.vue`、`components/OperationsEditor.vue`、`LinkedSpecs.vue`、`SpecPicker.vue`、`PermissionSpecs.vue`；`useSpecPicker.ts` 维护三个页签共用的选择及已选核对的筛选、分页，`specPermissionResources.ts` 归并资源/动作，`useLocalTextFilter.ts` 复用本地筛选，`api/application-center/apiGroupManagement.ts` 读取现有 tags 与全量轻量目录。接口身份仍由 `SpecIdentity.vue` 展示，技术详情由 `SpecDetails.vue` 承载。
- 验证边界：已完成本轮源码、组件/插槽契约、本地引用及中英文 JSON/键引用核对；未发现缺失的本地导入或翻译键，`git diff --check` 通过。按用户约定未执行构建、类型检查、lint、测试、浏览器或服务操作，未提交推送。待用户在现有环境人工确认：详情头与窄屏间距、各筛选字段、资源/动作全量勾选及半选回显、切换详细配置后的选择一致性、旧关联保留、取消不提交，以及行内保存和新增分组流程。源码检查不等于页面验收。

#### 接口选择器布局方案（已确认并实现）

- 目标：不再用灰底、缩小字号或降低文字对比度区分左右区域，改用选择与核对任务的分区避免两个接口列表同时争夺注意力。保留平台字体、表格密度和组件样式。
- 已确认方案：资源选择器采用单主区，现有“按权限选择 / 详细配置”后增加“已选接口（数量）”核对页签；移除常驻右侧列表。三个页签复用 SlantedTabs，同一时刻只有一个主内容区；ConditionFilter 筛选、接口名称 / 请求方法与路径 / 来源服务的列定义与现有详情一致，不改成资源卡片。
- 首屏结构：`[按权限选择 | 详细配置 | 已选接口（数量）] → [当前视图筛选] → [全宽权限配置或接口表格] → [全部取消 | 取消 | 保存关联]`。数量仅在已选页签持续显示，底部不重复统计。
- 已选核对：使用现有草稿中的真实接口 ID，提供本地筛选、分页、详情与逐项移除；不可见旧关联仍可查看其 ID 并移除，页码在移除当前页最后一条后收敛到有效页。
- 状态与编辑边界：切换三种视图保留同一 selectedIds、各自筛选与分页状态；选择、移除、全部取消都只更新草稿，保存仍走原确认与提交链路。已有授权项允许清空后保存；新增项、权限、忙碌与未变更校验不变。
- 核心组件与主动作：继续使用 JlDrawerShell、SlantedTabs（已核实支持 count）、ConditionFilter、现有表格及 SpecIdentity / SpecDetails；全宽保留长文本换行和必要横向滚动。“保存关联”为唯一主按钮，全部取消使用现有次级按钮，不增加嵌套抽屉或弹窗。
- 未采用备选：如果必须同时核对两侧，保留同白底、同字号的双栏，将右侧已选清单做成可收起区域，结构为 `[选择区 | 可收起的已选区]`。不通过灰底或淡字制造层级；代价是展开后仍会占用路径与来源服务的宽度。
- 范围与步骤：仅调整当前认证模块的 ApiGroup/components/SpecPicker.vue、useSpecPicker.ts 及必要的本地组件与中英文文案；已移除上轮灰底、小字差异化样式并调整页签/内容承载；已选分页默认为 12 条，可切换 12/24/48/96 条，筛选回首页，移除或清空后页码收敛。不可见关联提示在三个页签中均保留。草稿、空选择保存、长数据与翻页行为已完成源码核对，页面效果待人工验收。不改外层详情、公共组件、后端、路由或依赖。
- 确认与验证：用户已确认单主区方案，接受核对已选明细需切换一次页签，换取完整列表宽度。本轮已完成源码、列/插槽与翻译引用检查，中英文 JSON 解析及 git diff --check 通过；未运行浏览器、构建、类型检查、lint 或测试。待用户在现有环境人工验收：跨页选择与三页签状态保留、筛选与页码变化、最后一条移除、旧不可见关联、全部取消后保存及取消不提交。未提交或推送。

### 接口分组配置精简与资产自动归属

- 已确认范围：用户同意前端简化及接口分组后端资产自动汇总；仅 authentication-manager 与运行时 authentication-manager-ui，不改运营端、公共组件、依赖或服务配置，不提交推送。
- 系统根据关联接口的有效 permission/actions 与 assetType 实时推导只读 assetTypes；分组不再提交人工 accessSupport/assetType，允许混合资产。资产归属不等于授予数据范围；原始授权记录与 assetAccesses 保留，不新增或扩大应用数据范围。
- 同一分组已有多个资产授权记录时，前端合并操作选中态并逐条保留数据范围；原有 API 应用自动构造业务应用范围的入口按真实 assetTypes 展开，不使用默认 device，不拆分分组、不改变分组和操作 ID。
- 列表复用 pro-table__no-padding 对齐；详情按上文“接口分组详情工作区”展示授权项导航和当前项的关联接口，名称/说明原位保存。详情中的接口名称与“请求方法 / 路径”分列展示，技术 ID、资产类型及权限映射放次级详情；选择抽屉中的选择与已选核对通过页签切换，支持筛选、跨页选择、已选检索与移除。
- 列表样式已对齐：仅调整 `views/application-center/ApiGroup/index.vue` 及其列配置，复用开放平台 `ThirdPartyApplication/Direct/List.vue`，采用 `[ConditionFilter 筛选 | 新增分组] → [现有分组表格] → [分页]`。移除独立标题说明区，名称链接去除水平 padding，行内保留编辑图标，启停与删除收进 `TableActions` 更多菜单；保留既有字段、权限、二次确认及请求逻辑，不改公共组件、菜单、路由或后端。已完成源码、组件注册及差异核对，`git diff --check` 通过；未执行浏览器、构建、类型检查、lint 或测试。页面样式、编辑/查看入口、更多菜单及真实启停/删除交互仍待用户在现有运行环境人工验收。
- 列表交互纠偏（已确认并实现）：仅修改运行时认证前端 `views/application-center/ApiGroup/index.vue`、`useApiGroupList.ts` 及中英文列名。铅笔使用既有 update 权限，直接弹窗编辑分组名称与描述，校验名称后仅提交这两个字段；保存成功关闭并刷新列表，失败保留输入并显示错误。名称链接继续进入完整配置页维护接口关联。启用分组仅提供禁用，停用分组提供启用与删除，删除入口和处理函数均限制停用状态，沿用原权限及二次确认。列表不再展示“授权项数”统计列，授权项数据与维护逻辑不变。不修改公共组件、后端、菜单或路由。已完成源码、引用、中英文 JSON 及差异核对，`git diff --check` 通过；未运行构建、类型检查、lint、测试或浏览器。编辑弹窗保存/失败保留、完整配置入口及不同状态下的启停/删除仍待用户在现有运行环境人工验收。
- 后端测试目标：空关联、单/多资产、去重、无有效权限映射、元数据变更后的实时读取；多资产范围合并、跨分组不串权、停用组不生效及原合并优先级。使用现有 Java21/Maven 配置运行直接相关测试和增量覆盖率；前端仅源码、引用、JSON/i18n 与差异检查，用户现有环境人工验收，不自动构建、浏览器或服务操作。

实施入口：`ApiGroup/index.vue`、`Save/index.vue`、`components/LinkedSpecs.vue`、`SpecDetails.vue`；原始接口 ID 和不可见关联保留，操作 ID 不变；`ApiApplication/groupGrantUtils.ts` 合并多条授权的选中操作并保留每条数据范围。Direct 授权与原 API 应用授权入口同步读取新的 assetTypes，不再写死 device。仅完成源码、引用、语言 JSON/键对齐与差异检查，未运行前端构建、类型检查、lint、测试或浏览器验收。前端需与本轮后端代码一同加载后人工验证；不提交或推送。
### 订阅配置不解析应用运行身份

- “数据订阅”的目录、列表、详情、配置保存与配置校验不解析目标应用运行身份；读取当前管理用户的真实事件目录，父应用停用时仍可配置。启用与后台运行继续按应用授权和数据权限限制，不将管理目录可见性视为应用已获授权。
- 后端入口为 authentication-manager 的 `ApplicationEventSubscriptionService`；前端沿用现有请求与错误处理，仅同步 `locales/lang/zh.json` 和 `en.json` 中运行说明及已启用编辑说明，不改全局登录拦截或 SaaS 项目判断。
- 后端 16 项相关集成回归通过，含管理流程不调用应用身份解析的明确断言；前端仅完成 JSON/文案/差异检查，未自动构建或浏览器验收。需运行后端加载变更后人工复查；未启停服务或提交推送。

前端代码已于 2026-10-10 提交并推送：`0c5c5f06581b7190cf5714a5cf969678a161fae7`，分支 `codex/third-party-api-group-20261009`，沿用草稿 PR #104（https://github.com/jetlinks-v2/authentication-manager-ui/pull/104），目标分支已按用户要求调整为 `2.20`（不是 `2.12-uat-next`）。复用已有检查，不重复执行测试/构建；本地任务说明未提交，无强推、PR 评论或自动合并。认证后端在本次交付期间另有操作同步了远端 3 个提交并暂存 25 个文件，本聊天不干预其暂存区；若需本聊天继续交付后端，先确认范围及单一提交所有者。未从任何分支排除或丢弃代码。

## 日志查询与详情

`views/system/Log/useLogQuery.ts` 为访问日志和系统日志初始化浏览器本地今日范围，按 `timestamp btw` 查询、`timestamp desc` 排序。清空筛选恢复今日；链路 ID 使用 `traceId`，默认精确匹配。系统日志显示 `timestamp`，历史数据缺失时回退 `createTime`。

访问日志以“来源 / 请求 / 动作”三列展示 HTTP 方法、路径、状态码、请求时间、耗时、用户和调用位置。多来源 IP 仅展示第一个非空地址，悬停显示完整值；HTTP `httpMethod` 与 Java `method` 明确区分。系统日志以“时间 / 日志内容 / 来源”展示毫秒时间、日志级别、消息、异常摘要、服务及代码位置；服务名仅展示，Logger、级别、消息、类/方法、线程和异常可筛选。

两类日志使用统一表格、`ConditionFilter` 和 `JlDrawerShell`。点击行打开右侧无遮罩抽屉，点击其他行更新详情，行外点击或 Escape 关闭；拖选文本与快捷操作不触发查看。详情使用统一折叠面板、字段表和 `CodeBlock`，异常栈保留原始换行并支持横向滚动。访问详情优先展示常用请求头，可展开全部；参数支持结构化与原始视图。

URL 后的复制/搜索操作随地址排列，在 hover 或键盘 focus 时显示。抽屉用户名与 Trace ID 提供同值搜索；快捷搜索追加条件，仅对完全重复的条件去重，保留日期、其他条件及嵌套条件组。用户名仍转换为 `context` 的 `json_value` 条件。默认条件首次回传与查询调度由共享 `ConditionFilter` 负责。`api/log.ts` 接收表格可选 `{ signal }` 并传给共享请求层，加载范围和请求取消由共享组件统一实现。

实现入口：`views/system/Log/Access/`、`System/`、`components/`、`logFilter.ts`、`logPresentation.ts`、`useLogInspector.ts`、`useLogDetailState.ts`；回归入口为 `tests/accessLogPresentation.test.mjs` 和 `tests/systemLogPresentation.test.mjs`。


### 第三方订阅强制签名与 Provider 目录

- 仅现有第三方订阅抽屉、列表/详情摘要及凭据生命周期提示，不修改运营端 ui、菜单或应用模型。 订阅列表在 `components/SubscriptionPanel.vue` 复用 `pro-table__no-padding` 去掉表格额外内边距，使左右边缘与上方筛选栏、操作按钮对齐。移除订阅面板顶部的运行身份说明及父应用未启用提示，保留请求错误提示和父应用未启用时的订阅启用限制；仅做源码与差异检查，页面效果待人工确认。
- 目录返回 Provider 的 id/name/events，名称由后端国际化；前端不维护类别 ID 或业务名称映射。选择 Provider 展开其当前具体事件 ID，保存仍为 eventTypes 与 configuration，保留多范围、半选、不可用项；语言切换只刷新目录，不重置草稿，新增事件不自动扩大旧订阅。
- API HTTP 强制使用当前 Client ID / Client Secret，前端不读取或提交明文 Secret；业务同步使用模板派生通知密钥。HMAC 验签不是正文加密，签名值不是 Secret；接收端预存密钥、按原始字节验签并处理时效/幂等，生产使用 HTTPS，凭据重置后同步更新接收端。
- 2.20 配套：前端 PR #104 保持目标 2.20；后端当前工作树采用 auth #359 bcc628ee、components #1607 3d59410a，并依赖 hsweb #371 的三状态及缓存实现。前后端 Provider 契约必须配套，更新后端不等于浏览器加载了新模块。
- 此前旧 Vite 源码将 Provider 当成单个事件，导致旧下拉框、空 schema 和保存失败；获准重启开发服务后只核对过返回源码，未把它当作交互验收。本轮不重复重启服务，不通过放宽后端校验接受错误事件 ID。
- 本轮前端 Provider 选择、关联展示、国际化和现有文档修改随 PR #104 交付；复用源码与差异检查，未运行构建、类型检查、lint、测试或浏览器。两类勾选、半选回显、多范围/草稿、语言切换、说明弹窗和错误反馈仍由用户在现有环境人工验收。

#### 列表样式与行操作统一（已实现，待人工验收）

- 目标与归属：仅调整运行时 `authentication-manager-ui` 的 `ThirdPartyApplication/components/SubscriptionPanel.vue`、`ThirdPartyApplication/Direct/List.vue`、`ThirdPartyApplication/Direct/CallLogs.vue`、`ApiGroup/index.vue` 及直接业务 hook/文案；订阅面板由直接应用和项目应用共同复用，两处会同步生效。
- 推荐方案：明确采用用户指定的设备列表作为样式锚点，对照截图对应的统一设备列表 `device-manager-ui/views/device/list/unified/index.vue` 和 `useUnifiedDeviceActions.ts`，不再混用普通设备列表的操作样式。业务任务仍为按条件查找、比较和操作记录，保留现有管理表格而不改成资产卡片、工作台或主从布局。
- 首屏与密度：`[ConditionFilter] [新增] → [名称 / 业务字段 / 状态 / 编辑·更多] → [紧凑分页]`。统一容器留白、工具栏对齐、名称/单元格、操作间距和分页；不新增统计、批量动作、设备图片/分组树或额外装饰。表格保持首屏主内容，状态列使用已有状态语义，不用单侧色条表示状态。
- 操作与编辑梯度：复用已有 `ContentPanel`、`j-pro-table`、`TableActions` / `TableActionsItem`、`j-permission-button` 及现有确认能力；编辑图标常驻，启停/删除收进更多，与设备列表一致。名称仍进入详情；保留各列表已有编辑弹窗/订阅单层抽屉，本次不改编辑流程、不新增详情壳或侧栏。
- 已确认操作规则：按配置状态而非执行状态决定启停，启用显示停用，停用显示启用；完全按截图对应的统一设备列表表达：禁用/停用使用红色危险色，启用使用蓝色普通操作色；删除只在停用后恢复红色可操作态，未停用时灰色禁用。仅停用后的订阅允许删除，启用时保留灰色禁用入口并提示先停用；接口分组和开放平台应用列表同样保留灰色的不可删除入口，不隐藏该状态。开放平台列表复用详情已有的删除接口；所属应用停用时仍不能启用订阅。订阅及调用日志移除额外刷新按钮，不新增轮询。确认、请求期间禁用和操作成功刷新均保留。
- 实施顺序：先修正订阅菜单与业务 hook 的一致约束，再统一三处列表与分页配置，最后核对引用、权限、确认及完整差异。三处列表在 `views/application-center/application-list.less` 复用本模块局部样式，表格外壳、表头与圆角沿用现有模块样式；分页以「自动录像」为准，不覆盖公共样式。优先使用公共组件现有 props，不修改公共组件、设备模块、运营端、后端、接口契约或日志归属逻辑，不新增依赖。
- 验证边界：用户已明确不可删除时置灰、列表沿用设备样式并移除刷新；只做源码、组件契约和差异检查，按用户约束不自动运行前端构建、类型检查、lint、测试、浏览器或服务操作。现有环境仍需人工验收启停/删除状态、确认与菜单收起、禁用原因、表格留白与分页、长内容及窄屏；不声称已完成页面验收。
- 实施与检查结果：三处菜单均在启用时将删除置灰；订阅及应用的 hook 同步限制仅停用后删除，接口分组沿用已有状态/权限校验。确认操作复用设备列表的权限按钮，禁用/停用为危险动作、启用为普通动作，删除始终受停用状态约束；订阅/日志只移除额外刷新入口和由其独占的状态，不改变筛选、分页、操作后重查或应用日志归属条件。中英文新增文案、三处局部样式引用及完整差异已核对，`git diff --check` 通过，改动 Vue 均少于 300 行。名称高亮恢复统一设备列表的蓝色链接及 600 字重：移除本模块局部样式中覆盖 Ant Design 链接色和 hover 色的规则，沿用原生主题交互色，不再把可点击名称降为普通文字。继续补入已有 PR #126，不新增重复 PR、不强推、不自动合并。

#### 订阅列表与新增订阅重设计（已实现，页面待人工验收）

- 目标：统一订阅列表操作与应用列表风格，去掉用户无须理解的“范围”展示；事件选择数量多时不撑高列表或抽屉；以可阅读的字段表代替事件说明中的裸 JSON。最终用户为应用接入开发者，主要任务是选择事件、配置接收地址并验证保存。
- 已确认边界：前端归属 `ThirdPartyApplication/components/SubscriptionPanel.vue`、`SubscriptionEditor.vue`、`HttpHookFields.vue` 及其业务 hooks / 文案；该订阅面板也由 `Detail/ProjectDetail.vue` 复用，改造同时统一运行时直接应用与项目应用的订阅界面。不改运营端 `ui/`、公共基础组件、授权、签名和投递逻辑，不增加依赖或自动请求测试事件。
- 推荐方案档案：保留应用详情内嵌管理列表，新增/编辑使用“对象详情工作区的单层局部抽屉”，不改独立路由、不叠说明弹窗。主筛选为平台 `ConditionFilter`；内容为订阅表格及事件勾选表格；编辑为抽屉内分区表单；核心组件为 `TableActions` / `TableActionsItem`、`JlDrawerShell`、`SlantedTabs`、无背景 `ContentPanel`、现有 Ant Design Vue 表单/表格。沿用平台字体、间距、按钮和状态色，保存是唯一主动作，固定在抽屉底部。没有明确阶段依赖，不增加向导步骤、统计卡或装饰 Banner。
- 列表：删除“订阅范围”列；名称仍进入详情，删除重复“订阅详情”行操作。按设备列表的真实锚点显示编辑图标，启用/停用及删除收进 `TableActions` 更多菜单；禁用/停用为红色、启用为蓝色，启用时删除保留灰色禁用入口，仅停用后允许确认删除。事件类别最多显示两项，其余用“+N”承接可点击的限高完整列表，不拼接所有名称撑破行高。
- 新增/编辑：顶部紧凑展示名称、可选说明；主体以平台页签分为“订阅配置 / 事件说明”。配置页单列展示事件类别表格与接收设置，使用平台搜索和表格复选框，支持当前页全选/半选、跨页及筛选保留选择；只显示已选类别数量，不堆叠已选标签或具体事件清单。接收渠道、回调地址、方法与请求头沿用已有契约，较长请求头列表限制展示高度；底部保留取消、校验配置、保存及原有草稿/启用校验规则。校验结果和保存失败在固定底部显示，长反馈限高滚动。
- 事件说明：点击类别行的说明入口切到同一抽屉的“事件说明”页签，通过按类别分组的事件选择器查看字段、中文说明、类型；不显示必填，枚举、示例仅在元数据真实提供时展示。对象/数组按树形行展开，不默认展示 JSON 大段代码，不在前端维护猜测的字段中文映射。

```text
订阅列表：名称 | 事件类别（最多两项 +N） | 渠道 | 状态 | 校验 | 时间 | 编辑 / 更多

新增/编辑订阅（平台单层抽屉）
[名称                                ] [说明（可选）             ]
[订阅配置 | 事件说明                                            ]
配置：[平台搜索 | 已选 N 类] → [☐ 事件类别 | 事件说明] → [分页]
      [接收设置：渠道 / 回调地址 / 方法 / 请求头                  ]
说明：[选择具体事件] → [字段 | 中文说明 | 类型                    ]
                                            [取消] [校验配置] [保存]
```

- “范围”的真实语义：后端 `ApplicationEventSubscriptionScope` 保存 `eventTypes + configuration`，多个 scope 在公共订阅契约中为 OR；当前两个设备 Provider 没有消费 `spec.configuration` 的范围参数，真实数据权限由 AssetsHolder 控制。移除列表范围计数、详情及表单“范围1/新增范围”的 UI 概念，不删除后端 `scopes` 协议。`subscriptionForm.ts/scopesForEvents` 在保存时按初始快照映射已选事件：未调整的配置和重复事件所属的多份配置保留，取消后重新选择恢复原归属；只有明确取消了全部事件的原分组被移除。新选事件加入无附加配置的集合，不套用其他事件的条件；不可用的旧事件仍在选择表中保留，可显式取消。
- 元数据契约：`GET /application/{applicationId}/subscriptions/events` 返回 Provider → events → schema，认证端 `ApplicationEventSubscriptionEventView` 透传公共 `EventDefinition.schema: Map<String, Object>`，设备 Provider 通过统一元数据解析和 `JsonSchemaTypeMapper` 生成 JSON Schema。前后端保持单一 schema 契约，不维护 properties 双格式。
- 后端落点：`D:/Project-all/idea/jetlinks/cloud/jetlinks-ultimate/modules/device-manager` 的实体/消息 Provider 使用已有 `CommandMetadataResolver.resolveInputs` 解析 `@Schema`，保留原公开字段白名单与中英文说明。实体复用已有注解；Core 消息没有注解，设备模块仅声明公开投影 DTO。数采只参考实现，未新增数采依赖或修改 POM；不暴露实体配置、密钥、headers，不改负载、权限和投递。需公共组件、设备 Provider、认证服务配套加载后页面才能显示新目录字段。
- 实现入口：`SubscriptionEventPicker.vue` / `useSubscriptionEventPicker.ts` 维护搜索、分页和跨页勾选；`SubscriptionEventFields.vue` / `subscriptionMetadata.ts` 读取 JSON Schema 的 properties/title/description/type/items/enum/examples，展示树形字段表；`SubscriptionEventSummary.vue` 收口类别摘要。枚举、数组和对象由 schema 提供；动态字段未声明 type 时不推测类型，不维护设备字段中文映射。
- 验证：前端完成源码、组件契约、本地引用和差异检查；未运行构建、lint、类型检查、测试、浏览器或服务操作。大量事件、跨页勾选、长名称、窄屏、配置保留和错误反馈仍待人工验收。后端公共 DTO 9 项、真实 RPC 6 项、设备 12 项、认证 5 项共 32 个不同用例通过；元数据实现及目录投影行覆盖均 100%，公共 EventDefinition 行覆盖 97.2%。已集中审查字段白名单、语言、序列化及权限/投递边界，无阻断发现。公共组件正常本地安装用于测试，未安装设备/认证模块、未部署或重启服务，未提交推送。


##### 类别级订阅与说明分离（已实现，页面待人工验收）

- 订阅事件选择区（已实现，页面待人工验收）：所有类别始终按单列清单展示，无灰底表头。标题右侧显示已选类别数与“全选本页”，勾选说明位于清单上方。每行左侧勾选类别，右侧的事件数可点击或通过键盘打开“事件说明”。少量类别按内容高度展示，不显示空筛选栏和单页分页；目录超过 6 个类别时显示搜索；当前页超过 6 行时只滚动表体。匹配结果超过 12 个时使用与「自动录像」一致的标准分页与每页条数，可跨页选择。根据未筛选目录决定是否保留搜索入口，筛选和翻页不清空已有勾选。仅涉及订阅编辑器的类别选择区及必要的订阅文案，不改目录请求、接收设置或保存契约。验收重点为少量类别、多页、长名称、半选和不可用项。

- 目标：字段说明不显示“必填”，不改变实际表单校验；主选择区只呈现目录大类，避免十余条具体事件和重复类别铺满界面。
- 方案：平台单层配置抽屉，沿用 `JlDrawerShell`，以已在接口分组选择器使用的 `SlantedTabs` 分为“订阅配置 / 事件说明”。配置页为单列主布局，名称/说明紧凑排列，类别表格和接收表单顺序呈现；文档在同一抽屉的独立页签展开，不再堆到选择表格下面，也不再横向挤压回调表单。
- 首屏骨架：`名称 / 说明 → [订阅配置 | 事件说明] → 搜索 / 类别复选表 → 接收设置 → 固定底部取消 / 校验 / 保存`。说明页：`选择具体事件 → 字段 / 说明 / 类型`；不显示必填标记。
- 组件与密度：复用 `ConditionFilter`、Ant Design Vue 无表头表格、类别复选框与半选/分页、现有 Form/Input/Select/HttpHookFields；沿用平台字体、间距、背景和按钮 token；内容超长时在当前页签滚动，底部操作不遮挡。选择状态只在复选框和已选类别数量表达，避免额外装饰层。所有类别共用一套行布局，不切换成并排卡片。
- 已确认语义：大类使用当前目录提供的“设备实体事件 / 设备消息”，不是前端猜测合并成新的“设备事件”。勾选一类映射为该类当前可用的全部具体事件 ID；仍保存原 eventTypes/scopes，不引入类别订阅后端接口或未来事件自动扩订语义。既有部分选择保持半选，未操作时原配置不变；不可用项不静默删除。
- 影响范围仅 runtime-ui 的本认证模块订阅编辑器、事件选择 hook、字段表和必要文案；不改公共组件、运营端、后端、权限、投递或签名。无侧栏、向导、嵌套弹窗、装饰卡片和前端硬编码事件分类。主要编辑动作仍是草稿内修改与底部保存，不新增自动写入。
- 参考 `ApiGroup/components/SpecPicker.vue` 的抽屉/平台页签和表格组合，不照搬其双栏已选清单。UI/UX 本地检索未命中有效的渐进披露条目，本方案以现有平台组件和本页业务为依据，不引用不匹配结果。
- 实现入口：`SubscriptionEditor.vue` / `useSubscriptionEditorForm.ts` 管理单列配置与说明页签，保留草稿和底部操作；`SubscriptionEventPicker.vue` / `useSubscriptionEventPicker.ts` 仅呈现目录类别，类别名可换行，行末的事件数说明入口与复选框独立；标题区全选只影响当前页可用类别，不清除筛选隐藏项、其他页或不可用原订阅。`SubscriptionEventDocument.vue` / `useSubscriptionEventDocument.ts` 独立选择事件阅读元数据，查看说明不改变订阅选择；`SubscriptionEventFields.vue` / `subscriptionMetadata.ts` 移除必填展示与展示模型中的 required。
- 本轮验证：已完成源码与组件契约核对；43 个相关文案引用在中英文中均存在，JSON 无重复键，相对导入、UTF-8/CRLF 与本次范围 `git diff --check` 通过。本轮没有后端、POM 或公共组件改动，未运行构建、类型检查、lint、测试、浏览器或服务操作。待现有运行环境人工验收：类别全选/半选、未操作时原配置保留、筛选与跨页选择、不可用项显式取消、长文案与窄屏、页签切换草稿保持、保存与校验反馈。

## 公告接收与发布

公告接收通过 `/system/bulletin/received/_query`、`/_query/no-paging`、`/_count` 查询当前可见的已发布批次。`views/system/Announcement/receivedDataSource.ts` 将嵌套 `state` 条件按本地批次的发布版本分组：已读为 `(publishVersion = v AND id in ids)` 的并集，未读为对应反集，再由后端完成资格过滤、排序、分页和统计；空集合使用主键非空约束表达常量谓词。通知界面的 `topicName/message/notifyTime` 在此映射为公告 `title/summary/deployTime`，摘要搜索针对保存的摘要；`topicProvider` 固定条件按真值保留 AND/OR，后端不模拟通知表字段。全部确认投影 `id/publishVersion`，响应继续使用 `公告ID:版本` 批次标识。响应显式携带 `bulletinId`、`publishVersion`，详情不解析 `dataId`。撤回隐藏，重发版本重新未读，不迁移历史已读。

本地确认由 `localReadStore.ts` 统一保存，作用域为实际 API 服务和认证 `userInfo.id`，稳定接收 ID 标识公告发布批次；项目不是确认作用域的一部分。每个发布批次独立使用 `作用域:batch:批次ID` 的 localStorage 键保存 `read/unread`，不同标签页确认不同公告不会覆盖；同一批次采用最后写入的状态。此前本地 v1 集合只保留读取，独立批次状态优先，不迁移后端已读。同页批量操作仅通知一次，跨标签页 storage 事件在末次变更后 30ms 合并刷新顶栏、概览与个人中心，销毁订阅取消待处理刷新。全部已读仅查询当前可见批次的 `includes: ['id']`，不拉正文、不使用时间水位。公告不调用服务端已读接口，普通通知仍使用原服务端状态。



### 内容保存与发布范围

#### 多环境系统公告管理

`ui/modules/authentication-manager-ui` 与 `runtime-ui/modules/authentication-manager-ui` 是同一仓库的两份检出，必须维护相同实现、按仓库提交一份 PR。`views/system/Announcement/managementContext.ts` 复用 Web Core 的 `isPrivateDeployment`、`isProjectRuntime` 和 `isFromCloud`；仅 SaaS 管理端显示、校验投递范围及加载区域，私有化、项目与云侧代理隐藏范围并清理旧草稿的 `others.deliveryScope`，来源由后端身份确定。`api.ts` 按该上下文选择 SaaS 编排或本地生命周期接口，共享编辑器、列表、接收和确认逻辑。菜单 `baseMenu.json` 在系统设置下提供 `iot` 公告入口，`baseMenu.ts` 在 SaaS 管理上下文排除此候选，继续使用运营模块已有公告菜单，避免重复初始化。后端表、投递契约、资产权限与其他模块不变。

实施及验证：同一套 API 和编辑器覆盖 SaaS、私有化、项目和云侧代理，校验保存、发布、撤回请求体、范围必填、旧草稿清理、区域请求次数以及初始化菜单过滤。公告能力、登录弹窗、本地确认与管理回归 76/76 通过，相关菜单/弹窗/发布结构检查 5/5 通过；Web Core 依赖回归 75/75 通过。两端模块类型检查保持原有 757/609 项依赖诊断，修改文件无新增诊断；两端 `pnpm -F jetlinks-web-core build -- -- --module-name authentication-manager-ui` 生产构建通过，修改文件 `git diff --check` 通过。Web Core 可选通知数据源能力在其自身仓库交付，不提交本地配置或父仓库子模块引用。

交付引用：实现提交 `6181aa512f7c5035d27549242f5138e063da0284`，模块 [PR #146](https://github.com/jetlinks-v2/authentication-manager-ui/pull/146)；依赖 [Web Core PR #226](https://github.com/jetlinks-v2/jetlinks-web-core/pull/226)，先合并依赖。

#### 公告多语言内容完善（已完成）

- 目标：新增和编辑公告时，标题、摘要、类型、Markdown 正文均可分别维护中文与英文；管理列表、查看弹窗、顶栏铃铛、实时提示、通知详情和首次登录弹窗按当前界面语言展示，缺少当前语言时继续回退兼容主字段。
- Owning module：前端以 `views/system/Announcement/` 为主，复用现有 `AnnouncementI18nTextDialog.vue`、`AnnouncementI18nMarkdownEditor.vue` 与 `announcementI18n.ts`；后端继续使用 `SystemBulletinEntity.i18nMessages` 的“字段 -> 语言 -> 文本”结构。区域副本沿现有 Runtime Command 原样复制国际化内容，不新增表字段或迁移脚本。
- 数据兼容：`i18nMessages` 扩展并统一保存 `title/summary/type/content`。顶层 `title/summary/content` 继续作为历史消费方和缺省语言回退值；顶层 `type` 继续作为兼容值及既有公告图标识别依据，新增当前语言的类型展示值，避免翻译文本破坏 `maintenance/incident/release/security/policy` 等已有图标语义。历史公告没有对应语言时不回填数据库，读取时回退顶层字段。
- 实施步骤：先统一四个字段的归一化、校验、兼容投影和当前语言解析；再为标题、摘要和类型接入中英文文本配置，为正文接入中英文 Markdown 页签；随后让管理列表、详情标题/正文、铃铛标签、实时通知、通知详情和登录弹窗使用当前语言文本，并保留原始类型值供图标选择；最后补齐中英文界面文案和前后端定向测试。
- 明确不做：不提供机器翻译，不强制中英文同时必填，不修改本次多语言改造之外的公告发布、撤回、已读确认或权限，不新增公告任务表、副本映射表或多语言专用列。
- 实现结果：`announcementI18n.ts` 已统一归一化 `title/summary/type/content`，保存时中文优先、英文兜底生成顶层兼容字段，但顶层 `type` 始终保留原始语义键。编辑器为标题、摘要和类型共用中英文配置弹窗，正文改用中英文 Markdown 页签；管理列表、查看页、铃铛标签、通知详情和首次登录/实时详情使用当前语言文本，语言切换会刷新列表或重新加载通知详情。所选正文语言确实缺失时才显示回退提示；历史公告读取时只回退顶层字段，不因读取动作写回数据库。
- 验证结果：多语言解析与铃铛文本 8 项测试、编辑/展示契约 6 项测试均通过；完整公告套件 63 项中 62 项通过，唯一失败仍为既有 `system/NoticeRule` 运行时菜单断言，与本次改动无关。中英文 locale JSON 可解析，6 个相关 Vue 文件通过 `check:ui-style`，目标 Vue 文件均不超过 300 行，`git diff --check` 通过。全量 `vue-tsc` 仍有 1,312 行工作区既有诊断，但本次公告目标文件命中 0 条；Vite 7 生产构建通过，转换 11,086 个模块。后端数据结构和复制链路未改动，因此未补后端编译；浏览器中英文切换及 SaaS 到区域副本的真实部署联调仍待执行。

#### 公告编辑交互与固定类型调整（已完成）

- 目标与 owning module：只调整 `views/system/Announcement/` 的新增/编辑流程，修复国际化弹窗二次打开被父弹窗遮挡、两个提交按钮同时转圈，并将公告类型改成固定下拉。页面壳层、管理列表、发布/撤回与 SaaS/区域投递边界保持不变。
- 弹窗层级：`AnnouncementI18nTextDialog.vue` 作为编辑弹窗的二级业务弹窗，使用高于普通业务弹窗的稳定层级常量，避免关闭后父弹窗重新取得层级导致二次打开被遮挡；继续复用现有 Ant Design Vue `a-modal`，不新增自定义弹窗组件。
- 提交状态：父页面把单一 `saving` 改成 `draft/publish` 动作状态。两个按钮在任一提交期间都禁止重复点击，但只有当前点击的“保存草稿”或“保存并发布”显示加载动画；取消按钮在提交期间保持禁用。
- 公告类型：保存值固定为 `maintenance/release/campaign/policy/emergency`，分别显示“系统维护 / 系统升级 / 运营活动 / 政策调整 / 紧急通知”，英文显示为 “System Maintenance / System Upgrade / Campaign / Policy Update / Emergency Notice”。编辑器改用 `a-select`，选项文案来自模块中英文 locale；管理列表、铃铛标签和通知详情按相同语言包解析，原始值继续用于图标与接口提交。紧急通知复用告警图标和红色标识；历史自定义类型可原样读取和回退显示，一旦改选固定类型就清除旧的逐公告类型翻译，避免隐藏的旧文案污染新类型。
- 明确不做：不修改后端字段、数据库、Runtime Command、副本复制、权限、菜单、列表结构和 `runtime-ui/`；不引入类型字典接口，也不恢复自由输入或逐公告自定义类型翻译入口。
- 实现结果：`AnnouncementI18nTextDialog.vue` 使用稳定的二级弹窗层级并在关闭时销毁内容，重复打开仍位于公告编辑弹窗上方；父页面和编辑器使用 `draft/publish` 动作状态，两个提交按钮在请求期间均防重复点击，仅触发按钮显示加载动画。类型控件固定提供五项下拉选择，`release` 的展示文案按最终要求调整为“系统升级 / System Upgrade”，新增 `emergency` 对应“紧急通知 / Emergency Notice”；固定类型统一从模块 locale 解析，改选后清理历史逐公告类型翻译。
- 验证结果：公告套件 64 项中 63 项通过，唯一失败仍为既有 `system/NoticeRule` 运行时菜单断言，与本次改动无关；中英文 locale JSON 可解析，3 个改动 Vue 文件通过 `check:ui-style`，`vue-tsc --noEmit` 为 0 诊断，目标 Vue 文件均不超过 300 行，`git diff --check` 通过。`authentication-manager-ui` 目标模块生产构建通过，转换 11,086 个模块；仅有项目既有 CSS 注释和大 chunk 警告。浏览器中重复打开国际化弹窗、分别触发两个提交按钮及切换中英文选项仍待人工验收。

`POST /system/bulletin/_save` 保存标题、摘要、Markdown 字符串正文、国际化内容与 `others.popup`；保存成功返回公告 ID。SaaS 管理端额外保存 `others.deliveryScope`，支持 SaaS 及区域范围；历史缺少范围时按仅 SaaS 回显。运行时不提供投递范围选择，也不保存 `others.deliveryScope`；保存旧草稿时清除此历史字段，保留其他扩展内容。私有化默认当前系统全员，项目内默认公告创建时所属项目全员，后端固定可信来源，不由页面传入项目或用户列表。

公告类型仍使用普通字符串保存：新增和编辑表单提供必选下拉框，不预填默认值，固定值为 `maintenance/release/campaign/policy/emergency`；编辑历史自定义类型时可回显原值，重新选择后只会提交五个固定值之一。管理列表的“公告类型”列、顶栏铃铛卡片的业务中立 `noticeTag`、登录及通知详情弹窗均按当前语言显示同一类型标签。前端仅在读取滚动升级期间的旧响应时兼容 `{ value, text }` 枚举对象，不再以该对象格式保存。

“保存草稿”只调用 `_save`；SaaS 管理端发布及撤回分别使用 `/saas/bulletin/_deploy` 与 `/saas/bulletin/_revocation`，Body 为 `{ all, runtimes: [{ id, projects: [] }] }`。运行时“保存并发布”串行执行 `_save` 与 `PUT /system/bulletin/_deploy?id=...`，发布 Body 固定为 `{ dimension: [], deployType: 'now' }`。列表发布复用同一接口，撤回调用 `/system/bulletin/_revocation?id=...`。运行时不请求 SaaS 编排或区域查询接口，本地新增公告不会反向同步到 SaaS。铃铛、实时通知、首次登录弹窗和管理列表继续使用当前运行时的 `/system/bulletin/**`。

发布失败时保留编辑弹窗和已保存草稿，不提示发布成功；发布成功后才关闭弹窗并刷新列表。撤回后重发会生成新的 `publishVersion`，独立接收数据源据此形成新的未读批次，旧版本的本地确认不会隐藏新版本。

验证结果：公告相关定向测试 38 项中 37 项通过，唯一失败是既有 `system/NoticeRule` 运行时菜单断言，与本次公告类型改造无关；本次直接相关的编辑、列表和 Web Core 解耦 3 项测试单独通过，共享铃铛数据源 8 项测试通过。中英文 locale JSON 可解析，修改的 Vue 文件均不超过 300 行，公告模块 Vite 7 生产构建通过。Web Core 全仓 `git diff --check` 被用户已有的 `.env.development` 文件尾空行阻断，本次修改的 `NoticeItem.vue` 定向检查通过。真实页面验收前仍须确认控制端与区域运行时加载本地通知模块产物，并完成 SaaS → Runtime Command → 项目数据库以及浏览器铃铛标签的部署联调。

### 公告实时订阅与弹窗

`register.ts` 同时注册公告独立数据源、实时订阅和登录处理器。顶栏铃铛、未读统计和个人中心通过 `/system/bulletin/received/_query`、`/_query/no-paging`、`/_count` 查询，不再依赖通用 `/notifications` 收件箱；普通通知继续使用原服务端数据源和已读状态。Web Core 只负责按 provider 分派数据源与生命周期，不包含公告接口、存储键或业务判断。

公告能力与登录筛选：前端通过 `hasCommandService('notifyService:bulletin')` 探测后端实际注册能力，公告命令服务与 `jetlinks.bulletin.enabled=true` 共同注册。必须读取 `/command-supports/services` 的服务声明；`/service/{id}/exists` 读取的命令元数据会按 `bulletin:save` 权限过滤，不能用作公告接收能力开关。为通知数据源增加通用异步能力判定，铃铛和消息中心过滤关闭的分类；公告接收查询、首页统计、管理列表及实时连接在请求前共用探测，失败不保留失败缓存，身份或服务变化时隔离结果。登录先查询当前可见已发布公告，再选择最新弹窗批次，最后判断该批次未读状态，已读时不回退历史；其余未读数量继续保留，普通通知和后端接口不变。验证覆盖关闭无公告 HTTP/WS、探测失败可重试、迟到响应隔离、确认后刷新、新发布与重发批次，以及相关回归、类型检查和构建。

登录处理器 `views/system/Announcement/loginPopup.ts` 不区分新老用户，先按发布时间倒序选择当前可见、已发布且 `others.popup === true` 的最新一条，再判断该批次是否未读；已读时不回退到历史未读批次，每次登录最多展示一个弹窗。公告弹窗底部调整为靠右排列的紧凑按钮，复用 `components/NotificationDetail.vue` 的底部样式；移除历史未读小字，在“我知道了”左侧提供“{count} 条未读公告”按钮，点击后确认当前公告并进入消息中心的公告页，不批量确认其他未读公告。数量为当前可见未读批次数减去本次展示的一条，包含未开启弹窗的公告；没有其他未读公告时不渲染数量按钮。只确认本次展示的批次，其他公告保留在铃铛中。刷新和后续登录不会轮流补弹历史；新增发布或重发产生的新批次可以再次弹出。最新批次被撤回后，以剩余当前可见公告重新选择；确认记录为浏览器本地状态，不额外建立服务端弹窗回执。该规则同时适用于 SaaS 和运行时前端，不改变后端接收范围、接口或菜单。确认仍以 `公告ID + publishVersion` 写入当前 API 服务和账号隔离的浏览器记录，不保证跨设备原子一次。

验证入口为 `tests/systemBulletin*.test.mjs`、`tests/homeAnnouncements.test.mjs` 及 Web Core 命令能力/数据源/铃铛/个人中心测试。公告行为回归 76/76、相关结构检查 5/5、Web Core 回归 75/75 通过，覆盖关闭时无公告 HTTP/WS、无发布权限的接收者仍可使用公告，以及确认最新后刷新不补弹历史。模块 `pnpm exec vue-tsc -p modules/authentication-manager-ui/tsconfig.json --noEmit --pretty false` 仍有既有诊断（runtime-ui 609 项、ui 757 项），本次修改文件无诊断；没有独立 lint 脚本。历史跨工作区菜单/Core 结构正则与订阅宿主断言存在既有失败，未为这些断言修改无关业务。两端目标模块生产构建通过（ui 4m04s，runtime-ui 3m57s），修改文件 `git diff --check` 通过；真实账号的开启/关闭、发布接收和刷新交互仍待浏览器验收。

实时订阅使用共享 wsClient 订阅 `/system/bulletin/received`，收到消息后按发布批次回查当前资格和撤回状态，再刷新角标与列表。实时到达仅显示带公告类型图标的轻提示，点击后打开详情；只有详情确认按钮写入本地已读。账号、服务或项目上下文变化时释放旧逻辑订阅、销毁旧详情弹窗并使旧确认回调失效，避免上一身份的迟到消息污染当前账号。


## 功能点文档帮助

### 配置接口与后端边界

文档管理复用平台图标（`front`）和 base-path（`paths`）使用的既有系统配置能力，全部帮助说明和启用状态以 Map 保存在 `scope=document-help` 的单条 `s_config` 记录中。读写入口为 `GET /system/config/document-help` 与 `POST /system/config/document-help`；保存沿用 `system_config:save` 权限，读取沿用系统配置接口的登录访问规则，不新增项目资产授权。

本认证前端仓库维护管理页面和保存流程，Web Core 仓库维护帮助配置读取与显隐；单点编辑和批量启禁均由前端更新 Map 后一次保存，不改变 `front/paths` 的配置。后端 `authentication-manager` 本次没有代码变更，不新增 Entity、Service、Controller、DTO、专用数据表或测试；启禁帮助配置不要求重启 auth。文档中心地址的部署配置仍按上文单独处理。

此前专用后端配置、搜索实现及其测试和搜索返回数量属于已放弃方案，不作为当前功能或验证证据。当前方案以前端配置读写契约测试及页面验收为准；没有操作数据库或删除可能存在的历史表。文档系统说明统一维护在本前端仓库，后端不保留本次文档改动。

### 帮助显示与管理

core 的 `DocumentHelp` 支持纯说明、复杂内容插槽与按 `code/helpKey` 读取平台配置。模块在启动入口调用 `registerDocumentHelpPoints` 声明点位；管理页面读取完整注册表，按 `code + key` 合并已保存配置，不依赖业务页面是否已打开。概览六个点位见 `docs/project-overview.md`。

`views/system/DocumentManagement/` 复用 `EqualHeightColumns`、`AutoTree`、`JProTable`、`ConditionFilter`、`JlDrawerShell`、`MarkdownEditor`。帮助说明只保存 Markdown，链接直接嵌入正文；预览复用 helper 的 `MarkdownPreview`，净化 HTML 后显示列表、表格与蓝色链接。表格和正文使用相同字号。保存失败保留草稿；空白说明清除配置，挂载和返回页面时预加载配置，管理保存后通知已挂载 helper 重新读取。未配置或已禁用的业务入口不显示问号。

读写直接复用 auth 已有 `GET /system/config/document-help`、`POST /system/config/document-help`。配置为一份 `{[id]: {code,key,content,enabled}}` Map，存放在既有 `s_config` 的 `document-help` scope 一条记录中；保存先读取最新 Map，保留其他点位与已有存储 key，再一次写回。批量启禁同样只更新 Map 中的 enabled 字段。管理保存沿用 `system_config:save` 权限；页面菜单为 `system/DocumentManagement`，已有环境需同步菜单权限映射。普通 helper 从同一配置读取并按 code/key 匹配，前端决定显隐。平台配置不随项目或租户域切换，正文不经过文档搜索服务，不新增帮助专用后端接口、表或启禁接口，无需为此次启禁改造重启 auth。

验证结果：auth UI 的 `tests/documentManagement.test.mjs`、`tests/quickGuideView.test.mjs`、`tests/documentCenter.test.mjs` 合计 22 项通过；core 的 `tests/documentHelp.test.mjs` 11 项通过。目标模块生产构建通过；全量类型检查仍有 577 项工作区既有诊断，本次新增文件无诊断，未配置独立 lint 脚本。此前专用后端方案的编译和 7 项定向测试不再作为当前交付证据；当前复用通用系统配置，本次没有后端模块代码变更。真实运行时已保存文档管理菜单，用户菜单树已返回该入口；随后本地 auth 停止，概览和菜单接口也不可用，用户将自行重启。后续实际环境复验：菜单接口恢复后仍出现内容区空白，读取 Vite 实际返回的 authentication-manager-ui/index.ts 发现 import.meta.glob 的缓存清单没有新增的 DocumentManagement 页面；触发模块入口重新编译后清单包含新页面，刷新同一路径已显示左侧全部/已配置/未配置/概览分组及右侧 6 个埋点，控制台无错误。此问题为开发服务路由清单未更新，不涉及后端配置或权限。保存回读、刷新保留、概览 helper 渲染和筛选交互仍待进一步验收。

当前配置链路验证：auth UI 24 项、core helper 13 项定向测试通过。实际运行环境通过既有配置接口完成勾选批量禁用，概览问号变为 0；启用全部已配置文档后状态恢复，正文保留，未配置的点位仍可扫描。无需重启 auth。此前专用帮助后端测试及待重启验收结论已被现有通用配置方案替代。实际悬停直接呈现正文及蓝色链接，未验证逐帧动画。


### 标准树与扩展帮助点位验收

当前左树展示调整：`index.vue` 生成展示节点时排除具体埋点，保留目录、页面和位置分组及计数；右侧仍按所选分组汇总点位。内部点位索引保留用于名称和标识搜索，搜索只在左树呈现所属分组路径。管理页 17 项回归、页面 Vue 脚本/模板/样式编译及差异检查通过。本次仅调整树节点展示，未重复全量类型检查或构建；浏览器工具当前不可用，实际树展开效果待页面复核。下列叶子点位展示记录属于调整前验收。

页面内位置分组：概览的六个帮助点登记在“快速上手”位置，树显示“概览 → 快速上手 → 配置空间”等节点。`helpTree.ts` 在菜单页面下按注册的 `location` 聚合，位置节点沿用页面路由和后代点位筛选；不拆分展示字符串推测位置，不改变 code/key 配置身份。管理页 17 项回归通过，覆盖位置层级、计数、搜索和已有目录树；三语 JSON 解析、差异检查通过。真实页面已验证搜索 `quickGuide.space` 保留“概览 → 快速上手 → 配置空间”，选中后右侧显示完整中文路径、`/overview` 和对应单个点位。类型检查仍有 542 项工作区诊断，本次修改的文档管理及概览注册源文件无诊断；本次为位置分组调整，未重复模块构建。

目录树验收：`views/system/DocumentManagement/helpTree.ts` 按实际菜单生成目录、页面和点位；`useDocumentManagement.ts` 按子树点位集合筛选，`index.vue` 负责递归展示和搜索展开。管理页 16 项定向测试通过，包含层级、计数、同名点位区分、无菜单映射和搜索保留祖先；认证模块生产构建通过。类型检查仍有 542 项工作区诊断，文档管理目录无诊断；模块未配置独立 lint 脚本，差异检查通过。真实页面已验证“资源中心 → 设备管理 → 产品列表 → 直连设备”四级树、目录汇总 76 个点位、叶子定位单行和正确编辑内容，以及按 `metadata.types.geoPoint` 搜索后保留祖先、清空恢复目录；未写入或切换实际帮助配置。当前交付验证与评审入口见本节末尾。

左侧使用空间、设备页相同的 `AutoTree` 和 `show-line={showLeafIcon:false}`，避开全局无连线树的渐变规则；无页面自定义节点插槽或树样式覆盖，名称和数量由 treeData 提供，不展示路由 code；右侧标题显示实际菜单的中文层级路径，菜单不可见时使用点位注册的页面名称。选中页面分组时，中文路径下方另行显示实际菜单路由地址（例如 `/resources/devices/products`）；全部、已配置、未配置或没有对应菜单时不显示地址。真实 `192.168.32.183:9200/#/system/ps/documents` 已显示 16 个点位（原概览 6 个，本次新增/替换 10 个），已验证已配置、未配置和资源仪表盘分组筛选。新增点位未配置时不显示业务问号；设备接入弹窗的设备库模板/产品标签及产品批量菜单正常显示，三种设备类型旧问号已替换且未配置时隐藏。未改写这些新点位的帮助正文。

新增点位：资源仪表盘 `resources/Dashboard` 下 `dashboard.deviceDistribution`、`dashboard.deviceMessages`、`dashboard.visionRanking`；空间配置 `space/AreaManagement` 下 `floorplan.publish`；空间态势 `space/Situation` 下 `device.keyProperties`；产品 `device/Product` 下 `deviceType.device`、`deviceType.childrenDevice`、`deviceType.gateway`、`syncCache`；设备列表 `iot-user-device-list` 下 `onboarding.libraryTemplate`。点位由各模块入口注册。

最终检查：auth 管理/概览/文档中心 24 项、core helper 13 项及设备地图配置/范围 9 项测试通过；修改 Vue 的模板、脚本与样式编译及差异检查通过。auth 单模块生产构建通过（39.26 秒），类型检查仍有 577 项既有诊断，本次帮助 API 新增诊断已修正。三模块联合构建被产品详情既有引用的 `jetlinks-web-core/src/components/PageBack/index.vue` 缺失阻断；资源地图发现回归有 1 项失败，测试将所有模块模拟为已安装，触发边端地图排除，移除本次 documentHelp 配置字段后仍同样失败，未修改无关行为。后续完整发布前需解决上述基线问题，再执行 `pnpm -F jetlinks-web-core build -- --module-name authentication-manager-ui,device-manager-ui,jetlinks-space-ui` 与全量类型检查。新点位逐项配置后的真实 hover 尚未逐个验证；共用组件已通过显隐、预加载与事件隔离回归。

树组件纠偏验证：复用空间/设备页 `AutoTree` 及 show-line 参数后，真实选中节点与行的 computed background-image 均为 none，路由分组筛选正常；树标题仅显示名称与数量，路由 code 保留用于筛选和配置匹配；右侧标题显示中文菜单路径，表格保留自定义埋点 key 列。未覆盖页面树样式，未改全局主题。此次仅模板/展示字段变动，Vue 编译及差异检查通过，不重复全量构建。

文档管理工具栏沿用产品列表的 `BatchDropdown`：页面挂载时自动读取注册点位与配置，移除手动扫描按钮；“启用全部已配置文档 / 批量启用 / 批量禁用”统一放入批量操作下拉菜单。未选择已配置项时批量启禁置灰，请求期间所有批量动作禁用，继续沿用原保存权限和单次 Map 写回。验证自动展示清单、菜单状态及已有批量回归。

工具栏验收：文档管理 9 项定向测试、Vue 编译、差异检查通过。真实页面自动展示 16 个点位且无扫描按钮；未勾选时批量启禁置灰，勾选唯一已配置项后两项均可用，下拉外观复用 BatchDropdown；此次只验证菜单状态，未执行配置写入。

批量交互调整：默认不传 rowSelection，不显示勾选框；通过 BatchDropdown 的 isCheck/selected 契约，选择批量启用或禁用后再显示勾选框和执行按钮，未选择项时执行按钮禁用，重置退出并清空选择。启用全部已配置文档仍直接执行，无需进入勾选模式。

管理表格仅已配置项显示预览；禁用不清除正文，因此仍可预览。未配置项只显示配置操作，编辑抽屉的草稿预览保留。

最终交互验收：默认 0 个勾选框，仅已配置项显示预览；选择批量禁用后显示勾选框，未选择时执行按钮禁用，勾选后可用，重选退出后恢复 0 个勾选框。真实产品分组已显示三种设备类型属于“产品 / 新增、编辑”，同步缓存属于“产品 / 列表”；左树分组和已有配置身份保持不变。管理 10 项及 core helper 13 项测试通过，未操作实际启禁。

交付复核（2026-11-17）：公共帮助 13 项、页签溢出 17 项、认证管理/概览/文档中心 32 项、设备接入/地图 26 项、设备详情/批量操作 31 项、告警 200 项、网关引导 45 项、录像来源 4 项、空间 62 项，共 430 项定向回归通过。六模块联合生产构建通过（1 分 14 秒），命令为 `pnpm --config.verify-deps-before-run=false -F jetlinks-web-core build --outDir /private/tmp/jetlinks-document-help-delivery-build -- --module-name authentication-manager-ui,device-manager-ui,edge-master-ui,jetlinks-ai-ui,jetlinks-media-ui,jetlinks-space-ui`。六模块启动注册共 100 个点位，code/key 无重复，三语标签键均存在；补齐了设备公式点位的日文标签。认证模块 `pnpm --config.verify-deps-before-run=false exec vue-tsc --noEmit -p modules/authentication-manager-ui/tsconfig.json --pretty false` 仍有 542 项诊断，文档管理、公共帮助及注册文件无诊断；其他模块完整类型检查未重跑。当前工作区包含其他本地模块与依赖改动，联合构建不能代替干净检出的 CI。未配置独立 lint 脚本，新点位真实悬停未逐项验收，保持 Draft。线上 JSON 写回方案尚未实施，当前仍使用既有系统配置 Map。

同步 `2.20` 后公共帮助/页签 30 项与认证 32 项复验通过，认证目标生产构建通过（34.86 秒）；最终认证及关联 core 类型检查仍有 543 项诊断，文档管理/帮助/注册文件无诊断。core 新增的 `vue-clipboard3@^2.0.0` 已与 dompurify 一并锁定，构建使用既有 pnpm 缓存补齐本地依赖链接。根冻结锁安装检查被 `origin/2.20` 已存在的根清单与锁文件不一致阻断；额外的平台设置测试宿主缺少 fieldRegistry 替身，未作为本批通过证据。保持 Draft，待修复基线依赖与测试宿主后重跑。

交付引用：公共帮助 [Web Core #243](https://github.com/jetlinks-v2/jetlinks-web-core/pull/243)（`e0909c2`）；认证 [#165](https://github.com/jetlinks-v2/authentication-manager-ui/pull/165)（`f6e8c99`）；设备 [#404](https://github.com/jetlinks-v2/device-manager-ui/pull/404)（`96b6e824`）；空间 [#100](https://github.com/jetlinks-v2/jetlinks-space-ui/pull/100)（`91b8e1d`）；网关 [#57](https://github.com/jetlinks-v2/edge-master-ui/pull/57)（`124ba67`）；算法 [#221](https://github.com/jetlinks-v2/jetlinks-ai-ui/pull/221)（`c2d85fd`）；视频 [#184](https://github.com/jetlinks-v2/jetlinks-media-ui/pull/184)（`dc87b4e`）。上述 hash 为各仓库实现提交，后续仅回填交付引用。本批仅交付各子模块代码，不提交聚合仓库的子模块指针 PR。全部为目标 `2.20` 的 Draft PR，先集成公共能力再集成消费者。

## 系统页面按钮权限与查看按钮数据补齐

- 目标与影响范围：补齐运行时 `runtime-ui/modules/authentication-manager-ui` 中角色管理、组织管理的按钮权限控制，以及数据字典、日历维护、文档管理的菜单“查看”按钮权限数据；不改 `ui/` 与后端代码。
- 关键代码引用：
  - `views/system/Role/RoleLeft/index.vue`：角色分组“新增分组 / 编辑 / 删除”按钮分别补充 `system/Role:add`、`system/Role:update`、`system/Role:delete`。
  - `views/system/Department/components/LeftTree.vue`：底部“新增”下拉触发器改为 `j-permission-button`（`system/Department:add`），并在无 `add` 权限时禁用下拉菜单（同步拦截批量导入）。
  - `baseMenu.json`：为 `system/Dictionary`（`dictionary:query`）、`system/Calendar`（`calendar-manager:query`）、`system/DocumentManagement`（`system_config:query`）补充 `view`（查看）按钮；为 `system/Role` 的 `add / update / delete` 按钮补齐对应 `role-group` 权限声明。
- 验证结果与剩余风险：
  - 定向测试 `node --test tests/systemButtonPermissions.test.mjs tests/documentManagement.test.mjs tests/systemRoleApplications.test.mjs` 54/54 通过（覆盖 SFC 模板编译与权限属性断言、菜单 JSON 按钮结构断言）。
  - `vue-tsc --noEmit -p modules/authentication-manager-ui/tsconfig.json --pretty false`：`RoleLeft/index.vue` 无诊断，`LeftTree.vue` 修改行无新增诊断（仅保留 28/207/275 行既有类型诊断）；`git diff --check` 通过；未配置独立 lint 脚本。
  - 生效提醒：已部署环境需在菜单管理执行一次菜单同步，角色授权树才会显示新增的“查看”按钮权限；浏览器真实账号交互待验收。
  - Git commit / PR：pending。

## 运行时应用模板页（`/infrastructure/app-template`）标准页面规范改造

- 目标与影响范围：按确认原型与当前版本 `DESIGN.md` / `标准页面规范.md` / `css规范.md` 重构运行时应用模板管理列表页与新增弹窗，归属 `runtime-ui/modules/authentication-manager-ui`；不修改 `ui/`、`jetlinks-web-core`、`baseMenu.json`、独立详情子页 `Template/Save` 或后端接口契约。
- 关键代码引用：
  - `index.ts`：`getContentPanelOverrides()` 声明 `'application-center/Template': { padding: 0 }`。
  - `api/application-center/applicationTemplate.ts`：`queryApplicationTemplates` 透传可选 `{ signal }` 支持 `ProTable` 取消过期请求。
  - `views/application-center/Template/index.vue`（238 行）、`template-list.less`、`useApplicationTemplateList.ts`：采用 `<FullPage flex transparentBackground>` + `ResponsiveToolbar`（`ConditionFilter` 受控草稿与路由 `q` 编解码回显、唯一主按钮 + 刷新按钮）+ `ProTable(mode="TABLE")`；移除外层 `<a-spin>` 与页内冗余 `h2` 标题，补齐加载骨架 / 报错可重试（不落空态）/ 无数据与筛选无结果四态互斥；首列合并为「`IconValueView` + `EntityNameLink` + 等宽编码复制」双行身份列（整表 5 列并支持横滚与固定操作列），状态列改用无边框 `StatusTag`（`enabled -> success`、`disabled -> disabled`，优先展示枚举 `text`），操作列删除项补 `TableActionsItem separated`，启停与删除接入受控 `JlConfirmDialog`（含防重锁、HTTP 200 `success: false` 判败与目标名称提示）；`provider` 筛选对齐 `application-center/Template:application-types` 隐藏扩展点。
  - `views/application-center/Template/components/ApplicationTemplateCreateDialog.vue`（268 行）、`ApplicationTemplateIconEditor.vue`（73 行）、`useApplicationTemplateCreate.ts`、`useApplicationTemplateMedia.ts`：固定 `:mask-closable="false"`、响应式宽度与 4K 高度安全、头部语义图标块、名称/编码双列网格；新增提交补齐纯空格与隐藏语言名称长度校验、权限复核、`generation` 会话代次隔离及 HTTP 200 `success: false` 判败保留草稿；样式统一 `<style scoped lang="less">` 与核心语义 Token，`onlyMessage` 迁至 `@jetlinks-web-core/utils`。
  - `locales/lang/{zh,en,ja}.json`：补齐双行身份列头、编码复制提示与带模板名称的启停/删除确认三语文案。
- 验证结果与剩余风险：
  - 单元测试：`node --test tests/applicationTemplateListPermissions.test.mjs tests/applicationTemplateBasicInfo.test.mjs tests/applicationTemplateApiGrants.test.mjs tests/applicationTemplateMenuConfig.test.mjs tests/applicationTemplateParameters.test.mjs tests/applicationTemplateSignature.test.mjs tests/applicationTemplateMenuPreview.test.mjs` 共 98/98 通过。
  - 静态与类型：`locales/lang/{zh,en,ja}.json` 解析与 `git diff --check` 通过；`pnpm exec vue-tsc --noEmit -p modules/authentication-manager-ui/tsconfig.json --pretty false` 仍有 679 项工作区既有诊断，本次改动文件无新增诊断（`applicationTemplate.ts` 仅余未改动行 170/173 既有诊断）；工作区与模块未配置独立 lint 脚本。
  - 生产构建：`pnpm -F jetlinks-web-core build --outDir /tmp/jetlinks-app-template-redesign-build -- --module-name authentication-manager-ui` 通过（8.65 秒）。
  - 待验证风险：真实登录环境下的浏览器视觉与交互（`960px` / `1440px` / `2K` / `4K`、浅/暗主题、中英日三语、真实接口增删改启停）尚待页面验收；`ui/` 运营端同模块未同步修改。
  - Git commit / PR：pending。
