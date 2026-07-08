<script setup lang="ts">
definePageMeta({ layout: 'admin' })

const route = useRoute()
const activityId = computed(() => route.params.activityId as string)

const { data: activity, status } = useFetch(`/api/admin/venue-ops/activities/${activityId.value}`)

// State
const mode = ref<'handover' | 'return'>('handover')
const confirmedItems = ref(false)
const itemsExpanded = ref(false)
const cleanConfirmed = ref(false)
const otherNotes = ref('')
const applicantSignature = ref('')
const submitting = ref(false)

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

// Mock venue items (would come from venue data)
const venueItems = computed(() => {
  return [
    { name: '桌子', quantity: 10 },
    { name: '椅子', quantity: 40 },
    { name: '投影機', quantity: 1 },
    { name: '白板', quantity: 2 },
    { name: '延長線', quantity: 5 },
    { name: '麥克風', quantity: 2 },
  ]
})

// History records
const records = ref<Array<{
  type: 'handover' | 'return'
  datetime: string
  signature: string
  notes: string
}>>([])

async function handleSubmit() {
  if (!confirmedItems.value || !applicantSignature.value) return
  if (mode.value === 'return' && !cleanConfirmed.value) return

  submitting.value = true
  try {
    await $fetch(`/api/admin/venue-ops/activities/${activityId.value}/handover`, {
      method: 'POST',
      body: {
        type: mode.value,
        confirmedItems: confirmedItems.value,
        cleanConfirmed: cleanConfirmed.value,
        otherNotes: otherNotes.value,
        applicantSignature: applicantSignature.value,
        datetime: now.value.toISOString(),
      },
    })

    records.value.push({
      type: mode.value,
      datetime: formattedDatetime.value,
      signature: applicantSignature.value,
      notes: otherNotes.value,
    })

    // Toggle mode after successful handover
    mode.value = mode.value === 'handover' ? 'return' : 'handover'

    // Reset form
    confirmedItems.value = false
    cleanConfirmed.value = false
    otherNotes.value = ''
    applicantSignature.value = ''
  }
  catch (err) {
    console.error('Failed to submit handover:', err)
  }
  finally {
    submitting.value = false
  }
}
</script>

<template>
  <div>
    <!-- Loading -->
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
        <h1 class="text-2xl font-bold text-gray-900">點交 點回</h1>
        <p v-if="activity" class="mt-1 text-sm text-gray-500">
          {{ (activity as any).activityName }} · {{ (activity as any).organizationName }}
        </p>
      </div>

      <!-- Mode toggle -->
      <div class="mb-6 flex gap-2">
        <button
          type="button"
          class="rounded-lg px-4 py-2 text-sm font-medium transition-colors"
          :class="mode === 'handover' ? 'bg-teal-700 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'"
          @click="mode = 'handover'"
        >
          點交
        </button>
        <button
          type="button"
          class="rounded-lg px-4 py-2 text-sm font-medium transition-colors"
          :class="mode === 'return' ? 'bg-teal-700 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'"
          @click="mode = 'return'"
        >
          點回
        </button>
      </div>

      <!-- Form -->
      <div class="space-y-4">
        <!-- Current datetime -->
        <div class="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <div class="flex items-center gap-2 text-sm text-gray-500">
            <LucideClock class="h-4 w-4" />
            系統自動帶入現在日期時間
          </div>
          <p class="mt-2 text-lg font-semibold text-gray-900">{{ formattedDatetime }}</p>
        </div>

        <!-- Confirmed items checkbox -->
        <div class="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <FormChecklistItem
            v-model="confirmedItems"
            label="已確認場地內物品"
            description="確認場地內所有物品數量與狀態正確"
          />
        </div>

        <!-- Venue items expandable -->
        <div class="rounded-xl border border-gray-200 bg-white shadow-sm">
          <button
            type="button"
            class="flex w-full items-center justify-between px-5 py-4 text-left transition-colors hover:bg-gray-50"
            @click="itemsExpanded = !itemsExpanded"
          >
            <div class="flex items-center gap-2">
              <LucidePackage class="h-5 w-5 text-teal-600" />
              <span class="font-medium text-gray-900">場地內物品</span>
              <span class="rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-500">
                {{ venueItems.length }} 項
              </span>
            </div>
            <LucideChevronDown
              class="h-5 w-5 text-gray-400 transition-transform duration-200"
              :class="{ 'rotate-180': itemsExpanded }"
            />
          </button>

          <div v-if="itemsExpanded" class="border-t border-gray-100 px-5 pb-5 pt-3">
            <table class="w-full">
              <thead>
                <tr class="text-left text-xs text-gray-500">
                  <th class="pb-2 font-medium">物品名稱</th>
                  <th class="pb-2 text-right font-medium">數量</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="item in venueItems" :key="item.name" class="border-t border-gray-50">
                  <td class="py-2 text-sm text-gray-700">{{ item.name }}</td>
                  <td class="py-2 text-right text-sm text-gray-700">{{ item.quantity }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <!-- Info notice -->
        <div class="rounded-xl border border-blue-100 bg-blue-50 p-4">
          <p class="text-sm text-blue-700">
            <LucideInfo class="mr-1 inline h-4 w-4" />
            請活動單位人員簽名後，紀錄時間將直接紀錄於場地實際使用時間表
          </p>
        </div>

        <!-- Clean confirmation (for return mode) -->
        <div v-if="mode === 'return'" class="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <FormChecklistItem
            v-model="cleanConfirmed"
            label="場地完成清潔、設備功能正常，無損毀異常狀況"
            description="確認場地已完成清潔，所有設備功能正常運作"
          />
        </div>

        <!-- Other notes -->
        <div class="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <label class="mb-2 block text-sm font-medium text-gray-700">其它點交事項</label>
          <input
            v-model="otherNotes"
            type="text"
            placeholder="請輸入其它點交事項..."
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
          :disabled="!confirmedItems || !applicantSignature || submitting || (mode === 'return' && !cleanConfirmed)"
          class="w-full rounded-xl bg-teal-700 px-6 py-3 text-sm font-medium text-white transition-colors hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50"
          @click="handleSubmit"
        >
          <LucideLoader2 v-if="submitting" class="mr-2 inline h-4 w-4 animate-spin" />
          {{ mode === 'handover' ? '確認點交' : '確認點回' }}
        </button>

        <!-- History records -->
        <div v-if="records.length > 0" class="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <h3 class="mb-3 font-semibold text-gray-900">點交紀錄</h3>
          <div class="space-y-3">
            <div
              v-for="(record, idx) in records"
              :key="idx"
              class="flex items-center justify-between rounded-lg border border-gray-100 px-4 py-3"
            >
              <div>
                <span
                  class="mr-2 inline-block rounded-full px-2 py-0.5 text-xs font-medium"
                  :class="record.type === 'handover' ? 'bg-teal-50 text-teal-700' : 'bg-orange-50 text-orange-700'"
                >
                  {{ record.type === 'handover' ? '點交' : '點回' }}
                </span>
                <span class="text-sm text-gray-700">{{ record.datetime }}</span>
              </div>
              <LucideCheckCircle class="h-5 w-5 text-green-500" />
            </div>
          </div>
        </div>
      </div>
    </template>
  </div>
</template>
