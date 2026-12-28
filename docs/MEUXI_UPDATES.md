# Meuxi 小秘书更新记录

2026-12-26 · `myapi666/rose-panel-bot` · `main` 已从 `f3fa3f2` 快进至 `343681e`（上游 v2.6.1）。

**发布基线**　本次更新以 `343681e` 为起点，记录本轮定制改动、本地验收和发布核对事项。用户已授权提交、推送和部署。实际发布状态以 GitHub 的 `main` 分支和 Cloudflare 生产版本为准。

## 访客界面与旧配置

- 保留访客原布局。名片底部署名仍受 `showPoweredBy` 开关控制，分享海报署名单独绘制。默认显示名为 SoParse，名片和海报签名为 `Made with Meuxi 🌹`，分享文件名为 `meuxi-card.png`。
- 默认站点为 [SoParse](https://soparse.com/)、[探宝猫](https://so.soparse.com/) 和 [蹲货喵](https://vps.meuxi.com/)。
- 教程和默认 GitHub 入口直达[本仓库 README](https://github.com/myapi666/rose-panel-bot/blob/main/README.md)。三语 README、GitHub 赞助配置和联系模板已更新，保留后台上游反馈、版本检测和 MIT 归属。
- 在内存中匹配旧示例，访客视图仅过滤已知旧推广，保留自定义内容和私人书签隔离。未写入生产 KV 或 D1。
- 启动缓存前缀改为 `rose_panel_boot_meuxi_v2:`，避免首次加载闪现旧品牌。

## 管理员赞助设置

面板内的赞助入口仍仅在管理员设置中显示。本地版从原来的两项调整为四项，收款资料来自 [SoParse 打赏页](https://soparse.com/donate)。

- [爱发电](https://ifdian.net/a/soparse) 和 USDT（仅 TRC20）。
- 微信、支付宝分别使用原图 `web/public/tip-wx.webp` 和 `web/public/tip-zfb.webp`。

## 上游同步

- 北京时间每天 08:00 和 20:00 定时同步（每 12 小时一次）、GitHub 手动触发和管理员接口 `/api/admin/update/sync` 共用 `.github/workflows/sync-upstream.yml`。
- 目标分支为 `main`，令牌需对目标仓库拥有 Actions 读写权限。保留对原上游 `mango0114/rose-panel-bot` 的检测。
- 合并后先校验，通过后仅执行一次普通推送。遇到冲突或检查失败时停止并人工审查，禁止直接合并绕过检查。

## 本地验收记录

- `git diff --check` 通过。`npm test` 曾触发默认 5 秒超时，最终 417/417 通过。`npm test -- --testTimeout=30000` 也通过。
- `npm run build` 成功，提示部分产物超过 500 kB。
- Playwright 本地模拟覆盖访客界面、社交入口、双语教程、分享海报、旧缓存和管理员收款展示。
- 在隔离暂存区模拟 20 个工作流场景，放行 2 个、拦截 18 个。未在线上运行 GitHub Actions。

## 发布核对

1. 升级前的 Cloudflare 生产版本为 `92c107be-4850-4aa0-b7ff-c9db5a7addd8`，供后续回查。
2. 发布前首次交接时，本轮改动仅在本地，尚未提交、推送或部署，当时仍待授权。远端同步流程当时直接合并上游。本次未修改 GitHub About 元数据，记录时该链接仍指向原作者机器人。
3. 发布前确认两张收款图和本记录已纳入发布范围，对照原设计复核管理员四项收款方式及旧配置。发布后核对 Cloudflare 原有绑定是否保持不变，检查线上 `/health` 响应和静态资源加载情况。
4. Telegram 和微信待真机核验。分别以 Telegram 普通用户和管理员身份检查访客入口及收款可见性。微信扫码只需核对结果，无需付款。

## 2026-12-26 晚间 · 蹲货喵

- 从个人面板的「蹲货喵」、私聊 `/vps` 或 [小秘书启动链接](https://t.me/meuxibot?start=vps) 进入。后台导航排序支持该页签。旧排序保留原顺序，将新入口追加到末尾。
- 面板通过 `GET /api/vps/stock` 读取公开库存。最近补货最多列出过去 24 小时内仍有货的 8 个套餐。正常快照缓存 30 秒，前台每分钟刷新。目录或事件流异常或超过 15 分钟未更新时，保留汇总并提示延迟。
- 订阅仍由 [蹲货喵账户](https://vps.meuxi.com/account/) 管理，通知由 [蹲货喵机器人](https://t.me/DunHuoMiaoBot) 发送。面板只访问公开快照，网站独立校验登录。
- 上游同步每次都检查品牌、赞助及蹲货喵入口。GitHub Actions 的成功状态代表仓库同步检查通过，生产版本请核对 Cloudflare 的部署记录。
- 若要撤回本次接入，在 Cloudflare 的 `rose-panel-bot` 部署记录中回滚至白天的 `fa4e101` 版本，再按该版本的 `buildBotCommandSets` 恢复普通和管理员私聊命令。仓库用对应提交的 revert 保持一致。本次接入无需迁移 KV、D1 或原站订阅。

## 2026-12-27 · 每日小报

- 小秘书「小站」的公开条目 `site-60s` 直达 [每日小报](https://bot.xibot.top/60s/)。默认值在 `src/worker/config.js`。已有站点由 `TOPIC_MAP` 的 `config:panel` 管理，保留用户排序、私有站点和其他设置。旧分享链接 `https://xibot.top/60s?date=YYYY-MM-DD` 由 `xibot-home` 转到面板小报，保留日期。
- 页面源文件为 `web/public/60s/index.html`。Vite 构建后同一文件位于 `dist/60s/index.html`，随 `rose-panel-bot` 的静态资源发布。翻期、复制、长图均由该页面提供，长图不包含操作栏。
- 面板 `GET /api/daily` 读取自建 60s 服务的标准 `/v2/60s` 接口。上游无需提供额外字段。入口在 `src/worker/api.js`，日期校验及保留上限在 `src/worker/daily.js` 的 `ISSUE_LIMIT`。以实际发布的最新日期为准，每天一期，含最新在内最多 30 期。缺刊不借用其他日期的新闻。第 31 期返回 HTTP 410，面板不会为它请求历史正文。
- 面板按需读取，不把小报写入 KV、D1 或浏览器存储。接口使用 `no-store`。60s 服务内存缓存的清理与面板分开，60s 服务更新后面板仍会独立执行期限校验。上游历史和用户已下载的图片不受影响。
- 同步流程 `.github/workflows/sync-upstream.yml` 保护小报源码和测试，校验公开站点、接口路由和静态资源构建路径。合并前运行 `node --test tests/daily.test.mjs`，同步阶段只检查源码和回归测试。私有发布工作流部署后核对对应版本，再检查线上页面内容、最新一期和过期链接。核验不通过时检查发布日志以及 Cloudflare 中 `rose-panel-bot` 对应的构建版本和绑定。
- 调整上限时，同时更新接口常量、日期边界测试和工作流中的期数断言。页面从面板接口读取期数。发布前执行 `npm test -- --testTimeout=30000` 和 `npm run build`，在小秘书中验证「小站 → 每日小报」、往期、复制和长图。

## 2026-12-28 · 小秘书自动发布

- 复制小报全文时附上 `https://bot.xibot.top/60s/?date=YYYY-MM-DD`。旧站只负责转发历史分享链接。
- 本仓库负责同步上游和保护定制。发布由维护者的私有部署仓库单独执行。它在北京时间每天 10:17、22:17 检查本仓库 `main`，也可手动运行。GitHub 排队可能影响实际时间。同步和发布分开核对，手动同步后如需立即上线可单独触发小秘书发布。
- 发布任务比较线上版本与本仓库提交，检查累计差异，通过后在无生产令牌的构建任务中测试和打包。独立发布任务只更新 `rose-panel-bot`，核对绑定、健康状态、页面和保留期限。遇到未知线上版本、迁移或部署配置变化时先审核。Cloudflare 的版本标注中记录发布的完整提交号。
- 面板的 30 期限制独立于 60s 服务。60s 的正式构建跟随该服务自己的 `main`，修改它的缓存策略需要在对应源码仓库维护。


## 小秘书配置与原布局恢复

- 名片和普通底栏沿用上游。蹲货喵保留在「小站」，以前的直达链接和 Telegram 私聊命令仍可访问库存页。
- 赞助区沿用原版票根、两个支付标签及底部链接卡。爱发电页签内可打开 SoParse 微信与支付宝收款码，底部「反馈与提建议」通过小秘书私聊收件。
- 「小站 → AI 客服」打开现有 SaaS 聊天。Telegram 内通过签名身份换取一次性票据。网页访客沿用 SaaS 原有登录。SaaS 管理会话和额度。小秘书的反垃圾和人工私聊不向 SaaS 转发。
- 聊天保留菜单新增 30 天。D1 定时任务清理过期聊天及对应链接，不清理 Telegram 原消息和历史 KV 备份。
- 暂无 Telegram 歌单时，原播放器可播放随站点发布的原创曲目。转发曲目后优先显示 Telegram 歌单，关闭歌单会同时隐藏内置曲目。
- 访客和管理员均可在底栏首项的「联系与社交」访问已公开的联系方式。开启社区签到时首项显示为「票根」。两个版式共用联系卡，位置在歌单上方。默认入口为项目 GitHub 与小秘书私聊。保留自定义列表和在设置里主动清空的列表。

## Telegram 旧入口兼容

- 小秘书旧 `workers.dev` 面板入口会跳转到 `https://bot.xibot.top/`。浏览器继承 Telegram 的启动片段，面板在正式域名验证身份。旧域的 Webhook 和 API 路由继续正常处理。
- 现有计划任务检查 Telegram 的私聊默认菜单。保存的站点为正式域且已启用菜单时，旧面板地址和默认按钮会更新为「个人面板」，并通过 Telegram API 回读确认。自定义地址和主动关闭的菜单保留。同步上游时运行 `node --test tests/support-ticket.test.mjs` 检查这两条路径。
