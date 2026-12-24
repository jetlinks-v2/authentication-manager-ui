# 第三方登录后续待办

当前页面已复用应用管理 `/application` 接口，支持管理当前登录页使用的微信公众号、钉钉和通用 OAuth2 SSO 应用，登录图标通过应用的 `logoUrl` 保存。企业微信、微信开放平台网站应用、小程序、组织同步和独立登录页展示开关不属于当前登录方式，页面不展示这些入口。

## 应用第三方登录选择 OAuth2 或 OIDC（M，前端已实现，待联调）

「系统设置 → 开放与集成 → 第三方登录」新增抽屉并列提供 OAuth2、OIDC、微信公众号和钉钉。新建时切换方式只保留名称，编辑时锁定方式。`components/ConfigDrawer.vue`、`components/ProviderFields.vue`、`methodIcons.ts` 和 `../../../locales/lang/{zh,en,ja}.json` 承载交互、图标和文案。OAuth2 保留用户标识映射和自定义参数回调，OIDC 使用固定回调。

`../../../api/system/thirdPartyLogin.ts` 与 `model.ts` 按 `sso.configuration.type` 区分 `third-party` 应用，复用 `/application`、列表筛选和计数。列表不回显密钥和默认密码。OIDC 默认自动发现，签发方须为 HTTP(S) 地址；关闭发现后签发方非空即可，需手填授权、Token 和 JWKS 地址，启用获取用户信息时还需填写用户信息地址。授权范围须包含独立的 `openid`。客户端支持 Basic、表单 POST 和无密钥；编辑保留其他配置，按 `useSharedClient` 读写共享或独立客户端，已有密钥引用时留空保留、输入新密钥则替换。

2026-12-24 本地验证（模块基线 `a0d78d8`）：

- 在 `ui/modules/authentication-manager-ui` 执行 `node --test tests/thirdPartyLoginModel.test.mjs tests/thirdPartyLoginForm.test.mjs tests/thirdPartyLoginAuthLink.test.mjs tests/thirdPartyButtonPermissions.test.mjs tests/accountBinding.test.mjs`：54/54 通过。`node --test tests/thirdPartyLoginMenu.test.mjs`：4/6 通过，原有两项失败不变（owner 为 `iot` 而非 `cloud`，`system/Apply` 父节点未匹配 `application-center`）。
- 在 `ui` 执行 `pnpm --config.verify-deps-before-run=false check:ui-style -- --files modules/authentication-manager-ui/views/system/ThirdPartyLogin/components/{ConfigDrawer,ProviderFields}.vue`：2/2 通过。`node --input-type=module` 调用 `vue/compiler-sfc` 编译两份 SFC 通过；`JSON.parse` 与键集比对通过，三语 `ThirdPartyLogin.*` 各 100 键（各新增 12），其他业务原有键差异未改动。
- 在 `ui` 执行 `./node_modules/.bin/vue-tsc -p modules/authentication-manager-ui/tsconfig.json --noEmit --pretty false`：模块检查未通过，改前与构建后均为 543 条非本功能诊断，`ThirdPartyLogin` / `thirdPartyLogin` 为 0。`pnpm --config.verify-deps-before-run=false -F jetlinks-web-core build -- --module-name authentication-manager-ui`：构建通过（12.92 秒）。构建会清理 `dist`，类型检查与构建需串行运行。

待确认菜单交付宿主及目标认证服务的 OIDC 装配，实际登录、回调和持久化尚未联调。未变更团队企业登录、旧应用表单、菜单、权限或后端。普通 OAuth2 的 Basic 换码和用户信息请求定制仍需另行配套后端，不能通过选择 OIDC 替代。

## OAuth2 自定义参数回调

运行时「第三方登录 → OAuth2」在回调地址上方提供“开启自定义参数回调”。`components/ConfigDrawer.vue` 和 `model.ts` 通过现有 `/application` 接口读写布尔字段 `sso.configuration.oauth2.customCallbackParams`，新建默认关闭，旧记录缺字段时按开启回显。页面复制的始终是登记用的固定地址。

