<script setup lang="ts">
definePageMeta({ layout: 'admin' })

const route = useRoute()
const activityId = computed(() => route.params.activityId as string)

const { data: activity, status } = useFetch(`/api/admin/venue-ops/activities/${activityId.value}`)

// Electrician info (auto-filled from application)
const electricianName = ref('')
const electricianPhone = ref('')
const electricianLicense = ref('')

// Power usage
const estimatedPower = ref('')
const phaseR = ref('')
const phaseS = ref('')
const phaseT = ref('')

// Conditional sections
const use24Hour = ref(false)
const useOutdoor = ref(false)

// Signatures
const electricianSignature = ref('')
const facilitySignature = ref('')
const applicantSignature = ref('')
const disconnectElectricianSignature = ref('')

const submitting = ref(false)
const activeTab = ref<'connect' | 'disconnect'>('connect')

// Load data from application
watchEffect(() => {
  if (activity.value) {
    const act = activity.value as any
    electricianName.value = act.electrician?.name || ''
    electricianPhone.value = act.electrician?.phone || ''
    electricianLicense.value = act.electrician?.license || ''
    estimatedPower.value = act.power?.estimated || ''
    phaseR.value = act.power?.phaseR || ''
    phaseS.value = act.power?.phaseS || ''
    phaseT.value = act.power?.phaseT || ''
  }
})

async function handleConnect() {
  if (!electricianSignature.value || !facilitySignature.value || !applicantSignature.value) return

  submitting.value = true
  try {
    await $fetch(`/api/admin/venue-ops/activities/${activityId.value}/power`, {
      method: 'POST',
      body: {
        type: 'connect',
        electricianName: electricianName.value,
        electricianPhone: electricianPhone.value,
        electricianLicense: electricianLicense.value,
        estimatedPower: estimatedPower.value,
        phaseR: phaseR.value,
        phaseS: phaseS.value,
        phaseT: phaseT.value,
        use24Hour: use24Hour.value,
        useOutdoor: useOutdoor.value,
        electricianSignature: electricianSignature.value,
        facilitySignature: facilitySignature.value,
        applicantSignature: applicantSignature.value,
      },
    })
    activeTab.value = 'disconnect'
  }
  catch (err) {
    console.error('Failed to submit power connection:', err)
  }
  finally {
    submitting.value = false
  }
}

