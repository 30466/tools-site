import { ref, onMounted, onBeforeUnmount } from 'vue'
import { getCurrentLive } from '@/api/pocket48'

export function useCurrentLive(getMemberId) {
  const live = ref(null)
  const unavailable = ref(false)
  let request
  let timer
  let disposed = false

  async function refresh() {
    if (disposed || document.hidden || request) return
    const id = getMemberId()
    if (!id) return
    request = new AbortController()
    const timeout = setTimeout(() => request.abort(), 12000)
    try {
      const result = await getCurrentLive(id, request.signal)
      if (!disposed && id === getMemberId()) {
        live.value = result
        unavailable.value = false
      }
    } catch (error) {
      if (!disposed && id === getMemberId()) {
        live.value = null
        unavailable.value = true
        console.warn('[在播状态]', error.message)
      }
    } finally {
      clearTimeout(timeout)
      request = null
    }
  }

  onMounted(() => {
    timer = setInterval(refresh, 60000)
    document.addEventListener('visibilitychange', refresh)
  })
  onBeforeUnmount(() => {
    disposed = true
    clearInterval(timer)
    document.removeEventListener('visibilitychange', refresh)
    request?.abort()
  })
  return { live, unavailable, refresh }
}