上线时先将包含新版 `application-component` 的运行时认证服务与 `runtime-ui` 的 `authentication-manager-ui` 一起升级。严格匹配回调地址的存量应用需手动关闭开关、保存并重新发起授权。关闭时 `ThirdPartyApplication` 使用固定回调地址，开启时附加动态 `_param`。两种模式都要求第三方原样返回标准 `state`，授权与换令牌使用相同的 `redirect_uri`。微信、钉钉、CAS、独立身份源和权限不变。

本地验证通过 36 项模型、表单、授权链接和权限测试，三语资源与模块生产构建通过。Chrome 使用实际抽屉表单、保存逻辑和模拟接口确认旧配置开启、关闭保存、再开启保存及两次重新打开的回显，登记地址保持固定。后端组件 102 项测试通过。未部署到 33.61，真实第三方授权仍待联调。

工作区未配置 lint 脚本。在 `runtime-ui` 重跑 `./node_modules/.bin/vue-tsc -p modules/authentication-manager-ui/tsconfig.json --noEmit --pretty false` 的 490 项诊断与修改前完全相同，第三方登录文件无诊断。模块内 `node --test tests/thirdPartyLoginMenu.test.mjs` 通过 4/6，已有断言期望登录菜单归属为 `cloud`（实际为 `iot`）和 `system/Apply` 父节点为 `application-center`（未取到）。本次未改菜单或菜单测试。

## 类型快捷筛选布局

目标与范围：运营端 `ui/modules/authentication-manager-ui` 的管理员通过搜索和类型筛选查找登录配置，列表和类型数量沿用当前 `/application` 数据。将 `views/system/ThirdPartyLogin/index.vue` 的左侧类型栏移至搜索右侧、新增按钮左侧；参考设备列表状态筛选的 `a-button-group`，展示微信、钉钉、OAuth2 及数量，重复点击当前类型恢复全部。列表使用完整内容宽度。

实施：移除左右分栏，保留 `FullPage`、`ConditionFilter`、现有表格、空态和配置抽屉；只在 `index.vue` 与 `index.less` 调整组合和布局，不修改接口、菜单、权限或运行时前端。搜索框占据工具栏剩余空间，窄屏允许操作区换行。主要风险是取消类型筛选及搜索组合回归；验证样式门禁、第三方登录现有测试、模块构建与页面布局。

验证：`pnpm --config.verify-deps-before-run=false check:ui-style -- --files modules/authentication-manager-ui/views/system/ThirdPartyLogin/index.vue modules/authentication-manager-ui/views/system/ThirdPartyLogin/index.less`、Vue SFC 脚本与模板及 LESS 编译、`git diff --check` 通过。隔离浏览器加载实际页面模板、Ant Design Vue、现有 hook 和模型，替换 API、搜索输入、抽屉及页面壳；确认 1362px 宽度下搜索、类型、按钮的顺序和对齐，类型数量、类型与关键词组合筛选、重复点击恢复全部、新增沿用所选类型及 760px 换行通过。完整系统中的真实搜索控件和页面壳仍待联调验证。

模块内 `node --test tests/thirdPartyLoginModel.test.mjs tests/thirdPartyLoginMenu.test.mjs` 为 14/15 通过；唯一失败是未修改的菜单测试期望父节点 `application-center`，现有 `baseMenu.json` 为 `platform/settings`。从 `ui/` 执行 `pnpm --config.verify-deps-before-run=false -F jetlinks-web-core build -- --module-name authentication-manager-ui` 被工作区缺失 `vite-plugin-mkcert` 阻断；`pnpm --config.verify-deps-before-run=false exec vue-tsc --noEmit -p modules/authentication-manager-ui/tsconfig.json --pretty false` 有其他文件的 775 项诊断，第三方登录目录无诊断。工作区依赖和类型错误修复后需重跑以上构建及类型命令；未配置 lint 脚本。

## 顶部与左栏样式对齐