async function handleDisconnect() {
  if (!disconnectElectricianSignature.value) return

  submitting.value = true
  try {
    await $fetch(`/api/admin/venue-ops/activities/${activityId.value}/power`, {
      method: 'POST',
      body: {
        type: 'disconnect',
        electricianSignature: disconnectElectricianSignature.value,
      },
    })
  }
  catch (err) {
    console.error('Failed to submit power disconnection:', err)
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
        <h1 class="text-2xl font-bold text-gray-900">接拆電</h1>
        <p v-if="activity" class="mt-1 text-sm text-gray-500">
          {{ (activity as any).activityName }} · {{ (activity as any).organizationName }}
        </p>
      </div>

      <!-- Tab toggle -->
      <div class="mb-6 flex gap-2">
        <button
          type="button"
          class="rounded-lg px-4 py-2 text-sm font-medium transition-colors"
          :class="activeTab === 'connect' ? 'bg-teal-700 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'"
          @click="activeTab = 'connect'"
        >
          <LucideZap class="mr-1 inline h-4 w-4" />
          接電
        </button>
        <button
          type="button"
          class="rounded-lg px-4 py-2 text-sm font-medium transition-colors"
          :class="activeTab === 'disconnect' ? 'bg-teal-700 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'"
          @click="activeTab = 'disconnect'"
        >
          <LucideZapOff class="mr-1 inline h-4 w-4" />
          拆電
        </button>
      </div>

      <!-- Connect tab -->
      <div v-if="activeTab === 'connect'" class="space-y-4">
        <!-- Electrician info -->
        <div class="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <h3 class="mb-4 flex items-center gap-2 font-semibold text-gray-900">
            <LucideUser class="h-5 w-5 text-teal-600" />
            電氣技師資料
          </h3>
          <div class="grid gap-4 sm:grid-cols-3">
            <div>
              <label class="mb-1 block text-xs text-gray-500">電氣技師名字</label>
              <p class="text-sm font-medium text-gray-900">{{ electricianName || '—' }}</p>
            </div>
            <div>
              <label class="mb-1 block text-xs text-gray-500">聯絡電話</label>
              <p class="text-sm font-medium text-gray-900">{{ electricianPhone || '—' }}</p>
            </div>
            <div>
              <label class="mb-1 block text-xs text-gray-500">執照</label>
              <p class="text-sm font-medium text-gray-900">{{ electricianLicense || '—' }}</p>
            </div>
          </div>
        </div>

        <!-- Power usage -->
        <div class="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <h3 class="mb-4 flex items-center gap-2 font-semibold text-gray-900">
            <LucideGauge class="h-5 w-5 text-teal-600" />
            電力使用
          </h3>
          <div class="space-y-4">
            <div>
              <label class="mb-1 block text-sm font-medium text-gray-700">預計使用電力 (KW)</label>
              <input
                v-model="estimatedPower"
                type="text"
                placeholder="請輸入預計使用電力"
                class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
              />
            </div>
            <div>
              <label class="mb-2 block text-sm font-medium text-gray-700">各相預估電力</label>
              <div class="grid grid-cols-3 gap-3">
                <div>
                  <label class="mb-1 block text-xs text-gray-500">R 相 (A)</label>
                  <input
                    v-model="phaseR"
                    type="text"
                    placeholder="R"
                    class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                  />
                </div>
                <div>
                  <label class="mb-1 block text-xs text-gray-500">S 相 (A)</label>
                  <input
                    v-model="phaseS"
                    type="text"
                    placeholder="S"
                    class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                  />
                </div>
                <div>
                  <label class="mb-1 block text-xs text-gray-500">T 相 (A)</label>
                  <input
                    v-model="phaseT"
                    type="text"
                    placeholder="T"
                    class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- Conditional: 24-hour power -->
        <div class="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <FormChecklistItem
            v-model="use24Hour"
            label="24小時用電"
            description="活動期間需要 24 小時不斷電"
          />
          <div v-if="use24Hour" class="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-4">
            <p class="text-sm text-amber-800">
              <LucideAlertTriangle class="mr-1 inline h-4 w-4" />
              24小時用電需額外申請核准，請確認已取得相關許可。
            </p>
          </div>
        </div>

        <!-- Conditional: Outdoor power -->
        <div class="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <FormChecklistItem
            v-model="useOutdoor"
            label="戶外用電"
            description="需要使用戶外電源"
          />
          <div v-if="useOutdoor" class="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-4">
            <p class="text-sm text-amber-800">
              <LucideAlertTriangle class="mr-1 inline h-4 w-4" />
              戶外用電需確認防水及安全措施。
            </p>
          </div>
        </div>

        <!-- Signatures -->
        <div class="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <h3 class="mb-4 font-semibold text-gray-900">接電簽名</h3>
          <div class="space-y-6">
            <FormSignaturePad
              v-model="electricianSignature"
              label="電氣技師簽名"
            />
            <FormSignaturePad
              v-model="facilitySignature"
              label="園區機電簽名"
            />
            <FormSignaturePad
              v-model="applicantSignature"
              label="申請單位簽名"
            />
          </div>
        </div>

        <!-- Submit -->
        <button
          type="button"
          :disabled="!electricianSignature || !facilitySignature || !applicantSignature || submitting"
          class="w-full rounded-xl bg-teal-700 px-6 py-3 text-sm font-medium text-white transition-colors hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50"
          @click="handleConnect"
        >
          <LucideLoader2 v-if="submitting" class="mr-2 inline h-4 w-4 animate-spin" />
          確認接電
        </button>
      </div>

      <!-- Disconnect tab -->
      <div v-if="activeTab === 'disconnect'" class="space-y-4">
        <div class="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <h3 class="mb-4 flex items-center gap-2 font-semibold text-gray-900">
            <LucideZapOff class="h-5 w-5 text-orange-500" />
            拆電確認
          </h3>
          <p class="mb-4 text-sm text-gray-500">
            請電氣技師確認已完成拆電作業並簽名。
          </p>
          <FormSignaturePad
            v-model="disconnectElectricianSignature"
            label="電氣技師簽名"
          />
        </div>

        <button
          type="button"
          :disabled="!disconnectElectricianSignature || submitting"
          class="w-full rounded-xl bg-teal-700 px-6 py-3 text-sm font-medium text-white transition-colors hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50"
          @click="handleDisconnect"
        >
          <LucideLoader2 v-if="submitting" class="mr-2 inline h-4 w-4 animate-spin" />
          確認拆電
        </button>
      </div>
    </template>
  </div>
</template>
