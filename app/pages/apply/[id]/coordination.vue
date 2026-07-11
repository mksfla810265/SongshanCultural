<script setup lang="ts">
import dayjs from 'dayjs'

definePageMeta({ layout: 'applicant' })

const route = useRoute()
const applicationId = route.params.id as string

interface CoordinationMeeting {
  meetingAt?: string | null
  setAt?: string | null
  setBy?: {
    id: string
    name: string
    account: string
    email?: string | null
  } | null
}

const { data: coordinationMeeting, status } = await useFetch<CoordinationMeeting>(`/api/applications/${applicationId}/coordination-meeting`)

const meetingTimeText = computed(() =>
  coordinationMeeting.value?.meetingAt
    ? dayjs(coordinationMeeting.value.meetingAt).format('YYYY/MM/DD HH:mm')
    : '',
)

const setAtText = computed(() =>
  coordinationMeeting.value?.setAt
    ? dayjs(coordinationMeeting.value.setAt).format('YYYY/MM/DD HH:mm')
    : '',
)
</script>

<template>
  <div class="space-y-6">
    <div>
      <h1 class="text-2xl font-bold text-gray-900">協調會議時間</h1>
      <p class="mt-1 text-sm text-gray-500">請留意園區維運人員設定的協調會議時間</p>
    </div>

    <div v-if="status === 'pending'" class="flex justify-center py-12">
      <LucideLoader2 class="h-8 w-8 animate-spin text-teal-700" />
    </div>

    <div v-else class="rounded-lg border border-gray-200 bg-white p-5 shadow-sm">
      <div class="flex items-start gap-4">
        <div class="flex h-11 w-11 shrink-0 items-center justify-center rounded-md bg-teal-50 text-teal-700">
          <LucideCalendarClock class="h-6 w-6" />
        </div>

        <div class="min-w-0 flex-1">
          <p class="text-sm text-gray-500">協調會議時間</p>
          <p v-if="meetingTimeText" class="mt-1 text-xl font-semibold text-gray-900">{{ meetingTimeText }}</p>
          <p v-else class="mt-1 text-base font-medium text-gray-700">尚未設定</p>

          <p v-if="coordinationMeeting?.setBy?.name || setAtText" class="mt-3 text-sm text-gray-500">
            <span v-if="coordinationMeeting?.setBy?.name">由 {{ coordinationMeeting.setBy.name }} 設定</span>
            <span v-if="coordinationMeeting?.setBy?.name && setAtText"> · </span>
            <span v-if="setAtText">{{ setAtText }}</span>
          </p>
        </div>
      </div>
    </div>

  </div>
</template>
