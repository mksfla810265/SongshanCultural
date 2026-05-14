<script setup lang="ts">
definePageMeta({ layout: 'admin' })

const route = useRoute()
const activityId = computed(() => route.params.activityId as string)

const { data: caseData, status, refresh } = useFetch(
  computed(() => `/api/admin/case-closure/${activityId.value}`),
)

const currentTime = ref(new Date().toLocaleString('zh-TW'))
let timer: ReturnType<typeof setInterval>
onMounted(() => {
  timer = setInterval(() => {
    currentTime.value = new Date().toLocaleString('zh-TW')
  }, 1000)
})
onUnmounted(() => clearInterval(timer))

const evaluation = ref('')
const signature = ref('')
const submitting = ref(false)

// Approval chain: 維運 -> 業務 -> 會計 -> 決行
const approvalSteps = [
  { key: 'ops', label: '維運', icon: 'Settings' },
  { key: 'business', label: '業務', icon: 'Briefcase' },
  { key: 'accounting', label: '會計', icon: 'Calculator' },
  { key: 'final', label: '決行', icon: 'CheckCircle' },
]

watch(caseData, (val) => {
  if (val) {
    evaluation.value = (val as any).evaluation || ''
  }
}, { immediate: true })

async function submitCaseClosure() {
  submitting.value = true
  try {
    await $fetch(`/api/admin/case-closure/${activityId.value}`, {
      method: 'PUT',
      body: {
        evaluation: evaluation.value,
        signature: signature.value,
        timestamp: new Date().toISOString(),
      },
    })
    refresh()
  } finally {
    submitting.value = false
  }
}

async function approveStep(step: string) {
  await $fetch(`/api/admin/case-closure/${activityId.value}/approve`, {
    method: 'POST',
    body: {
      step,
      timestamp: new Date().toISOString(),
    },
  })
  refresh()
}
</script>

