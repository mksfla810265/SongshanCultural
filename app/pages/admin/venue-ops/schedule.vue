<script setup lang="ts">
import FormDateInput from '~/components/form/FormDateInput.vue'
import { ACTIVITY_SEARCH_PATHS } from '~~/shared/constants/activity-search'

definePageMeta({ layout: 'admin' })

// All date strings are in Asia/Taipei (UTC+8)
function todayInTaipei(): string {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Taipei' })
}

// Date selection
const selectedDate = ref(todayInTaipei())

// Shifts
const shifts = [
  { key: 'morning', label: '早班', time: '08:00 - 16:00' },
  { key: 'afternoon', label: '中班', time: '16:00 - 24:00' },
  { key: 'night', label: '晚班', time: '00:00 - 08:00' },
]

function formatTaipeiDate(d: Date): string {
  return d.toLocaleDateString('en-CA', { timeZone: 'Asia/Taipei' })
}

// Weekly view
const weekDays = computed(() => {
  const today = todayInTaipei()
  // Parse "YYYY-MM-DD" as local date so getDay() reflects the intended weekday
  const [y, m, dd] = selectedDate.value.split('-').map(Number)
  const start = new Date(y!, (m! - 1), dd!)
  const day = start.getDay()
  const monday = new Date(start)
  monday.setDate(start.getDate() - (day === 0 ? 6 : day - 1))

  const days = []
  for (let i = 0; i < 7; i++) {
    const d = new Date(monday)
    d.setDate(monday.getDate() + i)
    const dateStr = formatTaipeiDate(d)
    days.push({
      date: dateStr,
      label: `${d.getMonth() + 1}/${d.getDate()}`,
      dayName: ['一', '二', '三', '四', '五', '六', '日'][i],
      isToday: dateStr === today,
      isSelected: dateStr === selectedDate.value,
    })
  }
  return days
})

// Schedule data: keyed by `${date}_${shift}`
const scheduleData = ref<Record<string, string>>({})

const weekRange = computed(() => {
  const days = weekDays.value
  return { startDate: days[0]!.date, endDate: days[days.length - 1]!.date }
})

type ShiftKey = 'morning' | 'afternoon' | 'night'
type DayEntry = Partial<Record<ShiftKey, string>>
type ScheduleItem = { date: string, data: DayEntry }
type ScheduleResponse =
  | ScheduleItem[]
  | Record<string, DayEntry>
  | { schedule?: ScheduleItem[] | Record<string, DayEntry> }
  | null

const { data: existingSchedule, refresh: refreshSchedule } = await useFetch<ScheduleResponse>(
  '/api/admin/venue-ops/schedule',
  {
    query: computed(() => weekRange.value),
    watch: [weekRange],
  },
)

function applyExisting(val: ScheduleResponse) {
  if (!val) return
  const unwrapped = !Array.isArray(val) && typeof val === 'object' && 'schedule' in val && val.schedule
    ? val.schedule
    : val

  const next: Record<string, string> = {}
  const entries: Array<[string, DayEntry]> = Array.isArray(unwrapped)
    ? (unwrapped as ScheduleItem[]).map(item => [item.date, item.data ?? {}])
    : Object.entries(unwrapped as Record<string, DayEntry>)

  for (const [date, entry] of entries) {
    if (!date || !entry) continue
    for (const shift of ['morning', 'afternoon', 'night'] as ShiftKey[]) {
      if (entry[shift]) next[`${date}_${shift}`] = entry[shift] as string
    }
  }
  scheduleData.value = next
}

applyExisting(existingSchedule.value)
watch(existingSchedule, applyExisting)

function getScheduleKey(date: string, shift: string) {
  return `${date}_${shift}`
}

function getStaffName(date: string, shift: string) {
  return scheduleData.value[getScheduleKey(date, shift)] || ''
}

function setStaffName(date: string, shift: string, name: string) {
  scheduleData.value[getScheduleKey(date, shift)] = name
}

function shiftSelectedDate(deltaDays: number) {
  const [y, m, dd] = selectedDate.value.split('-').map(Number)
  const d = new Date(y!, (m! - 1), dd!)
  d.setDate(d.getDate() + deltaDays)
  selectedDate.value = formatTaipeiDate(d)
}

function prevWeek() {
  shiftSelectedDate(-7)
}

