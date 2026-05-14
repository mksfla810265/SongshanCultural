<script setup lang="ts">
import { VENUES } from '~~/shared/constants/venues'

definePageMeta({ layout: 'admin' })

const selectedDate = ref(new Date().toISOString().split('T')[0])

const { data: dailyData, status } = useFetch('/api/admin/daily', {
  query: computed(() => ({ date: selectedDate.value })),
  watch: [selectedDate],
})

function getActivitiesForVenue(venueId: string) {
  const data = dailyData.value as any
  if (!data?.venues) return []
  return data.venues[venueId] || []
}
</script>

<template>
  <div>
    <div class="mb-6">
      <h1 class="text-2xl font-bold text-gray-900">每日活動</h1>
      <p class="mt-1 text-sm text-gray-500">選取日期即顯示當日各場地活動</p>
    </div>

    <!-- Date picker -->
    <div class="mb-6 rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
      <label class="block text-sm font-medium text-gray-700 mb-2">選擇日期</label>
      <input
        v-model="selectedDate"
        type="date"
        class="rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
      />
    </div>

    <div v-if="status === 'pending'" class="flex justify-center py-12">
      <LucideLoader2 class="h-8 w-8 animate-spin text-teal-700" />
    </div>

    <template v-else>
      <!-- Indoor venues -->
      <div class="mb-6">
        <h2 class="mb-3 text-sm font-semibold uppercase tracking-wider text-gray-500">室內場地</h2>
        <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <div
            v-for="venue in VENUES.filter(v => v.category === 'indoor')"
            :key="venue.id"
            class="rounded-xl border border-gray-200 bg-white p-4 shadow-sm"
          >
            <h3 class="font-medium text-gray-900">{{ venue.name }}</h3>
            <div v-if="getActivitiesForVenue(venue.id).length > 0" class="mt-2 space-y-1">
              <div
                v-for="activity in getActivitiesForVenue(venue.id)"
                :key="activity.id"
                class="text-sm text-gray-600"
              >
                {{ activity.activityName }}
                <span class="text-xs text-gray-400">({{ activity.organizationName }})</span>
              </div>
            </div>
            <p v-else class="mt-2 text-sm text-gray-400">無</p>
          </div>
        </div>
      </div>

      <!-- Outdoor venues -->
      <div>
        <h2 class="mb-3 text-sm font-semibold uppercase tracking-wider text-gray-500">室外場地</h2>
        <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <div
            v-for="venue in VENUES.filter(v => v.category === 'outdoor')"
            :key="venue.id"
            class="rounded-xl border border-gray-200 bg-white p-4 shadow-sm"
          >
            <h3 class="font-medium text-gray-900">{{ venue.name }}</h3>
            <div v-if="getActivitiesForVenue(venue.id).length > 0" class="mt-2 space-y-1">
              <div
                v-for="activity in getActivitiesForVenue(venue.id)"
                :key="activity.id"
                class="text-sm text-gray-600"
              >
                {{ activity.activityName }}
                <span class="text-xs text-gray-400">({{ activity.organizationName }})</span>
              </div>
            </div>
            <p v-else class="mt-2 text-sm text-gray-400">無</p>
          </div>
        </div>
      </div>
    </template>
  </div>
</template>
