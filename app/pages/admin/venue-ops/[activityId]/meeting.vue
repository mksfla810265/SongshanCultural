<script setup lang="ts">
definePageMeta({ layout: 'admin' })

const route = useRoute()
const activityId = computed(() => route.params.activityId as string)

const { data: activity, status } = useFetch(`/api/admin/venue-ops/activities/${activityId.value}`)

// Auto-filled from application
const meetingTime = ref('')
const attendees = ref('')
const venue = ref('')
const activityPeriod = ref('')
const organizationName = ref('')
const activityName = ref('')

// Recorder fields
const recorderName = ref('')
const resolutions = ref('')
const pendingConfirmation = ref('')
const supplementDocs = ref('')
const supplementDate = ref('')

// Signatures
const applicantSignature = ref('')
const techSignature = ref('')
const submitting = ref(false)

// Load data from application
watchEffect(() => {
  if (activity.value) {
    const act = activity.value as any
    meetingTime.value = act.meetingTime || ''
    attendees.value = act.meetingAttendees || ''
    venue.value = act.venueName || ''
    activityPeriod.value = act.activityStartDate && act.activityEndDate
      ? `${act.activityStartDate} ~ ${act.activityEndDate}`
      : ''
    organizationName.value = act.organizationName || ''
    activityName.value = act.activityName || ''
  }
})

async function handleSubmit() {
  if (!applicantSignature.value || !techSignature.value) return

  submitting.value = true
  try {
    await $fetch(`/api/admin/venue-ops/activities/${activityId.value}/meeting`, {
      method: 'POST',
      body: {
        meetingTime: meetingTime.value,
        attendees: attendees.value,
        venue: venue.value,
        activityPeriod: activityPeriod.value,
        organizationName: organizationName.value,
        activityName: activityName.value,
        recorderName: recorderName.value,
        resolutions: resolutions.value,
        pendingConfirmation: pendingConfirmation.value,
        supplementDocs: supplementDocs.value,
        supplementDate: supplementDate.value,
        applicantSignature: applicantSignature.value,
        techSignature: techSignature.value,
      },
    })
  }
  catch (err) {
    console.error('Failed to submit meeting record:', err)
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
      <!-- Header -->
      <div class="mb-6">
        <NuxtLink
          :to="`/admin/venue-ops/${activityId}`"
          class="mb-2 inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-700"
        >
          <LucideArrowLeft class="h-4 w-4" />
          返回活動詳情
        </NuxtLink>
        <h1 class="text-2xl font-bold text-gray-900">協調會議紀錄</h1>
        <p v-if="activity" class="mt-1 text-sm text-gray-500">
          {{ (activity as any).activityName }} · {{ (activity as any).organizationName }}
        </p>
      </div>

      <div class="space-y-4">
        <!-- Auto-filled meeting info -->
        <div class="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <h3 class="mb-4 flex items-center gap-2 font-semibold text-gray-900">
            <LucideFileText class="h-5 w-5 text-teal-600" />
            會議基本資料
          </h3>
          <p class="mb-4 text-xs text-gray-400">以下資料由系統自動帶入</p>

          <div class="grid gap-4 sm:grid-cols-2">
            <div>
              <label class="mb-1 block text-xs text-gray-500">會議時間</label>
              <input
                v-model="meetingTime"
                type="datetime-local"
                class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
              />
            </div>
            <div>
              <label class="mb-1 block text-xs text-gray-500">出席人員姓名</label>
              <input
                v-model="attendees"
                type="text"
                class="w-full rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-700"
                readonly
              />
            </div>
            <div>
              <label class="mb-1 block text-xs text-gray-500">使用場地</label>
              <input
                v-model="venue"
                type="text"
                class="w-full rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-700"
                readonly
              />
            </div>
            <div>
              <label class="mb-1 block text-xs text-gray-500">活動期間</label>
              <input
                v-model="activityPeriod"
                type="text"
                class="w-full rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-700"
                readonly
              />
            </div>
            <div>
              <label class="mb-1 block text-xs text-gray-500">申請單位</label>
              <input
                v-model="organizationName"
                type="text"
                class="w-full rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-700"
                readonly
              />
            </div>
            <div>
              <label class="mb-1 block text-xs text-gray-500">活動名稱</label>
              <input
                v-model="activityName"
                type="text"
                class="w-full rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-700"
                readonly
              />
            </div>
          </div>
        </div>

        <!-- Recorder section -->
        <div class="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <h3 class="mb-4 flex items-center gap-2 font-semibold text-gray-900">
            <LucidePenLine class="h-5 w-5 text-teal-600" />
            以下由紀錄人員填寫
          </h3>

          <div class="space-y-4">
            <div>
              <label class="mb-1 block text-sm font-medium text-gray-700">紀錄人員姓名</label>
              <input
                v-model="recorderName"
                type="text"
                placeholder="請輸入紀錄人員姓名"
                class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
              />
            </div>

            <div>
              <label class="mb-1 block text-sm font-medium text-gray-700">決議事項</label>
              <p class="mb-1 text-xs text-gray-400">只能寫非公版文字特別狀況內容</p>
              <textarea
                v-model="resolutions"
                rows="4"
                placeholder="請輸入決議事項..."
                class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
              />
            </div>

            <div>
              <label class="mb-1 block text-sm font-medium text-gray-700">待確認回復事項</label>
              <textarea
                v-model="pendingConfirmation"
                rows="3"
                placeholder="請輸入待確認回復事項..."
                class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
              />
            </div>

            <div>
              <label class="mb-1 block text-sm font-medium text-gray-700">應補繳文件</label>
              <textarea
                v-model="supplementDocs"
                rows="2"
                placeholder="請輸入應補繳文件..."
                class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
              />
            </div>

            <div>
              <label class="mb-1 block text-sm font-medium text-gray-700">補件日期</label>
              <input
                v-model="supplementDate"
                type="date"
                class="w-full max-w-xs rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
              />
            </div>
          </div>
        </div>

        <!-- Info notice -->
        <div class="rounded-xl border border-blue-100 bg-blue-50 p-4">
          <p class="text-sm text-blue-700">
            <LucideInfo class="mr-1 inline h-4 w-4" />
            協調會後活動單位更新資料，系統需通知更新項目
          </p>
        </div>

        <!-- Signatures -->
        <div class="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <h3 class="mb-4 font-semibold text-gray-900">簽名欄位</h3>
          <div class="space-y-6">
            <FormSignaturePad
              v-model="applicantSignature"
              label="申請單位簽名欄位"
            />
            <FormSignaturePad
              v-model="techSignature"
              label="技術單位簽名欄位"
            />
          </div>
        </div>

        <!-- Submit -->
        <button
          type="button"
          :disabled="!applicantSignature || !techSignature || submitting"
          class="w-full rounded-xl bg-teal-700 px-6 py-3 text-sm font-medium text-white transition-colors hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50"
          @click="handleSubmit"
        >
          <LucideLoader2 v-if="submitting" class="mr-2 inline h-4 w-4 animate-spin" />
          確認會議紀錄
        </button>
      </div>
    </template>
  </div>
</template>
