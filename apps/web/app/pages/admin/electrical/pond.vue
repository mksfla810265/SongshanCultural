<script setup lang="ts">
import FormDateInput from '~/components/form/FormDateInput.vue'
import MetricBarChart from '~/components/admin/MetricBarChart.vue'
import MetricCustomRangeModal from '~/components/admin/MetricCustomRangeModal.vue'
import MetricRangeButtonGroup from '~/components/admin/MetricRangeButtonGroup.vue'
import { exportPondToExcel } from '~/utils/exportExcel'

interface PondReading {
  id: string
  date: string
  waterLevel: number
  replenished: boolean
  notes: string | null
}

definePageMeta({ layout: 'admin' })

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
  waterLevel: '',
  replenished: false,
  notes: '',
})
const submitting = ref(false)
const exporting = ref(false)
const feedback = ref<{ type: 'success' | 'error', message: string } | null>(null)

const { data: readings, status, refresh } = useFetch<PondReading[]>('/api/admin/electrical/pond', {
  query: rangeQuery,
  watch: [rangeQuery],
  default: () => [],
})

const newestReadings = computed(() => [...readings.value].reverse())
const chartItems = computed(() => readings.value.map((reading) => {
  const alerts = waterLevelAlerts(reading.waterLevel)

  return {
    id: reading.id,
    date: reading.date,
    values: { waterLevel: reading.waterLevel },
    colors: { waterLevel: waterLevelColor(reading.waterLevel) },
    annotations: alerts.length ? { waterLevel: alerts.join('／') } : undefined,
    annotationClasses: alerts.length
      ? { waterLevel: alerts.includes('需補水') && alerts.length === 1 ? 'bg-amber-100 text-amber-900' : 'bg-rose-100 text-rose-900' }
      : undefined,
  }
}))

function waterLevelAlerts(level: number) {
  if (level <= 129) return ['需補水']
  if (level >= 151) return ['水位過高']
  return []
}

function waterLevelColor(level: number) {
  if (level <= 129) return 'bg-amber-400'
  if (level >= 151) return 'bg-rose-500'
  return 'bg-teal-600'
}

function displayDate(value: string) {
  return value.replaceAll('-', '/')
}

function applyCustomRange(range: { startDate: string, endDate: string }) {
  setCustomRange(range)
  customRangeOpen.value = false
}

async function addReading() {
  feedback.value = null
  const waterLevel = Number(newReading.value.waterLevel)

  if (!Number.isFinite(waterLevel) || waterLevel < 0 || waterLevel > 200) {
    feedback.value = { type: 'error', message: '水位須為 0 至 200 CM。' }
    return
  }

  submitting.value = true
  try {
    await $fetch('/api/admin/electrical/pond', {
      method: 'POST',
      body: {
        date: selectedDate.value,
        waterLevel,
        replenished: newReading.value.replenished,
        notes: newReading.value.notes || null,
      },
    })
    newReading.value = { waterLevel: '', replenished: false, notes: '' }
    feedback.value = { type: 'success', message: '水位紀錄已儲存。' }
    await refresh()
  } catch {
    feedback.value = { type: 'error', message: '水位紀錄儲存失敗，請稍後再試。' }
  } finally {
    submitting.value = false
  }
}

async function exportExcel() {
  feedback.value = null
  exporting.value = true
  try {
    const exportYear = Number(today.value.slice(0, 4))
    const annualReadings = await $fetch<PondReading[]>('/api/admin/electrical/pond', {
      query: {
        startDate: `${exportYear}-01-01`,
        endDate: `${exportYear}-12-31`,
      },
    })
    await exportPondToExcel(annualReadings, exportYear)
  } catch {
    feedback.value = { type: 'error', message: 'Excel 匯出失敗，請稍後再試。' }
  } finally {
    exporting.value = false
  }
}
</script>

