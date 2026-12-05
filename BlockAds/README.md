# BlockAds 综合去广告插件 —— 维护指南

> 本文件是这个插件的"记忆点"。任何一次新对话，只要读这个文件就能恢复全部上下文。
> **用户想更新时，只需说："更新 BlockAds 插件，先读 BlockAds/README.md"**，接手的 AI 读完本文件即可照做。

## 零、2026-12-05 按用户要求还原到 12-02 版本

**当前 `BlockAds.plugin` = commit `44b12aa` 原样，8741 行，226 条脚本。未做任何改动。**

用户明确要求回到分享对话（12-02 09:58）时的版本，故整体还原。已知该版本存在以下问题：
- 酷安脚本仍在 → 酷安可能卡在加载页
- `[Script]` 段内混入 1 条 `response.json.replace`（爱奇艺那条，11-29 引入）→ 其后 207 条脚本不生效
- 含误伤业务通道的规则（`ynuf.alipay.com`、`acs.m.taobao.com`、`w.m.taobao.com` 等）
- `lf9-cdn-tos.bytegecko.com REJECT` 仍在 → 豆包推荐直播间可能打不开

> 如需修复：`git log` 中的 `db6f424` 是「三家完整合并 + 脚本全保留、仅摘酷安 4 条」的版本。

> 演进：纯规则版 → 开屏回来了但插屏/信息流回来了；无脚本版 → 插屏/信息流没了。
> 结论：脚本必须保留。酷安卡死是**酷安脚本自身**（删 `/v6/main/init` 的 entityId 6390，导致首页 Tab 配置缺失），
> 不是脚本机制问题。因此本版保留全部脚本，只删 4 条酷安脚本改写。

原因（已确认的故障链）：原版 226 条脚本引用全部是运行时从 `raw.githubusercontent.com`
**实时下载**后执行的。国内网络拉取该域名不稳 → 每个被 MITM 的请求都要等脚本下载超时 →
表现为：App 转圈打不开（酷安）、图片加载慢/失败、支付宝小程序转圈、信息流广告失去脚本过滤、
必须整开关掉插件才恢复。这也解释了为什么反复回滚插件版本完全无效——脚本是运行时从作者仓库
拉的，跟插件里写了哪个版本无关。

脚本恢复版取舍：
- 保留：三家全部规则（3146）、本地改写（1463）、脚本（218，插屏/信息流主要靠它）
- 摘除：仅 4 条酷安脚本（唯一确认会卡死 App 的脚本）
- 剔除：会误伤 App 核心通道的规则（支付宝/淘宝/阿里小程序/飞猪/豆包核心域）
- 代价：酷安 App 内广告不再处理（但 App 能正常打开）

---

## 一、这是什么

一个合并了三个上游插件、经过去重和审计的 Loon 综合去广告插件：

| 上游来源 | 内容 | 上游地址 |
|---|---|---|
| 奶思 fmz200 blockAds | 基座：约 730 款 App 的规则/改写/脚本 | https://raw.githubusercontent.com/fmz200/wool_scripts/main/Loon/plugin/blockAds.plugin |
| 可莉 BlockAdvertisers | 广告平台域名拦截 | https://kelee.one/Tool/Loon/Lpx/BlockAdvertisers.lpx （GitHub 镜像：https://raw.githubusercontent.com/Moli-X/Tool/X/Loon/Plugin/Kelee/BlockAdvertisers.plugin ） |
| 可莉 Remove_ads_by_keli | 单 App 精细改写 | https://kelee.one/Tool/Loon/Lpx/Remove_ads_by_keli.lpx （GitHub 镜像：https://raw.githubusercontent.com/Moli-X/Tool/X/Loon/Plugin/Kelee/Remove_ads_by_keli.plugin ） |

- 合并产物：`BlockAds/BlockAds.plugin`（约 8700 行）
- 订阅地址（用户在 Loon 里用）：`https://raw.githubusercontent.com/ashun520/loon-rules/main/BlockAds/BlockAds.plugin`
- 要求 Loon ≥ 3.5.1(998)

## 二、工具脚本（都在本目录 tools/ 下）

| 脚本 | 用途 | 用法 |
|---|---|---|
| `tools/merge_plugins.py` | 下载三个上游→合并→去重→生成 BlockAds.plugin | `python3 tools/merge_plugins.py` |
| `tools/audit_merged.py` | 审计：完整性/重复/跨段冲突/语法异常 | `python3 tools/audit_merged.py` |
| `tools/fix_merged.py` | 修复已知问题（重复行、hostname 粘连、百度网盘 jq 补充） | `python3 tools/fix_merged.py` |

