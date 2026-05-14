<script setup lang="ts">
import { VENUES } from '~~/shared/constants/venues'

definePageMeta({ layout: 'admin' })

const selectedVenue = ref('')

const { data: usageData, status } = useFetch('/api/admin/business/usage-times', {
  query: computed(() => ({ venueId: selectedVenue.value })),
  watch: [selectedVenue],
})

const purposeLabels: Record<string, string> = {
  setup: '進場',
  performance: '展演',
  teardown: '撤場',
}
</script>

<template>
  <div>
    <div class="mb-6">
      <h1 class="text-2xl font-bold text-gray-900">場地實際使用時間表</h1>
      <p class="mt-1 text-sm text-gray-500">同步保全系統自動顯示，未符合使用時間自動標示紅字</p>
    </div>

    <!-- Venue Search -->
    <div class="mb-6 rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
      <label class="block text-sm font-medium text-gray-700 mb-2">使用場地</label>
      <select
        v-model="selectedVenue"
        class="w-full max-w-md rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
      >
        <option value="">請選擇場地</option>
        <optgroup label="室內場地">
          <option
            v-for="v in VENUES.filter(v => v.category === 'indoor')"
            :key="v.id"
            :value="v.id"
          >
            {{ v.name }}
          </option>
        </optgroup>
        <optgroup label="室外場地">
          <option
            v-for="v in VENUES.filter(v => v.category === 'outdoor')"
            :key="v.id"
            :value="v.id"
          >
            {{ v.name }}
          </option>
        </optgroup>
      </select>
    </div>

    <!-- Loading -->
    <div v-if="status === 'pending'" class="flex justify-center py-12">
      <LucideLoader2 class="h-8 w-8 animate-spin text-teal-700" />
    </div>

    <!-- No venue selected -->
    <div v-else-if="!selectedVenue" class="rounded-xl border-2 border-dashed border-gray-200 p-12 text-center">
      <LucideSearch class="mx-auto h-12 w-12 text-gray-300" />
      <p class="mt-4 text-gray-500">請先選擇場地以查看使用時間</p>
    </div>

    <!-- Usage Data -->
    <template v-else-if="usageData && (usageData as any).activities?.length > 0">
      <div
        v-for="activity in (usageData as any).activities"
        :key="activity.id"
        class="mb-6"
      >
        <!-- Activity Info -->
        <div class="mb-4 rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <span class="text-xs text-gray-400">使用場地</span>
              <p class="text-sm font-medium text-gray-900">{{ activity.venueName }}</p>
            </div>
            <div>
              <span class="text-xs text-gray-400">活動期間</span>
              <p class="text-sm font-medium text-gray-700">{{ activity.activityPeriod }}</p>
            </div>
            <div>
              <span class="text-xs text-gray-400">申請單位</span>
              <p class="text-sm font-medium text-gray-700">{{ activity.organizationName }}</p>
            </div>
            <div>
              <span class="text-xs text-gray-400">活動名稱</span>
              <p class="text-sm font-medium text-gray-700">{{ activity.activityName }}</p>
            </div>
          </div>
        </div>

        <!-- Usage Times Table -->
        <div class="rounded-xl border border-gray-200 bg-white shadow-sm overflow-hidden">
          <table class="min-w-full divide-y divide-gray-200">
            <thead class="bg-gray-50">
              <tr>
                <th class="px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">日期</th>
                <th class="px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">開門時間</th>
                <th class="px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">關門時間</th>
                <th class="px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">用途</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-gray-100">
              <tr
                v-for="record in activity.records"
                :key="record.date"
                class="hover:bg-gray-50"
              >
                <td class="whitespace-nowrap px-4 py-3 text-sm text-gray-900">{{ record.date }}</td>
                <td
                  class="whitespace-nowrap px-4 py-3 text-sm font-medium"
                  :class="record.openAnomaly ? 'text-red-600' : 'text-gray-700'"
                >
                  {{ record.openTime || '-' }}
                  <span v-if="record.openAnomaly" class="ml-1 text-xs">(異常)</span>
                </td>
                <td
                  class="whitespace-nowrap px-4 py-3 text-sm font-medium"
                  :class="record.closeAnomaly ? 'text-red-600' : 'text-gray-700'"
                >
                  {{ record.closeTime || '-' }}
                  <span v-if="record.closeAnomaly" class="ml-1 text-xs">(異常)</span>
                </td>
                <td class="whitespace-nowrap px-4 py-3 text-sm">
                  <span
                    class="inline-flex rounded-full px-2 py-0.5 text-xs font-medium"
                    :class="{
                      'bg-blue-50 text-blue-700': record.purpose === 'setup',
                      'bg-green-50 text-green-700': record.purpose === 'performance',
                      'bg-orange-50 text-orange-700': record.purpose === 'teardown',
                    }"
                  >
                    {{ purposeLabels[record.purpose] || record.purpose }}
                  </span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </template>

    <!-- No data -->
    <div v-else class="rounded-xl border-2 border-dashed border-gray-200 p-12 text-center">
      <LucideCalendarX class="mx-auto h-12 w-12 text-gray-300" />
      <p class="mt-4 text-gray-500">該場地目前沒有使用時間紀錄</p>
    </div>
  </div>
</template>
