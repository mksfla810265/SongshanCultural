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
const bagCount = ref(1)
const bagPrice = 500
const applicantSignature = ref('')
const submitting = ref(false)

const totalPrice = computed(() => bagCount.value * bagPrice)

// History of garbage bag purchases (can repeat)
const purchaseHistory = ref<Array<{
  count: number
  total: number
  datetime: string
  signature: string
}>>([])

const grandTotal = computed(() =>
  purchaseHistory.value.reduce((sum, p) => sum + p.total, 0),
)

async function handleSubmit() {
  if (!applicantSignature.value || bagCount.value <= 0) return

  submitting.value = true
  try {
    await $fetch(`/api/admin/venue-ops/activities/${activityId.value}/garbage`, {
      method: 'POST',
      body: {
        bagCount: bagCount.value,
        totalPrice: totalPrice.value,
        applicantSignature: applicantSignature.value,
        datetime: now.value.toISOString(),
      },
    })

    purchaseHistory.value.push({
      count: bagCount.value,
      total: totalPrice.value,
      datetime: formattedDatetime.value,
      signature: applicantSignature.value,
    })

    // Reset for next entry
    bagCount.value = 1
    applicantSignature.value = ''
  }
  catch (err) {
    console.error('Failed to submit garbage bag purchase:', err)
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
        <h1 class="text-2xl font-bold text-gray-900">加購垃圾袋</h1>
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

        <!-- Garbage bag input -->
        <div class="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <h3 class="mb-4 flex items-center gap-2 font-semibold text-gray-900">
            <LucideTrash2 class="h-5 w-5 text-teal-600" />
            加購垃圾袋
          </h3>
          <p class="mb-4 text-sm text-gray-500">園區人員填入加購數量</p>

          <div class="flex items-center gap-3">
            <label class="text-sm text-gray-700">共加購</label>
            <input
              v-model.number="bagCount"
              type="number"
              min="1"
              class="w-20 rounded-lg border border-gray-300 px-3 py-2 text-center text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
            />
            <span class="text-sm text-gray-700">個垃圾袋，一個500元，共</span>
            <span class="text-lg font-bold text-teal-700">{{ totalPrice }}</span>
            <span class="text-sm text-gray-700">元</span>
          </div>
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
          :disabled="!applicantSignature || bagCount <= 0 || submitting"
          class="w-full rounded-xl bg-teal-700 px-6 py-3 text-sm font-medium text-white transition-colors hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50"
          @click="handleSubmit"
        >
          <LucideLoader2 v-if="submitting" class="mr-2 inline h-4 w-4 animate-spin" />
          確認加購
        </button>

        <!-- Purchase history -->
        <div v-if="purchaseHistory.length > 0" class="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <h3 class="mb-3 font-semibold text-gray-900">加購紀錄</h3>
          <div class="space-y-3">
            <div
              v-for="(record, idx) in purchaseHistory"
              :key="idx"
              class="flex items-center justify-between rounded-lg border border-gray-100 px-4 py-3"
            >
              <div>
                <span class="text-sm font-medium text-gray-900">
                  {{ record.count }} 個垃圾袋
                </span>
                <span class="ml-2 text-sm text-gray-500">{{ record.total }} 元</span>
                <p class="mt-0.5 text-xs text-gray-400">{{ record.datetime }}</p>
              </div>
              <LucideCheckCircle class="h-5 w-5 text-green-500" />
            </div>
          </div>

          <!-- Grand total -->
          <div class="mt-4 flex items-center justify-between border-t border-gray-100 pt-4">
            <span class="text-sm font-medium text-gray-700">累計總額</span>
            <span class="text-lg font-bold text-teal-700">{{ grandTotal }} 元</span>
          </div>
        </div>

        <!-- Info -->
        <div class="rounded-xl border border-blue-100 bg-blue-50 p-4">
          <p class="text-sm text-blue-700">
            <LucideInfo class="mr-1 inline h-4 w-4" />
            加購垃圾袋可重複填入數量和簽名
          </p>
        </div>
      </div>
    </template>
  </div>
</template>
