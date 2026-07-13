<script setup lang="ts">
definePageMeta({ layout: 'applicant' })

const route = useRoute()
const applicationId = computed(() => route.params.id as string)

const { data: application, status } = useFetch(`/api/applications/${applicationId.value}`)
const { data: coordination } = useFetch<{ meetings?: Array<{ status: string }> }>(
  computed(() => `/api/applications/${applicationId.value}/coordination-meeting`),
)
const isSubmitting = ref(false)
const showConfirm = ref(false)
const hasPendingMeeting = computed(() => coordination.value?.meetings?.some(meeting => meeting.status !== 'completed') ?? false)
const formLocked = computed(() => Boolean((application.value as any)?.formLocked))

const sections = [
  { key: 'basicInfo', label: '活動基本資料' },
  { key: 'venueLayout', label: '場地配置圖面' },
  { key: 'personnel', label: '場地使用負責人員' },
  { key: 'insurance', label: '保險資料' },
  { key: 'activityFlow', label: '活動流程' },
  { key: 'electricity', label: '用電需求' },
  { key: 'vehicle', label: '車輛進出' },
  { key: 'fireProtection', label: '消防防護計畫' },
  { key: 'fireIsolation', label: '消防隔離需求' },
  { key: 'outdoor', label: '戶外場地' },
  { key: 'inspection', label: '場地檢查時間' },
]

function getSectionStatus(key: string): 'complete' | 'partial' | 'empty' {
  const app = application.value as any
  if (!app?.[key]) return 'empty'
  return 'complete'
}

function sectionPath(key: string): string {
  return key.replace(/([A-Z])/g, '-$1').toLowerCase()
}

function isSectionLocked(key: string): boolean {
  const app = application.value as any
  const path = sectionPath(key)

  if (typeof app?.sectionLocks?.[path] === 'boolean') {
    return app.sectionLocks[path]
  }

  return formLocked.value
}

async function submitApplication() {
  if (formLocked.value) {
    useNotificationStore().add('warning', '申請已送出', '此申請目前僅可檢視，後台重新開啟後才可再次送出。')
    return
  }

  isSubmitting.value = true
  try {
    await $fetch(`/api/applications/${applicationId.value}/submit`, { method: 'POST' })
    useNotificationStore().add('success', '送出成功', '申請案已送出')
    navigateTo('/apply')
  } catch {
    useNotificationStore().add('error', '送出失敗', '請確認必填資料是否完成')
  } finally {
    isSubmitting.value = false
    showConfirm.value = false
  }
}
</script>

<template>
  <div>
    <h1 class="mb-2 text-2xl font-bold text-gray-900">送出前確認</h1>
    <p class="mb-6 text-sm text-gray-500">請確認各項申請資料後送出。</p>

    <div v-if="status === 'pending'" class="flex justify-center py-12">
      <LucideLoader2 class="h-8 w-8 animate-spin text-teal-700" />
    </div>

    <template v-else-if="application">
      <div class="space-y-3">
        <div
          v-for="section in sections"
          :key="section.key"
          class="flex items-center justify-between rounded-lg border border-gray-200 bg-white px-5 py-4 shadow-sm"
        >
          <div class="flex items-center gap-3">
            <span
              class="flex h-8 w-8 items-center justify-center rounded-full"
              :class="{
                'bg-green-100 text-green-700': getSectionStatus(section.key) === 'complete',
                'bg-amber-100 text-amber-700': getSectionStatus(section.key) === 'partial',
                'bg-gray-100 text-gray-400': getSectionStatus(section.key) === 'empty',
              }"
            >
              <LucideCheck v-if="getSectionStatus(section.key) === 'complete'" class="h-4 w-4" />
              <LucideMinus v-else-if="getSectionStatus(section.key) === 'partial'" class="h-4 w-4" />
              <LucideX v-else class="h-4 w-4" />
            </span>
            <span class="font-medium text-gray-900">{{ section.label }}</span>
          </div>
          <NuxtLink
            :to="`/apply/${applicationId}/${sectionPath(section.key)}`"
            class="text-sm text-teal-600 hover:text-teal-700"
          >
            {{ isSectionLocked(section.key) ? '檢視' : '編輯' }}
          </NuxtLink>
        </div>
      </div>

      <div v-if="formLocked" class="mt-6 flex items-start gap-3 rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
        <LucideLock class="mt-0.5 h-4 w-4 shrink-0" />
        <p>目前所有申請頁面皆已鎖定，僅可檢視；如需修改，請等待維運人員開放對應頁面。</p>
      </div>

      <div v-if="!formLocked" class="mt-8 rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
        <h2 class="text-lg font-semibold text-gray-900">送出申請</h2>
        <p class="mt-2 text-sm text-gray-500">
          送出後將進入園區審核流程。
        </p>
        <div v-if="hasPendingMeeting" class="mt-4 flex items-start gap-3 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <LucideCircleAlert class="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <p>尚有協調會議紀錄未完成簽署，暫時無法送出申請。</p>
            <NuxtLink :to="`/apply/${applicationId}/coordination`" class="mt-1 inline-block font-medium underline">
              前往協調會議紀錄
            </NuxtLink>
          </div>
        </div>
        <div class="mt-4 flex gap-3">
          <NuxtLink
            :to="`/apply/${applicationId}/faq`"
            class="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
          >
            返回修改
          </NuxtLink>
          <button
            :disabled="hasPendingMeeting || formLocked"
            class="rounded-lg bg-teal-700 px-6 py-2 text-sm font-medium text-white transition-colors hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50"
            @click="showConfirm = true"
          >
            送出申請
          </button>
        </div>
      </div>

      <Teleport to="body">
        <Transition name="modal-fade">
          <div v-if="showConfirm" class="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div class="modal-panel mx-4 w-full max-w-md rounded-xl bg-white p-6 shadow-2xl">
            <h3 class="text-lg font-semibold text-gray-900">確認送出</h3>
            <p class="mt-2 text-sm text-gray-600">
              請確認資料已完整填寫，送出後將進入審核流程。
            </p>
            <div class="mt-5 flex justify-end gap-3">
              <button
                class="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
                @click="showConfirm = false"
              >
                取消
              </button>
              <button
                :disabled="isSubmitting"
                class="flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-50"
                @click="submitApplication"
              >
                <LucideLoader2 v-if="isSubmitting" class="h-4 w-4 animate-spin" />
                確認送出
              </button>
            </div>
          </div>
          </div>
        </Transition>
      </Teleport>
    </template>
  </div>
</template>
