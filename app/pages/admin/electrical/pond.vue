<script setup lang="ts">
definePageMeta({ layout: 'admin' })

const selectedDate = ref(new Date().toISOString().slice(0, 10))

const { data: readings, status, refresh } = useFetch('/api/admin/electrical/pond', {
  query: computed(() => ({ date: selectedDate.value })),
  watch: [selectedDate],
})

const newReading = ref({
  time: new Date().toTimeString().slice(0, 5),
  waterLevel: '',
  note: '',
})

const submitting = ref(false)

async function addReading() {
  submitting.value = true
  try {
    await $fetch('/api/admin/electrical/pond', {
      method: 'POST',
      body: {
        date: selectedDate.value,
        time: newReading.value.time,
        waterLevel: Number(newReading.value.waterLevel),
        note: newReading.value.note,
      },
    })
    newReading.value = {
      time: new Date().toTimeString().slice(0, 5),
      waterLevel: '',
      note: '',
    }
    refresh()
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <div>
    <div class="mb-6">
      <h1 class="text-2xl font-bold text-gray-900">生態池水位</h1>
      <p class="mt-1 text-sm text-gray-500">紀錄生態池水位資料</p>
    </div>

    <!-- Input Form -->
    <div class="mb-6 rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
      <h3 class="mb-4 font-semibold text-gray-900">新增水位紀錄</h3>
      <div class="grid gap-4 sm:grid-cols-4">
        <div>
          <label class="block text-sm font-medium text-gray-700 mb-1">日期</label>
          <input
            v-model="selectedDate"
            type="date"
            class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
          />
        </div>
        <div>
          <label class="block text-sm font-medium text-gray-700 mb-1">時間</label>
          <input
            v-model="newReading.time"
            type="time"
            class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
          />
        </div>
        <div>
          <label class="block text-sm font-medium text-gray-700 mb-1">水位 (cm)</label>
          <input
            v-model="newReading.waterLevel"
            type="number"
            step="0.1"
            placeholder="水位數值"
            class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
          />
        </div>
        <div>
          <label class="block text-sm font-medium text-gray-700 mb-1">備註</label>
          <input
            v-model="newReading.note"
            type="text"
            placeholder="選填"
            class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
          />
        </div>
      </div>
      <div class="mt-4">
        <button
          type="button"
          class="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 transition-colors disabled:opacity-50"
          :disabled="!newReading.waterLevel || submitting"
          @click="addReading"
        >
          <LucideLoader2 v-if="submitting" class="h-4 w-4 animate-spin" />
          <LucidePlus v-else class="h-4 w-4" />
          新增紀錄
        </button>
      </div>
    </div>

    <!-- Loading -->
    <div v-if="status === 'pending'" class="flex justify-center py-12">
      <LucideLoader2 class="h-8 w-8 animate-spin text-teal-700" />
    </div>

    <!-- Readings Table -->
    <div v-else-if="readings && (readings as any[]).length > 0" class="rounded-xl border border-gray-200 bg-white shadow-sm overflow-hidden">
      <table class="min-w-full divide-y divide-gray-200">
        <thead class="bg-gray-50">
          <tr>
            <th class="px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">日期</th>
            <th class="px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">時間</th>
            <th class="px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">水位 (cm)</th>
            <th class="px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">備註</th>
            <th class="px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">紀錄者</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-gray-100">
          <tr v-for="reading in (readings as any[])" :key="reading.id" class="hover:bg-gray-50">
            <td class="whitespace-nowrap px-4 py-3 text-sm text-gray-900">{{ reading.date }}</td>
            <td class="whitespace-nowrap px-4 py-3 text-sm text-gray-700">{{ reading.time }}</td>
            <td class="whitespace-nowrap px-4 py-3 text-sm font-medium text-gray-900">{{ reading.waterLevel }}</td>
            <td class="px-4 py-3 text-sm text-gray-500">{{ reading.note || '-' }}</td>
            <td class="whitespace-nowrap px-4 py-3 text-sm text-gray-500">{{ reading.recordedBy }}</td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- Empty State -->
    <div v-else class="rounded-xl border-2 border-dashed border-gray-200 p-12 text-center">
      <LucideDroplets class="mx-auto h-12 w-12 text-gray-300" />
      <p class="mt-4 text-gray-500">該日期沒有水位紀錄</p>
    </div>
  </div>
</template>
