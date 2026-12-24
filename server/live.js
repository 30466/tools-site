import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'

const sessions = new Map()
const maxRooms = 5
const maxViewers = 10
const viewerTimeout = 30000

function expireViewers(session) {
  const now = Date.now()
  for (const [ticket, viewer] of session.viewers) {
    if (viewer.last !== null && now - viewer.last >= viewerTimeout) session.viewers.delete(ticket)
  }
}

function getViewer(req, session) {
  if (!session) return
  expireViewers(session)
  const viewer = session.viewers.get(req.params.ticket)
  if (viewer && req.headers.cookie?.split(/;\s*/).includes('p48sid=' + viewer.secret)) return viewer
}

const base = 'https://pocketapi.48.cn/live/api/v1/live/'

async function query(method, body, signal) {
  const res = await fetch(base + method, {
    method: 'POST', signal, redirect: 'error',
    headers: {
      'Content-Type': 'application/json',
      Origin: 'https://h5.48.cn',
      Referer: 'https://h5.48.cn/',
      appInfo: JSON.stringify({ vendor: 'apple', deviceId: randomUUID(), appVersion: '7.0.4',
        appBuild: '23011601', osVersion: '16.3.1', osType: 'ios', deviceName: 'iPhone XR', os: 'ios' })
    },
    body: JSON.stringify(body)
  })
  if (!res.ok) throw new Error('upstream')
  const data = await res.json()
  if (!data.success) throw new Error('upstream')
  return data.content
}

// Only accept a public, currently listed session. Never pass browser URLs to FFmpeg.
async function resolveStream(id) {
  const signal = AbortSignal.timeout(12000)
  let next = '0'
  const seen = new Set()
  while (seen.size < 10 && !seen.has(next)) {
    seen.add(next)
    const page = await query('getLiveList', { debug: true, next, groupId: 0, record: false }, signal)
    const row = page.liveList?.find(item => String(item.liveId) === id &&
      item.status === 2 && [1, 2].includes(item.liveType))
    if (row) {
      const detail = await query('getLiveOne', { liveId: id }, signal)
      if (detail.review || String(detail.liveId) !== id || !detail.playStreamPath) break
      const url = new URL(detail.playStreamPath)
      if (url.protocol !== 'rtmp:' || url.host !== 'idol.tv.48.cn' || url.username || url.password) {
        throw new Error('unsupported')
      }
      return { url, radio: row.liveType === 2 }
    }
    next = String(page.next || '0')
    if (!page.liveList?.length || next === '0' || next === '-1') break
  }
  throw new Error('ended')
}

function stop(session) {
  if (session.closed) return
  session.closed = true
  sessions.delete(session.id)
  session.child?.kill('SIGKILL')
  if (session.dir) rm(session.dir, { recursive: true, force: true }).catch(() => console.warn('直播缓存清理失败'))
}

async function start(session) {
  const { url, radio } = await resolveStream(session.id)
  session.dir = await mkdtemp(join(tmpdir(), 'p48-live-'))
  const tracks = radio ? ['-map', '0:a:0', '-vn'] : ['-map', '0:v:0', '-map', '0:a:0?']
  const child = spawn('ffmpeg', [
    '-nostdin', '-loglevel', 'quiet', '-i', url.href, ...tracks, '-c', 'copy',
    '-f', 'hls', '-hls_time', '2', '-hls_list_size', '6', '-hls_start_number_source', 'epoch',
    '-hls_flags', 'delete_segments+temp_file', 'live.m3u8'
  ], { cwd: session.dir, stdio: 'ignore' })
  session.child = child
  child.on('error', () => { session.failed = true })
  child.on('close', () => stop(session))
  for (let i = 0; i < 80; i++) {
    await delay(500)
    if (session.failed) throw new Error('ffmpeg')
    if (session.closed) throw new Error('ended')
    if (await readFile(join(session.dir, 'live.m3u8')).catch(() => null)) return
  }
  throw new Error('timeout')
}

