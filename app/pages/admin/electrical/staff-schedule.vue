<script setup lang="ts">
definePageMeta({ layout: 'admin' })

const selectedMonth = ref(new Date().toISOString().slice(0, 7))

const { data: schedule, status, refresh } = useFetch('/api/admin/electrical/staff-schedule', {
  query: computed(() => ({ month: selectedMonth.value })),
  watch: [selectedMonth],
})

// Generate days for the selected month
const daysInMonth = computed(() => {
  const [year, month] = selectedMonth.value.split('-').map(Number)
  const count = new Date(year, month, 0).getDate()
  return Array.from({ length: count }, (_, i) => {
    const day = i + 1
    const dateStr = `${selectedMonth.value}-${String(day).padStart(2, '0')}`
    const d = new Date(year, month - 1, day)
    const dayOfWeek = ['日', '一', '二', '三', '四', '五', '六'][d.getDay()]
    const isWeekend = d.getDay() === 0 || d.getDay() === 6
    return { day, dateStr, dayOfWeek, isWeekend }
  })
})

// Local editable schedule data
const editableSchedule = ref<Record<string, { morning: string[]; afternoon: string[]; evening: string[] }>>({})

// Initialize editable data from fetched data
watch(() => schedule.value, (val) => {
  if (!val) return
  const data = val as any
  editableSchedule.value = {}
  for (const day of daysInMonth.value) {
    const existing = data[day.dateStr]
    editableSchedule.value[day.dateStr] = {
      morning: existing?.morning || ['', ''],
      afternoon: existing?.afternoon || ['', ''],
      evening: existing?.evening || [''],
    }
  }
}, { immediate: true })

// Initialize empty schedule if no data
watch(daysInMonth, (days) => {
  for (const day of days) {
    if (!editableSchedule.value[day.dateStr]) {
      editableSchedule.value[day.dateStr] = {
        morning: ['', ''],
        afternoon: ['', ''],
        evening: [''],
      }
    }
  }
}, { immediate: true })

const saving = ref(false)

async function saveSchedule() {
  saving.value = true
  try {
    await $fetch('/api/admin/electrical/staff-schedule', {
      method: 'PUT',
      body: {
        month: selectedMonth.value,
        schedule: editableSchedule.value,
      },
    })
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <div>
    <div class="mb-6 flex items-center justify-between">
      <div>
        <h1 class="text-2xl font-bold text-gray-900">機電排班</h1>
        <p class="mt-1 text-sm text-gray-500">排定每日早中晚班人員</p>
      </div>
      <button
        type="button"
        class="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 transition-colors disabled:opacity-50"
        :disabled="saving"
        @click="saveSchedule"
      >
        <LucideLoader2 v-if="saving" class="h-4 w-4 animate-spin" />
        <LucideSave v-else class="h-4 w-4" />
        儲存排班
      </button>
    </div>

    <!-- Month Picker -->
    <div class="mb-6">
      <input
        v-model="selectedMonth"
        type="month"
        class="rounded-lg border border-gray-300 px-4 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
      />
    </div>

    <!-- Loading -->
    <div v-if="status === 'pending'" class="flex justify-center py-12">
      <LucideLoader2 class="h-8 w-8 animate-spin text-teal-700" />
    </div>

    <!-- Schedule Table -->
    <div v-else class="rounded-xl border border-gray-200 bg-white shadow-sm overflow-x-auto">
      <table class="min-w-full divide-y divide-gray-200">
        <thead class="bg-gray-50">
          <tr>
            <th class="px-3 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500 whitespace-nowrap">日期</th>
            <th class="px-3 py-3 text-center text-xs font-medium uppercase tracking-wider text-gray-500" colspan="2">
              早班
            </th>
            <th class="px-3 py-3 text-center text-xs font-medium uppercase tracking-wider text-gray-500" colspan="2">
              中班
            </th>
            <th class="px-3 py-3 text-center text-xs font-medium uppercase tracking-wider text-gray-500">
              晚班
            </th>
          </tr>
        </thead>
        <tbody class="divide-y divide-gray-100">
          <tr
            v-for="day in daysInMonth"
            :key="day.dateStr"
            class="hover:bg-gray-50"
            :class="{ 'bg-amber-50/50': day.isWeekend }"
          >
            <td class="whitespace-nowrap px-3 py-2 text-sm font-medium" :class="day.isWeekend ? 'text-red-600' : 'text-gray-900'">
              {{ day.day }} ({{ day.dayOfWeek }})
            </td>
            <!-- Morning slot 1 -->
            <td class="px-1 py-1">
              <input
                v-if="editableSchedule[day.dateStr]"
                v-model="editableSchedule[day.dateStr].morning[0]"
                type="text"
                placeholder="人員 1"
                class="w-24 rounded border border-gray-200 px-2 py-1 text-xs focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
              />
            </td>
            <!-- Morning slot 2 -->
            <td class="px-1 py-1">
              <input
                v-if="editableSchedule[day.dateStr]"
                v-model="editableSchedule[day.dateStr].morning[1]"
                type="text"
                placeholder="人員 2"
                class="w-24 rounded border border-gray-200 px-2 py-1 text-xs focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
              />
            </td>
            <!-- Afternoon slot 1 -->
            <td class="px-1 py-1">
              <input
                v-if="editableSchedule[day.dateStr]"
                v-model="editableSchedule[day.dateStr].afternoon[0]"
                type="text"
                placeholder="人員 1"
                class="w-24 rounded border border-gray-200 px-2 py-1 text-xs focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
              />
            </td>
            <!-- Afternoon slot 2 -->
            <td class="px-1 py-1">
              <input
                v-if="editableSchedule[day.dateStr]"
                v-model="editableSchedule[day.dateStr].afternoon[1]"
                type="text"
                placeholder="人員 2"
                class="w-24 rounded border border-gray-200 px-2 py-1 text-xs focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
              />
            </td>
            <!-- Evening slot -->
            <td class="px-1 py-1">
              <input
                v-if="editableSchedule[day.dateStr]"
                v-model="editableSchedule[day.dateStr].evening[0]"
                type="text"
                placeholder="人員"
                class="w-24 rounded border border-gray-200 px-2 py-1 text-xs focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
              />
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>
