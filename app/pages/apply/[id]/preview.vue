<script setup lang="ts">
definePageMeta({ layout: 'applicant' })

const route = useRoute()
const applicationId = computed(() => route.params.id as string)

const { data: application, status } = useFetch(`/api/applications/${applicationId.value}`)
const isSubmitting = ref(false)
const showConfirm = ref(false)

const sections = [
  { key: 'basicInfo', label: '申請單位基本資料' },
  { key: 'venueLayout', label: '場地配置圖面' },
  { key: 'personnel', label: '場地使用負責人員' },
  { key: 'insurance', label: '公共意外責任保險單' },
  { key: 'activityFlow', label: '活動和施工流程' },
  { key: 'electricity', label: '用電申請' },
  { key: 'vehicle', label: '車輛申請' },
  { key: 'fireProtection', label: '消防防護計畫' },
  { key: 'fireIsolation', label: '消防隔離申請' },
  { key: 'outdoor', label: '戶外裝置' },
  { key: 'coordination', label: '協調會時間' },
  { key: 'promotion', label: '官網宣傳資料' },
  { key: 'inspection', label: '園區檢核時間' },
]

function getSectionStatus(key: string): 'complete' | 'partial' | 'empty' {
  const app = application.value as any
  if (!app?.[key]) return 'empty'
  return 'complete'
}

async function submitApplication() {
  isSubmitting.value = true
  try {
    await $fetch(`/api/applications/${applicationId.value}/submit`, { method: 'POST' })
    useNotificationStore().add('success', '送出成功', '申請案已成功送出')
    navigateTo('/apply')
  } catch {
    useNotificationStore().add('error', '送出失敗', '請確認所有必填項目已完成')
  } finally {
    isSubmitting.value = false
    showConfirm.value = false
  }
}
</script>

<template>
  <div>
    <h1 class="mb-2 text-2xl font-bold text-gray-900">預覽申請</h1>
    <p class="mb-6 text-sm text-gray-500">請確認所有資料正確後送出申請</p>

    <div v-if="status === 'pending'" class="flex justify-center py-12">
      <LucideLoader2 class="h-8 w-8 animate-spin text-teal-700" />
    </div>

    <template v-else-if="application">
      <!-- Section status cards -->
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
            :to="`/apply/${applicationId}/${section.key.replace(/([A-Z])/g, '-$1').toLowerCase()}`"
            class="text-sm text-teal-600 hover:text-teal-700"
          >
            編輯
          </NuxtLink>
        </div>
      </div>

      <!-- Submit -->
      <div class="mt-8 rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
        <h2 class="text-lg font-semibold text-gray-900">送出申請</h2>
        <p class="mt-2 text-sm text-gray-500">
          送出後將無法修改，園區人員將會審核您的申請。
        </p>
        <div class="mt-4 flex gap-3">
          <NuxtLink
            :to="`/apply/${applicationId}/faq`"
            class="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
          >
            返回編輯
          </NuxtLink>
          <button
            class="rounded-lg bg-teal-700 px-6 py-2 text-sm font-medium text-white hover:bg-teal-800 transition-colors"
            @click="showConfirm = true"
          >
            送出申請
          </button>
        </div>
      </div>

      <!-- Confirmation dialog -->
      <Teleport to="body">
        <div v-if="showConfirm" class="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div class="mx-4 w-full max-w-md rounded-xl bg-white p-6 shadow-2xl">
            <h3 class="text-lg font-semibold text-gray-900">確認送出</h3>
            <p class="mt-2 text-sm text-gray-600">
              確定要送出此申請案嗎？送出後將無法修改內容。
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
                確定送出
              </button>
            </div>
          </div>
        </div>
      </Teleport>
    </template>
  </div>
</template>