注意：
- `merge_plugins.py` 和 `fix_merged.py` 里硬编码了上游 URL 与路径，换上游时改这两个文件。
- `fix_merged.py` 幂等性有限：`merge_plugins.py` 会全量重建文件，`fix_merged.py` 是对重建结果打补丁。**更新流程 = merge → fix → audit 全绿 → 提交推送**。
- kelee.one 直连可能被 Cloudflare 拦，用 Moli-X GitHub 镜像下载。

## 三、更新流程（换接口/改域名/同步上游 都走这条）

### A. 同步上游（定期更新）
1. `python3 tools/merge_plugins.py` —— 拉三个上游最新版重新合并
2. `python3 tools/fix_merged.py` —— 打补丁（含百度网盘开屏 jq、hostname 粘连修复）
3. `python3 tools/audit_merged.py` —— 必须全绿（重复 0、冲突 0、异常仅 section 头假阳性）
4. git commit + push main

### B. 用户抓包新增规则（App 更新换接口后）
1. 用户提供 HAR（冷启动抓包：杀 App → 开抓包 → 重开 → 广告出现 → 停）
2. 从 HAR 提取真实响应体（注意：HAR 里 `content.encoding == "base64"` 要先 base64 解码）
3. 写规则到 `BlockAds.plugin` 对应 App 区块，jq 表达式**必须用 HAR 真实响应端到端验证**（`jq '. as $o | try (...) catch $o'` 跑一遍）
4. 跑 `tools/audit_merged.py` 确认无回归
5. git commit + push

### C. 回滚
git 历史里每一版都在，用户说"回退到上一版"就 `git revert` / `git reset` 后 push。

## 四、已沉淀的关键经验（踩坑记录，勿重犯）

详细版见仓库根目录 `PLAYBOOK.md`，这里只记最致命的几条：

1. **开屏配置接口绝不能 REJECT**：拒了 App 回退本地缓存广告照播。只能 jq 改写（`mode/mode_v2/tag/tag_v2 = 0`）。百度 `buy/ad/conf`、飞猪 pcraft 同理。
2. **Rewrite jq 表达式里的空格**：旧语法必须写 `\x20`，否则静默截断失效。
3. **URL-REGEX 不匹配 QUIC，且 Rewrite/脚本只匹配 HTTP/HTTPS**：广告 SDK 切 QUIC 拉配置时，MITM 与所有 response 改写/脚本全部失效 → 后台静默预加载 → 缓存本地 → **热启动插屏（黑屏+读秒）/ 隔天复发**。修复 = 对广告联盟配置域/素材域加 `AND,((DOMAIN-SUFFIX,x),(PROTOCOL,QUIC)),REJECT`，强制回退 HTTPS 让已有改写重新生效。已覆盖：afdconf.baidu.com、穿山甲(is.snssdk/pangolin-sdk-toutiao/pangle.io/bds/pangolin.snssdk)、优量汇(mi.gdt.qq/gdtimg/ugdtimg/gdt.qq.com 全后缀/sdk.e.qq/tmead)、快手(open.e.kuaishou/gdfp.gifshow)、百青藤(mobads/afd)、TanX、爱奇艺广告子域(cupid/afp/ad.m/static-s)、AnyThink、admobile、天幕/杯子及十余家第三方广告平台。只拦广告专用子域，不碰视频/内容主域。**注意 Loon 的「QUIC 回退保护」只对 MITM 列表里的域名生效**，未进 MITM 列表的广告域必须靠 `PROTOCOL,QUIC` 规则兜底。
4. **hostname 粘连**：上游奶思的 MITM hostname 三段挤在一行（`comhostname` 粘连），合并后必须拆开成单行逗号分隔。
5. **插件冲突 > 规则缺失**：用户 Loon 里同时挂多个单 App 去广告插件会互相打架，比漏规则更糟。最终配置：HTTPDNS 拦截器（顶）+ 本综合插件 + DNS防泄露，其余单 App 插件全关。
6. **jq 兜底范式**：`. as $o | try (if ... then ... else . end) catch $o`。
7. **严禁 `DOMAIN-KEYWORD,volc` / 任何三字母级关键字全拦**：会误杀火山引擎 RTC。豆包语音通话走 `rtc.volcengine.com` / `*.volccdn.com`，被拦后症状是"文字正常、语音一直连接中"。上游原本已注释掉该规则，仅豁免 wps/vod 后重启就是事故。**关键字规则必须用完整域名或后缀，禁止用 volc/byte/sdk 这类词根。**

