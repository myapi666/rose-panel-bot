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
