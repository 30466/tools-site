<template>
  <section class="replay-calendar" :class="{ 'radio-live': live?.liveType === 2 }">
    <header class="calendar-header">
      <h2>{{ memberName }} · 口袋48录播回放</h2>
      <span>{{ loading ? '加载中…' : (loadedAll ? '共 ' : '已加载 ') + totalCount + ' 条' }}</span>
    </header>

    <details class="notice">
      <summary>注意事项</summary>
      <ul>
        <li>按北京时间的开播日期归档，跨夜录播也在开播当天。</li>
        <li>选蓝色日期，再点下方时间条播放。查找更早的录播请先加载全部。</li>
        <li>直播和电台需使用服务器的 FFmpeg 和带宽。工具箱与谭思慧站共用 5 个转流进程，每场最多 10 人同时观看或收听，每个播放页面占 1 个名额。进程或本场名额已满时，暂时无法新增播放，请稍后重试，敬请谅解。</li>
        <li>HTTP 478 表示源站无法提供该录播，文件可能已损坏或移除。</li>
      </ul>
    </details>

    <el-calendar :model-value="calendarDate">
      <template #header>
        <div class="month-nav">
          <select v-model="selectedYear" aria-label="年份" @change="onYearMonthChange">
            <option v-for="year in yearList" :key="year" :value="year">{{ year }}年</option>
          </select>
          <select v-model="selectedMonth" aria-label="月份" @change="onYearMonthChange">
            <option v-for="month in monthList" :key="month" :value="month">{{ month }}月</option>
          </select>
          <button type="button" aria-label="上个月" title="上个月" @click="prevMonth">‹</button>
          <button type="button" :disabled="loading || loadingFull" @click="goOldest">最早</button>
          <button type="button" :disabled="loading || loadingFull" @click="goLatest">最新</button>
          <button type="button" aria-label="下个月" title="下个月" @click="nextMonth">›</button>
        </div>
      </template>
      <template #date-cell="{ data }">
        <button
          type="button"
          class="calendar-cell"
          :class="{ 'other-month': data.type !== 'current-month' }"
          :aria-label="data.day + '，' + (data.day === liveDay ? liveLabel + '，' : '') + (replaysByDate[data.day]?.length || 0) + ' 条录播'"
          :aria-pressed="selectedDate === data.day"
          @click.stop="selectDate(data.day)"
        >
          <span :class="{ 'replay-badge': replaysByDate[data.day], 'live-badge': data.day === liveDay }">{{ Number(data.day.slice(-2)) }}</span>
        </button>
      </template>
    </el-calendar>

    <div class="calendar-footer">
      <span class="legend">有录播</span>
      <button v-if="live" type="button" class="live-label" @click="openLive">
        ● {{ liveLabel }}
      </button>
      <small v-else-if="unavailable">在播状态未知</small>
      <el-button size="small" text type="primary" :loading="loadingFull" :disabled="loading" @click="loadAll">
        {{ loadingFull ? '加载中…' : loadedAll ? '刷新录播' : '加载全部录播' }}
      </el-button>
    </div>
    <div v-if="live && liveDay && selectedDate === liveDay" class="replay-list-section">
      <button type="button" class="replay-item" @click="openLive">
        <strong class="live-label">{{ liveLabel }}</strong>
        <span class="replay-title">{{ formatBeijingTime(live.ctime) }} · {{ live.title || '口袋48' }}</span>
        <span>{{ live.liveType === 2 ? '收听' : '观看' }}</span>
        <el-icon><VideoPlay /></el-icon>
      </button>
    </div>
    <div v-if="loaded && !totalCount && !live" class="empty-state">该成员暂无录播记录</div>
    <div v-else-if="selectedDate && loaded && (selectedDate !== liveDay || replaysForSelectedDate.length)" class="replay-list-section">
      <div class="replay-list-title">
        {{ selectedDate }} · {{ replaysForSelectedDate.length ? replaysForSelectedDate.length + ' 条录播' : '当日暂无录播' }}
      </div>
      <button
        v-for="r in replaysForSelectedDate"
        :key="r.liveId"
        type="button"
        class="replay-item"
        @click="emit('select-replay', r)"
      >
        <strong>{{ formatBeijingTime(r.ctime) }}</strong>
        <el-tag :type="r.liveType === 2 ? 'warning' : 'primary'" size="small">
          {{ r.liveType === 1 ? '直播' : r.liveType === 2 ? '电台' : r.liveType === 5 ? '游戏' : 'AI' }}
        </el-tag>
        <span class="replay-title" :title="r.title">{{ r.title || '无标题' }}</span>
        <small v-if="r.duration">{{ r.duration }}</small>
        <el-icon><VideoPlay /></el-icon>
      </button>
    </div>
  </section>
