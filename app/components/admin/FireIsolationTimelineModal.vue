<script setup lang="ts">
import dayjs from 'dayjs'

interface FireIsolationPeriod {
  startTime?: string | null
  endTime?: string | null
}

interface FireIsolationSchedule {
  venueId?: string | null
  venueName?: string | null
  periods?: FireIsolationPeriod[] | null
}

interface TimelinePeriod {
  key: string
  venueKey: string
  venueName: string
  periodNumber: number
  date: string
  startTime: string
  endTime: string
  startLabel: string
  endLabel: string
  left: number
  width: number
  color: string
}

const props = defineProps<{
  schedules?: FireIsolationSchedule[] | null
  startDate?: string | null
  endDate?: string | null
}>()

const emit = defineEmits<{
  close: []
}>()

const START_HOUR = 7
const END_HOUR = 23
const TOTAL_MINUTES = (END_HOUR - START_HOUR) * 60
const venueColors = [
  '#0f766e',
  '#2563eb',
  '#c2410c',
  '#7c3aed',
  '#be123c',
  '#047857',
  '#a16207',
  '#0369a1',
]

const selectedPeriod = ref<TimelinePeriod | null>(null)
const tooltipPosition = ref({ left: 0, top: 0 })

const venues = computed(() => (props.schedules ?? []).map((schedule, scheduleIndex) => ({
  key: schedule.venueId || `venue-${scheduleIndex}`,
  name: schedule.venueName || schedule.venueId || '未指定場地',
  color: venueColors[scheduleIndex % venueColors.length],
})))

const timelinePeriods = computed<TimelinePeriod[]>(() => {
  const venueByKey = new Map(venues.value.map(venue => [venue.key, venue]))

  return (props.schedules ?? []).flatMap((schedule, scheduleIndex) => {
    const venueKey = schedule.venueId || `venue-${scheduleIndex}`
    const venue = venueByKey.get(venueKey)!

    return (schedule.periods ?? []).flatMap((period, periodIndex) => {
      const start = dayjs(period.startTime)
      const end = dayjs(period.endTime)
      if (!period.startTime || !period.endTime || !start.isValid() || !end.isValid()) return []

      const date = start.format('YYYY-MM-DD')
      const startMinutes = start.hour() * 60 + start.minute()
      const endMinutes = end.hour() * 60 + end.minute()
      const visibleStart = Math.max(startMinutes, START_HOUR * 60)
      const visibleEnd = Math.min(endMinutes, END_HOUR * 60)
      if (visibleEnd <= visibleStart) return []

      return [{
        key: `${venueKey}-${periodIndex}-${period.startTime}-${period.endTime}`,
        venueKey,
        venueName: venue.name,
        periodNumber: periodIndex + 1,
        date,
        startTime: period.startTime,
        endTime: period.endTime,
        startLabel: start.format('HH:mm'),
        endLabel: end.format('HH:mm'),
        left: ((visibleStart - START_HOUR * 60) / TOTAL_MINUTES) * 100,
        width: ((visibleEnd - visibleStart) / TOTAL_MINUTES) * 100,
        color: venue.color,
      }]
    })
  }).sort((a, b) => a.startTime.localeCompare(b.startTime) || a.endTime.localeCompare(b.endTime))
})

const rangeStart = computed(() => {
  const requested = parseDate(props.startDate)
  if (requested) return requested
  return timelinePeriods.value[0]?.date ?? null
})

const rangeEnd = computed(() => {
  const requested = parseDate(props.endDate)
  if (requested) return requested
  return timelinePeriods.value.at(-1)?.date ?? rangeStart.value
})

const dateRows = computed(() => {
  if (!rangeStart.value || !rangeEnd.value) return []

  let start = dayjs(rangeStart.value)
  let end = dayjs(rangeEnd.value)
  if (end.isBefore(start, 'day')) [start, end] = [end, start]

  const rows: Array<{ date: string, label: string, periods: TimelinePeriod[] }> = []
  let cursor = start
  while (cursor.isBefore(end, 'day') || cursor.isSame(end, 'day')) {
    const date = cursor.format('YYYY-MM-DD')
    rows.push({
      date,
      label: cursor.format('YYYY/MM/DD'),
      periods: timelinePeriods.value.filter(period => period.date === date),
    })
    cursor = cursor.add(1, 'day')
  }
  return rows
})

