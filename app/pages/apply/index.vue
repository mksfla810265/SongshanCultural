<script setup lang="ts">
definePageMeta({
  layout: 'applicant',
})

interface ApplicationSummary {
  id: string
  basicInfo?: {
    activityName?: string | null
  } | null
}

const { user } = useAuth()
const {
  data: applications,
  status,
  error,
  refresh,
} = useFetch<ApplicationSummary[]>('/api/applications')

const application = computed(() => applications.value?.[0] ?? null)
const applicantName = computed(() => user.value?.name?.trim() || '申請人')
const activityName = computed(
  () => application.value?.basicInfo?.activityName?.trim() || '活動名稱尚未設定',
)
</script>

<template>
  <div class="mx-auto max-w-3xl space-y-6">
    <div
      v-if="status === 'pending'"
      class="flex min-h-[360px] items-center justify-center"
    >
      <LucideLoader2 class="h-8 w-8 animate-spin text-teal-700" />
    </div>

    <section
      v-else-if="error"
      class="rounded-3xl border border-red-100 bg-white px-6 py-12 text-center shadow-sm sm:px-10"
    >
      <div class="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-red-50 text-red-600">
        <LucideTriangleAlert class="h-7 w-7" />
      </div>
      <h1 class="mt-5 text-xl font-semibold text-gray-900">
        暫時無法載入活動資訊
      </h1>
      <p class="mt-2 text-sm leading-6 text-gray-500">
        請稍後再試，或使用下方聯絡方式與我們聯繫。
      </p>
      <button
        type="button"
        class="mt-6 inline-flex items-center justify-center gap-2 rounded-xl border border-gray-200 bg-white px-5 py-2.5 text-sm font-medium text-gray-700 transition hover:border-teal-300 hover:text-teal-700"
        @click="refresh()"
      >
        <LucideRefreshCw class="h-4 w-4" />
        重新載入
      </button>
    </section>

    <section
      v-else-if="application"
      class="relative overflow-hidden rounded-3xl border border-teal-100 bg-white px-6 py-12 text-center shadow-sm sm:px-12 sm:py-16"
    >
      <div class="absolute -right-16 -top-20 h-48 w-48 rounded-full bg-teal-50" />
      <div class="absolute -bottom-20 -left-14 h-44 w-44 rounded-full bg-amber-50" />

      <div class="relative">
        <h1 class="mt-6 text-3xl font-bold tracking-tight text-gray-900 sm:text-4xl">
          {{ applicantName }}
        </h1>
        <p class="mt-5 text-base text-gray-500">
          以下是您申請的活動
        </p>
        <p class="mt-2 text-2xl font-semibold leading-snug text-teal-800 sm:text-3xl">
          {{ activityName }}
        </p>
        <p class="mt-8 text-base text-gray-600">
          點選下方按鈕開始填寫資訊
        </p>
        <NuxtLink
          :to="`/apply/${application.id}/rules`"
          class="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-teal-700 px-6 py-3.5 text-base font-semibold text-white shadow-sm transition hover:bg-teal-800 focus:outline-none focus:ring-4 focus:ring-teal-100 sm:w-auto sm:min-w-52"
        >
          開始填寫
          <LucideArrowRight class="h-5 w-5" />
        </NuxtLink>
      </div>
    </section>

    <section
      v-else
      class="rounded-3xl border border-amber-100 bg-white px-6 py-12 text-center shadow-sm sm:px-10"
    >
      <div class="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-50 text-amber-600">
        <LucideCalendarX2 class="h-7 w-7" />
      </div>
      <h1 class="mt-5 text-xl font-semibold text-gray-900">
        目前沒有可填寫的申請活動
      </h1>
      <p class="mt-2 text-sm leading-6 text-gray-500">
        若您已確認活動申請，請聯絡園區業務發展處協助處理。
      </p>
    </section>

    <section class="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm sm:p-8">
      <div class="flex flex-col gap-6 sm:flex-row sm:items-start">
        <div class="min-w-0 flex-1">
          <h2 class="text-lg font-semibold text-gray-900">
            聯絡我們
          </h2>
          <p class="mt-1 text-sm leading-6 text-gray-500">
            若對申請內容或填寫方式有任何疑問，請洽松山文創園區業務發展處。
          </p>
          <div class="mt-5 grid gap-4 sm:grid-cols-2">
            <a
              href="tel:+886227651388"
              class="group flex items-start gap-3 rounded-xl bg-gray-50 p-4 transition hover:bg-teal-50"
            >
              <LucidePhone class="mt-0.5 h-5 w-5 shrink-0 text-teal-700" />
              <span>
                <span class="block text-xs font-medium text-gray-500">聯絡電話</span>
                <span class="mt-1 block text-sm font-semibold text-gray-800 group-hover:text-teal-800">
                  (02) 2765-1388
                </span>
                <span class="mt-0.5 block text-xs text-gray-500">分機 108、109、116</span>
              </span>
            </a>
            <a
              href="mailto:space@taipeiculture.org"
              class="group flex min-w-0 items-start gap-3 rounded-xl bg-gray-50 p-4 transition hover:bg-teal-50"
            >
              <LucideMail class="mt-0.5 h-5 w-5 shrink-0 text-teal-700" />
              <span class="min-w-0">
                <span class="block text-xs font-medium text-gray-500">電子信箱</span>
                <span class="mt-1 block break-all text-sm font-semibold text-gray-800 group-hover:text-teal-800">
                  space@taipeiculture.org
                </span>
              </span>
            </a>
          </div>
        </div>
      </div>
    </section>
  </div>
</template>
