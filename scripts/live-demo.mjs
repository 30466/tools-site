// Local-only playback test. The browser cannot supply a source URL or start processes.
import { spawn } from 'node:child_process'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createServer } from 'vite'
import { pocketHeaders } from '../src/api/pocket48.js'

const member = process.argv[2]?.trim()
if (!member) throw new Error('用法：npm run live:demo -- 成员姓名')
const origin = 'http://127.0.0.1:16385'
let folder, ffmpeg, stopping = false

const server = await createServer({
  server: { host: '127.0.0.1', port: 16385, strictPort: true, cors: false },
  plugins: [{
    name: 'local-pocket48-demo',
    configureServer(vite) {
      vite.middlewares.use('/__live', async (req, res) => {
        const file = req.url.split('?')[0].slice(1)
        if (!folder || req.headers.host !== '127.0.0.1:16385' ||
            req.headers['sec-fetch-site'] === 'cross-site' || !/^live(?:\.m3u8|\d+\.ts)$/.test(file)) {
          return res.writeHead(404).end()
        }
        try {
          const bytes = await readFile(join(folder, file))
          res.setHeader('Cache-Control', 'no-store')
          res.setHeader('Content-Type', file.endsWith('.ts') ? 'video/mp2t' : 'application/vnd.apple.mpegurl')
          res.end(bytes)
        } catch {
          res.writeHead(404).end()
        }
      })
    }
  }]
})

async function request(path, body) {
  const response = await fetch(origin + path, {
    ...body && { method: 'POST', headers: pocketHeaders(), body: JSON.stringify(body) },
    signal: AbortSignal.timeout(12000)
  })
  if (!response.ok) throw new Error('查询失败 HTTP ' + response.status)
  const data = await response.json()
  if (body && !data.success) throw new Error('口袋48 查询失败 ' + data.status)
  return body ? data.content : data
}

async function findLive() {
  const id = (await request('/api/public/snh48/room-map'))[member]
  if (!id) throw new Error('找不到成员，请输入完整姓名')
  let next = '0'
  const seen = new Set()
  while (seen.size < 10 && !seen.has(next)) {
    seen.add(next)
    const page = await request('/pocketapi/getLiveList', { debug: true, next, record: false, groupId: 0 })
    const live = page.liveList?.find(row => row.status === 2 && [1, 2].includes(row.liveType) &&
      String(row.userInfo?.userId) === String(id))
    if (live) return live
    next = String(page.next || '0')
    if (!page.liveList?.length || next === '0' || next === '-1') break
  }
  throw new Error('已查询的公开直播列表中没有该成员')
}

async function stop() {
  if (stopping) return
  stopping = true
  if (ffmpeg && ffmpeg.exitCode === null) ffmpeg.kill('SIGKILL')
  await server.close()
  if (folder) await rm(folder, { recursive: true, force: true })
}

try {
  await server.listen()
  const live = await findLive()
  const detail = await request('/pocketapi/getLiveOne', { liveId: String(live.liveId) })
  if (detail.review || !detail.playStreamPath) throw new Error('该场已结束或没有公开流')
  const url = new URL(detail.playStreamPath)
  if (url.protocol !== 'rtmp:' || url.host !== 'idol.tv.48.cn' || url.username || url.password) {
    throw new Error('该场流地址不在本地测试范围内')
  }
  folder = await mkdtemp(join(tmpdir(), 'p48-preview-'))
  process.once('SIGINT', stop)
  process.once('SIGTERM', stop)
  const tracks = process.argv.includes('--video-only') ? ['-map', '0:v:0', '-an'] :
    live.liveType === 2 ? ['-map', '0:a:0', '-vn'] : ['-map', '0:v:0', '-map', '0:a:0?']
  ffmpeg = spawn('ffmpeg', [
    '-nostdin', '-loglevel', 'quiet', '-i', url.href, ...tracks, '-c', 'copy',
    '-f', 'hls', '-hls_time', '2', '-hls_list_size', '5',
    '-hls_flags', 'delete_segments+temp_file', 'live.m3u8'
  ], { cwd: folder, stdio: 'ignore' })
  ffmpeg.on('error', () => console.error('无法启动系统 FFmpeg，请检查安装'))
  ffmpeg.on('close', code => {
    if (!stopping) {
      console.log(code ? '拉流中断，请重新运行测试' : '直播已结束')
      process.exitCode = code || 0
      stop()
    }
  })
  console.log('等待播放清单…')
  for (let attempt = 0; !stopping; attempt++) {
    if (attempt >= 40) throw new Error('等待首片超时')
    await new Promise(resolve => setTimeout(resolve, 1000))
    if (await readFile(join(folder, 'live.m3u8')).catch(() => null)) {
      const params = new URLSearchParams({ preview: member, type: String(live.liveType) })
      console.log(origin + '/pocket48-replay?' + params + '  按 Ctrl+C 结束')
      break
    }
  }
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
  await stop()
}
