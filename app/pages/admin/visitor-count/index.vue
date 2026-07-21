<script setup lang="ts">
import FormDateInput from '~/components/form/FormDateInput.vue'
import MetricBarChart from '~/components/admin/MetricBarChart.vue'
import MetricCustomRangeModal from '~/components/admin/MetricCustomRangeModal.vue'
import MetricRangeButtonGroup from '~/components/admin/MetricRangeButtonGroup.vue'

interface VisitorCountRecord {
  id: string
  date: string
  totalCount: number
  notes: string | null
}

definePageMeta({ layout: 'admin' })

const { can } = usePermission()
const canWrite = computed(() => can('write', 'visitor-count'))
const {
  metricHistoryRangeOptions,
  rangeQuery,
  selectedRange,
  setCustomRange,
  today,
} = useMetricHistoryRange('month')

const selectedDate = ref(today.value)
const customRangeOpen = ref(false)
const form = ref({
  totalCount: '',
  notes: '',
})
const isSaving = ref(false)
const feedback = ref<{ type: 'success' | 'error', message: string } | null>(null)

const { data: records, status, refresh } = useFetch<VisitorCountRecord[]>('/api/admin/visitor-count', {
  query: rangeQuery,
  watch: [rangeQuery],
  default: () => [],
})

const newestRecords = computed(() => [...records.value].reverse())
const chartItems = computed(() => records.value.map(record => ({
  id: record.id,
  date: record.date,
  values: { totalCount: record.totalCount },
})))

function displayDate(value: string) {
  return value.replaceAll('-', '/')
}

function applyCustomRange(range: { startDate: string, endDate: string }) {
  setCustomRange(range)
  customRangeOpen.value = false
}

async function save() {
  feedback.value = null
  const totalCount = Number(form.value.totalCount)

  if (!Number.isInteger(totalCount) || totalCount < 0 || totalCount > 4294967295) {
    feedback.value = { type: 'error', message: '總入園人數須為 0 至 4,294,967,295 的整數。' }
    return
  }

  isSaving.value = true
  try {
    await $fetch('/api/admin/visitor-count', {
      method: 'POST',
      body: {
        date: selectedDate.value,
        totalCount,
        notes: form.value.notes || null,
      },
    })
    form.value = { totalCount: '', notes: '' }
    feedback.value = { type: 'success', message: '人流紀錄已儲存。' }
    await refresh()
  } catch {
    feedback.value = { type: 'error', message: '人流紀錄儲存失敗，請稍後再試。' }
  } finally {
    isSaving.value = false
  }
}
</script>

<template>
  <div>
    <div class="mb-6">
      <h1 class="text-2xl font-bold text-gray-900">人流統計</h1>
      <p class="mt-1 text-sm text-gray-500">紀錄每日總入園人數並檢視歷史趨勢</p>
    </div>

    <div v-if="canWrite" class="mb-6 rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
      <div class="mb-4">
        <h2 class="font-semibold text-gray-900">新增或更新人流紀錄</h2>
        <p class="mt-1 text-xs text-gray-500">同一日期再次儲存時，會直接更新該日紀錄。</p>
      </div>

      <div class="grid gap-4 sm:grid-cols-3">
        <div>
          <label class="mb-1 block text-sm font-medium text-gray-700">日期</label>
          <FormDateInput v-model="selectedDate" class="w-full" />
        </div>
        <div>
          <label class="mb-1 block text-sm font-medium text-gray-700">總入園人數</label>
          <input
            v-model="form.totalCount"
            type="number"
            min="0"
            max="4294967295"
            step="1"
            placeholder="請輸入人數"
            class="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
          />
        </div>
        <div>
          <label class="mb-1 block text-sm font-medium text-gray-700">備註</label>
          <input
            v-model="form.notes"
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
          :disabled="form.totalCount === '' || isSaving"
          @click="save"
        >
          <LucideLoader2 v-if="isSaving" class="h-4 w-4 animate-spin" />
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

    <div v-else class="mb-6 flex items-start gap-3 rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-800">
      <LucideEye class="mt-0.5 h-4 w-4 shrink-0" />
      <p>目前帳號為檢視權限；僅保全與總管理員可以新增或更新人流紀錄。</p>
    </div>

    <div class="mb-6 rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
      <div class="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 class="font-semibold text-gray-900">人流趨勢</h2>
          <p class="mt-1 text-xs text-gray-500">
            {{ displayDate(rangeQuery.startDate) }}－{{ displayDate(rangeQuery.endDate) }}
          </p>
        </div>
        <MetricRangeButtonGroup
          v-model="selectedRange"
          :options="metricHistoryRangeOptions"
          aria-label="人流圖表查詢期間"
          @custom="customRangeOpen = true"
        />
      </div>

      <div v-if="status === 'pending'" class="flex h-64 items-center justify-center">
        <LucideLoader2 class="h-8 w-8 animate-spin text-teal-700" />
      </div>
      <MetricBarChart
        v-else
        :items="chartItems"
        :series="[{ key: 'totalCount', label: '總入園人數', colorClass: 'bg-teal-600' }]"
        unit="人"
      />
    </div>

    <div class="overflow-x-auto rounded-xl border border-gray-200 bg-white shadow-sm">
      <table class="min-w-full divide-y divide-gray-200">
        <thead class="bg-gray-50">
          <tr>
            <th class="px-4 py-3 text-left text-xs font-medium text-gray-500">日期</th>
            <th class="px-4 py-3 text-left text-xs font-medium text-gray-500">總入園人數</th>
            <th class="px-4 py-3 text-left text-xs font-medium text-gray-500">備註</th>
          </tr>
        </thead>
        <tbody v-if="newestRecords.length" class="divide-y divide-gray-100">
          <tr v-for="record in newestRecords" :key="record.id" class="hover:bg-gray-50">
            <td class="whitespace-nowrap px-4 py-3 text-sm text-gray-900">{{ displayDate(record.date) }}</td>
            <td class="whitespace-nowrap px-4 py-3 text-sm font-medium text-gray-900">{{ record.totalCount }}</td>
            <td class="px-4 py-3 text-sm text-gray-500">{{ record.notes || '-' }}</td>
          </tr>
        </tbody>
        <tbody v-else>
          <tr>
            <td colspan="3" class="px-4 py-12 text-center text-sm text-gray-400">所選期間尚無人流紀錄</td>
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