export function registerLive(app) {
  app.use('/p48-live', (req, res, next) => {
    res.set('Cache-Control', 'no-store')
    if (req.headers['sec-fetch-site'] === 'cross-site') return res.sendStatus(403)
    next()
  })
  app.post('/p48-live/:id/start', async (req, res) => {
    const { id } = req.params
    if (!/^\d{10,22}$/.test(id)) return res.sendStatus(400)
    let session = sessions.get(id)
    if (!session) {
      if (sessions.size >= maxRooms) return res.status(503).json({ code: 'ROOMS_FULL', error: '服务器的 5 个 FFmpeg 转流进程已全部占用，暂时无法为新场次提供在线转流播放。请稍后重试，感谢理解。' })
      session = { id, last: Date.now(), viewers: new Map() }
      sessions.set(id, session)
      session.ready = start(session)
    }
    // Reserve before awaiting startup so simultaneous requests cannot overbook.
    expireViewers(session)
    if (session.viewers.size >= maxViewers) {
      return res.status(429).json({ code: 'VIEWERS_FULL', error: '本场已有 10 个观看名额被占用，暂时无法加入。请稍后重试，感谢理解。' })
    }
    const ticket = randomUUID()
    const viewer = { secret: randomUUID(), last: null }
    session.viewers.set(ticket, viewer)
    res.on('close', () => {
      if (!res.writableFinished) session.viewers.delete(ticket)
    })
    try {
      await session.ready
      if (res.destroyed) return
      viewer.last = session.last = Date.now()
      const path = '/p48-live/' + id + '/' + ticket + '/'
      // Bind the HLS path to this browser. Relative segment URLs inherit the path.
      res.cookie('p48sid', viewer.secret, { path, httpOnly: true, sameSite: 'strict' })
      res.json({ source: path + 'live.m3u8', leave: path + 'leave' })
    } catch (e) {
      stop(session)
      const errors = { ended: '直播已结束或暂时无法拉流', ffmpeg: '服务器无法启动 FFmpeg',
        unsupported: '暂不支持此直播源', timeout: '等待直播超时' }
      res.status(502).json({ error: errors[e.message] || '查询直播失败，请稍后重试' })
    }
  })
  app.post('/p48-live/:id/:ticket/leave', (req, res) => {
    const { id, ticket } = req.params
    const session = sessions.get(id)
    if (getViewer(req, session)) session.viewers.delete(ticket)
    res.clearCookie('p48sid', { path: '/p48-live/' + id + '/' + ticket + '/' })
    res.sendStatus(204)
  })
  app.get('/p48-live/:id/:ticket/:file', async (req, res) => {
    const { id, file } = req.params
    const session = sessions.get(id)
    if (!session?.dir || !/^live(?:\.m3u8|\d+\.ts)$/.test(file)) return res.sendStatus(404)
    const viewer = getViewer(req, session)
    if (!viewer) return res.sendStatus(403)
    viewer.last = session.last = Date.now()
    if (file.endsWith('.ts')) {
      // Stream large segments with backpressure. Keep the small, changing playlist atomic.
      res.type('video/mp2t').sendFile(join(session.dir, file), { cacheControl: false }, err => {
        if (!err) return
        if (res.headersSent) res.destroy()
        else if (!res.destroyed) res.sendStatus(404)
      })
      return
    }
    try {
      const bytes = await readFile(join(session.dir, file))
      res.type('application/vnd.apple.mpegurl').send(bytes)
    } catch { res.sendStatus(404) }
  })
  setInterval(() => {
    for (const session of sessions.values()) {
      expireViewers(session)
      if (Date.now() - session.last > 65000) stop(session)
    }
  }, 5000).unref()
  for (const signal of ['SIGTERM', 'SIGINT']) {
    process.once(signal, () => {
      for (const session of sessions.values()) stop(session)
      process.kill(process.pid, signal)
    })
  }
}
