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

const formattedDate = computed(() => {
  const d = now.value
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  const h = String(d.getHours()).padStart(2, '0')
  const min = String(d.getMinutes()).padStart(2, '0')
  return `${y}年${m}月${day}日 ${h}:${min}`
})

// Predefined violation reasons
const predefinedReasons = [
  '爬梯未配戴安全帽',
  '車輛未依保全指揮停放',
  '堆置垃圾於公共區域',
  '未完成點交先卸貨',
  '逃生通道堆放雜物',
  '活動期間遮蔽消防箱',
  '切割木作未加防護',
  '未申請即使用發電機',
  '申請二次開門',
  '離場未通知關門',
  '傾倒廢水',
  '工作人員吸菸或喝酒',
]

// Form state
const selectedReason = ref('')
const customReason = ref('')
const issuedBy = ref('')
const applicantSignature = ref('')
const submitting = ref(false)

const violationReason = computed(() =>
  selectedReason.value === '__custom__' ? customReason.value : selectedReason.value,
)

// Violation history
const violations = ref<Array<{
  reason: string
  issuedBy: string
  datetime: string
}>>([])

async function handleSubmit() {
  if (!violationReason.value || !issuedBy.value || !applicantSignature.value) return

  submitting.value = true
  try {
    await $fetch(`/api/admin/venue-ops/activities/${activityId.value}/violation`, {
      method: 'POST',
      body: {
        reason: violationReason.value,
        issuedBy: issuedBy.value,
        applicantSignature: applicantSignature.value,
        datetime: now.value.toISOString(),
      },
    })

    violations.value.push({
      reason: violationReason.value,
      issuedBy: issuedBy.value,
      datetime: formattedDate.value,
    })

    // Reset form
    selectedReason.value = ''
    customReason.value = ''
    issuedBy.value = ''
    applicantSignature.value = ''
  }
  catch (err) {
    console.error('Failed to submit violation:', err)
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
        <h1 class="text-2xl font-bold text-gray-900">勸導單</h1>
        <p v-if="activity" class="mt-1 text-sm text-gray-500">
          {{ (activity as any).activityName }} · {{ (activity as any).organizationName }}
        </p>
      </div>

      <div class="space-y-4">
        <!-- Violation datetime -->
        <div class="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <div class="flex items-center gap-2 text-sm text-gray-500">
            <LucideClock class="h-4 w-4" />
            違規時間
          </div>
          <p class="mt-2 text-lg font-semibold text-gray-900">{{ formattedDate }}</p>
        </div>

        <!-- Violation reason -->
        <div class="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <label class="mb-2 block text-sm font-medium text-gray-700">違規事由</label>
          <select
            v-model="selectedReason"
            class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
          >
            <option value="" disabled>請選擇違規事由</option>
            <option v-for="reason in predefinedReasons" :key="reason" :value="reason">
              {{ reason }}
            </option>
            <option value="__custom__">其他（自行填寫）</option>
          </select>

          <!-- Custom reason input -->
          <div v-if="selectedReason === '__custom__'" class="mt-3">
            <input
              v-model="customReason"
              type="text"
              placeholder="請輸入違規事由..."
              class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
            />
          </div>
        </div>

        <!-- Issued by -->
        <div class="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <label class="mb-2 block text-sm font-medium text-gray-700">開立人員</label>
          <input
            v-model="issuedBy"
            type="text"
            placeholder="請選擇或輸入開立人員姓名"
            class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
          />
          <p class="mt-1 text-xs text-gray-400">後台人員從員工名單選擇或輸入姓名</p>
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
          :disabled="!violationReason || !issuedBy || !applicantSignature || submitting"
          class="w-full rounded-xl bg-teal-700 px-6 py-3 text-sm font-medium text-white transition-colors hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50"
          @click="handleSubmit"
        >
          <LucideLoader2 v-if="submitting" class="mr-2 inline h-4 w-4 animate-spin" />
          開立勸導單
        </button>

        <!-- Violation history -->
        <div v-if="violations.length > 0" class="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <h3 class="mb-3 font-semibold text-gray-900">勸導紀錄</h3>
          <div class="space-y-3">
            <div
              v-for="(record, idx) in violations"
              :key="idx"
              class="rounded-lg border border-gray-100 px-4 py-3"
            >
              <div class="flex items-start justify-between">
                <div>
                  <div class="flex items-center gap-2">
                    <LucideAlertTriangle class="h-4 w-4 text-orange-500" />
                    <span class="text-sm font-medium text-gray-900">{{ record.reason }}</span>
                  </div>
                  <p class="mt-1 text-xs text-gray-500">
                    開立人員：{{ record.issuedBy }} · {{ record.datetime }}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </template>
  </div>
</template>
