<template>
  <section v-if="opened" class="danmaku-timeline" aria-label="弹幕" @keydown.stop>
    <div class="dm-toolbar">
      <el-input
        v-model="query"
        clearable
        :prefix-icon="Search"
        placeholder="搜索用户名或弹幕内容"
        aria-label="搜索用户名或弹幕内容"
        @input="stopFollowing"
      />
      <el-button
        :icon="Aim"
        class="dm-locate"
        aria-label="回到当前"
        title="回到当前播放时间并恢复跟随"
        :disabled="!items.length"
        @click="resumeFollowing"
      />
    </div>
    <div class="dm-status">
      <span aria-live="polite">{{ keyword ? '找到 ' : '共 ' }}{{ results.length }} 条弹幕</span>
      <span v-if="items.length" :class="{ following }">{{ following ? '跟随播放中' : '自由浏览' }}</span>
    </div>
    <div
      ref="listRef"
      class="dm-list"
      tabindex="0"
      aria-label="弹幕列表"
      @wheel.passive="stopFollowing"
      @touchmove.passive="stopFollowing"
      @keydown="onListKey"
      @scroll="onScroll"
    >
      <div v-if="!results.length" class="empty-state">
        {{ items.length ? '未找到匹配的用户名或弹幕' : '暂无弹幕数据' }}
      </div>
      <button
        v-for="dm in results"
        :key="dm.id"
        v-memo="[dm, dm === current, dm === picked]"
        type="button"
        class="dm-item"
        :class="{ active: dm === current, picked: dm === picked }"
        @click="seek(dm)"
      >
        <span class="dm-time">{{ dm.timestamp }}</span>
        <span class="dm-user">{{ dm.user || '匿名' }}</span>
        <span class="dm-text" :style="{ color: dm.color }">{{ dm.text }}</span>
      </button>
    </div>
  </section>
</template>

<script setup>
import { computed, nextTick, ref, shallowRef, watch } from 'vue'
import { Aim, Search } from '@element-plus/icons-vue'

const emit = defineEmits(['seek'])
const props = defineProps({
  danmakuData: { type: Array, default: () => [] },
  currentTime: { type: Number, default: 0 },
  visible: Boolean
})

// Defer large lists until the first visit, then preserve scroll and search across tabs.
const opened = ref(props.visible)
watch(() => props.visible, visible => {
  if (visible) opened.value = true
})

const listRef = ref(null)
const query = ref('')
const following = ref(true)
const picked = shallowRef(null)
const keyword = computed(() => normalize(query.value.trim()))

function normalize(value) {
  return value.normalize('NFKC').toLowerCase()
}

function formatTime(seconds) {
  const h = Math.floor(seconds / 3600)
  const m = Math.floor(seconds / 60) % 60
  const s = Math.floor(seconds % 60)
  return (h ? [h, m, s] : [m, s]).map(n => String(n).padStart(2, '0')).join(':')
}

// Keep the overlay's data untouched. Index each replay only once, in time order.
const items = computed(() => props.danmakuData.map(({ time, user, text, color }, id) => ({
  id, time, user, text, color,
  timestamp: formatTime(time),
  searchable: normalize(user + '\n' + text)
})).sort((a, b) => a.time - b.time))

const results = computed(() => {
  const term = keyword.value
  return term ? items.value.filter(dm => dm.searchable.includes(term)) : items.value
})

// Find the last message at or before the playhead, even after a backwards seek.
const current = computed(() => {
  if (!following.value || !props.visible) return null
  const rows = items.value
  let low = 0
  let high = rows.length
  while (low < high) {
    const mid = Math.floor((low + high) / 2)
    if (rows[mid].time <= props.currentTime) low = mid + 1
    else high = mid
  }
  return rows[low - 1] || null
})

function stopFollowing() {
  following.value = false
}

function seek(dm) {
  stopFollowing()
  picked.value = dm
  emit('seek', dm.time)
}

function resumeFollowing() {
  query.value = ''
  picked.value = null
  following.value = true
  nextTick(centerCurrent)
}

let followTop = 0

function centerCurrent() {
  const list = listRef.value
  if (!list || !props.visible || !following.value) return
  const row = list.querySelector('.dm-item.active')
  list.scrollTop = row ? row.offsetTop - (list.clientHeight - row.offsetHeight) / 2 : 0
  followTop = list.scrollTop
}

function onScroll() {
  // Scrolling from the scrollbar or keyboard is manual. Ignore our own centering.
  if (props.visible && Math.abs(listRef.value.scrollTop - followTop) > 1) stopFollowing()
}

function onListKey(event) {
  if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '].includes(event.key)) {
    stopFollowing()
  }
}

watch([current, () => props.visible], () => nextTick(centerCurrent), { immediate: true })
watch(keyword, () => {
  picked.value = null
  if (!following.value && listRef.value) listRef.value.scrollTop = 0
})
</script>

<style scoped>
.danmaku-timeline { display: flex; flex-direction: column; height: 100%; }
.dm-toolbar, .dm-status { display: flex; gap: 8px; align-items: center; }
.dm-status { justify-content: space-between; font-size: 12px; color: #ccc; padding-top: 6px; }
.dm-list { position: relative; flex: 1; overflow-y: auto; padding: 8px 0; overflow-anchor: none; }
.dm-item {
  background: transparent;
  font: inherit;
  border: none;
  text-align: left;
  width: 100%;
  display: flex;
  gap: 6px;
  padding: 5px 8px;
  border-radius: 4px;
  transition: background 0.15s;
  cursor: pointer;
}
.dm-item:hover {
  background: rgba(255,255,255,0.08);
}
.dm-item.picked, .dm-item.active {
  background: rgba(64, 158, 255, 0.2);
}
.dm-time {
  font-family: monospace;
  font-size: 12px;
  color: #888;
  flex-shrink: 0;
  min-width: 48px;
}
.dm-user {
  font-size: 12px;
  color: #999;
  flex-shrink: 0;
  max-width: min(120px, 32%);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.dm-text {
  font-size: 13px;
  word-break: break-word;
  color: #ccc;
}
.empty-state {
  color: #888;
  text-align: center;
  padding: 40px 0;
  font-size: 14px;
}
</style>
