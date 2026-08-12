<script setup lang="ts">
import dayjs from 'dayjs'
import FormDateInput from '~/components/form/FormDateInput.vue'
import MetricBarChart from '~/components/admin/MetricBarChart.vue'
import MetricCustomRangeModal from '~/components/admin/MetricCustomRangeModal.vue'
import MetricRangeButtonGroup from '~/components/admin/MetricRangeButtonGroup.vue'
import { exportPowerUsageToExcel } from '~/utils/exportExcel'

interface PowerUsageReading {
  id: string
  date: string
  kwh: number
  notes: string | null
}

definePageMeta({ layout: 'admin' })

const notificationStore = useNotificationStore()
const {
  metricHistoryRangeOptions,
  rangeQuery,
  selectedRange,
  setCustomRange,
  today,
} = useMetricHistoryRange('month')

const selectedDate = ref(today.value)
const customRangeOpen = ref(false)
const newReading = ref({
  kwh: '',
  notes: '',
})
const submitting = ref(false)
const feedback = ref<{ type: 'success' | 'error', message: string } | null>(null)
const fetchQuery = computed(() => ({
  startDate: dayjs(rangeQuery.value.startDate).subtract(1, 'day').format('YYYY-MM-DD'),
  endDate: rangeQuery.value.endDate,
}))

const { data: readings, status, refresh } = useFetch<PowerUsageReading[]>('/api/admin/electrical/power-usage', {
  query: fetchQuery,
  watch: [fetchQuery],
  default: () => [],
})

const visibleReadings = computed(() => readings.value.filter(reading =>
  reading.date >= rangeQuery.value.startDate && reading.date <= rangeQuery.value.endDate,
))
const newestReadings = computed(() => [...visibleReadings.value].reverse())
const chartItems = computed(() => {
  const readingsByDate = new Map(readings.value.map(reading => [reading.date, reading]))

  return visibleReadings.value.flatMap((reading) => {
    const previousDate = dayjs(reading.date).subtract(1, 'day').format('YYYY-MM-DD')
    const previousReading = readingsByDate.get(previousDate)
    if (!previousReading) return []

    return [{
      id: reading.id,
      date: reading.date,
      values: {
        dailyUsage: Number((reading.kwh - previousReading.kwh).toFixed(2)),
      },
    }]
  })
})

function displayDate(value: string) {
  return value.replaceAll('-', '/')
}

function applyCustomRange(range: { startDate: string, endDate: string }) {
  setCustomRange(range)
  customRangeOpen.value = false
}

async function addReading() {
  feedback.value = null
  const kwh = Number(newReading.value.kwh)

  if (!Number.isFinite(kwh) || kwh < 0) {
    notificationStore.add('error', '無法儲存', 'KWH 須為 0 以上的數值。', 5000)
    return
  }

  submitting.value = true
  try {
    const previousDate = dayjs(selectedDate.value).subtract(1, 'day').format('YYYY-MM-DD')
    const previousReadings = await $fetch<PowerUsageReading[]>('/api/admin/electrical/power-usage', {
      query: { date: previousDate },
    })
    const previousReading = previousReadings[0]

    if (previousReading && kwh < previousReading.kwh) {
      notificationStore.add(
        'error',
        '無法儲存',
        `KWH 不得低於前一日（${displayDate(previousDate)}）的 ${previousReading.kwh}。`,
        5000,
      )
      return
    }

    await $fetch('/api/admin/electrical/power-usage', {
      method: 'POST',
      body: {
        date: selectedDate.value,
        kwh,
        notes: newReading.value.notes || null,
      },
    })
    newReading.value = { kwh: '', notes: '' }
    feedback.value = { type: 'success', message: '用電紀錄已儲存。' }
    await refresh()
  } catch (error: any) {
    const validationMessage = error?.data?.errors?.kwh?.[0]
    notificationStore.add(
      'error',
      '無法儲存',
      validationMessage || error?.data?.message || '用電紀錄儲存失敗，請稍後再試。',
      5000,
    )
  } finally {
    submitting.value = false
  }
}

async function exportExcel() {
  try {
    const allReadings = await $fetch<PowerUsageReading[]>('/api/admin/electrical/power-usage')
    await exportPowerUsageToExcel(allReadings)
  } catch (error: any) {
    notificationStore.add(
      'error',
      '匯出失敗',
      error?.data?.message || error?.message || '用電紀錄 Excel 匯出失敗，請稍後再試。',
      5000,
    )
  }
}
</script>