## 五、百度网盘开屏链路（HAR 实证，2026-11 版）

8 个环节全部覆盖（对应插件内 `# 合并补充` 注释）：

| # | 接口/域 | 处理 |
|---|---|---|
| 1 | `pan.baidu.com/buy/ad/conf` | jq：mode/mode_v2/tag/tag_v2 → 0（**合并时补的，奶思原来没有**） |
| 2 | `afdconf.baidu.com/afd/platform` | jq：`nad_*` 开关 → "0"（**原来只有 REJECT，已改 jq**） |
| 3 | `afdconf.baidu.com` QUIC | AND 规则 REJECT 防绕过 |
| 4 | `mime.baidu.com/v5/start_screen_ads/list` | reject_dict(200) |
| 5 | `pan.baidu.com/act/api/activityentry` | reject(404) |
| 6 | `pan.baidu.com/rest/2.0/pcs/ad*` | reject(404) |
| 7 | `issuecdn.baidupcs.com/issue/netdisk/guanggao` | reject |
| 8 | `staticsns.cdn.bcebos.com/amis/*`（除 banner.png） | reject(404) |

若用户再报百度网盘开屏：先让用户在 Loon 仪表搜 `buy/ad/conf` 看 mode 是否为 0；若为 0 仍播广告 = 有新链路，要新 HAR。

## 五之二、酷安开屏/热启动插屏链路（TanX，HAR 实证 2026-11-29）

现象：冷启动无广告，但刷一会→切后台 10 分钟→切回，出现**黑/白底 + 倒计时 4 秒 + "广告"角标**的插屏（素材加载失败但广告位逻辑在跑）。

实证（HAR）：热启动那刻发出
`POST https://sdk-config.tanx.com/requestConfigV2`，请求体解码为
`app_name:酷安, package_name:com.coolapk.app, sdk_version:3.7.32` —— **阿里 TanX 广告 SDK**。
素材域名 `ossgw.alicdn.com/creatives-assets` 已被既有规则拦（故黑屏），但 TanX 广告位仍调度。

修复：插件内三条 TanX 规则原为注释状态，已启用：
```
DOMAIN-SUFFIX, tanx.com, REJECT
DOMAIN-SUFFIX, atanx.alicdn.com, REJECT
DOMAIN-SUFFIX, atanx2.alicdn.com, REJECT
```
（`tanx.com` 后缀覆盖 sdk-config/mapi 等全部 TanX 子域；atanx* 是广告素材 CDN。）

注意：静态域名拦截只能阻止**再次拉取**；已缓存的广告需清一次酷安缓存/重装才消失。
酷安另有官方免开屏：设置→实验室→「7天免开屏广告特权」（备用方案）。
若清理后仍出现，抓"切回 App 那一刻"的 HAR，重点看 `sdk-config.tanx.com`、`mapi.tanx.com`、`atanx*.alicdn.com`。

## 五之三、爱奇艺热启动插屏（黑屏+读秒）根因（2026-11-29）

现象：冷启动无广告；刷一会→切后台几分钟→切回，弹"无画面+正常读秒"的插屏。

**根因（代码级已确认）**：爱奇艺开屏/插屏配置接口是 `(kjp|t7z).cupid.iqiyi.com/mixer`，
`cnftp.js` 本来就会在该接口的响应里删除 `adSlots` / `splashLottieFile` / `splashUiConfig`。
但综合插件曾把 `cupid.iqiyi.com` 整后缀 REJECT —— 请求根本到不了 MITM，**改写成了死代码**，
App 于是回退到本地缓存的插屏配置 → 黑屏+读秒。**这正是 README 第一条大忌（配置接口绝不能 REJECT）。**

修复：
```
DOMAIN, kjp.cupid.iqiyi.com, DIRECT     # 放行给 MITM 由 cnftp.js 改写
DOMAIN, t7z.cupid.iqiyi.com, DIRECT     # 同上（必须排在 cupid 后缀 REJECT 之前）
# 其余 cupid 子域(api.cupid/msga.cupid 等)仍 REJECT
```
另补可莉的 App 级广告总开关：`fusion/3.0/common_switch` 里
`content.switchs.app_ad.app_ad_enable` 等 5 个开关 → 0（cnftp.js 原脚本不处理这几项）。