const hourTicks = Array.from({ length: END_HOUR - START_HOUR + 1 }, (_, index) => START_HOUR + index)

function parseDate(value?: string | null) {
  if (!value) return null
  const parsed = dayjs(value)
  return parsed.isValid() ? parsed.format('YYYY-MM-DD') : null
}

function tickStyle(hour: number) {
  return { left: `${((hour - START_HOUR) / (END_HOUR - START_HOUR)) * 100}%` }
}

function periodStyle(period: TimelinePeriod) {
  return {
    left: `${period.left}%`,
    width: `${period.width}%`,
    backgroundColor: period.color,
  }
}

function selectPeriod(period: TimelinePeriod, event: MouseEvent) {
  const tooltipWidth = 280
  const tooltipHeight = 104
  const spacing = 12
  const preferredLeft = event.clientX + spacing
  const preferredTop = event.clientY + spacing

  tooltipPosition.value = {
    left: Math.max(spacing, Math.min(preferredLeft, window.innerWidth - tooltipWidth - spacing)),
    top: preferredTop + tooltipHeight <= window.innerHeight
      ? preferredTop
      : Math.max(spacing, event.clientY - tooltipHeight - spacing),
  }
  selectedPeriod.value = period
}

function closeTooltip() {
  selectedPeriod.value = null
}

function handleKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') emit('close')
}

onMounted(() => window.addEventListener('keydown', handleKeydown))
onBeforeUnmount(() => window.removeEventListener('keydown', handleKeydown))
</script>

