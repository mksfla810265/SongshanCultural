<script setup lang="ts">
definePageMeta({ layout: 'admin' })

const AC_VENUES = [
  { id: 'warehouse-1', name: '一號倉庫' },
  { id: 'warehouse-2', name: '二號倉庫' },
  { id: 'warehouse-3', name: '三號倉庫' },
  { id: 'warehouse-4', name: '四號倉庫' },
  { id: 'warehouse-5', name: '五號倉庫' },
  { id: 'multi-function-hall', name: '多功能展演廳' },
]

const selectedDate = ref(new Date().toISOString().slice(0, 10))

const { data: acSchedule, status, refresh } = useFetch('/api/admin/electrical/air-conditioning', {
  query: computed(() => ({ date: selectedDate.value })),
  watch: [selectedDate],
})

const showAddForm = ref(false)
const newAcTime = ref({
  venueId: '',
  startTime: '',
  endTime: '',
})

async function addAcTime() {
  await $fetch('/api/admin/electrical/air-conditioning', {
    method: 'POST',
    body: {
      date: selectedDate.value,
      venueId: newAcTime.value.venueId,
      startTime: newAcTime.value.startTime,
      endTime: newAcTime.value.endTime,
    },
  })
  showAddForm.value = false
  newAcTime.value = { venueId: '', startTime: '', endTime: '' }
  refresh()
}

async function deleteAcTime(id: string) {
  await $fetch(`/api/admin/electrical/air-conditioning/${id}`, {
    method: 'DELETE',
  })
  refresh()
}
</script>

<template>
  <div>
    <div class="mb-6">
      <h1 class="text-2xl font-bold text-gray-900">空調</h1>
      <p class="mt-1 text-sm text-gray-500">系統自動顯示每日需開空調的場地，可增加空調時間</p>
    </div>

    <!-- Date Picker -->
    <div class="mb-6 flex items-center gap-3">
      <input
        v-model="selectedDate"
        type="date"
        class="rounded-lg border border-gray-300 px-4 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
      />
      <button
        type="button"
        class="rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-600 hover:bg-gray-50 transition-colors"
        @click="selectedDate = new Date().toISOString().slice(0, 10)"
      >
        今天
      </button>
    </div>

    <!-- Add AC Time -->
    <div class="mb-6">
      <button
        type="button"
        class="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 transition-colors"
        @click="showAddForm = !showAddForm"
      >
        <LucidePlus class="h-4 w-4" />
        增加空調時間
      </button>

      <div v-if="showAddForm" class="mt-4 rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
        <h3 class="mb-4 font-semibold text-gray-900">增加空調時間</h3>
        <div class="grid gap-4 sm:grid-cols-3">
          <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">場地</label>
            <select
              v-model="newAcTime.venueId"
              class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
            >
              <option value="">請選擇場地</option>
              <option v-for="v in AC_VENUES" :key="v.id" :value="v.id">{{ v.name }}</option>
            </select>
          </div>
          <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">開始時間</label>
            <input
              v-model="newAcTime.startTime"
              type="time"
              class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
            />
          </div>
          <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">結束時間</label>
            <input
              v-model="newAcTime.endTime"
              type="time"
              class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
            />
          </div>
        </div>
        <p class="mt-2 text-xs text-gray-400">同步更動開關空調的時間</p>
        <div class="mt-4 flex gap-2">
          <button
            type="button"
            class="rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 transition-colors"
            @click="addAcTime"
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

    <!-- AC Schedule per Venue -->
    <div v-else class="space-y-4">
      <div
        v-for="venue in AC_VENUES"
        :key="venue.id"
        class="rounded-xl border border-gray-200 bg-white shadow-sm"
      >
        <div class="flex items-center gap-3 border-b border-gray-100 px-5 py-3">
          <LucideThermometer class="h-5 w-5 text-blue-600" />
          <h3 class="font-semibold text-gray-900">{{ venue.name }}</h3>
        </div>

        <div class="p-5">
          <template v-if="acSchedule && (acSchedule as any[]).filter((s: any) => s.venueId === venue.id).length > 0">
            <div class="space-y-2">
              <div
                v-for="slot in (acSchedule as any[]).filter((s: any) => s.venueId === venue.id)"
                :key="slot.id"
                class="flex items-center justify-between rounded-lg bg-blue-50 px-4 py-2"
              >
                <div class="flex items-center gap-3">
                  <LucideClock class="h-4 w-4 text-blue-600" />
                  <span class="text-sm font-medium text-blue-800">
                    {{ slot.startTime }} - {{ slot.endTime }}
                  </span>
                  <span
                    v-if="slot.source === 'manual'"
                    class="rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-700"
                  >
                    手動新增
                  </span>
                  <span v-else class="rounded-full bg-blue-100 px-2 py-0.5 text-xs text-blue-700">
                    活動同步
                  </span>
                </div>
                <button
                  v-if="slot.source === 'manual'"
                  type="button"
                  class="text-red-400 hover:text-red-600 transition-colors"
                  @click="deleteAcTime(slot.id)"
                >
                  <LucideTrash2 class="h-4 w-4" />
                </button>
              </div>
            </div>
          </template>
          <p v-else class="text-sm text-gray-400">今日無空調排程</p>
        </div>
      </div>
    </div>
  </div>
</template>
