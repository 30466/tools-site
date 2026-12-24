<template>
  <div class="replay-player" :class="{ 'live-player': live, sideways: angle % 180 !== 0 }" :style="{ '--angle': angle + 'deg' }">
    <div ref="containerRef" class="artplayer-container" />
  </div>
</template>

<script setup>
import { computed, ref, shallowRef, markRaw, onMounted, onBeforeUnmount } from 'vue'
import { phoneRotation } from '@/utils/liveOrientation'
import ArtPlayer from 'artplayer'
import Hls from 'hls.js'
import danmukuPlugin from 'artplayer-plugin-danmuku'
import { proxyCDN } from '@/api/pocket48'
import { isHttp478, reportReplayError } from '@/utils/replayError'
import { parseLRC } from '@/utils/danmaku'

const props = defineProps({
  live: Boolean,
  radio: Boolean,
  rotation: { type: Number, default: null },
  m3u8Url: { type: String, required: true },
  rawM3u8Url: { type: String, default: '' },
  danmakuUrl: { type: String, default: '' },
  coverUrl: { type: String, default: '' }
})

const emit = defineEmits(['ready', 'danmaku-error', 'duration', 'live-error', 'orientation'])
const playerDuration = ref('')
const detected = ref(0)
const angle = computed(() => props.rotation ?? detected.value)

function connectLive(video, url, instance) {
  let attempts = 0
  function detect() {
    if (props.radio || attempts++ >= 12 || detected.value) return
    try {
      detected.value = phoneRotation(video)
    } catch {
      // Some native HLS implementations disallow reading pixels.
      attempts = 12
    }
    if (detected.value) emit('orientation', detected.value)
  }
  video.addEventListener('timeupdate', detect)
  instance.on('destroy', () => video.removeEventListener('timeupdate', detect))
  if (Hls.isSupported()) {
    const hls = new Hls()
    instance.on('destroy', () => hls.destroy())
    hls.on(Hls.Events.ERROR, (_, data) => {
      if (!disposed && data.fatal) emit('live-error')
    })
    hls.loadSource(url)
    hls.attachMedia(video)
  } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
    video.src = url
    video.addEventListener('error', () => { if (!disposed) emit('live-error') }, { once: true })
  } else emit('live-error')
}

const containerRef = ref(null)
const art = shallowRef(null)
const danmakuData = shallowRef([])
const currentTime = ref(0)
let playerReady = false
let danmukuPluginInstance = null
let disposed = false
let playbackStoppedBy478 = false

function stopForHttp478(error, video, hls) {
  if (disposed || playbackStoppedBy478) return
  playbackStoppedBy478 = true
  hls?.stopLoad()
  video.pause()
  if (art.value?.fullscreenWeb) art.value.fullscreenWeb = false
  if (art.value?.fullscreen) art.value.fullscreen = false
  reportReplayError(error)
}

// A missing CORS header can hide the CDN status. Check only the failed segment.
async function checkSegmentStatus(url) {
  try {
    const response = await fetch(proxyCDN(url), {
      headers: { Range: 'bytes=0-0' },
      signal: AbortSignal.timeout(4000)
    })
    response.body?.cancel()
    return response.status
  } catch (error) {
    console.warn('[HLS] 无法确认分片状态', error.message)
    return 0
  }
}

async function fetchDanmaku() {
  if (!props.danmakuUrl) {
    console.log('[Danmaku] no URL, skipping')
    emit('danmaku-error', '弹幕地址缺失（API未返回msgFilePath）')
    return
  }
  try {
    const text = await fetchWithRetry(props.danmakuUrl)
    danmakuData.value = parseLRC(text)
    if (danmakuData.value.length === 0) {
      emit('danmaku-error', '弹幕数据为空或解析失败')
    }
  } catch (e) {
    console.log('[Danmaku] error:', e.message)
    emit('danmaku-error', '弹幕加载失败: ' + e.message)
  }
}

function showOverlayDanmaku() {
  if (!playerReady || !danmukuPluginInstance || danmakuData.value.length === 0) return
  // The overlay plugin mutates timestamps, including messages at 00:00.
  danmukuPluginInstance.load(danmakuData.value.map(dm => ({ ...dm })))
  danmukuPluginInstance.show()
}

function hideOverlayDanmaku() {
  danmukuPluginInstance?.hide(true)
}