已局部修正本目录 `index.vue` 与 `index.less`：参照产品管理页移除列表上方的独立标题，使用 `EqualHeightColumns` 默认等高布局及 `15rem` 左栏，避免 `height="auto"` 使分隔线只随短列表延伸；登录方式标题使用同款字号、字重和行高，选项统一为 `2.5rem` 行高并对齐图标、计数间距，右侧工具栏从内容顶部开始。继续复用 `QuickFilterSidebar`、`ConditionFilter` 及原表格，未新增分类搜索或改变筛选、计数、配置、启停与删除逻辑，未修改公共组件。样式改为页面级 scoped 引用，移除空分组标题占位，保留现有折叠组件定位。

实际页面的顶部对齐、左栏分隔线及折叠效果待现有运行环境人工验收。

## 操作列图标按钮

`runtime-ui/modules/authentication-manager-ui/views/system/ThirdPartyLogin/index.vue` 的编辑、删除入口使用 `j-permission-button` 与 `EditOutlined` / `DeleteOutlined`，通过 `tooltip.title` 复用既有国际化文案，并为图标提供中文可访问名称。保留编辑回调、删除确认和已启用时禁止删除的限制，不调整接口、菜单或授权规则；9200 端口对应运行时开发服务，本次仅修改该前端模块。

验证：本地 `http://localhost:9200/#/system/third-party-login` 已确认图标渲染、编辑及删除的悬停提示、中文按钮名称和启用记录的删除禁用状态；未保存配置、启停或删除真实记录。模块生产构建 `pnpm --config.verify-deps-before-run=false -F jetlinks-web-core build -- --module-name authentication-manager-ui`（42.45 秒）、最终 Vue SFC 脚本与模板编译及 `git diff --check` 通过，页面 233 行。模块与工作区未配置 lint 脚本；`pnpm --config.verify-deps-before-run=false exec vue-tsc --noEmit -p modules/authentication-manager-ui/tsconfig.json --pretty false` 仍有其他文件的 617 项诊断，第三方登录目录无诊断。完整类型检查尚未通过，清理工作区类型错误后需重跑同一命令。

## 应用管理兼容入口

`system/Apply` 保留全部应用的管理能力，方便尚未提供第三方登录菜单的环境继续查看和编辑微信等已有配置。入口为 `views/system/Apply/index.vue`：列表直接使用 `getApplyList_api`，保留搜索、排序和分页参数，不强制追加 `provider=third-party`。后端沿用通用 `POST /application/_query/`，新增应用仍默认第三方类型。

验证：`node --test tests/thirdPartyLoginMenu.test.mjs tests/thirdPartyLoginModel.test.mjs` 共 15 项通过，Apply 的 Vue SFC 脚本及模板编译、`git diff --check` 通过。未执行全量构建或类型检查；需要完整构建时从 runtime-ui 执行 `pnpm -F jetlinks-web-core build -- --module-name authentication-manager-ui`。线上微信配置回显待部署后验证。

## 安全与兼容

第三方登录配置抽屉（`components/ConfigDrawer.vue`）关闭时应直接丢弃未保存的草稿，不弹出浏览器二次确认。修复范围仅限该抽屉：移除关闭时的 `window.confirm` 和草稿快照，保留关闭事件、草稿重置与保存逻辑；验证新建和编辑、修改前后关闭及重新打开恢复原配置。

验证：临时行为脚本在修复前复现浏览器确认调用，修复后新建 / 编辑 × 未修改 / 已修改的 4 种场景全部通过，关闭仅发送状态事件且重新打开恢复原配置；Vue SFC 脚本和模板编译通过。既有第三方登录测试 15 项、模块生产构建（31.87 秒）及 `git diff --check` 通过。模块没有 lint 脚本；从 runtime-ui 执行 `pnpm exec vue-tsc --noEmit -p modules/authentication-manager-ui/tsconfig.json` 被工作区其他文件的 605 项诊断阻断，第三方登录目录没有诊断。私有化环境中的关闭按钮、取消按钮、遮罩及 Escape 实际点击仍待页面回归。

