<script setup lang="ts">
definePageMeta({ layout: 'admin' })

const route = useRoute()
const activityId = computed(() => route.params.activityId as string)

const { data: activity, status } = useFetch(`/api/admin/venue-ops/activities/${activityId.value}`)

// Current datetime
const now = ref(new Date())
let timer: ReturnType<typeof setInterval> | undefined

onMounted(() => {
  timer = setInterval(() => { now.value = new Date() }, 1000)
})

onUnmounted(() => {
  if (timer) clearInterval(timer)
})

const formattedDatetime = computed(() => {
  const d = now.value
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  const h = String(d.getHours()).padStart(2, '0')
  const min = String(d.getMinutes()).padStart(2, '0')
  return `${y}年${m}月${day}日 ${h}:${min}`
})

// Form state
const safetyPassed = ref(false)
const failedExpanded = ref(false)

const failureReasons = ref({
  fireExtinguisher: false,
  flameRetardant: false,
  fireHose: false,
  emergencyExit: false,
  machineRoom: false,
  wireSafety: false,
  other: false,
})
const otherReason = ref('')

const reinspectionDate = ref('')
const reinspectionTime = ref('')
const otherSafetyNotes = ref('')
const applicantSignature = ref('')
const submitting = ref(false)

const failureLabels: Record<string, string> = {
  fireExtinguisher: '滅火器數量不足或分配不均',
  flameRetardant: '未備齊防焰標章',
  fireHose: '遮蔽消防箱且未貼內有消防栓箱',
  emergencyExit: '需調整緊急出口燈',
  machineRoom: '機房前未保持通道',
  wireSafety: '通道電線未固定',
  other: '其他原因',
}

const hasFailures = computed(() =>
  Object.values(failureReasons.value).some(v => v),
)

// Toggle between passed and failed
watch(safetyPassed, (val) => {
  if (val) {
    failedExpanded.value = false
  }
})

async function handleSubmit() {
  if (!applicantSignature.value) return
  if (!safetyPassed.value && !hasFailures.value) return

  submitting.value = true
  try {
    await $fetch(`/api/admin/venue-ops/activities/${activityId.value}/safety`, {
      method: 'POST',
      body: {
        passed: safetyPassed.value,
        failureReasons: safetyPassed.value ? [] : Object.entries(failureReasons.value)
          .filter(([, v]) => v)
          .map(([k]) => k),
        otherReason: failureReasons.value.other ? otherReason.value : '',
        reinspectionDate: !safetyPassed.value ? reinspectionDate.value : '',
        reinspectionTime: !safetyPassed.value ? reinspectionTime.value : '',
        otherSafetyNotes: otherSafetyNotes.value,
        applicantSignature: applicantSignature.value,
        datetime: now.value.toISOString(),
      },
    })
  }
  catch (err) {
    console.error('Failed to submit safety inspection:', err)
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
          :to="`/admin/operations/${activityId}`"
          class="mb-2 inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-700"
        >
          <LucideArrowLeft class="h-4 w-4" />
          返回活動詳情
        </NuxtLink>
        <h1 class="text-2xl font-bold text-gray-900">安檢</h1>
        <p v-if="activity" class="mt-1 text-sm text-gray-500">
          {{ (activity as any).activityName }} · {{ (activity as any).organizationName }}
        </p>
      </div>

      <div class="space-y-4">
        <!-- Current datetime -->
        <div class="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <div class="flex items-center gap-2 text-sm text-gray-500">
            <LucideClock class="h-4 w-4" />
            系統自動帶入現在日期時間
          </div>
          <p class="mt-2 text-lg font-semibold text-gray-900">{{ formattedDatetime }}</p>
        </div>

        <!-- Info notice -->
        <div class="rounded-xl border border-blue-100 bg-blue-50 p-4">
          <p class="text-sm text-blue-700">
            <LucideInfo class="mr-1 inline h-4 w-4" />
            請活動單位人員簽名後確認安檢結果
          </p>
        </div>

        <!-- Safety passed -->
        <div class="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <FormChecklistItem
            v-model="safetyPassed"
            label="已完成消防安全和動線檢核"
            description="確認所有消防安全設備與動線已通過檢核"
          />
        </div>

        <!-- Safety failed expandable -->
        <div class="rounded-xl border border-gray-200 bg-white shadow-sm">
          <button
            type="button"
            class="flex w-full items-center justify-between px-5 py-4 text-left transition-colors hover:bg-gray-50"
            @click="failedExpanded = !failedExpanded; if (failedExpanded) safetyPassed = false"
          >
            <div class="flex items-center gap-2">
              <LucideShieldAlert class="h-5 w-5 text-orange-500" />
              <span class="font-medium text-gray-900">未完成安全檢核</span>
              <span v-if="hasFailures" class="rounded-full bg-red-50 px-2 py-0.5 text-xs text-red-600">
                有待改善項目
              </span>
            </div>
            <LucideChevronDown
              class="h-5 w-5 text-gray-400 transition-transform duration-200"
              :class="{ 'rotate-180': failedExpanded }"
            />
          </button>

          <div v-if="failedExpanded" class="border-t border-gray-100 px-5 pb-5 pt-3">
            <div class="space-y-2">
              <FormChecklistItem
                v-for="(_, key) in failureReasons"
                :key="key"
                v-model="failureReasons[key as keyof typeof failureReasons]"
                :label="failureLabels[key]"
              />

              <!-- Other reason text input -->
              <div v-if="failureReasons.other" class="ml-7 mt-2">
                <input
                  v-model="otherReason"
                  type="text"
                  placeholder="請輸入其他原因..."
                  class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                />
              </div>
            </div>

            <!-- Reinspection datetime -->
            <div v-if="hasFailures" class="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-4">
              <p class="mb-3 text-sm font-medium text-amber-800">
                <LucideCalendar class="mr-1 inline h-4 w-4" />
                複檢時間 (將同步至場務行事曆)
              </p>
              <div class="grid grid-cols-2 gap-3">
                <div>
                  <label class="mb-1 block text-xs text-gray-600">日期</label>
                  <input
                    v-model="reinspectionDate"
                    type="date"
                    class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                  />
                </div>
                <div>
                  <label class="mb-1 block text-xs text-gray-600">時間</label>
                  <input
                    v-model="reinspectionTime"
                    type="time"
                    class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- Other notes -->
        <div class="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <label class="mb-2 block text-sm font-medium text-gray-700">其它安檢事項</label>
          <input
            v-model="otherSafetyNotes"
            type="text"
            placeholder="請輸入其它安檢事項..."
            class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
          />
        </div>

        <!-- Signature -->
        <div class="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <FormSignaturePad
            v-model="applicantSignature"
            label="申請單位簽名欄位"
          />
        </div>

        <!-- Submit -->
        <button
          type="button"
          :disabled="!applicantSignature || (!safetyPassed && !hasFailures) || submitting"
          class="w-full rounded-xl bg-teal-700 px-6 py-3 text-sm font-medium text-white transition-colors hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50"
          @click="handleSubmit"
        >
          <LucideLoader2 v-if="submitting" class="mr-2 inline h-4 w-4 animate-spin" />
          確認
        </button>
      </div>
    </template>
  </div>
</template>
