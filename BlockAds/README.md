# BlockAds 综合去广告插件 —— 维护指南

> 本文件是这个插件的"记忆点"。任何一次新对话，只要读这个文件就能恢复全部上下文。
> **用户想更新时，只需说："更新 BlockAds 插件，先读 BlockAds/README.md"**，接手的 AI 读完本文件即可照做。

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

## 五之五、飞猪开屏链路重构（HAR 实证 2026-11-30）

### 现象
重装飞猪 → 冷启动立即弹开屏广告 → 抓包抓不到开屏配置/素材下载请求 → 
播放时刻完全无网络。

### HAR 实证（264 条请求）
| 旧假设链路 | HAR 实际情况 |
|---|---|
| `acs.m.taobao.com/gw/mtop.fliggy.splash/screen/ad/brand/allresource` | **零命中**。除 `mtop.common.getTimestamp`（时间戳），一个 `mtop.fliggy.*` 都没有 |
| mtop 响应里删 `SplashAd.*` | 无此接口，脚本 `feizhu_splash_cleaner.js` / `fliggy_splash_clean.js` 现在是**死代码** |
| `acs.m.fliggy.com` | 整包未出现 |

### 新链路（HAR 里已确认）
1. **阿里机房直连 IP + HTTP 明文**：`http://47.246.103.9/amdc/mobileDispatch`、`59.82.34.147`、`59.82.113.219`、`59.82.113.10`、`59.82.114.1` —— 不走域名、明文 HTTP，完全绕过 MITM（MITM 只对 HTTPS 域名生效）
2. **pigeon.alicdn.com 热更新配置中心**：启动时拉 5 个 JSON（modules / domain / packages / prefixes / common）。modules 里含 `pmod/zebra-pcraft-banner/` 广告模块；domain 里白名单含 `adkwai.com` / `1rtb.com` 等广告域名（302 跳转链）
3. **H5 WebView 内嵌 ad-sdk v2.0.9**：`g.alicdn.com/trip/rx-journey-ssr/pages/home/index.web.js`、`rx-member2024`、`rx-hotel-package` 等大 JS（几十 KB）里完整内嵌阿里广告 SDK，有 `ad_url`、`actionAd`、`closeAd`、`showAd` 方法。但 `mtop.fliggy.ad.track` 这个行为跟踪接口**没有出现在 HAR**——可能走 JS bridge → 原生 App → 走直连 IP
4. **ifs-tripmarvel.fliggy.com**：心跳接口，HAR 里返回字符串 `"0"`，可能是开屏预加载触发开关

### 加固策略
| 目标 | 规则 | 原理 |
|---|---|---|
| 阿里机房直连 IP | `IP-CIDR,47.246.103.0/24,REJECT` 等 4 段 | 直连 IP 不走域名，HTTPS/QUIC 规则碰不到；IP-CIDR 在连接层直接 REJECT |
| HTTP 明文 admdc 接口 | `DOMAIN-KEYWORD,amdc/mobileDispatch,REJECT` + `URL-REGEX` 兜底 | 明文 HTTP，MITM 也碰不到，REJECT 就够 |
| HTTP 明文跳转入口 | `DOMAIN,a.feizhu.com,REJECT` | pigeon domain 黑名单里标注的 HTTP 302 跳转域名 |
| pigeon 热更新配置中心 | `DOMAIN-SUFFIX,pigeon.alicdn.com,REJECT` + QUIC REJECT | App 拿不到 modules/domain/packages，fallback 到本地内置默认值（广告模块应该在 fallback 里不存在） |
| 心跳触发开关 | `DOMAIN,ifs-tripmarvel.fliggy.com,REJECT` | 可能抑制预加载触发 |

**边界**：飞猪 App 内置开屏（ipa 里打包好的）完全无解；能拦的是"联网下载那一瞬间"。
如果 pigeon 全 REJECT 误伤正常业务（酒店/机票模块加载异常），改成 REJECT 回放行 + MITM hostname + jq 清洗 modules JSON 删除 key 含 `ad`/`banner`/`splash` 的模块即可。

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
| （本轮） | 飞猪开屏加固：HAR 实证 264 条请求里零 `mtop.fliggy.splash/screen/ad/brand`（旧链路已废弃）；新增 IP-CIDR 拦截阿里机房直连段（47.246.103/59.82.34/59.82.113/59.82.114）、HTTP 明文域名拦截（a.feizhu.com / amdc/mobileDispatch）、pigeon.alicdn.com 热更新配置中心全 REJECT（模块里含 zebra-pcraft-banner 广告模块）、ifs-tripmarvel.fliggy.com 心跳接口 REJECT |

## 七、用户环境备注

- 用户 Loon 插件：HTTPDNS 拦截器（置顶）、本综合插件、DNS 防泄露；另有 adrules.top/adrules.list 规则集（保持开启，与插件不冲突）
- 用户自建单 App 插件（百度网盘 v6、飞猪 v6、懂车帝、闲鱼、米家、爱思等）已全部关闭，勿再开启
- 用户对"反复失败"不耐烦，交付前必须本地验证（jq 跑真实 HAR 数据），回复简洁、给明确步骤