</template>

<script setup>
import { ref, computed, onMounted, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { VideoPlay } from '@element-plus/icons-vue'
import { useP48ReplayData } from '@/composables/useP48ReplayData'
import { useCurrentLive } from '@/composables/useCurrentLive'
import { formatBeijingTime, getBeijingParts, getArchiveDate } from '@/utils/time'

const props = defineProps({
  memberName: { type: String, default: '谭思慧' },
  roomMapCache: { type: Object, default: null }
})

const emit = defineEmits(['select-replay', 'select-live'])

function openLive() {
  if (live.value) emit('select-live', live.value)
}

const {
  loading, loadingFull, loaded, loadedAll, totalCount, replaysByDate, getMemberId,
  setMember, quickLoad, loadAll
} = useP48ReplayData()

const { live, unavailable, refresh } = useCurrentLive(getMemberId)
const liveDay = computed(() => live.value?.ctime ? getArchiveDate(live.value.ctime) : null)
const liveLabel = computed(() => live.value?.liveType === 2 ? '电台直播中' : '视频直播中')

const today = getBeijingParts()
const selectedYear = ref(today.year)
const selectedMonth = ref(today.month)
const selectedDate = ref('')
const calendarDate = computed(() => new Date(selectedYear.value, selectedMonth.value - 1, 1, 12))
const replaysForSelectedDate = computed(() => replaysByDate.value[selectedDate.value] || [])
const dates = computed(() => {
  const days = Object.keys(replaysByDate.value)
  if (liveDay.value) days.push(liveDay.value)
  return days.sort()
})
const earliestYear = computed(() => Number(dates.value[0]?.slice(0, 4)) || today.year)
const earliestMonth = computed(() => Number(dates.value[0]?.slice(5, 7)) || 1)
const latestYear = computed(() => Number(dates.value.at(-1)?.slice(0, 4)) || today.year)
const latestMonth = computed(() => Number(dates.value.at(-1)?.slice(5, 7)) || today.month)

const yearList = computed(() => {
  const years = []
  for (let y = earliestYear.value; y <= latestYear.value; y++) years.push(y)
  return years
})
const monthList = computed(() => {
  let start = 1, end = 12
  if (selectedYear.value === earliestYear.value) start = earliestMonth.value
  if (selectedYear.value === latestYear.value) end = latestMonth.value
  const months = []
  for (let m = start; m <= end; m++) months.push(m)
  return months
})

function selectDate(day) {
  if (!day) return
  // Keep the displayed month when picking an empty overflow cell.
  if (replaysByDate.value[day] || day === liveDay.value) {
    selectedYear.value = Number(day.slice(0, 4))
    selectedMonth.value = Number(day.slice(5, 7))
  }
  selectedDate.value = day
}

function prevMonth() {
  if (selectedYear.value === earliestYear.value && selectedMonth.value <= earliestMonth.value) {
    ElMessage.warning('已是最久远的录播记录月')
    return
  }
  if (selectedMonth.value === 1) { selectedMonth.value = 12; selectedYear.value-- }
  else { selectedMonth.value-- }
  onYearMonthChange()
}

function nextMonth() {
  if (selectedYear.value === latestYear.value && selectedMonth.value >= latestMonth.value) {
    ElMessage.warning('暂无更新的录播')
    return
  }
  if (selectedMonth.value === 12) { selectedMonth.value = 1; selectedYear.value++ }
  else { selectedMonth.value++ }
  onYearMonthChange()
}

async function goLatest() {
  await loadAll()
  resetToLatest()
}

async function goOldest() {
  await loadAll()
  selectDate(dates.value[0])
}

function resetToLatest() {
  selectDate(dates.value.at(-1))
}

defineExpose({ resetToLatest })

function onYearMonthChange() {
  if (!monthList.value.includes(selectedMonth.value)) {
    selectedMonth.value = monthList.value[0]
  }
  selectedDate.value = ''
}

onMounted(async () => {
  if (props.memberName && props.roomMapCache) {
    setMember(props.memberName, props.roomMapCache)
    await quickLoad()
    refresh()
    resetToLatest()
  }
})

watch(() => props.memberName, async (name) => {
  if (name && props.roomMapCache) {
    selectedDate.value = ''
    setMember(name, props.roomMapCache)
    await quickLoad()
    refresh()
    resetToLatest()
  }
})
</script>

<style scoped>
.replay-calendar {
  --ink: #243757;
  --blue: #306bd1;
  width: min(420px, calc(100% - 24px));
  margin: 32px auto;
  color: var(--ink);
  background: #fffefa;
  border-radius: 14px;
  box-shadow: 0 4px 0 #e4e8ee, 0 8px 0 #cdd5df, 0 14px 30px #12234338;
  font-size: 13px;
  font-variant-numeric: tabular-nums;
}
.calendar-header, .calendar-footer, .month-nav, .replay-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}
.calendar-header {
  position: relative;
  border-radius: 14px 14px 0 0;
  background: #284979;
  color: white;
  padding: 19px 16px 10px;
  flex-wrap: wrap;
}
.calendar-header::before, .calendar-header::after {
  content: '';
  position: absolute;
  top: -10px;
  left: 16%;
  width: 7px;
  height: 20px;
  border-radius: 5px;
  background: linear-gradient(90deg, #9ca9ba, white 40%, #8191ab);
  box-shadow: 0 2px 2px #132b50, 12px 0 #ced7e5, 12px 2px 2px #132b50;
}
.calendar-header::after { left: auto; right: 16%; transform: scaleX(-1); }
h2 { margin: 0; font-size: 15px; }
.calendar-header span { color: #d9e7ff; font-size: 12px; }
.notice { background: #fff4d8; color: #80550d; font-size: 12px; }
.notice summary { cursor: pointer; padding: 7px 16px; font-weight: 600; }
.notice ul { margin: 0; padding: 0 18px 10px 30px; line-height: 1.7; }
:deep(.el-calendar) { background: transparent; --el-calendar-cell-width: 34px; }
:deep(.el-calendar__header) { padding: 9px 12px 5px; border: 0; }
:deep(.el-calendar__body) { padding: 0 10px; }
:deep(.el-calendar-table thead th) { font-size: 12px; color: #677691; padding: 4px 0; }
:deep(.el-calendar-table td) { border: none !important; background: transparent; }
:deep(.el-calendar-table .el-calendar-day) { height: 34px; padding: 0; background: none; }
.month-nav { width: 100%; }
button, select {
  font: inherit;
  color: inherit;
  border: 0;
  background: transparent;
  cursor: pointer;
  padding: 0;
}
.month-nav select, .month-nav button { height: 30px; border-radius: 6px; }
.month-nav select { font-weight: 650; font-size: 14px; }
.month-nav button { min-width: 30px; background: #edf3fc; color: #365b91; padding: 0 6px; }
.month-nav button[aria-label] { font-size: 22px; line-height: 1; }
.month-nav button:first-of-type { margin-left: auto; }
.month-nav button:disabled { opacity: .5; cursor: wait; }
.calendar-cell { width: 100%; height: 100%; color: var(--ink); }
.calendar-cell.other-month { color: #a3adbb; }
.calendar-cell.other-month .replay-badge { background: #6580ad; }
.calendar-cell span {
  display: inline-grid;
  place-items: center;
  width: 28px;
  height: 28px;
  border-radius: 9px;
}
.calendar-cell .replay-badge { background: var(--blue); color: white; font-weight: 600; }
.calendar-cell[aria-pressed="true"] span { outline: 2px solid var(--ink); outline-offset: 1px; }
.calendar-cell:hover span, .month-nav button:hover { box-shadow: inset 0 0 0 2px #85b6ff; }
.calendar-footer { padding: 5px 14px 8px; }
.legend, .replay-list-title, .empty-state { font-size: 12px; color: #546682; }
.legend::before {
  display: inline-block;
  content: '';
  width: 9px;
  height: 9px;
  margin-right: 5px;
  border-radius: 3px;
  background: var(--blue);
}
.replay-list-section, .empty-state { border-top: 1px dashed #c6cfdd; padding: 10px 14px; }
.replay-list-title { margin-bottom: 4px; }
.replay-item { width: 100%; min-height: 36px; border-radius: 6px; padding: 4px; }
.replay-item:hover { background: #edf3fc; }
.replay-title { flex: 1; text-align: left; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.replay-item .el-icon { color: var(--blue); font-size: 18px; }
@media (max-width: 380px) {
  .month-nav { gap: 2px; }
  .month-nav button { padding: 0 4px; }
  .calendar-header { padding-inline: 10px; }
  h2 { font-size: 14px; }
}
.replay-calendar { --live-color: #b33751; }
.replay-calendar.radio-live { --live-color: #187567; }
.live-label { color: var(--live-color); font-weight: 600; font-size: 12px; }
.replay-calendar .calendar-cell span.live-badge { background: var(--live-color); color: white; font-weight: 600; }
</style>
