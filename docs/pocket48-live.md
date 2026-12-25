# 口袋48 成员直播和电台接入调研

2026-12-24 · 适用于工具箱、谭思慧站、吴睿莎站和徐郑子滢站

**工具箱普通入口已接通。** 公开直播和电台可免登录播放。实时弹幕的匿名连接返回 403。谭思慧站已接入相同的播放接口，吴睿莎站和徐郑子滢站只显示在播状态，线上未部署转流。

## 工具箱日常启动与验证

在 tools-site 根目录执行 `npm run dev`，另一个终端在 `server` 目录执行 `npm run dev`。后端需能执行系统 FFmpeg。打开 Vite 实际端口的 `/pocket48-replay`，选择在播成员，点击「视频直播中」或「电台直播中」，也可先点日期，再点场次的「观看」或「收听」。若浏览器限制自动播放，点击播放器播放键。不需要单独运行演示命令。

2026-12-24 21:19 左右，使用已运行的 localhost:5175 和 3099 以及无登录态的 Chromium 验证了两条入口。

- 乔诗然，场次 `1342966508436656128`。点击日期和场次，视频 1640×2360，解码帧数从 56 增至 98，返回日历正常。
- 李沁洁，场次 `1342967219983552512`。点击电台标记，音频进度从 1.94 秒推进至 3.10 秒，readyState 从 2 升至 4，返回正常。未人工试听音质。
- 两场的启动、播放清单和连续分片均返回 HTTP 200。真实场次会下播，复测请重新选择当前在播成员。

Vite 将同源 `/p48-live/` 代理到本机 3099。生产环境需将整段路径转给工具箱 Node 服务，并为启动请求预留至少 60 秒超时。服务端 `server/live.js` 只接受数字场次 ID，重新核对公开在播列表和源主机。同场共享 FFmpeg，两站合计最多 5 场，每场最多 10 个播放页面，超过 65 秒无请求后定期回收。视频复制原轨，电台仅映射音轨。单机临时目录不跨实例共享。上线前需验证限流、网络费用、FFmpeg 运行权限和断流恢复。若后端只用 `node index.js` 启动，修改后需重启。前端独立静态部署不提供转流。

## 2026-12-24 复测记录（北京时间）

| 对象 | 操作和观察 | 结论边界 |
| --- | --- | --- |
| SNH48 由淼，场次 `1342941550192955392` | 20:27 通过工具箱 Vite 代理匿名查到 `status=2`、`liveType=1`、`review=false`。ffprobe 识别到 540×960 H.264 和 AAC。20:30 左右运行下方视频测试，Chromium 每 4 秒采样一次，解码总帧数为 82、162、242，播放时间约 7.89、11.90、15.91 秒 | 未携带账号、Cookie、Token。FFmpeg 仅复制视频轨，未播放音频。临时分片已清理。21:13 再查时该场已退出在播列表，详情为 `review=true` 和 HTTPS 回放地址 |
| BEJ48 张宸，场次 `1342941305346265089` | `liveType=2`，匿名详情返回 RTMP，ffprobe 识别 720×1280 H.264 和 AAC | 电台也可能带视频轨。以类型决定电台入口，单独映射音频。未验证音频浏览器播放、锁屏与耳机切换 |
| 真实台历 | 先后选择张宸、乔诗然、李沁洁、由淼 | 分别看到电台、视频、电台、已下播无标记。不要以旧场次 ID 做长期在线断言 |
| 由淼直播聊天室 | 在临时环境使用本地 48tools 旧版 Web 示例和 `@yxim/nim-web-sdk@8.9.121`，用详情的 `roomId` 做匿名只读连接。未登录、未发言。返回 `connected=false`、`disconnect=403`，消息数 0 | 该路径未成功，不能据此断言所有官方游客方式都不可能。该依赖未加入站点。没有采集消息内容 |

