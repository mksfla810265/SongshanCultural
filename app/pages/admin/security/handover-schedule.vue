<script setup lang="ts">
definePageMeta({ layout: 'admin' })

const selectedDate = ref(new Date().toISOString().slice(0, 10))

const { data: scheduleItems, status } = useFetch('/api/admin/security/handover-schedule', {
  query: computed(() => ({ date: selectedDate.value })),
  watch: [selectedDate],
})

const engineeringNote = ref('')
const showAddForm = ref(false)
const newEvent = ref({
  description: '',
  startTime: '',
  endTime: '',
})

async function addEngineeringEvent() {
  await $fetch('/api/admin/security/handover-schedule', {
    method: 'POST',
    body: {
      date: selectedDate.value,
      type: 'engineering',
      description: newEvent.value.description,
      startTime: newEvent.value.startTime,
      endTime: newEvent.value.endTime,
    },
  })
  showAddForm.value = false
  newEvent.value = { description: '', startTime: '', endTime: '' }
  refreshNuxtData('security-handover-schedule')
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
      <h1 class="text-2xl font-bold text-gray-900">點交點回時程表</h1>
      <p class="mt-1 text-sm text-gray-500">同步活動點交和點回時間、可另外輸入工程事宜排程</p>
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

    <!-- Add Engineering Event -->
    <div class="mb-6">
      <button
        type="button"
        class="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 transition-colors"
        @click="showAddForm = !showAddForm"
      >
        <LucidePlus class="h-4 w-4" />
        新增工程事宜
      </button>

      <div v-if="showAddForm" class="mt-4 rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
        <h3 class="mb-4 font-semibold text-gray-900">新增工程事宜排程</h3>
        <div class="grid gap-4 sm:grid-cols-3">
          <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">說明</label>
            <input
              v-model="newEvent.description"
              type="text"
              placeholder="工程事宜說明"
              class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
            />
          </div>
          <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">開始時間</label>
            <input
              v-model="newEvent.startTime"
              type="time"
              class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
            />
          </div>
          <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">結束時間</label>
            <input
              v-model="newEvent.endTime"
              type="time"
              class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
            />
          </div>
        </div>
        <div class="mt-4 flex gap-2">
          <button
            type="button"
            class="rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 transition-colors"
            @click="addEngineeringEvent"
          >
            儲存
          </button>
          <button
            type="button"
            class="rounded-lg border border-gray-300 px-4 py-2 text-sm text-gray-600 hover:bg-gray-50 transition-colors"
            @click="showAddForm = false"
          >
            取消
          </button>
        </div>
      </div>
    </div>

    <!-- Loading -->
    <div v-if="status === 'pending'" class="flex justify-center py-12">
      <LucideLoader2 class="h-8 w-8 animate-spin text-teal-700" />
    </div>

    <!-- Schedule Table -->
    <div v-else-if="scheduleItems && (scheduleItems as any[]).length > 0" class="rounded-xl border border-gray-200 bg-white shadow-sm overflow-hidden">
      <table class="min-w-full divide-y divide-gray-200">
        <thead class="bg-gray-50">
          <tr>
            <th class="px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">時間</th>
            <th class="px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">類型</th>
            <th class="px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">場地</th>
            <th class="px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">活動/說明</th>
            <th class="px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">申請單位</th>
            <th class="px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">狀態</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-gray-100">
          <tr v-for="item in (scheduleItems as any[])" :key="item.id" class="hover:bg-gray-50">
            <td class="whitespace-nowrap px-4 py-3 text-sm text-gray-900">
              {{ item.startTime }} - {{ item.endTime }}
            </td>
            <td class="whitespace-nowrap px-4 py-3 text-sm">
              <span
                class="inline-flex rounded-full px-2 py-0.5 text-xs font-medium"
                :class="item.type === 'handover' ? 'bg-blue-50 text-blue-700' : item.type === 'return' ? 'bg-green-50 text-green-700' : 'bg-amber-50 text-amber-700'"
              >
                {{ item.type === 'handover' ? '點交' : item.type === 'return' ? '點回' : '工程' }}
              </span>
            </td>
            <td class="whitespace-nowrap px-4 py-3 text-sm text-gray-700">{{ item.venueName }}</td>
            <td class="px-4 py-3 text-sm text-gray-700">{{ item.description }}</td>
            <td class="whitespace-nowrap px-4 py-3 text-sm text-gray-700">{{ item.organizationName || '-' }}</td>
            <td class="whitespace-nowrap px-4 py-3 text-sm">
              <span
                class="inline-flex rounded-full px-2 py-0.5 text-xs font-medium"
                :class="item.status === 'completed' ? 'bg-green-50 text-green-700' : 'bg-gray-100 text-gray-600'"
              >
                {{ item.status === 'completed' ? '已完成' : '待執行' }}
              </span>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- Empty State -->
    <div v-else class="rounded-xl border-2 border-dashed border-gray-200 p-12 text-center">
      <LucideCalendarX class="mx-auto h-12 w-12 text-gray-300" />
      <p class="mt-4 text-gray-500">該日期沒有排程資料</p>
    </div>
  </div>
</template>