<template>
  <Teleport to="body">
    <div
      class="fixed inset-0 z-[100] flex items-center justify-center bg-gray-950/55 p-3 backdrop-blur-[1px] sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="fire-isolation-timeline-title"
      @mousedown.self="emit('close')"
    >
      <section class="flex h-[80vh] w-[calc(100vw-1.5rem)] flex-col overflow-hidden rounded-2xl bg-white shadow-2xl sm:w-[80vw]">
        <header class="flex shrink-0 items-start justify-between gap-4 border-b border-gray-200 px-5 py-4 sm:px-6">
          <div>
            <h2 id="fire-isolation-timeline-title" class="text-lg font-semibold text-gray-900">消防隔離時段圖表</h2>
            <p class="mt-1 text-sm text-gray-500">日期由上而下排列，點選色塊可查看完整時段資訊。</p>
          </div>
          <button
            type="button"
            class="rounded-lg p-2 text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-700"
            aria-label="關閉消防隔離時段圖表"
            @click="emit('close')"
          >
            <LucideX class="size-5" />
          </button>
        </header>

        <div class="min-h-0 flex-1 overflow-auto bg-slate-50/70 p-4 sm:p-6" @click="closeTooltip" @scroll.passive="closeTooltip">
          <div v-if="venues.length" class="mb-4 flex flex-wrap items-center gap-x-5 gap-y-2 rounded-xl border border-gray-200 bg-white px-4 py-3">
            <span class="text-xs font-semibold text-gray-500">場地圖例</span>
            <div v-for="venue in venues" :key="venue.key" class="flex items-center gap-2 text-sm text-gray-700">
              <span class="size-2.5 rounded-full" :style="{ backgroundColor: venue.color }" />
              <span>{{ venue.name }}</span>
            </div>
          </div>

          <div v-if="dateRows.length" class="min-w-[920px] overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
            <div class="sticky top-0 z-20 grid grid-cols-[120px_minmax(760px,1fr)] border-b border-gray-200 bg-white">
              <div class="flex items-center border-r border-gray-200 px-4 py-3 text-xs font-semibold text-gray-500">日期</div>
              <div class="relative h-12">
                <template v-for="hour in hourTicks" :key="hour">
                  <span
                    class="absolute top-2 text-xs font-semibold tabular-nums text-gray-500"
                    :class="hour === START_HOUR ? '' : hour === END_HOUR ? '-translate-x-full' : '-translate-x-1/2'"
                    :style="tickStyle(hour)"
                  >{{ String(hour).padStart(2, '0') }}</span>
                  <span class="absolute bottom-0 top-7 w-px bg-gray-200" :style="tickStyle(hour)" />
                </template>
              </div>
            </div>

            <div
              v-for="row in dateRows"
              :key="row.date"
              class="grid grid-cols-[120px_minmax(760px,1fr)] border-b border-gray-100 last:border-b-0"
            >
              <div class="flex items-start border-r border-gray-200 bg-gray-50/80 px-4 py-3 text-sm font-medium tabular-nums text-gray-700">
                {{ row.label }}
              </div>
              <div class="relative min-h-14 px-0 py-2">
                <template v-for="hour in hourTicks" :key="hour">
                  <span class="pointer-events-none absolute inset-y-0 w-px bg-gray-100" :style="tickStyle(hour)" />
                </template>

                <div v-if="row.periods.length" class="relative z-10 space-y-1.5">
                  <div v-for="period in row.periods" :key="period.key" class="relative h-8">
                    <button
                      type="button"
                      class="absolute top-0 flex h-8 min-w-1 items-center overflow-hidden rounded-md px-2 text-left text-xs font-semibold text-white shadow-sm transition hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2"
                      :class="selectedPeriod?.key === period.key ? 'ring-2 ring-gray-900 ring-offset-2' : ''"
                      :style="periodStyle(period)"
                      @click.stop="selectPeriod(period, $event)"
                    >
                      <span class="truncate">{{ period.venueName }}　{{ period.startLabel }}–{{ period.endLabel }}</span>
                    </button>
                  </div>
                </div>
                <p v-else class="relative z-10 px-3 py-2 text-xs text-gray-400">無隔離時段</p>
              </div>
            </div>
          </div>

          <div v-else class="rounded-xl border border-dashed border-gray-300 bg-white px-6 py-12 text-center text-sm text-gray-500">
            尚無可顯示的活動日期或消防隔離時段。
          </div>
        </div>

        <footer class="flex shrink-0 justify-end border-t border-gray-200 bg-white px-5 py-3 sm:px-6">
          <button type="button" class="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50" @click="emit('close')">
            關閉
          </button>
        </footer>
      </section>
    </div>

    <Transition
      enter-active-class="transition duration-150 ease-out"
      enter-from-class="scale-95 opacity-0"
      enter-to-class="scale-100 opacity-100"
      leave-active-class="transition duration-100 ease-in"
      leave-from-class="scale-100 opacity-100"
      leave-to-class="scale-95 opacity-0"
    >
      <div
        v-if="selectedPeriod"
        class="fixed z-[120] w-[280px] rounded-lg border border-gray-700 bg-gray-900 px-3.5 py-3 text-white shadow-xl"
        :style="{ left: `${tooltipPosition.left}px`, top: `${tooltipPosition.top}px` }"
        role="status"
        @click.stop
      >
        <div class="flex items-start justify-between gap-3">
          <div class="flex min-w-0 items-center gap-2">
            <span class="size-2.5 shrink-0 rounded-full ring-2 ring-white/20" :style="{ backgroundColor: selectedPeriod.color }" />
            <p class="truncate text-sm font-semibold">{{ selectedPeriod.venueName }}</p>
          </div>
          <span class="shrink-0 rounded bg-white/10 px-1.5 py-0.5 text-[11px] font-medium text-gray-200">
            時段 {{ selectedPeriod.periodNumber }}
          </span>
        </div>
        <div class="mt-2 border-t border-white/10 pt-2 text-xs tabular-nums text-gray-200">
          <p>{{ selectedPeriod.date.replaceAll('-', '/') }}</p>
          <p class="mt-0.5 text-sm font-semibold text-white">{{ selectedPeriod.startLabel }} ～ {{ selectedPeriod.endLabel }}</p>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>