详情字段 `danMuInfo` 本次仅包含礼物、金额和冷却配置，在播时没有回放的 `msgFilePath`。聊天室与视频流分离。48tools 旧例在 `packages/48tools/src/pages/PlayerWindow/sdk/NimChatroomSocket.ts`，当前入口 `PlayerWindow.tsx` 检查已登录用户后走 Node SDK。Desktop48 的个人直播消息也依赖云信会话。后续优先核实平台是否提供公开只读授权，保留游客观看，不在公共站点嵌入个人账号或凭证。[Desktop48 弹幕链路](https://github.com/mirtu-ko/Desktop48.app/blob/main/docs/live-playback-pipeline.md)

## 早期独立演示复现（可选）

在 tools-site 根目录安装项目依赖，使用支持项目 Vite 的 Node 和系统 FFmpeg。本次使用 Node 26。结束的场次不能重现直播，替换成当时在播的成员全名。

```sh
npm run live:demo -- 由淼 --video-only
```

打开终端输出的本机地址，点击播放。可在浏览器控制台检查 `document.querySelector('.player-area video').getVideoPlaybackQuality().totalVideoFrames` 是否持续增长。结束请按 Ctrl+C。此模式不依赖 3099。测试脚本位于 `scripts/live-demo.mjs`，播放器位于 `src/components/P48LivePreview.vue`。

- 去掉 `--video-only` 为音视频或电台测试。只测电台时使用正在播电台的成员名。纯音频不可带视频限定参数。独立演示未测音频，普通入口结果见上文。
- 单场测试监听 `127.0.0.1:16385`。按口袋 ID 核对成员，重新获取临时地址，只接受已验证的 RTMP 主机。浏览器只能读取固定命名的本地清单和分片。测试进程启动即拉流，关闭网页不会自动停止。临时目录名以 `p48-preview-` 开头，正常退出会删除。禁止记录或分享带签名的 FFmpeg 命令行。
- 目标分片时长 2 秒，保留最近 5 个清单条目，实际切分受关键帧影响。40 秒无首片则退出。断流、签名过期或下播后需重新运行。未做自动重连、并发压测或移动真机验证。
- 若列表正常但无画面，依次排查该场是否下播、服务机能否访问 RTMP、系统 FFmpeg、清单是否持续更新和浏览器解码。回放用的静态 Blob 无法代替实时清单。

## 四站台历与回归检查

`src/api/pocket48.js` 的 `getCurrentLive` 逐页按 ID 匹配，最多 10 页。首次加载后查询，在可见页面每 60 秒更新，切回前台立即复查。隐藏时跳过定时查询，卸载取消请求。失败或分页不完整显示“在播状态未知”，保留已有回放。录播与直播同日时优先显示在播颜色，原回放仍可选。

四站用模拟数据通过了第二页匹配、排除其他成员、视频与电台切换、同日录播保留、下播清标、503 未知状态和窄屏无横向溢出测试。回放弹幕恢复原紧凑布局，保留搜索、准星、手动滚动后不自动回跳及跳转时保持暂停。未采用全站新样式。

## 现有后端与技术选择

- 切片下载已统一。第 1、2 次仅直连，后 3 次用直连和 `/cdn/` 代理竞速，成功后取消另一请求。模拟验证直连成功、代理回退和全部失败。工具箱移除了旧 Node 分片代理及其 Vite 入口。未做公网大文件压力测试。
- 工具箱的 `server/index.js` 仍提供 APK 上传、下载计数和代理。下载页和成员档案页仍使用这些路径。停服前必须核对线上反代和替代接口。三个应援站有上传 PHP 和同源代理，公开状态查询不需要新的业务后端。
- 生产建议先复用已有 Node 管理四站共享的按场次转流进程，分片交给 Nginx 或 CDN。也可以单独运行一个服务。无需各站另写 PHP。若后续有部署限制或量化收益，再考虑 Go。未在相同负载下对比 Node、Go、Python、PHP 的内存与并发，不对语言排序。压测应拆分统计控制服务和每个 FFmpeg 的 RSS、CPU、首帧时间、出口带宽与失败率。

## 首轮接口调研

通过现有开发代理向口袋48发起只读请求。样本限于当时正在播的公开成员场次，不涵盖付费、私密、会员或公演内容。

| 验证项 | 结果 | 实现要点 |
| --- | --- | --- |
| 在播列表 | `getLiveList` 传 `record: false`、`groupId: 0`、`next: "0"` 和 `debug: true`，首屏返回 10 条，状态均为 2 | 按 `content.next` 分页并用字符串 `liveId` 去重。遇到空页、重复游标或结束标记停止 |
| 按成员查找 | 另试两次传 `userId` 的查询，各返回 10 条，分别只有 1 条和 0 条匹配 | 用站点或所选成员的口袋 ID 匹配 `userInfo.userId`。不能取第一条当作本人 |
| 直播和电台 | 从 `liveType` 为 1 和 2 的场次各选一条，分别用 `liveId` 请求 `getLiveOne`，均成功 | 两者的 `content.playStreamPath` 均为 `rtmp://idol.tv.48.cn/…`，不要将临时地址当作录播存入浏览器会话 |
| 现有回放播放器 | 将静态播放清单改写成 Blob，供 hls.js 读取 | 直播要持续更新播放清单，需使用独立的直播播放逻辑 |

## 生产转流建议（未部署）

1. **入口**。应援站只在对应成员开播时显示一行“正在直播”或“电台直播中”。工具箱可列出全站在播成员，选择成员后优先展示本人。离线时保留小台历，查询失败与未开播分开展示。
2. **状态**。由一个服务缓存在播列表，合并并发请求。可先按 60 秒刷新，页面重新可见时检查新鲜度。控制最大页数，未查完的结果标记为不完整。开播与回放按不同状态处理，避免将正在播的地址交给剪切、下载或录播恢复逻辑。
3. **按需转流**。四站通过同源路径反向代理到一套服务。浏览器只提交场次 ID。服务端校验当前公开在播列表，按需重新取详情，只允许预期的上游主机和协议。不要接受用户传入的任意媒体 URL，也不要记录签名参数。一个场次只开一个 FFmpeg 进程，多人共用。先验证能否直接转封装到 HLS，编码不兼容时再考虑转码。电台须验证纯音频输入。
4. **网页播放**。将实时更新的 HLS 地址交给 hls.js 或浏览器原生 HLS。电台使用同一播放器黑屏播放音轨。播放失败按有限次数刷新详情重连，确认下播就停止重试，提示“直播已结束，回放生成中”，提供返回日历和刷新入口。
5. **运维与验证**。确认部署机器能运行 FFmpeg 并访问上游，限制并发场次和闲置时间，及时删除旧分片。上线前验证电脑、iPhone 和安卓的首帧、声音、断线、切后台、下播、多人复用和无人观看时资源释放。以每路 2 Mbps 估算，100 人同时观看且不使用 CDN 时，下行分发约需 200 Mbps。实际按源流码率和并发量评估。

本地 48tools 使用 FFmpeg 和本地 FLV 播放链路。Desktop48 也在主进程处理 RTMP 并给本机播放器提供 HTTP-FLV。网页方案选 HLS 是为了复用四站现有播放器依赖并兼顾移动端，需要实测延迟。[Desktop48 播放设计](https://github.com/mirtu-ko/Desktop48.app/blob/main/docs/live-playback-pipeline.md) · [FFmpeg HLS 文档](https://ffmpeg.org/ffmpeg-formats.html#hls-2) · [hls.js 浏览器支持](https://github.com/video-dev/hls.js#compatibility)

## 登录取舍

- **公开观看**。本次样本未要求登录，首版不收手机号、短信验证码或 Token。
- **后续互动**。若要接入口袋房间消息或发言，再独立评估账号授权。48tools 的 `packages/48tools/src/services/48/login/` 有短信登录和返回类型，登录成功后由接口返回 Token。使用者只需完成本人手机号验证，无需从手机 App 提取 Token。本次没有发送验证码或验证登录是否仍可用。
- **其他方式**。Desktop48 提供短信、密码、丝瓜授权和手动粘贴 Token。未核实适用于这四个站点的微信或微博网页授权方式，也没找到官方面向普通用户的口袋 App Token 导出入口。建议不提供手动 Token 输入。[Desktop48 账号设置](https://github.com/mirtu-ko/Desktop48.app/blob/main/src/renderer/src/components/setting/SettingAccount.vue)

## 共用录播播放器后的验证与部署

工具箱普通入口复测（桌面 Chromium，游客）。乔诗然这场 pictureOrientation 为 0，编码为 1640×2360，内容横倒。对竖屏流开头最多采样 12 次，检查黑边中的白色手机操作条。这场自动逆时针旋转 90°，画面与播放器边界均为 880×664，解码帧数从 74 增至 150。手动旋转后恢复自动和返回日历均成功。无操作条、操作条隐藏或无法读取像素时可能漏判，使用顶部旋转按钮校正。李沁洁电台共用黑底播放器，视频尺寸为零，音轨播放进度从 1.96 到 3.22 秒，未试听。桌面控制栏保留播放暂停、音量、截图、设置、画中画、网页全屏和全屏。直播不提供录播进度拖动、剪切或弹幕插件。直播与电台已移除右栏和展开按钮，录播保留右栏。移动端沿用精简控制栏，真机仍待测试。

### 为什么不能直接复用浏览器版 FFmpeg

录播播放器读取 HLS，批量剪切时 P48ClipPanel 才通过 useFFmpeg 按需加载 FFmpeg.wasm，处理浏览器已下载的分片。当前直播和电台拿到的是 RTMP，需要 TCP 连接，普通网页即使加载 WASM 也不能直接建立这种连接。[Emscripten 网络说明](https://emscripten.org/docs/porting/networking.html)中的 TCP 代理方案同样需要服务端。当前由部署机器上的 Node 调用 FFmpeg 转封装，访客浏览器只播放 HLS。若以后上游提供浏览器可访问的 HTTPS HLS，再验证清单、分片跨域和权限后考虑直连。

### 单机部署示例（尚未上线）

1. 工具箱根目录安装依赖后执行 `npm run build`，静态站点发布 dist，保留原有 API、资源代理、SPA 回退及 COOP/COEP 配置。
2. 服务器安装 Node 和带 RTMP、HLS 支持的 FFmpeg。用服务运行账号确认 `ffmpeg -version` 可执行、临时目录可写、上游可达。在完整 server 目录执行 `npm ci && npm start`，已有服务则更新并重启，用进程管理器保持单实例运行。仅允许反向代理访问 3099。不要公开 server 目录。
3. 在同域 Nginx 的 server 块加入以下路径，保留请求原路径。上线前为启动 POST 配置限流，避免对正常连续分片套用同样的低频限制。

```nginx
location ^~ /p48-live/ {
    proxy_pass http://127.0.0.1:3099;
    proxy_read_timeout 75s;
    proxy_buffering off;
}
```

4. 验证启动 POST、清单、连续分片均为 200，播放时间推进。关闭所有观众页面后检查闲置进程和分片回收。静态托管可另接一台共享转流服务，不能只上传 dist 实现当前 RTMP 播放。谭思慧站与工具箱各配置一次上述 location。

### 同场复用与带宽抽样

本机 3099 已在转发乔诗然场次 1342966508436656128 时，并发发出 10 个同场启动 POST，全部 HTTP 200 且返回同一清单。前后只有同一 FFmpeg 进程，后一次采样 RSS 27344 KiB（约 27 MiB），CPU 0.8%。这是热启动复用验证，未模拟 10 人持续拉流，不含 Node、系统缓存、代理和连接内存。抽样时单实例限制 4 场，未限制每场人数。抽样时 Node 用 readFile 为每次请求读取完整分片，慢连接和并发会增加缓冲占用。

以清单时长和分片 HEAD 的 Content-Length 计，13.239 秒共 4885932 字节，约 2.95 Mbps。若全部由源站分发，10 人约 30 Mbps，100 人约 295 Mbps，未计协议开销和峰值。不能用这次采样推断容量。公网启用前建议按出口带宽限制总观看并发，压测慢客户端，考虑流式发送分片。当前整个 /p48-live/ 都设置 no-store，不能假设接入 CDN 即可分流。若采用授权的 CDN 分发，需单独设计分片缓存、清单更新、会话保活与回收。若要求自有服务器完全不承担媒体流量，应先取得允许网页直连的上游源。

### 官方源与第三方播放器对照

复查工具箱代理的口袋48 getLiveOne，匿名抽取视频和电台各一场，均返回成功，playStreamPath 为 rtmp://idol.tv.48.cn，mergeStreamUrl 为空。未保存签名。这里的“官方”指地址由口袋48接口返回，不能由此推断平台授权第三方公开分发。样本未见可直连 HTTPS 播放地址，不能排除其他场次或接口。

- [48tools 本地对应版本](https://github.com/duan602728596/48tools/blob/9a5b02ee/packages/48tools/src/pages/PlayerWindow/Video/LiveVideo.tsx) 调用本机原生 FFmpeg，视频 libx264、音频 AAC，推给本地 RTMP 服务后通过 WebSocket-FLV 播放。
- [Desktop48.app](https://github.com/mirtu-ko/Desktop48.app/blob/main/docs/live-playback-pipeline.md) 主进程启动本地 FFmpeg，口袋48 视频复制、音频编码 AAC，通过回环 HTTP-FLV 交给 mpegts.js。
- [Jarvay/desktop48](https://github.com/Jarvay/desktop48/blob/0d617bb/src/components/Lives.vue) 有调用本机 FFplay 的播放方式。FFplay 属于 FFmpeg 套件。
- [48Live 网页版](https://github.com/feilongluo/48Live/blob/7bcf799/resources/assets/js/components/FlvJs.vue) 2018 年代码将接口 streamPath 传给 flv.js，[PHP 后端](https://github.com/feilongluo/48Live/blob/7bcf799/app/Http/Controllers/LiveController.php#L107)还将特定 HTTP 源改写到代理，README 提示部分源跨域受限。不能据此认定今天的 RTMP 可直连。

以上为静态查阅，未实际运行第三方项目。桌面程序可在访客电脑启动原生进程，普通网页不能照搬。未发现上述项目用 FFmpeg.wasm 直接拉当前 RTMP 的证据。

### 2 核 2 GB 主机配置

直播与电台共用工具箱的 5 个 FFmpeg 转流进程，每场最多 10 个播放页面，两站合并计数。同场只用一个进程，进程满时还可加入有空位的已有场次。新场次超限返回 503（ROOMS_FULL），本场满员返回 429（VIEWERS_FULL）。两站均弹窗提示，关闭后可手动重试。录播不占名额。

每个播放页通过同域启动接口取得独立的 source 和 leave 路径。代理须保留路径、Cookie、Set-Cookie 和错误 JSON，不要缓存清单或分片。离开播放器时 POST 到 leave 释放名额；异常断线后 30 秒无清单或分片请求，名额自动失效。空闲转流约 65～70 秒后回收。请同步更新两站前端和工具箱后端，只运行一个工具箱 Node 实例。

当前上限固定在 server/live.js，替代早期 P48_LIVE_MAX_ROOMS 设置。范围仅限工具箱直播服务。匿名名额按页面计算，不按 IP 或真实身份计算。启动中也预留名额。按历史样本 2.95 Mbps 估算，50 个页面合计约 147.5 Mbps。平均每路达到 4 Mbps 时就会用完 200 Mbps，未计其他业务和协议开销。人数限制不能保证带宽上限。

安装 server 依赖后在工具箱根目录运行 `node --test server/test/live-capacity.test.mjs`。模拟上游与 FFmpeg，覆盖并发启动、满员拒绝、进程满时加入已有场次、播放凭据、离开和超时释放。未进行公网 50 人真实压力测试。

### 四站后端选型记录

三个 fansite 各有 upload.php，负责唱歌切片本、视频切片记录上传及歌曲索引更新。tests/upload.test.php 是测试文件。应援站未新增 Node 服务。工具箱已有 Node 服务处理 APK 上传和计数，直播路由注册在同一个进程。

建议保留原上传接口，谭思慧站与工具箱只把各自域名的 /p48-live/ 转到同一个工具箱实例，不对外转发整个后端。同场共用一个进程依赖请求到达同一实例。PHP-FPM 的 ondemand 可回收空闲子进程，无法替代直播会话的跨请求管理。先按实际 Linux 负载测量服务内存和出口带宽，再决定是否重写。开发机 3099 监听进程单次 RSS 为 72992 KiB，未做生产容量验证。

本地验证两个 Vite 代理对无效场次启动请求均返回 400。谭思慧站用模拟视频和电台场次、静音 HLS 验证进入播放器、无侧栏、仅视频显示旋转键、返回日历。尚未验证谭思慧真实开播时两域名并发观看，未部署线上。

### 牙牙消息的桌面端与网页端对照

[作者 yk1z 的 B 站主页](https://space.bilibili.com/508441523)由[项目署名](https://github.com/yk1z/yaya_msg/blob/2ee79a8/index.html)确认。以下为源码和公开网页脚本静态核对，未调用第三方转流服务、登录或实测其并发容量。

- [桌面端播放器](https://github.com/yk1z/yaya_msg/blob/2ee79a8/src/renderer/player-core-feature.js#L1510)调用 start-live-proxy，[媒体服务](https://github.com/yk1z/yaya_msg/blob/2ee79a8/src/main/services/media-service.js#L1906)有原生 FFmpeg 推送本地 RTMP 并提供 FLV 的实现。
- [网页版入口](https://gnz.hk/profile/105710014)加载的 [browser-shim.js](https://gnz.hk/src/web/browser-shim.js?v=313ac63d3c79) 中，startLiveProxyForWeb 对非 RTMP 地址直接返回，对 RTMP 向同源 /api/live-relay 提交 liveId。支持 HLS 时等待 hlsUrl 清单就绪，否则使用 playbackUrl。可确认依赖服务端，无法仅凭客户端确认服务端转流软件、资源限制或 CDN 策略。公演 B 站源与成员直播分开。
- 同一网页脚本的实时弹幕逻辑在缺少登录凭据时停止；登录后通过 /api/danmaku/session 建立会话，使用 EventSource 订阅。没有发现网页游客弹幕的成功路径。可以参考清单就绪检查和断流重试，不依赖对方的服务。

补查仓库 2ee79a8 的 [忽略规则](https://github.com/yk1z/yaya_msg/blob/2ee79a8/.gitignore#L97-L102) 和已跟踪文件，当前公开分支未包含 /src/web/、/server/、/deploy/。构建脚本引用网页目录不等于公开了转流服务。无登录态浏览器访问上述网页版入口时显示验证码或 Token 登录，无法从界面进入正在直播。未取得实际 HLS 清单与分片分发域名，不能断言全部流量由作者源站承担。判断带宽归属需区分转流请求、清单和分片最终响应，域名本身也不能证明计费关系。
