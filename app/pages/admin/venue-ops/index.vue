<script setup lang="ts">
import { VENUES } from '~~/shared/constants/venues'

definePageMeta({
  layout: 'admin',
})

const selectedVenue = ref('')
const { data: activities, status, refresh } = useFetch('/api/admin/venue-ops/activities', {
  query: computed(() => ({ venueId: selectedVenue.value })),
  watch: [selectedVenue],
})
</script>

<template>
  <div>
    <div class="mb-6">
      <h1 class="text-2xl font-bold text-gray-900">場務活動單位資料</h1>
      <p class="mt-1 text-sm text-gray-500">選取使用場地，系統自動帶入現在時間使用單位資料</p>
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
      <p class="mt-4 text-gray-500">請先選擇場地以查看活動資料</p>
    </div>

    <!-- Activity info card -->
    <div v-else-if="activities && (activities as any[]).length > 0" class="space-y-4">
      <div
        v-for="activity in (activities as any[])"
        :key="activity.id"
        class="rounded-xl border border-gray-200 bg-white shadow-sm"
      >
        <!-- Header -->
        <div class="border-b border-gray-100 p-5">
          <div class="flex items-center justify-between">
            <div>
              <h3 class="font-semibold text-gray-900">{{ activity.activityName }}</h3>
              <p class="mt-1 text-sm text-gray-500">{{ activity.organizationName }}</p>
            </div>
            <NuxtLink
              :to="`/admin/venue-ops/${activity.id}`"
              class="rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 transition-colors"
            >
              查看詳情
            </NuxtLink>
          </div>
        </div>

        <!-- Info grid -->
        <div class="grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <span class="text-xs text-gray-400">活動期間</span>
            <p class="text-sm font-medium text-gray-700">{{ activity.activityStartDate }} ~ {{ activity.activityEndDate }}</p>
          </div>
          <div>
            <span class="text-xs text-gray-400">聯絡人</span>
            <p class="text-sm font-medium text-gray-700">{{ activity.primaryContact?.name }}</p>
          </div>
          <div>
            <span class="text-xs text-gray-400">聯絡電話</span>
            <p class="text-sm font-medium text-gray-700">{{ activity.primaryContact?.phone }}</p>
          </div>
        </div>

        <!-- Quick links -->
        <div class="border-t border-gray-100 px-5 py-3">
          <div class="flex flex-wrap gap-2">
            <NuxtLink
              :to="`/admin/venue-ops/${activity.id}/handover`"
              class="rounded-md bg-gray-50 px-3 py-1.5 text-xs font-medium text-gray-600 hover:bg-gray-100"
            >
              點交點回
            </NuxtLink>
            <NuxtLink
              :to="`/admin/venue-ops/${activity.id}/power`"
              class="rounded-md bg-gray-50 px-3 py-1.5 text-xs font-medium text-gray-600 hover:bg-gray-100"
            >
              接拆電
            </NuxtLink>
            <NuxtLink
              :to="`/admin/venue-ops/${activity.id}/safety`"
              class="rounded-md bg-gray-50 px-3 py-1.5 text-xs font-medium text-gray-600 hover:bg-gray-100"
            >
              安檢
            </NuxtLink>
            <NuxtLink
              :to="`/admin/venue-ops/${activity.id}/equipment`"
              class="rounded-md bg-gray-50 px-3 py-1.5 text-xs font-medium text-gray-600 hover:bg-gray-100"
            >
              設備租借
            </NuxtLink>
            <NuxtLink
              :to="`/admin/venue-ops/${activity.id}/violation`"
              class="rounded-md bg-gray-50 px-3 py-1.5 text-xs font-medium text-gray-600 hover:bg-gray-100"
            >
              勸導單
            </NuxtLink>
          </div>
        </div>
      </div>
    </div>

    <!-- No activities -->
    <div v-else class="rounded-xl border-2 border-dashed border-gray-200 p-12 text-center">
      <LucideCalendarX class="mx-auto h-12 w-12 text-gray-300" />
      <p class="mt-4 text-gray-500">該場地目前沒有進行中的活動</p>
    </div>
  </div>
</template>
