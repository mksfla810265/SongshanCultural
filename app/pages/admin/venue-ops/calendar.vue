<script setup lang="ts">
import { VENUES } from '~~/shared/constants/venues'

definePageMeta({ layout: 'admin' })

// All date strings are in Asia/Taipei (UTC+8)
function formatTaipeiDate(d: Date): string {
  return d.toLocaleDateString('en-CA', { timeZone: 'Asia/Taipei' })
}

function todayInTaipei(): string {
  return formatTaipeiDate(new Date())
}

// Current month navigation
const currentDate = ref(new Date())

const currentYear = computed(() => currentDate.value.getFullYear())
const currentMonth = computed(() => currentDate.value.getMonth())

const monthLabel = computed(() =>
  `${currentYear.value}年${String(currentMonth.value + 1).padStart(2, '0')}月`,
)

function prevMonth() {
  const d = new Date(currentDate.value)
  d.setMonth(d.getMonth() - 1)
  currentDate.value = d
}

function nextMonth() {
  const d = new Date(currentDate.value)
  d.setMonth(d.getMonth() + 1)
  currentDate.value = d
}

function goToToday() {
  currentDate.value = new Date()
}

// Calendar grid
const calendarDays = computed(() => {
  const year = currentYear.value
  const month = currentMonth.value

  const firstDay = new Date(year, month, 1)
  const lastDay = new Date(year, month + 1, 0)

  // Start from Monday
  let startOffset = firstDay.getDay() - 1
  if (startOffset < 0) startOffset = 6

  const days: Array<{
    date: string
    day: number
    isCurrentMonth: boolean
    isToday: boolean
    events: typeof calendarEvents.value
  }> = []

  // Previous month days
  for (let i = startOffset - 1; i >= 0; i--) {
    const d = new Date(year, month, -i)
    days.push({
      date: formatTaipeiDate(d),
      day: d.getDate(),
      isCurrentMonth: false,
      isToday: false,
      events: [],
    })
  }

  // Current month days
  const today = todayInTaipei()
  for (let i = 1; i <= lastDay.getDate(); i++) {
    const d = new Date(year, month, i)
    const dateStr = formatTaipeiDate(d)
    days.push({
      date: dateStr,
      day: i,
      isCurrentMonth: true,
      isToday: dateStr === today,
      events: calendarEvents.value.filter(e => e.date === dateStr),
    })
  }

  // Next month days to fill grid
  const remaining = 7 - (days.length % 7)
  if (remaining < 7) {
    for (let i = 1; i <= remaining; i++) {
      const d = new Date(year, month + 1, i)
      days.push({
        date: formatTaipeiDate(d),
        day: d.getDate(),
        isCurrentMonth: false,
        isToday: false,
        events: [],
      })
    }
  }

  return days
})

// Mock events data
const calendarEvents = ref([
  {
    id: '1',
    date: formatTaipeiDate(new Date()),
    venue: '1號倉庫',
    event: '點交',
    company: '台北文創',
    activity: '春季展覽',
    time: '09:00',
    type: 'handover' as const,
  },
  {
    id: '2',
    date: formatTaipeiDate(new Date()),
    venue: '2號倉庫',
    event: '安檢',
    company: '新光集團',
    activity: '產品發表會',
    time: '14:00',
    type: 'safety' as const,
  },
  {
    id: '3',
    date: formatTaipeiDate(new Date(Date.now() + 86400000)),
    venue: '3號倉庫',
    event: '接電',
    company: '遠東百貨',
    activity: '年終特賣',
    time: '10:00',
    type: 'power' as const,
  },
  {
    id: '4',
    date: formatTaipeiDate(new Date(Date.now() + 172800000)),
    venue: '5號倉庫',
    event: '協調會',
    company: '華碩電腦',
    activity: '新品展示',
    time: '15:00',
    type: 'meeting' as const,
  },
])

const eventTypeColors: Record<string, string> = {
  handover: 'bg-teal-50 text-teal-700 border-teal-200',
  safety: 'bg-orange-50 text-orange-700 border-orange-200',
  power: 'bg-blue-50 text-blue-700 border-blue-200',
  meeting: 'bg-purple-50 text-purple-700 border-purple-200',
  equipment: 'bg-green-50 text-green-700 border-green-200',
  engineering: 'bg-gray-50 text-gray-700 border-gray-200',
}

// Add manual entry
const showAddModal = ref(false)
const newEntry = ref({
  date: '',
  venue: '',
  event: '',
  company: '',
  activity: '',
  time: '',
  type: 'engineering' as string,
})

