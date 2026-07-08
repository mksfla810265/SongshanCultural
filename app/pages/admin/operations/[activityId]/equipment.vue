<script setup lang="ts">
definePageMeta({ layout: 'admin' })

const route = useRoute()
const activityId = computed(() => route.params.activityId as string)

const { data: activity, status } = useFetch(`/api/admin/venue-ops/activities/${activityId.value}`)

// Equipment from application
const rentedEquipment = ref<Array<{ name: string; quantity: number }>>([])
const otherItems = ref('')
const applicantSignature = ref('')
const submitting = ref(false)

// Track light section
const hasTrackLights = ref(false)
const trackLightCount = ref(0)
const trackLightPrice = 50

const trackLightTotal = computed(() => trackLightCount.value * trackLightPrice)

// Mock venue track light inventory
const trackLightInventory = ref([
  { venue: '1 號倉庫', total: 100, available: 42 },
  { venue: '2 號倉庫', total: 80, available: 35 },
  { venue: '3 號倉庫', total: 120, available: 58 },
  { venue: '4 號倉庫', total: 60, available: 27 },
  { venue: '5 號倉庫', total: 90, available: 41 },
])

// Load data from application
watchEffect(() => {
  if (activity.value) {
    const act = activity.value as any
    if (act.equipment?.length) {
      rentedEquipment.value = act.equipment.map((e: any) => ({
        name: e.name,
        quantity: e.quantity,
      }))
    }
    else {
      // Default mock data
      rentedEquipment.value = [
        { name: '桌子', quantity: 5 },
        { name: '椅子', quantity: 20 },
        { name: '延長線', quantity: 3 },
        { name: '麥克風', quantity: 2 },
      ]
    }
  }
})

function updateQuantity(index: number, value: string) {
  const num = Number.parseInt(value, 10)
  if (!Number.isNaN(num) && num >= 0) {
    rentedEquipment.value[index].quantity = num
  }
}

function addEquipmentRow() {
  rentedEquipment.value.push({ name: '', quantity: 1 })
}

function removeEquipmentRow(index: number) {
  rentedEquipment.value.splice(index, 1)
}