- [ ] 后端补充 Secret 加密存储、脱敏回显和“留空保持原值”的更新语义；当前详情接口仍按既有行为返回完整配置。
- [ ] 核对应用管理权限在第三方登录菜单下的授权方式，避免只有菜单权限但没有 `/application` 资源权限。
- [ ] 确认单个环境应用数量可能超过 1000 条时的服务端筛选或分页策略。

## 登录验证

### 自动创建用户与默认密码修复

当前行为：配置抽屉开放 `sso.autoCreateUser` 与 `sso.defaultPasswd`。新建默认开启自动创建；编辑按实际值回显，历史缺失开关按后端默认值关闭处理。开启时默认密码和默认角色必填；密码沿用旧应用表单的 8～64 位、包含大小写字母与数字且不含空白字符的校验。关闭时不校验建号字段，不主动清空密码、前缀、角色或组织。默认密码只在编辑详情中回显，不进入列表展示模型；取消或关闭会丢弃草稿。

范围与入口：仅修改运行时 `runtime-ui/modules/authentication-manager-ui` 的 `components/ConfigDrawer.vue`、`components/UserCreationFields.vue`、`model.ts#fromApplication/toApplicationPayload` 及对应文案/测试。复用 `api/system/thirdPartyLogin.ts` 已有字段与 `/application` 接口。后端 `ApplicationEventHandler#autoCreateSsoUser` 保持原实现：有配置密码则使用配置值，未配置时仍随机生成 16 位密码。本次不修改后端、运营端 `ui/`、接口、字段、菜单、权限、登录协议、个人中心绑定或已有用户密码。

历史数据边界：用户手动清理历史错误数据，本次不操作数据库。原有空密码配置继续沿用后端随机密码兜底；在新页面新增或编辑且开启自动创建时，需人工填写默认密码后保存。更新默认密码只影响未来自动创建的用户，不重置已有账号密码。

角色分配时机：首次未绑定用户登录、应用开启自动创建且请求未明确禁止时，后端读取当时的 `sso.roleIdList/orgIdList`，经 `UserDetailService#saveUser` 创建账号并绑定角色/组织。已绑定用户再次登录、主动绑定已有账号均不重新分配；修改应用默认角色/组织不回写已有 SSO 用户。API 服务集成账号使用 `ApplicationEventHandler#saveApplicationUser` 的独立应用保存同步逻辑，不能与 SSO 默认角色规则混用。

修复分支：前端为 `codex/fix-third-party-login-user-creation`，从本次拉取的 `origin/2.20`（`0de2f962fe3b`）创建。后端此前创建的同名分支保持 `d3cbe1015111`，本次代码和新增测试改动已撤回，无后端差异。原文档中心/文档搜索分支的无关改动已单独保全，未带入修复；本次仅保留 9 个前端文件，未提交或推送。

验证结果：

- 模型断言在修复前复现关闭状态被强制开启、密码不能回显/保存；修复后 `node --test tests/thirdPartyLoginModel.test.mjs tests/thirdPartyLoginForm.test.mjs tests/accountBinding.test.mjs` 21 项通过。抽屉测试使用真实 Ant Form 的字段注册和校验，覆盖空/弱/超长密码拒绝、人工密码提交、关闭后解除必填、配置保留及取消重开；省略 DOM 动画，输入与选择器使用事件替身。
- 最新基线的模块构建 `pnpm --config.verify-deps-before-run=false -F jetlinks-web-core build -- --module-name authentication-manager-ui` 通过（38.15 秒）；三种 locale JSON 与 `git diff --check` 通过。抽屉/局部组件为 261/71 行。真实运行页面 `192.168.32.183:9200/#/system/third-party-login` 已确认新增抽屉显示自动创建开关、默认密码框及说明，未提交真实配置或进行第三方扫码。
- `pnpm --config.verify-deps-before-run=false exec vue-tsc --noEmit -p modules/authentication-manager-ui/tsconfig.json --pretty false` 仍有 577 条工作区诊断，第三方登录修改文件无诊断。工作区无独立 lint 脚本。额外菜单回归 5 项通过、1 项失败：旧测试要求 `system/Apply` 位于 `application-center`，与当前菜单定义不符；测试及 `baseMenu.json` 均与远程基线一致，本次未改。
- 后端代码与基线一致，不交付后端变更或对应新增测试。前端生产代码未因范围收敛再次修改，复用上述 21 项回归及构建证据。
- 未解决的独立风险：本地依赖下 `SignatureBasedToken.validate` 读取被提前释放的 ByteBuf，主动绑定签名测试在原代码和修改后均失败。本次不修改签名/反序列化逻辑，真实主动绑定的端到端验收未完成。复现与原始日志保存在 `/private/tmp/third-party-sso-binding-reproduction.md`、`/private/tmp/ApplicationSsoUserCreationWithBindingReproductionTest.java`、`/private/tmp/third-party-sso-backend-red.log` 和 `/private/tmp/third-party-sso-backend-green.log`。