<template>
  <div>
    <!-- Loading -->
    <div v-if="status === 'pending'" class="flex justify-center py-12">
      <LucideLoader2 class="h-8 w-8 animate-spin text-teal-700" />
    </div>

    <template v-else-if="caseData">
      <!-- Header -->
      <div class="mb-6">
        <NuxtLink to="/admin/case-closure" class="mb-2 inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-700">
          <LucideArrowLeft class="h-4 w-4" />
          返回結案列表
        </NuxtLink>
        <h1 class="text-2xl font-bold text-gray-900">結案詳情</h1>
        <p class="mt-1 text-sm text-gray-500">供內部人員填寫</p>
      </div>

      <!-- Current Time -->
      <div class="mb-4 rounded-lg bg-gray-50 px-4 py-2 text-sm text-gray-600">
        <span class="font-medium">現在時間：</span>{{ currentTime }}
      </div>

      <!-- Activity Summary (auto-filled) -->
      <div class="mb-6 rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
        <h2 class="mb-4 text-lg font-semibold text-gray-900">活動摘要</h2>
        <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <span class="text-xs text-gray-400">活動名稱</span>
            <p class="text-sm font-medium text-gray-900">{{ (caseData as any).activityName }}</p>
          </div>
          <div>
            <span class="text-xs text-gray-400">申請單位</span>
            <p class="text-sm font-medium text-gray-700">{{ (caseData as any).organizationName }}</p>
          </div>
          <div>
            <span class="text-xs text-gray-400">活動期間</span>
            <p class="text-sm font-medium text-gray-700">{{ (caseData as any).activityPeriod }}</p>
          </div>
          <div>
            <span class="text-xs text-gray-400">使用場地</span>
            <p class="text-sm font-medium text-gray-700">{{ (caseData as any).venueName }}</p>
          </div>
        </div>
      </div>

      <!-- Synced Data -->
      <div class="mb-6 space-y-4">
        <!-- Actual Usage Times -->
        <div class="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <h3 class="mb-3 font-semibold text-gray-900">場地實際使用時間</h3>
          <div v-if="(caseData as any).usageTimes?.length > 0" class="overflow-hidden rounded-lg border border-gray-100">
            <table class="min-w-full divide-y divide-gray-200">
              <thead class="bg-gray-50">
                <tr>
                  <th class="px-3 py-2 text-left text-xs font-medium text-gray-500">日期</th>
                  <th class="px-3 py-2 text-left text-xs font-medium text-gray-500">開門</th>
                  <th class="px-3 py-2 text-left text-xs font-medium text-gray-500">關門</th>
                  <th class="px-3 py-2 text-left text-xs font-medium text-gray-500">狀態</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-gray-100">
                <tr v-for="t in (caseData as any).usageTimes" :key="t.date">
                  <td class="px-3 py-2 text-sm text-gray-900">{{ t.date }}</td>
                  <td class="px-3 py-2 text-sm" :class="t.openAnomaly ? 'text-red-600 font-medium' : 'text-gray-700'">{{ t.openTime }}</td>
                  <td class="px-3 py-2 text-sm" :class="t.closeAnomaly ? 'text-red-600 font-medium' : 'text-gray-700'">{{ t.closeTime }}</td>
                  <td class="px-3 py-2 text-sm">
                    <span v-if="t.openAnomaly || t.closeAnomaly" class="text-xs text-red-600">異常</span>
                    <span v-else class="text-xs text-green-600">正常</span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <p v-else class="text-sm text-gray-400">無使用時間紀錄</p>
        </div>

        <!-- AC Extra Time -->
        <div class="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <h3 class="mb-3 font-semibold text-gray-900">加開空調時間</h3>
          <p class="text-sm text-gray-500">同步自機電空調系統</p>
          <div v-if="(caseData as any).extraAcTimes?.length > 0" class="mt-3 space-y-2">
            <div
              v-for="ac in (caseData as any).extraAcTimes"
              :key="ac.id"
              class="rounded-lg bg-blue-50 px-4 py-2 text-sm text-blue-800"
            >
              {{ ac.venueName }}：{{ ac.startTime }} - {{ ac.endTime }} ({{ ac.date }})
            </div>
          </div>
          <p v-else class="mt-2 text-sm text-gray-400">無加開空調紀錄</p>
        </div>

        <!-- Extra Garbage Bags -->
        <div class="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <h3 class="mb-3 font-semibold text-gray-900">加購垃圾袋</h3>
          <p class="text-sm text-gray-500">同步自場務系統</p>
          <p class="mt-2 text-sm text-gray-700">
            數量：<span class="font-medium">{{ (caseData as any).garbageBags?.quantity ?? 0 }}</span> 個，
            金額：<span class="font-medium">NT$ {{ (caseData as any).garbageBags?.totalPrice ?? 0 }}</span>
          </p>
        </div>

        <!-- Violations -->
        <div class="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <h3 class="mb-3 font-semibold text-gray-900">勸導單</h3>
          <p class="text-sm text-gray-500">同步自場務系統</p>
          <div v-if="(caseData as any).violations?.length > 0" class="mt-3 space-y-2">
            <div
              v-for="v in (caseData as any).violations"
              :key="v.id"
              class="rounded-lg bg-amber-50 px-4 py-2 text-sm text-amber-800"
            >
              {{ v.date }} - {{ v.description }}
            </div>
          </div>
          <p v-else class="mt-2 text-sm text-gray-400">無勸導紀錄</p>
        </div>
      </div>

      <!-- Evaluation -->
      <div class="mb-6 rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
        <h3 class="mb-3 font-semibold text-gray-900">場地使用後評估建議</h3>
        <textarea
          v-model="evaluation"
          rows="5"
          placeholder="請輸入場地使用後評估建議..."
          class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
        />
      </div>

      <!-- Signature -->
      <div class="mb-6 rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
        <h3 class="mb-3 font-semibold text-gray-900">申請單位簽名</h3>
        <p class="mb-3 text-sm text-gray-500">請活動單位人員簽名後確認</p>
        <FormSignaturePad
          v-model="signature"
          label="申請單位簽名"
          :width="500"
          :height="200"
        />
      </div>

      <!-- Submit -->
      <div class="mb-8">
        <button
          type="button"
          class="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-6 py-2.5 text-sm font-medium text-white hover:bg-teal-800 transition-colors disabled:opacity-50"
          :disabled="submitting || !evaluation"
          @click="submitCaseClosure"
        >
          <LucideLoader2 v-if="submitting" class="h-4 w-4 animate-spin" />
          <LucideSave v-else class="h-4 w-4" />
          儲存結案資料
        </button>
      </div>

      <!-- Approval Chain -->
      <div class="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
        <h3 class="mb-4 font-semibold text-gray-900">結案審核流程</h3>
        <p class="mb-4 text-sm text-gray-500">結案資料讓以下單位人員審核，系統紀錄審核時間</p>

        <div class="flex items-center gap-2">
          <template v-for="(step, idx) in approvalSteps" :key="step.key">
            <!-- Connector -->
            <div v-if="idx > 0" class="h-0.5 w-8 bg-gray-200" :class="{ 'bg-green-400': (caseData as any).approvals?.[step.key] }" />

            <!-- Step -->
            <div
              class="flex flex-col items-center gap-2 rounded-lg border p-4 min-w-[120px]"
              :class="(caseData as any).approvals?.[step.key] ? 'border-green-200 bg-green-50' : 'border-gray-200'"
            >
              <component
                :is="`Lucide${step.icon}`"
                class="h-6 w-6"
                :class="(caseData as any).approvals?.[step.key] ? 'text-green-600' : 'text-gray-400'"
              />
              <span class="text-sm font-medium" :class="(caseData as any).approvals?.[step.key] ? 'text-green-700' : 'text-gray-600'">
                {{ step.label }}
              </span>
              <template v-if="(caseData as any).approvals?.[step.key]">
                <span class="text-xs text-green-600">已審核</span>
                <span class="text-xs text-gray-400">{{ (caseData as any).approvals[step.key].time }}</span>
              </template>
              <button
                v-else
                type="button"
                class="rounded-md bg-teal-700 px-3 py-1 text-xs font-medium text-white hover:bg-teal-800 transition-colors"
                @click="approveStep(step.key)"
              >
                審核通過
              </button>
            </div>
          </template>
        </div>
      </div>
    </template>
  </div>
</template>