<template>
  <div>
    <div class="mb-6">
      <h1 class="text-2xl font-bold text-gray-900">生態水位池</h1>
      <p class="mt-1 text-sm text-gray-500">紀錄水位並檢視各期間的歷史趨勢</p>
    </div>

    <div class="mb-6 rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
      <div class="mb-4">
        <h2 class="font-semibold text-gray-900">新增或更新水位紀錄</h2>
        <p class="mt-1 text-xs text-gray-500">同一日期再次儲存時，會更新該日紀錄。</p>
      </div>

      <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <label class="mb-1 block text-sm font-medium text-gray-700">日期</label>
          <FormDateInput v-model="selectedDate" :max="today" class="w-full" />
        </div>
        <div>
          <label class="mb-1 block text-sm font-medium text-gray-700">水位（CM）</label>
          <input
            v-model="newReading.waterLevel"
            type="number"
            min="0"
            max="200"
            step="0.1"
            placeholder="請輸入 0 至 200"
            class="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
          />
        </div>
        <div>
          <label class="mb-1 block text-sm font-medium text-gray-700">本日是否有補水</label>
          <label
            class="flex min-h-[42px] cursor-pointer items-center gap-2 rounded-lg border px-3 py-2.5 text-sm transition-colors"
            :class="newReading.replenished
              ? 'border-teal-500 bg-teal-50 text-teal-700'
              : 'border-gray-300 text-gray-600 hover:border-gray-400'"
          >
            <input
              v-model="newReading.replenished"
              type="checkbox"
              class="h-4 w-4 rounded border-gray-300 text-teal-600 focus:ring-teal-500"
            >
            {{ newReading.replenished ? '有補水' : '沒有補水' }}
          </label>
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
          :disabled="newReading.waterLevel === '' || submitting"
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
          <h2 class="font-semibold text-gray-900">水位趨勢</h2>
          <p class="mt-1 text-xs text-gray-500">
            {{ displayDate(rangeQuery.startDate) }}－{{ displayDate(rangeQuery.endDate) }}
          </p>
          <div class="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-600" aria-label="水位標準">
            <span><span class="mr-1 inline-block h-2.5 w-2.5 rounded-sm bg-amber-400" />需補水：129 以下</span>
            <span><span class="mr-1 inline-block h-2.5 w-2.5 rounded-sm bg-teal-600" />正常：130～150</span>
            <span><span class="mr-1 inline-block h-2.5 w-2.5 rounded-sm bg-rose-500" />水位過高：151 以上</span>
          </div>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <MetricRangeButtonGroup
            v-model="selectedRange"
            :options="metricHistoryRangeOptions"
            aria-label="水位圖表查詢期間"
            @custom="customRangeOpen = true"
          />
          <button
            type="button"
            class="inline-flex items-center gap-2 rounded-lg border border-teal-700 px-3 py-2 text-sm font-medium text-teal-700 transition hover:bg-teal-50 disabled:cursor-not-allowed disabled:opacity-40"
            :disabled="exporting"
            @click="exportExcel"
          >
            <LucideLoader2 v-if="exporting" class="h-4 w-4 animate-spin" />
            <LucideFileSpreadsheet v-else class="h-4 w-4" />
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
        :series="[{ key: 'waterLevel', label: '水位', colorClass: 'bg-teal-600' }]"
        unit="CM"
        :max-value="200"
      />
    </div>

    <div class="overflow-x-auto rounded-xl border border-gray-200 bg-white shadow-sm">
      <table class="min-w-full divide-y divide-gray-200">
        <thead class="bg-gray-50">
          <tr>
            <th class="px-4 py-3 text-left text-xs font-medium text-gray-500">日期</th>
            <th class="px-4 py-3 text-left text-xs font-medium text-gray-500">水位（CM）</th>
            <th class="px-4 py-3 text-left text-xs font-medium text-gray-500">本日是否有補水</th>
            <th class="px-4 py-3 text-left text-xs font-medium text-gray-500">備註</th>
          </tr>
        </thead>
        <tbody v-if="newestReadings.length" class="divide-y divide-gray-100">
          <tr v-for="reading in newestReadings" :key="reading.id" class="hover:bg-gray-50">
            <td class="whitespace-nowrap px-4 py-3 text-sm text-gray-900">{{ displayDate(reading.date) }}</td>
            <td class="px-4 py-3 text-sm font-medium text-gray-900">{{ reading.waterLevel }}</td>
            <td class="px-4 py-3 text-sm text-gray-500">
              <input
                type="checkbox"
                :checked="reading.replenished"
                disabled
                class="h-4 w-4 rounded border-gray-300 text-teal-600 disabled:opacity-100"
                :aria-label="`${displayDate(reading.date)}${reading.replenished ? '有補水' : '沒有補水'}`"
              >
            </td>
            <td class="px-4 py-3 text-sm text-gray-500">{{ reading.notes || '-' }}</td>
          </tr>
        </tbody>
        <tbody v-else>
          <tr>
            <td colspan="4" class="px-4 py-12 text-center text-sm text-gray-400">所選期間尚無水位紀錄</td>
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
