<script setup lang="ts">
import FormDateTimeInput from '~/components/form/FormDateTimeInput.vue'
import FormDateInput from '~/components/form/FormDateInput.vue'
import { inlineApiErrorMessage } from '~/utils/apiError'
import { getVenueNames } from '~~/shared/constants/venues'

definePageMeta({ layout: 'admin' })

const allMinuteOptions = Array.from({ length: 60 }, (_, index) => index)

interface ActivityDetail {
  id: string
  activityName?: string | null
  organizationName?: string | null
  venueIds?: string[] | null
  venueName?: string | null
  venueNames?: string[] | null
  activityStartDate?: string | null
  activityEndDate?: string | null
  coordinationMeeting?: {
    meetingAt?: string | null
  } | null
}

interface MeetingRecord {
  meetingTime?: string | null
  attendees?: string | null
  recorderName?: string | null
  resolutions?: string | null
  pendingItems?: string | null
  supplementDocs?: string | null
  supplementDate?: string | null
  applicantSignature?: string | null
  technicalSignature?: string | null
}

const route = useRoute()
const activityId = computed(() => route.params.activityId as string)

const { data: activity, status } = useFetch<ActivityDetail>(
  computed(() => `/api/admin/venue-ops/activities/${activityId.value}`),
)

const {
  data: meetingRecords,
  refresh: refreshMeetingRecords,
} = useFetch<MeetingRecord[]>(
  computed(() => `/api/admin/venue-ops/activities/${activityId.value}/meeting`),
  { default: () => [] },
)

const meetingTime = ref('')
const attendees = ref('')
const venue = ref('')
const activityPeriod = ref('')
const organizationName = ref('')
const activityName = ref('')

const recorderName = ref('')
const resolutions = ref('')
const pendingItems = ref('')
const supplementDocs = ref('')
const supplementDate = ref('')

const applicantSignature = ref('')
const technicalSignature = ref('')
const submitting = ref(false)
const submitError = ref('')
const submitted = ref(false)

const latestMeetingRecord = computed(() => meetingRecords.value?.[0] ?? null)

function toDatetimeLocal(value?: string | null) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value.slice(0, 16)

  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  const hour = String(date.getHours()).padStart(2, '0')
  const minute = String(date.getMinutes()).padStart(2, '0')
  return `${year}-${month}-${day}T${hour}:${minute}`
}

function formatDateTime(value?: string | null) {
  if (!value) return '-'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value

  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  const hour = String(date.getHours()).padStart(2, '0')
  const minute = String(date.getMinutes()).padStart(2, '0')
  return `${year}/${month}/${day} ${hour}:${minute}`
}

watchEffect(() => {
  const detail = activity.value
  if (!detail) return

  meetingTime.value = toDatetimeLocal(detail.coordinationMeeting?.meetingAt) || meetingTime.value
  const venueNames = getVenueNames(detail.venueIds || [])
  venue.value = venueNames.length
    ? venueNames.join('、')
    : detail.venueNames?.length
      ? detail.venueNames.join('、')
      : detail.venueName || ''
  activityPeriod.value = detail.activityStartDate && detail.activityEndDate
    ? `${detail.activityStartDate} ~ ${detail.activityEndDate}`
    : ''
  organizationName.value = detail.organizationName || ''
  activityName.value = detail.activityName || ''
})

watch(
  latestMeetingRecord,
  (record) => {
    if (!record) return

    meetingTime.value = toDatetimeLocal(record.meetingTime) || meetingTime.value
    attendees.value = record.attendees || ''
    recorderName.value = record.recorderName || ''
    resolutions.value = record.resolutions || ''
    pendingItems.value = record.pendingItems || ''
    supplementDocs.value = record.supplementDocs || ''
    supplementDate.value = record.supplementDate || ''
  },
  { immediate: true },
)

async function handleSubmit() {
  if (!applicantSignature.value || !technicalSignature.value) return

  submitting.value = true
  submitError.value = ''
  submitted.value = false

  try {
    await $fetch(`/api/admin/venue-ops/activities/${activityId.value}/meeting`, {
      method: 'POST',
      body: {
        meetingTime: meetingTime.value || null,
        attendees: attendees.value,
        recorderName: recorderName.value,
        resolutions: resolutions.value,
        pendingItems: pendingItems.value,
        supplementDocs: supplementDocs.value,
        supplementDate: supplementDate.value || null,
        applicantSignature: applicantSignature.value,
        technicalSignature: technicalSignature.value,
      },
    })

    submitted.value = true
    applicantSignature.value = ''
    technicalSignature.value = ''
    await refreshMeetingRecords()
  }
  catch (error: any) {
    submitError.value = inlineApiErrorMessage(error, '儲存技術會議紀錄失敗')
  }
  finally {
    submitting.value = false
  }
}
</script>

