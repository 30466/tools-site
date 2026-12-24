<template>
  <P48ReplayPlayer
    v-if="source && !failed"
    live
    :radio="radio"
    :rotation="rotation"
    :m3u8-url="source"
    @orientation="$emit('orientation', $event)"
    @live-error="onLiveError"
  />
  <div v-else class="connection">
    {{ failed || '正在连接，请稍候…' }}
    <el-button v-if="failed" size="small" @click="connect">重试</el-button>
  </div>
</template>

<script setup>
import { ElMessageBox } from 'element-plus'
import { onMounted, onBeforeUnmount, ref } from 'vue'
import P48ReplayPlayer from './P48ReplayPlayer.vue'

defineEmits(['orientation'])
const props = defineProps({
  radio: Boolean,
  liveId: String,
  rotation: { type: Number, default: null }
})
const source = ref('')
const failed = ref('')
const controller = new AbortController()

let leaveUrl = ''
function release() {
  if (!leaveUrl) return
  fetch(leaveUrl, { method: 'POST', keepalive: true }).catch(() => {})
  leaveUrl = ''
}

function onLiveError() {
  release()
  failed.value = '直播已结束或连接中断'
}

async function connect() {
  source.value = ''
  failed.value = ''
  if (!props.liveId) {
    source.value = '/__live/live.m3u8'
    return
  }
  try {
    const res = await fetch('/p48-live/' + props.liveId + '/start', {
      method: 'POST', signal: controller.signal
    })
    const data = await res.json().catch(() => null)
    if (res.ok && data?.source) {
      leaveUrl = data.leave || ''
      if (controller.signal.aborted) return release()
      source.value = data.source
    } else {
      failed.value = data?.error || '无法连接直播服务，请稍后重试'
      if (data?.code === 'ROOMS_FULL' || data?.code === 'VIEWERS_FULL') {
        ElMessageBox.alert(failed.value, data.code === 'ROOMS_FULL' ? '转流进程已满' : '本场人数已满', {
          type: 'warning', confirmButtonText: '知道了', closeOnClickModal: false
        }).catch(() => {})
      }
    }
  } catch {
    if (!controller.signal.aborted) failed.value = '直播服务连接失败'
  }
}

function onPageHide(event) {
  if (!event.persisted) release()
}

onMounted(() => {
  window.addEventListener('pagehide', onPageHide)
  connect()
})
onBeforeUnmount(() => {
  window.removeEventListener('pagehide', onPageHide)
  controller.abort()
  release()
})
</script>

<style scoped>
.connection { margin: auto; color: white; }
</style>
