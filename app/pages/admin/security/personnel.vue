<script setup lang="ts">
import { VENUES } from '~~/shared/constants/venues'

definePageMeta({ layout: 'admin' })

const selectedVenue = ref('')
const currentTime = ref(new Date().toLocaleString('zh-TW'))
const doorStatus = ref<Record<string, boolean>>({})
const signatures = ref<Record<string, string>>({})

// Update current time every second
let timer: ReturnType<typeof setInterval>
onMounted(() => {
  timer = setInterval(() => {
    currentTime.value = new Date().toLocaleString('zh-TW')
  }, 1000)
})
onUnmounted(() => clearInterval(timer))

const { data: personnel, status } = useFetch('/api/admin/security/personnel', {
  query: computed(() => ({ venueId: selectedVenue.value })),
  watch: [selectedVenue],
})

async function toggleDoor(personId: string, approved: boolean) {
  const action = doorStatus.value[personId] ? 'close' : 'open'
  await $fetch('/api/admin/security/door-access', {
    method: 'POST',
    body: {
      personId,
      venueId: selectedVenue.value,
      action,
      approved,
      signature: signatures.value[personId] || '',
      timestamp: new Date().toISOString(),
    },
  })
  doorStatus.value[personId] = !doorStatus.value[personId]
}
</script>

<template>
  <div>
    <div class="mb-6">
      <h1 class="text-2xl font-bold text-gray-900">場地使用負責人員</h1>
      <p class="mt-1 text-sm text-gray-500">選取使用場地，系統自動帶入現在時間使用單位資料</p>
    </div>

    <!-- Current Time Display -->
    <div class="mb-4 rounded-lg bg-gray-50 px-4 py-2 text-sm text-gray-600">
      <span class="font-medium">現在時間：</span>{{ currentTime }}
    </div>

    <!-- Venue Search -->
    <div class="mb-6 rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
      <label class="block text-sm font-medium text-gray-700 mb-2">使用場地</label>
      <select
        v-model="selectedVenue"
        class="w-full max-w-md rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
      >
        <option value="">請選擇場地</option>
        <optgroup label="室內場地">
          <option
            v-for="v in VENUES.filter(v => v.category === 'indoor')"
            :key="v.id"
            :value="v.id"
          >
            {{ v.name }}
          </option>
        </optgroup>
        <optgroup label="室外場地">
          <option
            v-for="v in VENUES.filter(v => v.category === 'outdoor')"
            :key="v.id"
            :value="v.id"
          >
            {{ v.name }}
          </option>
        </optgroup>
      </select>
    </div>

    <!-- Loading -->
    <div v-if="status === 'pending'" class="flex justify-center py-12">
      <LucideLoader2 class="h-8 w-8 animate-spin text-teal-700" />
    </div>

    <!-- No venue selected -->
    <div v-else-if="!selectedVenue" class="rounded-xl border-2 border-dashed border-gray-200 p-12 text-center">
      <LucideSearch class="mx-auto h-12 w-12 text-gray-300" />
      <p class="mt-4 text-gray-500">請先選擇場地以查看負責人員資料</p>
    </div>

    <!-- Personnel List -->
    <div v-else-if="personnel && (personnel as any[]).length > 0" class="space-y-4">
      <div
        v-for="person in (personnel as any[])"
        :key="person.id"
        class="rounded-xl border border-gray-200 bg-white shadow-sm"
      >
        <!-- Info Grid -->
        <div class="grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <span class="text-xs text-gray-400">姓名</span>
            <p class="text-sm font-medium text-gray-900">{{ person.name }}</p>
          </div>
          <div>
            <span class="text-xs text-gray-400">手機號碼</span>
            <p class="text-sm font-medium text-gray-700">{{ person.phone }}</p>
          </div>
          <div>
            <span class="text-xs text-gray-400">使用場地</span>
            <p class="text-sm font-medium text-gray-700">{{ person.venueName }}</p>
          </div>
          <div>
            <span class="text-xs text-gray-400">活動期間</span>
            <p class="text-sm font-medium text-gray-700">{{ person.activityPeriod }}</p>
          </div>
          <div>
            <span class="text-xs text-gray-400">申請單位</span>
            <p class="text-sm font-medium text-gray-700">{{ person.organizationName }}</p>
          </div>
          <div>
            <span class="text-xs text-gray-400">活動名稱</span>
            <p class="text-sm font-medium text-gray-700">{{ person.activityName }}</p>
          </div>
        </div>

        <!-- Approval & Door Access -->
        <div class="border-t border-gray-100 p-5">
          <div class="mb-4">
            <span class="text-sm font-medium text-gray-700">搜尋結果：</span>
            <div class="mt-2 flex gap-3">
              <button
                type="button"
                class="rounded-lg bg-green-600 px-4 py-2 text-sm font-medium text-white hover:bg-green-700 transition-colors"
                @click="toggleDoor(person.id, true)"
              >
                同意
              </button>
              <button
                type="button"
                class="rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 transition-colors"
                @click="toggleDoor(person.id, false)"
              >
                不同意
              </button>
            </div>
          </div>

          <!-- Signature -->
          <div class="mb-4">
            <FormSignaturePad
              v-model="signatures[person.id]"
              label="申請單位簽名"
              :width="400"
              :height="150"
            />
          </div>

          <!-- Confirm Button (Open/Close door toggle) -->
          <button
            type="button"
            class="rounded-lg px-6 py-2.5 text-sm font-medium text-white transition-colors"
            :class="doorStatus[person.id] ? 'bg-red-600 hover:bg-red-700' : 'bg-teal-700 hover:bg-teal-800'"
            @click="toggleDoor(person.id, true)"
          >
            {{ doorStatus[person.id] ? '關門' : '開門' }}
          </button>
          <p class="mt-2 text-xs text-gray-400">紀錄時間直接紀錄於場地實際使用時間表</p>
        </div>
      </div>
    </div>

    <!-- No personnel -->
    <div v-else class="rounded-xl border-2 border-dashed border-gray-200 p-12 text-center">
      <LucideUserX class="mx-auto h-12 w-12 text-gray-300" />
      <p class="mt-4 text-gray-500">該場地目前沒有使用中的人員資料</p>
    </div>
  </div>
</template>