- [ ] 在真实环境验证微信公众号、钉钉和 OAuth2 的授权跳转、回调、身份绑定及异常处理。
- [ ] 验证禁用应用会从 `GET /application/sso/_all` 登录入口列表移除。
- [ ] 后端提供企业微信 provider 后，再评估是否恢复企业微信配置入口。

## 登录日志与审计

- [ ] 定义登录成功、失败、绑定及关键配置变更的审计事件、敏感字段脱敏与保留策略。
- [ ] 联调登录日志查询权限、筛选、展示与异常追踪，验证不会记录令牌或 Secret。

## 业务平台外部单点授权链接与绑定引导计划（L）

1. **目标**：在运行时「第三方登录」列表操作列新增「复制授权链接」入口，供外部业务平台跳转使用；用户点击该链接单点登录后，根据配置决定静默登录/自动建号或走已有账号绑定（现代样式），完成后直接携带项目 `code` 引导进入运行时首页（或回跳外部 `redirect`），不展示项目选择。
2. **影响范围与 owning module**：
   - `runtime-ui/modules/authentication-manager-ui`：`views/system/ThirdPartyLogin/{index.vue,components/ConfigDrawer.vue}`、共享剪贴板工具、三语 `locales/lang/{zh,en,ja}.json` 及相邻单测；
   - `runtime-ui/jetlinks-web-core`：`src/router/{basic.ts,login-session.ts}`（公开授权入口 `/sso/authorize/:appId?` 及白名单放行）、`src/views/sso/authorize/index.vue`（承接发起与授权完成入项目会话）、`src/views/account/center/bind/index.vue`（升级现代样式、结构化解析参数、从 `redirect` / `pCode` 解析项目 `code` 并携带 `X-Tenant-Domain` 请求与写回项目运行态存储）、`src/api/{system/bind.ts,login.ts}` 及相邻测试/三语文案。
3. **明确不做什么**：不修改运营端 `ui/`、不修改后端 `authentication-manager` / `modules/jetlinks-saas`、不在运行时添加自助注册流程、不新增项目选择或团队选择界面、不改动与本次无关的个人中心其他页签、不擅自 `git commit` 或 `git push`。
4. **实施步骤**：
   - 抽取 `ThirdPartyLogin` 剪贴板复制工具（HTTP 降级），在 `ThirdPartyLogin/index.vue` 操作列新增「复制授权链接」按钮（仅 `enabled === true` 时可用，不受 `showOnLogin` 限制）。使用 `createCurrentRuntimeHref('/sso/authorize/' + encodeURIComponent(id))` 生成运行时路径，再补全为绝对 URL；
   - 在 `jetlinks-web-core` 注册 `/sso/authorize/:appId?` 公开入口（`deferSessionBootstrap: true`）并加入 `isAuthorizationEntryPath`。路径参数可选，用于兼容旧链接的 `appId` 查询参数，并在两处均缺参时显示提示；新生成的链接只使用路径参数。进入时结合 `appId`、当前 `projectCode`（及可选外部 `redirect`）构造回调回跳目标并跳转 `${getRequestBaseApi()}/application/sso/{appId}/login?browserHandoff=true&redirect=...`（保留后台 `autoCreateUser` 配置原语义）；回跳完成时从 `LocalStore` 读取 `token-set.html` 写入的 `X-Access-Token` 并按 `projectCode` 写入 `setProjectStorage`，随后直接进入当前项目运行时（或外部合法 `redirect`）；
   - 将 `account/center/bind/index.vue` 改造成现代卡片式登录/绑定页（复用 `LoginPageLayout` / Ant Design 现代布局与主题 token），用结构化参数读取 `code`/`redirect`/`appId` 并解析目标 `projectCode`，在 `applicationInfo`、`codeUrl`、`encryptionConfig`、`authLogin`、`bindAccount` 中透传项目 `X-Tenant-Domain` 与项目 Token，绑定/登录成功后写入项目运行态存储并直接引导进入该业务平台运行时首页（无 `window.close()` 死循环）。
