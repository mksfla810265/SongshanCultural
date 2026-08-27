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

interface FireIsolationData {
  needsFireIsolation?: boolean | null
  siteManager?: {
    name?: string | null
    phone?: string | null
  } | null
  isolationSchedules?: FireIsolationSchedule[] | null
}

defineProps<{
  fireIsolation?: FireIsolationData | null
  moveInStartDate?: string | null
  moveOutEndDate?: string | null
}>()

const timelineOpen = ref(false)

function formatDateTime(value?: string | null) {
  if (!value) return '未填寫'
  const parsed = dayjs(value)
  return parsed.isValid() ? parsed.format('YYYY/MM/DD HH:mm') : value
}
</script>

<template>
  <section class="rounded-lg border border-gray-200 bg-white p-5 shadow-sm">
    <div class="mb-4 flex items-center justify-between gap-3">
      <div class="flex items-center gap-2">
        <LucideShieldCheck class="size-5 text-teal-700" />
        <h2 class="text-base font-semibold text-gray-900">消防隔離申請</h2>
      </div>
      <button
        type="button"
        class="inline-flex items-center gap-1.5 rounded-lg border border-teal-200 bg-teal-50 px-3 py-1.5 text-sm font-medium text-teal-700 transition-colors hover:border-teal-300 hover:bg-teal-100"
        @click="timelineOpen = true"
      >
        <LucideChartNoAxesGantt class="size-4" />
        圖表顯示
      </button>
    </div>

    <p v-if="fireIsolation?.needsFireIsolation === false" class="text-sm text-gray-600">
      活動單位表示無消防隔離需求。
    </p>
    <p v-else-if="fireIsolation?.needsFireIsolation !== true" class="text-sm text-gray-500">
      活動單位尚未填寫消防隔離需求。
    </p>

    <template v-else>
      <div class="mb-4 grid gap-3 rounded-md bg-gray-50 p-4 sm:grid-cols-2">
        <div>
          <span class="text-xs text-gray-400">現場管理人</span>
          <p class="text-sm font-medium text-gray-700">{{ fireIsolation.siteManager?.name || '-' }}</p>
        </div>
        <div>
          <span class="text-xs text-gray-400">手機號碼</span>
          <p class="text-sm font-medium text-gray-700">{{ fireIsolation.siteManager?.phone || '-' }}</p>
        </div>
      </div>

      <div v-if="fireIsolation.isolationSchedules?.length" class="grid gap-3 lg:grid-cols-2">
        <article
          v-for="(schedule, scheduleIndex) in fireIsolation.isolationSchedules"
          :key="schedule.venueId || scheduleIndex"
          class="overflow-hidden rounded-lg border border-gray-200"
        >
          <h3 class="border-b border-gray-100 bg-gray-50 px-4 py-2.5 text-sm font-semibold text-gray-800">
            {{ schedule.venueName || schedule.venueId || '未指定場地' }}
          </h3>
          <ol v-if="schedule.periods?.length" class="divide-y divide-gray-100 px-4">
            <li v-for="(period, periodIndex) in schedule.periods" :key="periodIndex" class="py-3 text-sm text-gray-700">
              <span class="mr-2 text-xs font-medium text-gray-400">時段 {{ periodIndex + 1 }}</span>
              {{ formatDateTime(period.startTime) }} ～ {{ formatDateTime(period.endTime) }}
            </li>
          </ol>
          <p v-else class="px-4 py-3 text-sm text-red-600">尚未填寫隔離時段</p>
        </article>
      </div>
      <p v-else class="text-sm text-red-600">尚未填寫各場地的消防隔離時段。</p>
    </template>

    <FireIsolationTimelineModal
      v-if="timelineOpen"
      :schedules="fireIsolation?.isolationSchedules"
      :start-date="moveInStartDate"
      :end-date="moveOutEndDate"
      @close="timelineOpen = false"
    />
  </section>
</template>