排查经验：**配置类接口一律改写成"无广告"，不要 REJECT**；REJECT 只用于素材/统计/上报域名。

## 五之四、飞猪 / 懂车帝 / 百度网盘（2026-11-30 合并单 App 插件）

之前把这三个单 App 插件（`Feizhu/`、`Dongchedi/`、`BaiduNetdisk/`，均为抓包验证版）停用了，
但它们**从未合并进综合插件** —— 所以飞猪/懂车帝在综合插件下等于裸奔。本轮已去重合并：
+83 Rule、+25 Rewrite、+4 Script、+8 MITM hostname。旧版 Rewrite/Script 语法已统一改写为新语法。

| App | 广告机制 | 关键处理 |
|---|---|---|
| 飞猪 | 开屏素材**预下载到本地缓存**再离线播放，清缓存后会重新下载；抓包抓不到播放时刻 | mtop 配置层清洗（`acs.m.taobao.com/gw/mtop.fliggy.*` 走 `feizhu_splash_cleaner.js` / `fliggy_splash_clean.js` / `fliggy_strip_zstd.js`）；`dorangesource.alicdn.com` 删 `SplashAd.*`；原生素材域 `ynuf.aliapp.org` REJECT；H5 poplayer 页 reject(200) |
| 懂车帝 | 每天首次开屏有广告，之后全天没有（配置按天缓存） | 开屏/广告配置走 `dcarapi.com/motor/*` 清洗（`dongchedi_cleaner.js`）；`v26-dcar-ad.dcarvod.com`、`-ad.dcarvod.com`、`miaozhen/ctrmi/gridsumdissector` REJECT |
| 百度网盘 | 开屏有读秒但黑屏（配置说"有广告"、素材被拦） | 见第五节；本轮把 `buy/ad/conf` 的匹配放宽到不带 `?`、并兼容 `.data`/`.result` 两种结构、补 `duration=0` |

**重要**：飞猪/懂车帝/百度网盘 启用规则后必须**卸载重装**（或彻底清缓存）一次，
把之前已经预下载到本地缓存的广告清掉；否则旧缓存广告仍会播一次。

## 六、版本历史

