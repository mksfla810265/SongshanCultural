<script setup lang="ts">
definePageMeta({ layout: 'admin' })

const selectedDate = ref(new Date().toISOString().split('T')[0])
const timeSlots = [10, 12, 14, 16, 18]

const counts = reactive<Record<number, number | null>>({
  10: null, 12: null, 14: null, 16: null, 18: null,
})

const { data, refresh } = useFetch('/api/admin/visitor-count', {
  query: computed(() => ({ date: selectedDate.value })),
  watch: [selectedDate],
})

watchEffect(() => {
  const d = data.value as any
  if (d) {
    timeSlots.forEach(t => {
      counts[t] = d[`hour${t}`] ?? null
    })
  }
})

const isSaving = ref(false)

async function save() {
  isSaving.value = true
  try {
    await $fetch('/api/admin/visitor-count', {
      method: 'POST',
      body: { date: selectedDate.value, ...Object.fromEntries(timeSlots.map(t => [`hour${t}`, counts[t]])) },
    })
    useNotificationStore().add('success', '儲存成功', '人流統計已更新')
  } catch {
    useNotificationStore().add('error', '儲存失敗', '請稍後再試')
  } finally {
    isSaving.value = false
  }
}
</script>

<template>
  <div>
    <div class="mb-6">
      <h1 class="text-2xl font-bold text-gray-900">人流統計</h1>
      <p class="mt-1 text-sm text-gray-500">紀錄假日當日累積總入園人次</p>
    </div>

    <div class="mb-6 rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
      <label class="block text-sm font-medium text-gray-700 mb-2">選擇日期</label>
      <input
        v-model="selectedDate"
        type="date"
        class="rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
      />
    </div>

    <div class="rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
      <h2 class="mb-4 text-lg font-semibold text-gray-900">當日累積總入園人次</h2>
      <div class="overflow-x-auto rounded-lg border border-gray-200">
        <table class="w-full text-sm">
          <thead class="bg-gray-50">
            <tr>
              <th class="px-4 py-3 text-left font-medium text-gray-700">時間</th>
              <th class="px-4 py-3 text-left font-medium text-gray-700">當日累積總入園人次</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-gray-100">
            <tr v-for="t in timeSlots" :key="t">
              <td class="px-4 py-3 font-medium text-gray-900">{{ t }}:00</td>
              <td class="px-4 py-3">
                <input
                  v-model.number="counts[t]"
                  type="number"
                  min="0"
                  class="w-32 rounded-lg border border-gray-300 px-3 py-1.5 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                  placeholder="人次"
                />
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <div class="mt-5 flex justify-end">
        <button
          :disabled="isSaving"
          class="rounded-lg bg-teal-700 px-5 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-50"
          @click="save"
        >
          {{ isSaving ? '儲存中...' : '儲存' }}
        </button>
      </div>
    </div>
  </div>
</template>