5. **风险 / 待确认点**：
   - 外部 `redirect` 仅在显式传入且为合法 `http(s):` URL 时透传跳转，防止开放重定向；未传时默认进入当前项目运行时首页；
   - 依赖运行时网关 `/api/token-set.html` 与 `paths.sso-bind` 配置可用；实际微信/钉钉/OAuth2 跨端回调与页面样式需在 9200 真实环境联调确认。
6. **验证方式**：`runtime-ui/modules/authentication-manager-ui` 与 `runtime-ui/jetlinks-web-core` 相关 `node --test`、SFC/样式检查、目标文件 `vue-tsc`、`authentication-manager-ui` 联合生产构建及 `git diff --check`。
7. **第三方登录列表实现（A）**：`index.vue` 的「复制授权链接」按钮、提示和点击处理仅在 `record.enabled === true` 时允许复制，不受 `showOnLogin` 限制。`authLink.ts` 的 `createAuthorizationUrl` 将记录 `id`（不是第三方平台凭据 `appId`）编码为单个路径段，不再使用 `appId` 查询参数。项目路径示例为 `/project-one/#/sso/authorize/login-1`，standalone 安装路径示例为 `/install/#/sso/authorize/login-1`。列表与 `components/ConfigDrawer.vue` 共用 `clipboard.ts`，HTTP 环境或剪贴板权限被拒绝时降级为选区复制；抽屉仍复制回调地址。
   - **路径参数调整后 A 自测**：在 `runtime-ui/modules/authentication-manager-ui/` 执行 `node --test tests/thirdPartyLoginAuthLink.test.mjs`，**8/8 通过**。项目和 standalone 两种部署均验证了复制的完整地址；记录 `id` 中的 `/`、`&`、`#` 分别编码为 `%2F`、`%26`、`%23`，只编码一次，保留在同一个路径段中。
8. **路径参数调整后的统一验证结果**（命令从 `runtime-ui/` 执行）：
   - `node --test` 定向测试 **130/130 通过**；扩展测试 **351/355 通过**。4 项失败与调整前完全相同：第三方登录菜单 `owner` 实际为 `iot` 而非 `cloud`、`system/Apply` 不在 `application-center` 下、个人中心 `basicInfoView` 的 `preventDefault` 测试替身问题、中文资源 `duplicate: query`。
   - 工作区无 `check:ui-style` 脚本。Vue SFC 脚本、模板和样式编译 **5/5 通过**，JSON 文件校验 **6/6 通过**，中、英、日三语新增键对齐检查通过。
   - `./node_modules/.bin/vue-tsc -p <目标>/tsconfig.json --noEmit --pretty false` 全量类型检查均退出 `2`。`jetlinks-web-core` 有 260 项诊断，`modules/authentication-manager-ui` 有 490 项诊断，目标文件 0 项诊断。两份日志分别与改用路径参数前的对应日志逐字节一致。
   - `pnpm --config.verify-deps-before-run=false -F jetlinks-web-core build -- --module-name authentication-manager-ui` 生产构建退出 `0`，共 9179 个模块，耗时 8.29 秒。两个仓库均在 `2.21` 分支，`git diff --check` 均通过。
   - **未验证**：未进行真实第三方联调，微信、钉钉、OAuth2 的实际授权回调、账号绑定与最终跳转仍待验证。