| commit | 内容 |
|---|---|
| `4cd76e2` | 审计修复 6 项：补 buy/ad/conf jq、afdconf 改 jq、hostname 粘连修复、iqiyi 笔误、去重 158 行、删死规则 |
| `1cefda0` | 首次合并三插件生成 BlockAds.plugin |
| `aaeef38` | 修复热启动插屏：广告联盟(穿山甲/优量汇/快手)改走 adsense.js 返回无广告错误码防兜底；补 is.snssdk.com |
| `8505496` | 启用 TanX 三条拦截规则（tanx.com / atanx.alicdn.com / atanx2.alicdn.com），修复酷安热启动开屏 |
| `aee24f8` | 广告联盟配置/素材域加 QUIC 拦截 v2（穿山甲/优量汇/快手/百青藤/TanX/爱奇艺广告子域），强制回退 HTTPS 让 MITM+改写生效，针对热启动插屏与隔天复发 |
| 本次 | QUIC 拦截 v3：补全未进 MITM 列表的广告联盟域（穿山甲其余子域、优量汇 gdt.qq.com 全后缀+sdk.e.qq+tmead、快手 gdfp、AnyThink、admobile、天幕/杯子及第三方广告平台）的 QUIC 拦截，堵上「QUIC 回退保护只对 MITM 列表生效」的覆盖漏洞 |
| （本轮） | 修复爱奇艺热启动插屏：`cupid.iqiyi.com` 整后缀 REJECT 导致 mixer 改写死代码、App 回退本地缓存广告。改为 kjp/t7z.cupid DIRECT 放行 MITM 改写，并补 App 级广告总开关 app_ad_enable→0 |
| （本轮） | 合并飞猪/懂车帝/百度网盘三个抓包验证版单 App 插件（去重 83 Rule / 25 Rewrite / 4 Script / 8 host）；旧语法统一为新语法；百度 `buy/ad/conf` 匹配放宽并兼容 `.data`/`.result` |
| `6953639` | 移除 `DOMAIN-KEYWORD,volc` 全拦，修复豆包语音通话卡「连接中」（误杀火山 RTC） |
| 本次 | MITM 瘦身：删除 17 个无任何 rewrite/script 引用的死 host（36kr/广汽本田/PushPlus×2/上汽大众/四川航空/安徽移动/拼多多 + 9 个广告服务器 IP）。删 MITM **不影响拦截**：REJECT 按域名匹配不需要 MITM；这些域在全部功能行中零引用 |
| 本次 | 合并 zirawell `fliggy.lpx`（用户实测能挡飞猪开屏）：新增 `o.alicdn.com`、`pigeon.alicdn.com` REJECT + `59.82.113.8`、`203.119.238.25` IP REJECT；新增 `mtop.fliggy.crm.popresource\|screen`、`trip.guide.guess.what.you.like`、`tripbaymax.busi.buyer.promote.track` 三条 reject(200)。未合并其首页/详情页清洗脚本（非开屏，且依赖第三方 GitHub 脚本） |
| 本次 | 启用 `DOMAIN-SUFFIX,is.snssdk.com,REJECT`（原为注释）。用户实测：拦截后飞猪开屏「预下载广告」10 次约 2 次仍有（未拦时更多），豆包语音通话正常。`is.snssdk.com` 是字节配置/AB 网关，穿山甲 SDK 靠它拉投放配置；若后续发现抖音/头条个别功能异常，可缩为仅拦特定路径 |
| 本次 | 补两个「预缓存/调度」域：`gromore.com`（穿山甲系聚合 SDK，官方文档明确 init/show/close 后 preload 预缓存）、`mintegral.com`（汇量广告请求/配置；素材 CDN 走 `rayjump.com` 已单独拦）。均配 QUIC 规则。**故意不加**：`*.snssdk.com`（会连带抖音/头条内容 API）、`pglstatp-toutiao.com` 全后缀（只拦素材会导致“无画面+读秒”，应拦配置而非素材） |
| 本次 | DOMAIN/SUFFIX 审计：清理 184 条「已被同动作 DOMAIN-SUFFIX 完全覆盖」的冗余 DOMAIN 规则（行为不变），并修复 2 条上游笔误 `DOMAIN, tmead.y.qq.com-NO-DROP, REJECT`（主机名不存在，真规则 L1522/1523 已在）。MITM 名单复核：无任何 DOMAIN 规则的子域出现（0 例），故不需要批量改 SUFFIX；`sdk.verification.jiguang.cn`、`smartop-sdkapi.jiguang.cn` 因后置 DIRECT 例外冲突而保留 |
| 本次 | 全量审计修复：① KFC 正则笔误 `res\.kfc\.com.\cn` → `res\.kfc\.com\.cn`（`\c` 是非法转义，规则一直失效）；② 修复遮蔽冲突——`mob.com`、`jiguang.cn` 的 DIRECT 豁免写在文件末尾，被前面的 REJECT 遮蔽永不生效，已前置（短信验证 `init/sdkapi/code.sms.mob.com`、极光认证 `sdk.verification/smartop-sdkapi.jiguang.cn`）；③ 复核 186 条冗余删除：真实域名拦截 0 丢失（仅 2 条不存在的 `-NO-DROP` 伪主机移除）。保留未改：约 20 条带引号的 URL-REGEX（疑似失效，但激活可能误杀业务，如快递100 核心接口）；69 处改写被 REJECT 遮蔽（REJECT 策略更强，无害）；`t7z.cupid.iqiyi.com` 的 SUFFIX 被前置 DIRECT 遮蔽（设计如此，开屏配置必须走 MITM） |
| 本次 | 新增 NB助手开屏广告域 `DOMAIN-SUFFIX,api-dsp.8ziben.com`（+QUIC）。用户本地实测：拦截后开屏消失，不拦则出现 |
| 本次 | 新增懂车帝开屏域 `DOMAIN-SUFFIX,api5-normal-sinfonlineb.dcarapi.com`（+QUIC）。用户实测拦截后开屏广告消失；qy-Ads-Rule 黑名单亦收录该主机。懂车帝其余 API 走 `api.dcarapi.com`（MITM 改写），故只拦该专用主机，不做 `dcarapi.com` 全域 REJECT |
| 本次 | **修复豆包直播间打不开（一）**：删除 `DOMAIN, lf9-cdn-tos.bytegecko.com, REJECT`（原 L2303，混在天神广告章节）。`bytegecko.com` 是字节壁虎 CDN，`lf-` 前缀 = Live Feed 直播拉流，属业务 CDN 而非广告域。豆包官方白名单明确列出 `*.bytegecko.com` 为必需域；上游作者在同类域 `lf-cdn-tos.bytescm.com` 上已承认误杀并注释整条（L6178、L1977），仅保留 `/obj/static/ad` 路径级拦截，却遗漏 bytegecko 同类规则 |
| 本次 | **修复豆包直播间打不开（二）**：删除 `webcast-open.douyin.com/webcast/openapi/feed/` 的 `reject_dict(200)`（原 L6223，汽水音乐章节）。这条规则是上游合并时从旧版 adultraplus.plugin 带回来的坏规则——之前已在 `5a778bc` 里修复过（同仓库）。`reject_dict(200)` 是返回空的 200 响应，豆包以为请求成功但 feed 永远是空数组 → 推荐直播间打不开。同步从 MITM hostname 列表移除 `webcast-open.douyin.com`（已无规则使用，留着是死 host） |
| 本次 | **回滚信息流 v4/v5 两批新增规则**（共 22 条）。用户实测出现大面积加载困难：图片加载慢/首次加载失败需二次进入、支付宝扫哈啰单车一直加载。原因：v4 给 `o.alicdn.com`、`pigeon.alicdn.com`（阿里业务 CDN，非纯广告域）补了 QUIC 拦截，原本 HTTPS 被拦后图片还能走 QUIC 兜底，QUIC 堵死后阿里系图片彻底加载失败；v5 的 `r.inews.qq.com` QUIC 拦截同理会误伤腾讯新闻正文。**教训：QUIC 补全不能只看域名名字像不像广告，业务 CDN 和正文域一律不碰 QUIC**。朋友圈/腾讯新闻信息流广告不靠域名拦截解决（广告嵌在 feed JSON 里），等抓包后用脚本方案另议 |
| 本次 | **酷安无限转圈修复**：脚本层恢复运行后，`coolapk.js` 暴露问题——它在 `/v6/main/init`（App 全局配置接口）里删掉了 `entityId 6390`（首页Tab 配置），新版酷安拿不到 Tab 配置就渲染不出首页，表现为一直转圈。修复：`/main/init` 只剔除 `945`（开屏广告），保留 `944`（热门搜索）与 `6390`（首页Tab）；全脚本包 try/catch，解析失败原样放行。酷安在 [Rule] 段无任何拦截，转圈与域名屏蔽无关 |
| 本次 | **修复信息流广告全面复发（根因：段结构错误）**：与三合一原版 `1cefda0` 逐段对比确认，信息流拦截规则/脚本一条未删（[Script] 段 0 条删除、+5 条；[MITM] 关键穿山甲/快手/优量汇域全在；[Argument] 开关完全一致）。真凶是 `c412a66` 引入的一条爱奇艺 `response.json.replace(...)` 改写指令被误放在 **[Script] 段内**（该段只允许 `script()`）。Loon 解析到这一行即中断，导致其后 **207/226 条脚本规则全部失效**——信息流广告拦截主力的脚本层全挂；而开屏走 [Rule] REJECT 不受影响，与"开屏正常、信息流到处都有"症状完全吻合。修复：把该行移至 [Rewrite] 段末尾（功能保留，cnftp.js 未覆盖这几个开关字段，不能删）。同时补全上次本地化遗漏的 13 处（小红书 `xiaohongshu.js`×12、`mlxx.js`×1，因使用 `github.com/.../raw/...` 形式未被正则命中），现 226 处脚本引用全部指向本仓库，无外部残留 |
| 本次 | **脚本全部本地化，彻底摆脱上游作者影响**：209 处远程脚本引用（涉及 81 个去重文件，来自奶思/zirawell/kokoryh 等 13 位作者）全部下载到本仓库 `scripts/` 并改指 `ashun520/loon-rules`。此前脚本每次运行实时从别人仓库拉取，对方改代码即影响本插件；本地化后上游更新/删库均不影响。执行流程：清单提取（含带第二参数的 `script(url,{...})` 写法 9 处）→ 81 个全部下载成功（HTTP 200 + 非空校验，零失败零兜底）→ 按 URL 长度降序替换防子串误替换 → 全量验证：功能行引用 213 处不变、85 个被引用文件全部存在非空、插件行数 8712 不变、段落结构完整、212 行 diff 仅 URL 变化其余未动。命名沿用 `作者-仓库__文件名` 规范，零命名冲突 |
| 本次 | **全量审计统一修复（8740 行完整扫描）**：语法错误 0、重复规则清零、业务误伤清零。删除 21 条业务通道误伤（全部为合并上游带进来的存量问题）：① 阿里调度 `amdc.m.taobao.com`（REJECT+QUIC）、`amdc-sibling.alipay.com.cn`、全局 `URL-REGEX ^http://.+?/amdc/`；② 阿里 ACCS 核心长连接 `acs.m.taobao.com`、`guide-acs.m.taobao.com`、`unitacs.m.taobao.com`、`acs4baichuan.m.taobao.com`（QUIC/REJECT）；③ **支付宝小程序 CDN `ynuf.alipay.com`、`ynuf.aliapp.org`**（哈啰单车等支付宝小程序加载失败的直接元凶）；④ 淘宝 H5 主入口 `w.m.taobao.com`；⑤ 飞猪业务通道 `acs.m.fliggy.com`、`guide-acs.m.fliggy.com`、`fliggy.com` 整域 QUIC、`alibtrip.com` 整域 QUIC、`outfliggys.m.taobao.com` 整域 QUIC（保留 pcraft 路径级拦截）、`h5.wapa.taobao.com`、`market.m.taobao.com`；⑥ `tbexpand.alicdn.com`、`dorangesource.alicdn.com` 整域 QUIC（保留 tbexpand mp4 路径拦截与 MITM 改写）。另删 7 条完全重复规则。保留：simba 直通车广告全家、adash 统计、ad.fliggy.com、ad-track.fliggy.com 等纯广告域。MITM 中 acs/amdc 保留（rewrite 改写需要，MITM≠拦截）。**本轮刻意不动**：25 个 MITM 缺失 host（避免激活从未运行的脚本）、166 个死 host（仅费性能无害） |
| 本次 | **采用豆包优化版（`BlockAds_optimized.plugin`）+ 解除误伤**：全量复核确认其语法修复属实——`^http?://`→`^https?://` 5 处、原子组 `(?>…)`→`(?:…)` 20 处（Loon 正则不支持，原为死规则）、逗号规范化、去重 7 条、`REJECT-DROP`→`REJECT` 13 条、脚本地址改 jsDelivr（87 个去重 URL 实测全 200）、MITM 补 38 个、新增 8 个纯广告域；改写 1701 条与脚本 226 条均零丢失。但**业务误伤未处理**，本轮注释 12 条：`amdc.m.taobao.com`(REJECT+QUIC)、`amdc-sibling.alipay.com.cn`、`ynuf.alipay.com`、`ynuf.aliapp.org`(REJECT+QUIC)、`w.m.taobao.com`、`page.amap.com`、`duapps.com`、`m.suning.com`、`wxsnsdythumb.wxs.qq.com`、`DOMAIN-KEYWORD,pglstatp`（过宽，保留 `pglstatp-toutiao` 与路径级规则）。这些正是「转圈/图片加载慢」的元凶 |
| 本次 | **整体回滚到 `44b12aa`（12-02 08:29）**：用户实测 12-04 的全部改动（下方向上 5 条：全量审计、脚本本地化、段结构修复、酷安修复、信息流 v4/v5 回滚）导致「酷安一直转圈打不开 + 最美壁纸等信息流广告回来」。已放弃逐条排查，直接把 `BlockAds.plugin` 还原到用户确认无广告、酷安正常的 12-02 版本（8741 行）。回滚后：226 处脚本引用恢复为上游作者远程地址（不再本地化）；豆包直播间两条修复（bytegecko、webcast reject_dict）随之失效，如需保留可单独补回；`scripts/` 目录保留但不再被引用 |

## 七、用户环境备注

- 用户 Loon 插件：HTTPDNS 拦截器（置顶）、本综合插件、DNS 防泄露；另有 adrules.top/adrules.list 规则集（保持开启，与插件不冲突）
- 用户自建单 App 插件（百度网盘 v6、飞猪 v6、懂车帝、闲鱼、米家、爱思等）已全部关闭，勿再开启
- 用户对"反复失败"不耐烦，交付前必须本地验证（jq 跑真实 HAR 数据），回复简洁、给明确步骤
