# tools-site (abm48 工具箱)

一个基于 Vue 3 + Vite + Element Plus 的单页工具网站，包含 APK 下载/管理上传、口袋48直播录播、以及 FFmpeg WebAssembly 的浏览器端批量剪辑工具。

## 功能页面

- `/` 首页 — 分类卡片展示（推荐网站 / APP 下载 / 剪辑工具 / Skills / 应援站 / 数据采集 / 联系我），导航栏首页下拉可直达各板块
- `/download` abm48 APP 下载中心（含管理员上传）
- `/member-archive` 成员档案 APP 下载（含管理员上传）
- `/pocket48-replay` 口袋48录播回放在线播放、查询、批量剪切、弹幕互动（独立子页）
- `/clip` 导入切片本批量剪切（FFmpeg WASM，滑动窗口并发下载 TS 分片，重试容错，切完即下）
- `/transcode` 批量转码（支持音频提取、格式转换、极速模式）
- `/merge` 媒体合并（支持无损极速合并、拖拽排序、内存超限保护）

**首页外部链接卡片：**

- [小偶像音乐网站](https://abm48.com/) - 收录在团、退团、毕业成员的歌曲
- [口袋48录播回放在线播放 查询 剪切](/pocket48-replay) - 在线播放、查询、批量剪切口袋48成员直播回放（内置子页）
- [成员档案](https://snh48wiki.top/) - 塞纳河成员档案查询
- [口袋48历史记录查询](https://msg48.org/) - 查询口袋48房间消息、直播电台回放、ID查成分、翻牌字数
- [河曲应援Call本查询站](https://glx48call.dpdns.org/) - 支持歌词搜索，查询河曲应援Call本
- [48tools](https://github.com/duan602728596/48tools/releases) - 口袋48 PC版，直播录源、录播下载、B站/抖音视频抓取等

**应援站：**

- [CGT48 谭思慧](https://tsh.abm48.com)
- [BEJ48 吴睿莎](https://wrs.abm48.com)
- [CGT48 徐郑子滢](https://xzzy.abm48.com)

**数据采集：**

- [bili-core](https://github.com/30466/bili-core) - 抓取 Bilibili UP 主视频列表，导出元数据，下载音视频
- [weibo-core](https://github.com/30466/weibo-core) - 采集微博账号帖子，导出 JSON、CSV，批量下载图文与音视频
- [douyin-downloader](https://github.com/30466/douyin-downloader) - 抓取并导出抖音账号主页作品数据，批量下载作品
- [rednote-core](https://github.com/30466/rednote-core) - 抓取小红书账号主页笔记数据，批量下载图片与视频

## Skills

终端 AI Agent skill，安装命令：`npx skills add 30466/<仓库名>`，用AI纯语言解决以下问题：

| Skill | 安装命令 |
|-------|---------|
| [口袋48录播下载](https://github.com/30466/pocket48-replays-skills) — 查询下载口袋48录播回放 | `npx skills add 30466/pocket48-replays-skills` |
| [批量剪切](https://github.com/30466/media-batch-clip-skills) — 批量剪切音视频（支持口袋48录播在线剪切） | `npx skills add 30466/media-batch-clip-skills` |
| [弹幕唱歌检测](https://github.com/30466/pocket48-danmaku-analysis-skills) — 分析弹幕文件识别唱歌片段（脚本+大模型交叉验证） | `npx skills add 30466/pocket48-danmaku-analysis-skills` |
| [音乐批量上传](https://github.com/30466/albert-music-upload-skills) — 批量上传音频到[小偶像音乐网站](https://abm48.com) | `npx skills add 30466/albert-music-upload-skills` |
| [切片本上传](https://github.com/30466/clip-record-upload-skills) — 批量上传切片本到[应援站](https://tsh.abm48.com) | `npx skills add 30466/clip-record-upload-skills` |

## 技术栈

- Vue 3 + Vue Router 4
- Vite（^7.x）
- Element Plus（zh-CN）
- `@ffmpeg/ffmpeg` + `@ffmpeg/core` + `@ffmpeg/util`
- ArtPlayer + HLS.js + artplayer-plugin-danmuku（口袋48录播播放器）
- JSZip（打包下载）
- SortableJS（拖拽排序）
- Sass（样式预处理）
- **Node.js 后端**：Express + CORS + Multer（APK 上传、下载计数、API 代理）

## 本地开发

### 前端

```bash
npm install
npm run dev
```

构建与预览：

```bash
npm run build
npm run preview
```

北京时间与自然日边界测试：

```bash
npm run test:time
```

### Node.js 后端（APK 管理和站点代理）

```bash
cd server
npm install
npm run dev    # 默认端口 3099
```

录播剪切只需 Vite 或生产反向代理。APK 上传、计数如由 Node 提供，仍须运行该服务。

### 环境变量

| 变量 | 说明 | 默认值 |
|------|------|--------|
| `PORT` | 后端端口 | `3099` |
| `ABM48_PASSWORD` | abm48 APK 上传密码 | `cbj` |
| `MEMBER_ARCHIVE_PASSWORD` | 成员档案 APK 上传密码 | `lkk` |
| `STATIC_DIR` | 生产环境静态文件目录 | `../dist` |

## 部署注意事项（FFmpeg WASM 必看）

`/clip` 页面依赖 `SharedArrayBuffer`，需要浏览器"跨域隔离"(Cross-Origin Isolation) 生效。生产环境必须正确配置以下响应头：

- `Cross-Origin-Opener-Policy: same-origin`
- `Cross-Origin-Embedder-Policy: credentialless`

开发环境已在 `vite.config.js` 的 `server.headers` 中配置；线上环境（Nginx/Apache/CDN）也必须配置，否则 FFmpeg 可能无法加载。

> 注意：`COEP: credentialless` 比 `require-corp` 兼容性更好，无需为所有跨域资源设置 CORS/CORP 头。

FFmpeg 核心文件从站点路径加载：

- `/ffmpeg/ffmpeg-core.js`
- `/ffmpeg/ffmpeg-core.wasm`

对应静态资源：`public/ffmpeg/`

FFmpeg 加载顺序（三级 CDN 降级，由 `src/composables/useFFmpeg.js` 的 `FFmpegManager` 实现）：

1. npmmirror（淘宝镜像）
2. jsdelivr
3. 自有服务器 `/ffmpeg/`

## Node.js 后端代理

### TS 分片下载策略

前两次只直连，第 3 至 5 次直连与同源 `/cdn/` 代理并行，分别在 5、8、10 秒后超时。优先使用第一份完整读取的成功响应，并取消其余请求。四站已统一移除 Node 分片代理依赖。线上保留 `/cdn/` 到 idol-vod.48.cn 的反向代理。

#### 并发层（滑动窗口）

分片下载采用**滑动窗口并发池**（非批次模式），始终保持 N 个分片同时下载，完成一个立即补充下一个，避免批次等待慢分片拖累整体进度。

并发数可通过面板 UI 调节（10-30，步长 5，默认 10）。

#### 输出层（切完即下）

每个片段剪切完成后立即触发浏览器下载，不再累积到内存中统一打包。内存峰值仅占单个片段大小（~100MB），不受总片段数限制。

### API 代理

| 路径 | 上游 | 用途 |
|------|------|------|
| `/api/*` | `https://abm48.com` | abm48 数据接口 |
| `/pocketapi/*` | `https://pocketapi.48.cn` | 口袋48 API |
| `/source48/*` | `https://source.48.cn` | 48 视频源 |

### 口袋48 直播录播

独立子页 `/pocket48-replay` 提供录播回放。台历显示公开在播状态。免登录直播测试、转流命令、实时弹幕限制和后端取舍见[开发及测试记录](docs/pocket48-live.md)。

- 动态成员搜索（el-autocomplete，从 48 API 实时获取成员映射）
- 小台历默认列出最近一天的录播，注意事项可展开，支持最早和最新快捷导航
- 录播列表、详情、播放清单或媒体分片首次确认 HTTP 478 时立即弹窗，点击“知道了”后关闭
- 所有录播时间固定显示为北京时间；日历以北京时间自然日归档
- ArtPlayer + HLS.js 播放器，支持弹幕播放（artplayer-plugin-danmuku）
- 两路竞速批量剪切（CDN 代理 / 直连），复用剪辑工具的滑动窗口并发池
- 弹幕与录播信息面板

台历按成员核对在播状态。蓝色表示录播，红色表示视频直播，绿色表示电台。点击在播标记或日期下的场次即可播放。需启动工具箱后端并安装系统 FFmpeg，开发时 Vite 将 /p48-live/ 转发到 3099。在播状态与录播条目分开计算。

#### 与谭思慧应援站共用直播 API

工具箱是两站唯一的直播后端。谭思慧站保留自己的台历和播放器，用户始终在原站观看，无需跳转或打开工具箱网页。吴睿莎站和徐郑子滢站仅展示在播状态。

- 本地在工具箱 server 目录安装依赖并运行 `npm run dev`，确保服务账号能执行系统 FFmpeg。两个站的 Vite 都将同域 `/p48-live/` 转到该服务。仅测试谭思慧站时，无需启动工具箱前端。
- `POST /p48-live/{liveId}/start` 由 server/live.js 校验场次，返回 JSON 中的 `source` 为同域相对路径。后续 GET 播放清单及 TS 分片也要转到同一实例。同一场次按 liveId 共享一个 FFmpeg 进程。
- 生产环境在两个域名各自的 Nginx server 块中加入下方配置。示例假设代理和 Node 在同一台机器。只将直播路径开放给应援站，保留各站原有的上传配置。保持 Node 单实例，避免重复拉流或分片找不到。

```nginx
location ^~ /p48-live/ {
    proxy_pass http://127.0.0.1:3099;
    proxy_read_timeout 75s;
    proxy_buffering off;
}
```

直播与电台共用工具箱的 5 个 FFmpeg 转流进程，每场最多 10 个播放页面，两站合并计数。同场只用一个进程，进程满时还可加入有空位的已有场次。新场次超限返回 503（ROOMS_FULL），本场满员返回 429（VIEWERS_FULL）。两站均弹窗提示，关闭后可手动重试。录播不占名额。

每个播放页通过同域启动接口取得独立的 source 和 leave 路径。代理须保留路径、Cookie、Set-Cookie 和错误 JSON，不要缓存清单或分片。离开播放器时 POST 到 leave 释放名额；异常断线后 30 秒无清单或分片请求，名额自动失效。空闲转流约 65～70 秒后回收。请同步更新两站前端和工具箱后端，只运行一个工具箱 Node 实例。

验收时两站同时打开谭思慧同一场直播，核对浏览器地址仍属于各自站点，启动、清单和分片请求均成功，服务端只增加一个对应的 FFmpeg 进程。关闭其中一站后另一站应继续播放。详见[部署与测试记录](docs/pocket48-live.md)。


在「弹幕」标签中，可以按用户名或内容搜索。手动滚动或搜索后，列表保持自由浏览。点击某条弹幕可跳到对应时间并保留播放或暂停状态。点击准星「回到当前」会清空筛选，恢复跟随播放。

相关组件位于 `src/components/P48*.vue`，数据层封装在 `src/composables/useP48ReplayData.js`。

浏览器时间转换统一由 `src/utils/time.js` 提供；独立部署的 Node 后端使用 `server/time.js`，两者遵循同一 `Asia/Shanghai` 契约。口袋48 `ctime` 保留 Unix 毫秒时间戳，录播日历、APK 发布日期和下载文件名均使用北京时间自然日。工具不接受缺少时区的普通日期时间字符串作为绝对时刻，避免由运行机器猜测时区。

API 封装位于 `src/api/pocket48.js`。

## APK 下载/上传机制

前端会拉取版本列表：

- `public/apks/abm48/version.json`
- `public/apks/member_archive/version.json`

下载统计接口：

- `GET /apks/abm48/count` / `GET /apks/member_archive/count`
- 统计数据存储于同目录下的 `stats.json`

管理员上传接口：

- `POST /apks/abm48/upload`
- `POST /apks/member_archive/upload`

> 上传和计数已从 PHP 迁移到 Node.js 后端。原有 PHP 文件保留，但推荐使用 Node 服务。

### 安全说明（重要）

- `server/config.js` 用于存放上传密码等敏感信息：不应提交到仓库。
- `public/apks/config.example.php` 作为遗留 PHP 配置模板；如使用 Node 后端请在 `server/config.js` 中配置密码。

## 目录结构

### 开发仓库（源码）

```text
.
├── src/                     # Vue 源代码（仅用于开发，不上线）
│   ├── main.js
│   ├── App.vue
│   ├── style.css
│   ├── router/index.js
│   ├── api/pocket48.js
│   ├── components/          # VideoToolsNav, P48ReplayCalendar, P48ReplayPlayer, P48ReplayInfo, P48DanmakuTimeline, P48ClipPanel
│   ├── composables/         # useFFmpeg.js, useP48ReplayData.js
│   └── views/               # Home / Download / MemberArchive / Clip / Transcode / Merge / Pocket48Replay
├── public/
│   ├── ffmpeg/              # 部署时复制到根目录
│   └── apks/                # 部署时复制到根目录
├── server/                  # Node 后端（部署时复制到根目录）
│   ├── index.js
│   ├── time.js
│   ├── config.js
│   ├── package.json
│   └── uploads/
├── vite.config.js
├── package.json
├── AGENTS.md
└── dist/                    # build 产物，部署到服务器根目录
```
