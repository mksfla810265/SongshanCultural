<script setup lang="ts">
import { formatVenueHandoverDateTime, type VenueHandoverStatus } from '~~/shared/utils/venue-handover'

const props = defineProps<{ activityId: string, venueLabel: string }>()
const { data: venues, status, refresh } = useFetch<VenueHandoverStatus[]>(
  () => `/api/admin/operations/${props.activityId}/handover-status`,
  { server: false, lazy: true },
)

const completedClass = 'bg-emerald-50 text-emerald-700 ring-emerald-100'
const pendingClass = 'bg-amber-50 text-amber-800 ring-amber-100'
const notRequiredClass = 'bg-gray-50 text-gray-600 ring-gray-200'
</script>

<template>
  <div v-if="status !== 'success' || !venues?.length" class="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-xs">
    <span v-if="venueLabel" class="font-semibold text-gray-700">{{ venueLabel }}</span>
    <span v-if="status === 'idle' || status === 'pending'" class="text-gray-500">
      讀取點交紀錄…
    </span>
    <button
      v-else-if="status === 'error'"
      type="button"
      class="text-red-700 underline underline-offset-2"
      @click="refresh()"
    >
      點交紀錄載入失敗，重試
    </button>
    <span v-else class="rounded-md px-2.5 py-1 font-semibold ring-1" :class="notRequiredClass">
      本場地不需要點交點回
    </span>
  </div>
  <div v-else class="min-w-0 space-y-1.5">
    <div
      v-for="venue in venues"
      :key="venue.venueId"
      class="flex flex-wrap items-center gap-x-2 gap-y-1"
    >
      <span class="text-xs font-semibold text-gray-700">{{ venue.venueName }}</span>
      <NuxtLink
        v-if="venue.handover"
        :to="`/admin/operations/${activityId}/handover`"
        :prefetch="false"
        class="inline-flex min-w-0 flex-wrap items-center gap-1.5 rounded-md hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
      >
        <span
          class="rounded-md px-2.5 py-1 text-xs font-semibold ring-1"
          :class="venue.handover.completed ? completedClass : pendingClass"
        >
          {{ venue.handover.completed ? '申請單位已完成點交' : '點交未完成' }}
          <span v-if="venue.handover.signedAt" class="font-medium">{{ formatVenueHandoverDateTime(venue.handover.signedAt) }}</span>
        </span>
        <span
          v-if="venue.return"
          class="rounded-md px-2.5 py-1 text-xs font-semibold ring-1"
          :class="venue.return.completed ? completedClass : pendingClass"
        >
          {{ venue.return.completed ? '申請單位已完成點回' : '點回未完成' }}
          <span v-if="venue.return.signedAt" class="font-medium">{{ formatVenueHandoverDateTime(venue.return.signedAt) }}</span>
        </span>
      </NuxtLink>
      <span v-else class="rounded-md px-2.5 py-1 text-xs font-semibold ring-1" :class="notRequiredClass">
        本場地不需要點交點回
      </span>
    </div>
  </div>
</template>