function nextWeek() {
  shiftSelectedDate(7)
}

function goToToday() {
  selectedDate.value = todayInTaipei()
}

const submitting = ref(false)

async function handleSave() {
  submitting.value = true
  try {
    const weekDates = new Set(weekDays.value.map(d => d.date))
    const byDate: Record<string, DayEntry> = {}
    for (const [key, value] of Object.entries(scheduleData.value)) {
      const [date, shift] = key.split('_') as [string, ShiftKey]
      if (!date || !shift || !weekDates.has(date)) continue
      const trimmed = (value ?? '').trim()
      if (!trimmed) continue
      byDate[date] ??= {}
      byDate[date]![shift] = trimmed
    }

    const entries = Object.entries(byDate)
    if (entries.length === 0) {
      return
    }

    await Promise.all(
      entries.map(([date, data]) =>
        $fetch('/api/admin/venue-ops/schedule', {
          method: 'POST',
          body: { date, data },
        }),
      ),
    )
    await refreshSchedule()
  }
  catch (err) {
    console.error('Failed to save schedule:', err)
  }
  finally {
    submitting.value = false
  }
}
</script>

<template>
  <div>
    <!-- Header -->
    <div class="mb-6">
      <NuxtLink
        :to="ACTIVITY_SEARCH_PATHS.venueOps"
        class="mb-2 inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-700"
      >
        <LucideArrowLeft class="h-4 w-4" />
        返回場務列表
      </NuxtLink>
      <h1 class="text-2xl font-bold text-gray-900">場務排班</h1>
      <p class="mt-1 text-sm text-gray-500">管理場務人員輪班排程</p>
    </div>

    <!-- Date navigation -->
    <div class="mb-6 flex items-center gap-3">
      <button
        type="button"
        class="rounded-lg border border-gray-300 p-2 hover:bg-gray-50"
        @click="prevWeek"
      >
        <LucideChevronLeft class="h-4 w-4" />
      </button>
      <FormDateInput
        v-model="selectedDate"
        class="w-48"
      />
      <button
        type="button"
        class="rounded-lg border border-gray-300 p-2 hover:bg-gray-50"
        @click="nextWeek"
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

    <!-- Schedule grid -->
    <div class="rounded-xl border border-gray-200 bg-white shadow-sm overflow-x-auto">
      <table class="w-full min-w-[700px]">
        <thead>
          <tr class="bg-gray-50">
            <th class="sticky left-0 z-10 bg-gray-50 px-4 py-3 text-left text-xs font-medium text-gray-500">
              班次
            </th>
            <th
              v-for="day in weekDays"
              :key="day.date"
              class="px-3 py-3 text-center text-xs font-medium"
              :class="day.isToday ? 'bg-teal-50 text-teal-700' : 'text-gray-500'"
            >
              <div>週{{ day.dayName }}</div>
              <div class="mt-0.5 text-sm" :class="day.isToday ? 'font-bold' : ''">
                {{ day.label }}
              </div>
            </th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="shift in shifts" :key="shift.key" class="border-t border-gray-100">
            <td class="sticky left-0 z-10 bg-white px-4 py-3">
              <div class="text-sm font-medium text-gray-900">{{ shift.label }}</div>
              <div class="text-xs text-gray-400">{{ shift.time }}</div>
            </td>
            <td
              v-for="day in weekDays"
              :key="`${day.date}_${shift.key}`"
              class="px-2 py-2"
              :class="day.isToday ? 'bg-teal-50/30' : ''"
            >
              <input
                :value="getStaffName(day.date, shift.key)"
                type="text"
                placeholder="—"
                class="w-full rounded border border-gray-200 px-2 py-1.5 text-center text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                @input="setStaffName(day.date, shift.key, ($event.target as HTMLInputElement).value)"
              />
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- Save button -->
    <div class="mt-6 flex justify-end">
      <button
        type="button"
        :disabled="submitting"
        class="rounded-xl bg-teal-700 px-8 py-3 text-sm font-medium text-white transition-colors hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50"
        @click="handleSave"
      >
        <LucideLoader2 v-if="submitting" class="mr-2 inline h-4 w-4 animate-spin" />
        <LucideSave v-else class="mr-2 inline h-4 w-4" />
        儲存排班
      </button>
    </div>
  </div>
</template>