function openAddModal(date?: string) {
  newEntry.value = {
    date: date || todayInTaipei(),
    venue: '',
    event: '',
    company: '',
    activity: '',
    time: '',
    type: 'engineering',
  }
  showAddModal.value = true
}

function addEntry() {
  if (!newEntry.value.date || !newEntry.value.event) return

  // Check for double-booking
  const existing = calendarEvents.value.find(
    e => e.date === newEntry.value.date
      && e.venue === newEntry.value.venue
      && e.time === newEntry.value.time,
  )

  if (existing) {
    alert('此時段已有排程，不能重複登記')
    return
  }

  calendarEvents.value.push({
    id: String(Date.now()),
    ...newEntry.value,
  })
  showAddModal.value = false
}

const weekDayNames = ['一', '二', '三', '四', '五', '六', '日']

// Selected day detail
const selectedDay = ref<string | null>(null)
const selectedDayEvents = computed(() => {
  if (!selectedDay.value) return []
  return calendarEvents.value.filter(e => e.date === selectedDay.value)
})
</script>

<template>
  <div>
    <!-- Header -->
    <div class="mb-6">
      <NuxtLink
        to="/admin/venue-ops"
        class="mb-2 inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-700"
      >
        <LucideArrowLeft class="h-4 w-4" />
        返回場務列表
      </NuxtLink>
      <div class="flex items-center justify-between">
        <div>
          <h1 class="text-2xl font-bold text-gray-900">檔期行事曆</h1>
          <p class="mt-1 text-sm text-gray-500">場務排程總覽，如已有排程不能重複登記</p>
        </div>
        <button
          type="button"
          class="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800"
          @click="openAddModal()"
        >
          <LucidePlus class="h-4 w-4" />
          新增排程
        </button>
      </div>
    </div>

    <!-- Month navigation -->
    <div class="mb-4 flex items-center gap-3">
      <button
        type="button"
        class="rounded-lg border border-gray-300 p-2 hover:bg-gray-50"
        @click="prevMonth"
      >
        <LucideChevronLeft class="h-4 w-4" />
      </button>
      <h2 class="min-w-[120px] text-center text-lg font-semibold text-gray-900">
        {{ monthLabel }}
      </h2>
      <button
        type="button"
        class="rounded-lg border border-gray-300 p-2 hover:bg-gray-50"
        @click="nextMonth"
      >
        <LucideChevronRight class="h-4 w-4" />
      </button>
      <button
        type="button"
        class="rounded-lg bg-gray-100 px-3 py-2 text-sm font-medium text-gray-600 hover:bg-gray-200"
        @click="goToToday"
      >
        今天
      </button>
    </div>

    <!-- Calendar grid -->
    <div class="rounded-xl border border-gray-200 bg-white shadow-sm overflow-hidden">
      <!-- Week day headers -->
      <div class="grid grid-cols-7 bg-gray-50">
        <div
          v-for="day in weekDayNames"
          :key="day"
          class="px-2 py-2 text-center text-xs font-medium text-gray-500"
        >
          週{{ day }}
        </div>
      </div>

      <!-- Days grid -->
      <div class="grid grid-cols-7">
        <div
          v-for="day in calendarDays"
          :key="day.date"
          class="min-h-[100px] border-t border-r border-gray-100 p-1.5 last:border-r-0 cursor-pointer hover:bg-gray-50/50 transition-colors"
          :class="{
            'bg-white': day.isCurrentMonth,
            'bg-gray-50/50': !day.isCurrentMonth,
            'ring-2 ring-inset ring-teal-500': day.isToday,
            'bg-teal-50/30': selectedDay === day.date,
          }"
          @click="selectedDay = selectedDay === day.date ? null : day.date"
        >
          <div class="mb-1 flex items-center justify-between">
            <span
              class="inline-flex h-6 w-6 items-center justify-center rounded-full text-xs"
              :class="{
                'font-bold text-gray-900': day.isCurrentMonth,
                'text-gray-400': !day.isCurrentMonth,
                'bg-teal-700 text-white': day.isToday,
              }"
            >
              {{ day.day }}
            </span>
            <button
              v-if="day.isCurrentMonth"
              type="button"
              class="rounded p-0.5 text-gray-300 hover:bg-gray-100 hover:text-gray-500"
              @click.stop="openAddModal(day.date)"
            >
              <LucidePlus class="h-3 w-3" />
            </button>
          </div>

          <!-- Events -->
          <div class="space-y-0.5">
            <div
              v-for="event in day.events.slice(0, 3)"
              :key="event.id"
              class="truncate rounded border px-1 py-0.5 text-[10px] leading-tight"
              :class="eventTypeColors[event.type] || eventTypeColors.engineering"
              :title="`${event.venue}_${event.event}_${event.company}_${event.activity}_${event.time}`"
            >
              {{ event.venue }}_{{ event.event }}
            </div>
            <div
              v-if="day.events.length > 3"
              class="px-1 text-[10px] text-gray-400"
            >
              +{{ day.events.length - 3 }} 更多
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Selected day detail panel -->
    <div v-if="selectedDay && selectedDayEvents.length > 0" class="mt-4 rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
      <h3 class="mb-3 font-semibold text-gray-900">
        {{ selectedDay }} 排程詳情
      </h3>
      <div class="space-y-2">
        <div
          v-for="event in selectedDayEvents"
          :key="event.id"
          class="flex items-center justify-between rounded-lg border px-4 py-3"
          :class="eventTypeColors[event.type] || eventTypeColors.engineering"
        >
          <div>
            <div class="text-sm font-medium">
              {{ event.venue }}_{{ event.event }}_{{ event.company }}_{{ event.activity }}
            </div>
            <div class="mt-0.5 text-xs opacity-75">
              登記時間：{{ event.time }}
            </div>
          </div>
        </div>
      </div>
    </div>

    <div v-else-if="selectedDay" class="mt-4 rounded-xl border border-dashed border-gray-200 p-8 text-center">
      <p class="text-sm text-gray-400">此日期尚無排程</p>
    </div>

    <!-- Add entry modal -->
    <Teleport to="body">
      <Transition name="modal-fade">
        <div
          v-if="showAddModal"
          class="fixed inset-0 z-50 flex items-center justify-center bg-black/40"
          @click.self="showAddModal = false"
        >
        <div class="modal-panel mx-4 w-full max-w-md rounded-xl bg-white p-6 shadow-xl">
          <div class="mb-4 flex items-center justify-between">
            <h3 class="text-lg font-semibold text-gray-900">新增排程</h3>
            <button
              type="button"
              class="rounded-lg p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600"
              @click="showAddModal = false"
            >
              <LucideX class="h-5 w-5" />
            </button>
          </div>

          <div class="space-y-3">
            <div>
              <label class="mb-1 block text-sm font-medium text-gray-700">日期</label>
              <input
                v-model="newEntry.date"
                type="date"
                class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
              />
            </div>
            <div>
              <label class="mb-1 block text-sm font-medium text-gray-700">使用場地</label>
              <select
                v-model="newEntry.venue"
                class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
              >
                <option value="">請選擇場地</option>
                <option v-for="v in VENUES" :key="v.id" :value="v.name">
                  {{ v.name }}
                </option>
              </select>
            </div>
            <div>
              <label class="mb-1 block text-sm font-medium text-gray-700">事件類型</label>
              <select
                v-model="newEntry.type"
                class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
              >
                <option value="handover">點交</option>
                <option value="safety">安檢</option>
                <option value="power">接拆電</option>
                <option value="meeting">協調會</option>
                <option value="equipment">設備</option>
                <option value="engineering">工程作業</option>
              </select>
            </div>
            <div>
              <label class="mb-1 block text-sm font-medium text-gray-700">事件說明</label>
              <input
                v-model="newEntry.event"
                type="text"
                placeholder="例如：點交、安檢、工程維修..."
                class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
              />
            </div>
            <div class="grid grid-cols-2 gap-3">
              <div>
                <label class="mb-1 block text-sm font-medium text-gray-700">公司名稱</label>
                <input
                  v-model="newEntry.company"
                  type="text"
                  placeholder="公司名稱"
                  class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                />
              </div>
              <div>
                <label class="mb-1 block text-sm font-medium text-gray-700">活動名稱</label>
                <input
                  v-model="newEntry.activity"
                  type="text"
                  placeholder="活動名稱"
                  class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                />
              </div>
            </div>
            <div>
              <label class="mb-1 block text-sm font-medium text-gray-700">登記時間</label>
              <input
                v-model="newEntry.time"
                type="time"
                class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
              />
            </div>
          </div>

          <div class="mt-6 flex justify-end gap-2">
            <button
              type="button"
              class="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-600 hover:bg-gray-50"
              @click="showAddModal = false"
            >
              取消
            </button>
            <button
              type="button"
              :disabled="!newEntry.date || !newEntry.event"
              class="rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-50"
              @click="addEntry"
            >
              新增
            </button>
          </div>
        </div>
        </div>
      </Transition>
    </Teleport>
  </div>
</template>