<template>
  <div>
    <div class="mb-6">
      <h1 class="text-2xl font-bold text-gray-900">用電紀錄</h1>
      <p class="mt-1 text-sm text-gray-500">紀錄 KWH 並檢視各期間的用電趨勢</p>
    </div>

    <div class="mb-6 rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
      <div class="mb-4">
        <h2 class="font-semibold text-gray-900">新增或更新用電紀錄</h2>
        <p class="mt-1 text-xs text-gray-500">同一日期再次儲存時，會更新該日紀錄。</p>
      </div>

      <div class="grid gap-4 sm:grid-cols-3">
        <div>
          <label class="mb-1 block text-sm font-medium text-gray-700">日期</label>
          <FormDateInput v-model="selectedDate" :max="today" class="w-full" />
        </div>
        <div>
          <label class="mb-1 block text-sm font-medium text-gray-700">KWH</label>
          <input
            v-model="newReading.kwh"
            type="number"
            min="0"
            step="0.01"
            placeholder="請輸入 KWH"
            class="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
          />
        </div>
        <div>
          <label class="mb-1 block text-sm font-medium text-gray-700">備註</label>
          <input
            v-model="newReading.notes"
            type="text"
            placeholder="選填"
            class="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
          />
        </div>
      </div>

      <div class="mt-4 flex flex-wrap items-center gap-3">
        <button
          type="button"
          class="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-teal-800 disabled:opacity-50"
          :disabled="newReading.kwh === '' || submitting"
          @click="addReading"
        >
          <LucideLoader2 v-if="submitting" class="h-4 w-4 animate-spin" />
          <LucideSave v-else class="h-4 w-4" />
          儲存紀錄
        </button>
        <p
          v-if="feedback"
          class="text-sm"
          :class="feedback.type === 'success' ? 'text-teal-700' : 'text-rose-700'"
        >
          {{ feedback.message }}
        </p>
      </div>
    </div>

    <div class="mb-6 rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
      <div class="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 class="font-semibold text-gray-900">用電趨勢</h2>
          <p class="mt-1 text-xs text-gray-500">
            {{ displayDate(rangeQuery.startDate) }}－{{ displayDate(rangeQuery.endDate) }}
          </p>
          <p class="mt-1 text-xs text-gray-500">每日用電量＝當日 KWH－前一日 KWH</p>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <MetricRangeButtonGroup
            v-model="selectedRange"
            :options="metricHistoryRangeOptions"
            aria-label="用電圖表查詢期間"
            @custom="customRangeOpen = true"
          />
          <button
            type="button"
            class="inline-flex items-center gap-2 rounded-lg border border-teal-700 px-3 py-2 text-sm font-medium text-teal-700 transition hover:bg-teal-50 disabled:cursor-not-allowed disabled:opacity-40"
            @click="exportExcel"
          >
            <LucideFileSpreadsheet class="h-4 w-4" />
            匯出 Excel
          </button>
        </div>
      </div>

      <div v-if="status === 'pending'" class="flex h-64 items-center justify-center">
        <LucideLoader2 class="h-8 w-8 animate-spin text-teal-700" />
      </div>
      <MetricBarChart
        v-else
        :items="chartItems"
        :series="[
          { key: 'dailyUsage', label: '每日用電量', colorClass: 'bg-teal-600' },
        ]"
        unit="度"
      />
    </div>

    <div class="overflow-x-auto rounded-xl border border-gray-200 bg-white shadow-sm">
      <table class="min-w-full divide-y divide-gray-200">
        <thead class="bg-gray-50">
          <tr>
            <th class="px-4 py-3 text-left text-xs font-medium text-gray-500">日期</th>
            <th class="px-4 py-3 text-left text-xs font-medium text-gray-500">KWH</th>
            <th class="px-4 py-3 text-left text-xs font-medium text-gray-500">備註</th>
          </tr>
        </thead>
        <tbody v-if="newestReadings.length" class="divide-y divide-gray-100">
          <tr v-for="reading in newestReadings" :key="reading.id" class="hover:bg-gray-50">
            <td class="whitespace-nowrap px-4 py-3 text-sm text-gray-900">{{ displayDate(reading.date) }}</td>
            <td class="whitespace-nowrap px-4 py-3 text-sm font-medium text-gray-900">{{ reading.kwh }}</td>
            <td class="px-4 py-3 text-sm text-gray-500">{{ reading.notes || '-' }}</td>
          </tr>
        </tbody>
        <tbody v-else>
          <tr>
            <td colspan="3" class="px-4 py-12 text-center text-sm text-gray-400">所選期間尚無用電紀錄</td>
          </tr>
        </tbody>
      </table>
    </div>

    <MetricCustomRangeModal
      :open="customRangeOpen"
      :initial-start="rangeQuery.startDate"
      :initial-end="rangeQuery.endDate"
      @close="customRangeOpen = false"
      @apply="applyCustomRange"
    />
  </div>
</template>
