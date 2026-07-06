<script setup lang="ts">
definePageMeta({ layout: 'admin' })

const selectedDate = ref(new Date().toISOString().slice(0, 10))

const { data: events, status } = useFetch('/api/admin/electrical/schedule', {
  query: computed(() => ({ date: selectedDate.value })),
  watch: [selectedDate],
})

const eventTypeLabels: Record<string, string> = {
  'power-connect': '接電',
  'power-disconnect': '拆電',
  'ac-filter': '空調更換濾網',
  'fire-isolation-start': '消防隔離開始',
  'fire-isolation-end': '消防隔離結束',
  inspection: '巡檢',
  'ac-off': '關冷氣(多功能展演廳點回)',
}

const eventTypeColors: Record<string, string> = {
  'power-connect': 'bg-blue-50 text-blue-700',
  'power-disconnect': 'bg-orange-50 text-orange-700',
  'ac-filter': 'bg-purple-50 text-purple-700',
  'fire-isolation-start': 'bg-red-50 text-red-700',
  'fire-isolation-end': 'bg-red-50 text-red-700',
  inspection: 'bg-green-50 text-green-700',
  'ac-off': 'bg-cyan-50 text-cyan-700',
}

function prevDay() {
  const d = new Date(selectedDate.value)
  d.setDate(d.getDate() - 1)
  selectedDate.value = d.toISOString().slice(0, 10)
}

function nextDay() {
  const d = new Date(selectedDate.value)
  d.setDate(d.getDate() + 1)
  selectedDate.value = d.toISOString().slice(0, 10)
}
</script>

<template>
  <div>
    <div class="mb-6">
      <h1 class="text-2xl font-bold text-gray-900">機電時程表</h1>
      <p class="mt-1 text-sm text-gray-500">系統自動顯示各活動接電時間、空調更換濾網、消防隔離、巡檢時間等</p>
    </div>

    <!-- Date Picker -->
    <div class="mb-6 flex items-center gap-3">
      <button
        type="button"
        class="rounded-lg border border-gray-300 p-2 hover:bg-gray-50 transition-colors"
        @click="prevDay"
      >
        <LucideChevronLeft class="h-5 w-5 text-gray-600" />
      </button>
      <input
        v-model="selectedDate"
        type="date"
        class="rounded-lg border border-gray-300 px-4 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
      />
      <button
        type="button"
        class="rounded-lg border border-gray-300 p-2 hover:bg-gray-50 transition-colors"
        @click="nextDay"
      >
        <LucideChevronRight class="h-5 w-5 text-gray-600" />
      </button>
      <button
        type="button"
        class="rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-600 hover:bg-gray-50 transition-colors"
        @click="selectedDate = new Date().toISOString().slice(0, 10)"
      >
        今天
      </button>
    </div>

    <!-- Loading -->
    <div v-if="status === 'pending'" class="flex justify-center py-12">
      <LucideLoader2 class="h-8 w-8 animate-spin text-teal-700" />
    </div>

    <!-- Events Table -->
    <div v-else-if="events && (events as any[]).length > 0" class="overflow-x-auto rounded-xl border border-gray-200 bg-white shadow-sm">
      <table class="min-w-full divide-y divide-gray-200">
        <thead class="bg-gray-50">
          <tr>
            <th class="px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">時間</th>
            <th class="px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">類型</th>
            <th class="px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">場地</th>
            <th class="px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">活動名稱</th>
            <th class="px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">申請單位</th>
            <th class="px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">備註</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-gray-100">
          <tr v-for="event in (events as any[])" :key="event.id" class="hover:bg-gray-50">
            <td class="whitespace-nowrap px-4 py-3 text-sm text-gray-900">{{ event.time }}</td>
            <td class="whitespace-nowrap px-4 py-3 text-sm">
              <span
                class="inline-flex rounded-full px-2 py-0.5 text-xs font-medium"
                :class="eventTypeColors[event.type] || 'bg-gray-100 text-gray-600'"
              >
                {{ eventTypeLabels[event.type] || event.type }}
              </span>
            </td>
            <td class="whitespace-nowrap px-4 py-3 text-sm text-gray-700">{{ event.venueName }}</td>
            <td class="px-4 py-3 text-sm text-gray-700">{{ event.activityName || '-' }}</td>
            <td class="whitespace-nowrap px-4 py-3 text-sm text-gray-700">{{ event.organizationName || '-' }}</td>
            <td class="px-4 py-3 text-sm text-gray-500">{{ event.note || '-' }}</td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- Empty State -->
    <div v-else class="rounded-xl border-2 border-dashed border-gray-200 p-12 text-center">
      <LucideZapOff class="mx-auto h-12 w-12 text-gray-300" />
      <p class="mt-4 text-gray-500">該日期沒有機電排程</p>
    </div>
  </div>
</template>