async function handleSubmit() {
  if (!applicantSignature.value) return

  submitting.value = true
  try {
    await $fetch(`/api/admin/venue-ops/activities/${activityId.value}/equipment`, {
      method: 'POST',
      body: {
        equipment: rentedEquipment.value,
        otherItems: otherItems.value,
        hasTrackLights: hasTrackLights.value,
        trackLightCount: hasTrackLights.value ? trackLightCount.value : 0,
        trackLightTotal: hasTrackLights.value ? trackLightTotal.value : 0,
        applicantSignature: applicantSignature.value,
      },
    })
  }
  catch (err) {
    console.error('Failed to submit equipment rental:', err)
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
        <h1 class="text-2xl font-bold text-gray-900">設備租借</h1>
        <p v-if="activity" class="mt-1 text-sm text-gray-500">
          {{ (activity as any).activityName }} · {{ (activity as any).organizationName }}
        </p>
      </div>

      <div class="space-y-4">
        <!-- Equipment table -->
        <div class="rounded-xl border border-gray-200 bg-white shadow-sm">
          <div class="flex items-center justify-between border-b border-gray-100 px-5 py-4">
            <h3 class="flex items-center gap-2 font-semibold text-gray-900">
              <LucidePackage class="h-5 w-5 text-teal-600" />
              租借設備
            </h3>
            <button
              type="button"
              class="inline-flex items-center gap-1 rounded-lg bg-teal-50 px-3 py-1.5 text-xs font-medium text-teal-700 hover:bg-teal-100"
              @click="addEquipmentRow"
            >
              <LucidePlus class="h-3.5 w-3.5" />
              新增項目
            </button>
          </div>

          <div class="overflow-x-auto">
            <table class="w-full">
              <thead>
                <tr class="bg-gray-50 text-left text-xs font-medium uppercase tracking-wider text-gray-500">
                  <th class="px-5 py-3">租借設備</th>
                  <th class="px-5 py-3 text-right">數量</th>
                  <th class="px-5 py-3 text-right w-16"></th>
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="(item, index) in rentedEquipment"
                  :key="index"
                  class="border-t border-gray-100"
                >
                  <td class="px-5 py-3">
                    <input
                      v-model="item.name"
                      type="text"
                      placeholder="設備名稱"
                      class="w-full rounded border border-gray-200 px-2 py-1 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                    />
                  </td>
                  <td class="px-5 py-3 text-right">
                    <input
                      :value="item.quantity"
                      type="number"
                      min="0"
                      class="w-20 rounded border border-gray-200 px-2 py-1 text-right text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                      @input="updateQuantity(index, ($event.target as HTMLInputElement).value)"
                    />
                  </td>
                  <td class="px-5 py-3 text-right">
                    <button
                      type="button"
                      class="rounded p-1 text-gray-400 hover:bg-red-50 hover:text-red-500"
                      @click="removeEquipmentRow(index)"
                    >
                      <LucideTrash2 class="h-4 w-4" />
                    </button>
                  </td>
                </tr>
                <tr v-if="rentedEquipment.length === 0">
                  <td colspan="3" class="px-5 py-8 text-center text-sm text-gray-400">
                    尚無租借設備
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <!-- Other items -->
        <div class="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <label class="mb-2 block text-sm font-medium text-gray-700">借用其它物品</label>
          <input
            v-model="otherItems"
            type="text"
            placeholder="請輸入借用其它物品..."
            class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
          />
        </div>

        <!-- Track lights -->
        <div class="rounded-xl border border-gray-200 bg-white shadow-sm">
          <div class="p-5">
            <FormChecklistItem
              v-model="hasTrackLights"
              label="租借軌道燈"
              description="需要租借園區軌道燈"
            />
          </div>

          <div v-if="hasTrackLights" class="border-t border-gray-100 px-5 pb-5 pt-3">
            <div class="space-y-4">
              <div class="flex items-center gap-3">
                <label class="text-sm text-gray-700">共租借</label>
                <input
                  v-model.number="trackLightCount"
                  type="number"
                  min="0"
                  class="w-20 rounded-lg border border-gray-300 px-3 py-2 text-center text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                />
                <span class="text-sm text-gray-700">個軌道燈，一盞50元，共</span>
                <span class="text-lg font-bold text-teal-700">{{ trackLightTotal }}</span>
                <span class="text-sm text-gray-700">元</span>
              </div>

              <!-- Track light inventory table -->
              <div class="mt-4">
                <h4 class="mb-2 text-sm font-medium text-gray-700">各場地軌道燈庫存</h4>
                <table class="w-full text-sm">
                  <thead>
                    <tr class="bg-gray-50 text-left text-xs text-gray-500">
                      <th class="px-3 py-2 font-medium">場地</th>
                      <th class="px-3 py-2 text-right font-medium">總數</th>
                      <th class="px-3 py-2 text-right font-medium">可借數量</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr
                      v-for="item in trackLightInventory"
                      :key="item.venue"
                      class="border-t border-gray-50"
                    >
                      <td class="px-3 py-2 text-gray-700">{{ item.venue }}</td>
                      <td class="px-3 py-2 text-right text-gray-700">{{ item.total }}</td>
                      <td class="px-3 py-2 text-right font-medium" :class="item.available > 0 ? 'text-green-600' : 'text-red-500'">
                        {{ item.available }}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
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
          :disabled="!applicantSignature || submitting"
          class="w-full rounded-xl bg-teal-700 px-6 py-3 text-sm font-medium text-white transition-colors hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50"
          @click="handleSubmit"
        >
          <LucideLoader2 v-if="submitting" class="mr-2 inline h-4 w-4 animate-spin" />
          確認設備租借
        </button>
      </div>
    </template>
  </div>
</template>