async function fetchWithRetry(url, retries = 3) {
  for (let i = 0; i < retries; i++) {
    try {
      const resp = await fetch(url)
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`)
      return await resp.text()
    } catch (e) {
      if (disposed || isHttp478(e) || i === retries - 1) throw e
      console.warn(`[HLS] M3U8 第${i + 1}次失败，${retries - i - 1}秒后重试...`)
      await new Promise(r => setTimeout(r, (i + 1) * 1000))
    }
  }
}

defineExpose({ danmakuData, currentTime, art, playerDuration, showOverlayDanmaku, hideOverlayDanmaku })

onMounted(async () => {
  if (!containerRef.value) return

  art.value = markRaw(new ArtPlayer({
    container: containerRef.value,
    url: props.m3u8Url,
    type: 'm3u8',
    poster: props.coverUrl || '',
    customType: {
      m3u8: function (video, url, artInstance) {
        if (props.live) return connectLive(video, url, artInstance)
        const updateTime = () => { currentTime.value = video.currentTime }
        video.addEventListener('timeupdate', updateTime)
        artInstance.on('destroy', () => video.removeEventListener('timeupdate', updateTime))
        if (Hls.isSupported()) {
          fetchWithRetry(url).then(text => {
            if (disposed) return
            const cdnOrigin = new URL(props.rawM3u8Url || 'https://idol-vod.48.cn').origin
            const cdnPath = new URL(props.rawM3u8Url || 'https://idol-vod.48.cn/').pathname
            const baseDir = cdnPath.substring(0, cdnPath.lastIndexOf('/') + 1)
            // Rewrite TS segment URLs to direct CDN. TS files have ACAO:*.
            const rewritten = text.replace(
              /^(?!#)([^\s]+\.ts[^\s]*)$/gm,
              (match) => {
                if (match.startsWith('http')) {
                  return cdnOrigin + new URL(match).pathname
                }
                if (match.startsWith('/')) {
                  return cdnOrigin + match
                }
                return cdnOrigin + baseDir + match
              }
            )
            const blobUrl = URL.createObjectURL(new Blob([rewritten], { type: 'application/vnd.apple.mpegurl' }))
            const hls = new Hls({
              enableWorker: true,
              maxBufferLength: 60,
              maxMaxBufferLength: 120,
              startFragPrefetch: false,
              testBandwidth: false,
              fragLoadingTimeOut: 10000,
              fragLoadingMaxRetry: 0,
              fragLoadingRetryDelay: 500
            })
            hls.on(Hls.Events.ERROR, async (event, data) => {
              if (disposed || playbackStoppedBy478) return
              if (isHttp478(data)) {
                stopForHttp478(data, video, hls)
                return
              }
              if (data.fatal && data.frag?.url?.startsWith('https://idol-vod.48.cn/') &&
                  data.type === Hls.ErrorTypes.NETWORK_ERROR && !data.response?.code && !data.networkDetails?.status) {
                const status = await checkSegmentStatus(data.frag.url)
                if (disposed || playbackStoppedBy478) return
                if (status === 478) {
                  stopForHttp478({ status }, video, hls)
                  return
                }
              }
              if (data.fatal) {
                if (data.type === Hls.ErrorTypes.NETWORK_ERROR) {
                  hls.startLoad()
                } else if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
                  hls.recoverMediaError()
                }
              }
            })
            hls.on(Hls.Events.MANIFEST_PARSED, (event, data) => {
              const sec = data.levels?.[0]?.details?.totalduration || 0
              if (sec > 0) {
                const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = Math.floor(sec % 60)
                playerDuration.value = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
                emit('duration', playerDuration.value)
              }
            })
            hls.loadSource(blobUrl)
            hls.attachMedia(video)
            artInstance.hls = hls
            artInstance.on('destroy', () => { hls.destroy(); URL.revokeObjectURL(blobUrl) })
          }).catch(error => {
            if (disposed) return
            if (isHttp478(error)) stopForHttp478(error, video)
            else reportReplayError(error, '播放清单加载失败')
          })
        } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
          // Native HLS does not expose HTTP status through MediaError.
          video.addEventListener('error', async () => {
            if (disposed || playbackStoppedBy478) return
            try {
              await fetchWithRetry(url, 1)
            } catch (error) {
              if (isHttp478(error)) stopForHttp478(error, video)
              else if (!disposed) reportReplayError(error, '播放清单加载失败')
            }
          }, { once: true })
          video.src = url
        }
      }
    },
    isLive: props.live,
    autoplay: props.live,
    plugins: props.live ? [] : [
      danmukuPlugin({
        danmuku: [],
        speed: 144,
        opacity: 1,
        fontSize: window.innerWidth <= 768 ? 16 : 24,
        margin: [10, 30],
        heatmap: false,
        emitter: false
      })
    ],
    flip: false,
    playbackRate: true,
    aspectRatio: true,
    pip: true,
    screenshot: true,
    setting: true,
    hotkey: true,
    autoSize: !props.live,
    autoMini: window.innerWidth > 768,
    loop: false,
    fullscreen: true,
    fullscreenWeb: true,
    subtitleOffset: false,
    miniProgressBar: true,
    mutex: true,
    theme: '#409eff',
    lang: 'zh-cn'
  }))

  for (const key of Object.getOwnPropertyNames(art.value.plugins)) {
    const p = art.value.plugins[key]
    if (p && typeof p.load === 'function') {
      danmukuPluginInstance = p
      break
    }
  }

  art.value.on('ready', () => {
    playerReady = true

    if (window.innerWidth <= 768) {
      ['fullscreenWeb', 'volume', 'setting', 'pip', 'screenshot', 'playbackRate', 'aspectRatio', 'airplay', 'flip'].forEach(name => {
        try { art.value.controls.remove(name) } catch {}
      })
    }

    showOverlayDanmaku()
    emit('ready')
  })

  if (props.live) return
  await fetchDanmaku()
  showOverlayDanmaku()
})

onBeforeUnmount(() => {
  disposed = true
  if (art.value) {
    art.value.destroy()
    art.value = null
  }
})
</script>

<style scoped>
/* Apd = ArtPlayer Danmuku */
.replay-player {
  width: 100%;
  flex: 1;
  height: 100%;
  min-height: 300px;
  background: #000;
  border-radius: 8px;
  overflow: hidden;
}
.artplayer-container {
  width: 100%;
  height: 100%;
}
.live-player :deep(.art-video-player) { container-type: size; }
.live-player :deep(video.art-video) {
  object-fit: contain !important;
  transform: rotate(var(--angle)) !important;
}
.live-player.sideways :deep(video.art-video) {
  position: absolute !important;
  margin: 0 !important;
  width: 100cqh !important;
  height: 100cqw !important;
  left: calc(50% - 50cqh) !important;
  top: calc(50% - 50cqw) !important;
}
</style>

<style>
/* Hide danmaku send UI (keep toggle + settings + switch) */
.apd-input,
.apd-send,
.apd-info {
  display: none !important;
}
</style>