<template>
  <div>
    <div v-if="status === 'pending'" class="flex justify-center py-12">
      <LucideLoader2 class="h-8 w-8 animate-spin text-teal-700" />
    </div>

    <template v-else>
      <div class="mb-6">
        <NuxtLink
          :to="`/admin/venue-ops/${activityId}`"
          class="mb-2 inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-700"
        >
          <LucideArrowLeft class="h-4 w-4" />
          返回活動詳情
        </NuxtLink>
        <h1 class="text-2xl font-bold text-gray-900">技術會議紀錄</h1>
        <p v-if="activity" class="mt-1 text-sm text-gray-500">
          {{ activity.activityName || '-' }} · {{ activity.organizationName || '-' }}
        </p>
      </div>

      <div class="space-y-4">
        <section class="rounded-lg border border-gray-200 bg-white p-5 shadow-sm">
          <h2 class="mb-4 flex items-center gap-2 text-base font-semibold text-gray-900">
            <LucideFileText class="h-5 w-5 text-teal-600" />
            會議基本資料
          </h2>

          <div class="grid gap-4 sm:grid-cols-2">
            <label class="block">
              <span class="mb-1 block text-xs text-gray-500">會議時間</span>
              <FormDateTimeInput
                v-model="meetingTime"
                :allowed-minutes="allMinuteOptions"
                class="w-full"
              />
            </label>

            <label class="block">
              <span class="mb-1 block text-xs text-gray-500">出席人員</span>
              <input
                v-model="attendees"
                type="text"
                class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
              />
            </label>

            <label class="block">
              <span class="mb-1 block text-xs text-gray-500">租用場地</span>
              <input
                v-model="venue"
                type="text"
                class="w-full rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-700"
                readonly
              />
            </label>

            <label class="block">
              <span class="mb-1 block text-xs text-gray-500">活動期間</span>
              <input
                v-model="activityPeriod"
                type="text"
                class="w-full rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-700"
                readonly
              />
            </label>

            <label class="block">
              <span class="mb-1 block text-xs text-gray-500">活動單位</span>
              <input
                v-model="organizationName"
                type="text"
                class="w-full rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-700"
                readonly
              />
            </label>

            <label class="block">
              <span class="mb-1 block text-xs text-gray-500">活動名稱</span>
              <input
                v-model="activityName"
                type="text"
                class="w-full rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-700"
                readonly
              />
            </label>
          </div>
        </section>

        <section class="rounded-lg border border-gray-200 bg-white p-5 shadow-sm">
          <h2 class="mb-4 flex items-center gap-2 text-base font-semibold text-gray-900">
            <LucidePenLine class="h-5 w-5 text-teal-600" />
            會議紀錄
          </h2>

          <div class="space-y-4">
            <label class="block">
              <span class="mb-1 block text-sm font-medium text-gray-700">紀錄人員</span>
              <input
                v-model="recorderName"
                type="text"
                class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
              />
            </label>

            <label class="block">
              <span class="mb-1 block text-sm font-medium text-gray-700">會議決議</span>
              <textarea
                v-model="resolutions"
                rows="4"
                class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
              />
            </label>

            <label class="block">
              <span class="mb-1 block text-sm font-medium text-gray-700">待確認事項</span>
              <textarea
                v-model="pendingItems"
                rows="3"
                class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
              />
            </label>

            <label class="block">
              <span class="mb-1 block text-sm font-medium text-gray-700">補充文件</span>
              <textarea
                v-model="supplementDocs"
                rows="2"
                class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
              />
            </label>

            <label class="block">
              <span class="mb-1 block text-sm font-medium text-gray-700">補交日期</span>
              <FormDateInput
                v-model="supplementDate"
                class="w-full max-w-xs"
              />
            </label>
          </div>
        </section>

        <section v-if="latestMeetingRecord" class="rounded-lg border border-teal-100 bg-teal-50 p-4">
          <h2 class="mb-2 text-sm font-semibold text-teal-900">最近一筆會議紀錄</h2>
          <dl class="grid gap-2 text-sm text-teal-900 sm:grid-cols-2">
            <div>
              <dt class="text-xs text-teal-700">會議時間</dt>
              <dd>{{ formatDateTime(latestMeetingRecord.meetingTime) }}</dd>
            </div>
            <div>
              <dt class="text-xs text-teal-700">紀錄人員</dt>
              <dd>{{ latestMeetingRecord.recorderName || '-' }}</dd>
            </div>
          </dl>
        </section>

        <section class="rounded-lg border border-gray-200 bg-white p-5 shadow-sm">
          <h2 class="mb-4 text-base font-semibold text-gray-900">簽名確認</h2>
          <div class="space-y-6">
            <FormSignaturePad
              v-model="applicantSignature"
              label="活動單位簽名"
            />
            <FormSignaturePad
              v-model="technicalSignature"
              label="技術或場務人員簽名"
            />
          </div>
        </section>

        <p v-if="submitError" class="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {{ submitError }}
        </p>
        <p v-else-if="submitted" class="rounded-md border border-teal-200 bg-teal-50 px-3 py-2 text-sm text-teal-700">
          已儲存技術會議紀錄
        </p>

        <button
          type="button"
          :disabled="!applicantSignature || !technicalSignature || submitting"
          class="inline-flex w-full items-center justify-center rounded-lg bg-teal-700 px-6 py-3 text-sm font-medium text-white transition-colors hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50"
          @click="handleSubmit"
        >
          <LucideLoader2 v-if="submitting" class="mr-2 h-4 w-4 animate-spin" />
          確認會議紀錄
        </button>
      </div>
    </template>
  </div>
</template>
