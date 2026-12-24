import test from 'node:test'
import assert from 'node:assert/strict'
import childProcess from 'node:child_process'
import { syncBuiltinESMExports } from 'node:module'
import { EventEmitter, once } from 'node:events'
import { writeFileSync } from 'node:fs'
import express from 'express'

test('两站共享五场，每场十个播放页面，离开或超时释放', async t => {
  const request = global.fetch
  const rows = Array.from({ length: 6 }, (_, i) => ({
    liveId: String(1000000000 + i), liveType: i === 1 ? 2 : 1, status: 2
  }))
  let launches = 0
  const children = []
  t.mock.method(global, 'fetch', async (_, options) => {
    const { liveId } = JSON.parse(options.body)
    const content = liveId ? { liveId, playStreamPath: 'rtmp://idol.tv.48.cn/test' } : { liveList: rows }
    return Response.json({ success: true, content })
  })
  t.mock.method(childProcess, 'spawn', (_, args, { cwd }) => {
    launches++
    writeFileSync(cwd + '/live.m3u8', '#EXTM3U\nlive1.ts\n')
    writeFileSync(cwd + '/live1.ts', 'test')
    const child = new EventEmitter()
    child.kill = () => {}
    children.push(child)
    return child
  })
  syncBuiltinESMExports()
  const { registerLive } = await import('../live.js')
  const app = express()
  registerLive(app)
  const server = app.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => {
    server.close()
    children.forEach(child => child.emit('close'))
    t.mock.restoreAll()
    syncBuiltinESMExports()
  })
  const base = 'http://127.0.0.1:' + server.address().port
  const start = i => request(base + '/p48-live/' + rows[i].liveId + '/start', { method: 'POST' })
  const results = await Promise.all(Array.from({ length: 11 }, () => start(0)))
  assert.equal(results.filter(r => r.ok).length, 10)
  assert.equal((await results.find(r => r.status === 429).json()).code, 'VIEWERS_FULL')
  assert.equal(launches, 1)
  const first = results.find(r => r.ok)
  const headers = { cookie: first.headers.get('set-cookie').split(';')[0] }
  const { source, leave } = await first.json()
  const segment = new URL('live1.ts', base + source)
  assert.equal((await request(base + source)).status, 403)
  assert.equal((await request(segment)).status, 403)
  assert.equal((await request(base + source, { headers })).status, 200)
  assert.equal(await (await request(segment, { headers })).text(), 'test')
  assert.equal((await request(base + leave, { method: 'POST', headers })).status, 204)
  assert.equal((await request(segment, { headers })).status, 403)
  assert.ok((await start(0)).ok)
  await Promise.all([1, 2, 3, 4].map(start))
  assert.equal(launches, 5)
  assert.equal((await (await start(5)).json()).code, 'ROOMS_FULL')
  assert.ok((await start(1)).ok)
  const now = Date.now()
  t.mock.method(Date, 'now', () => now + 31000)
  assert.ok((await start(0)).ok)
  assert.equal(launches, 5)
})
