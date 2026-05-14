<script setup lang="ts">
definePageMeta({ layout: 'admin' })

const AD_POSITIONS = [
  { id: 'window-ad', name: '窗框廣告', unitPrice: 900 },
  { id: 'indoor-flag', name: '室內掛旗', unitPrice: 100 },
  { id: 'low-sign', name: '矮型指標', unitPrice: 200 },
  { id: 'street-lamp-flag', name: '路燈旗', unitPrice: 200 },
  { id: 'truss-road-5', name: 'TRUSS五號道路', unitPrice: 900 },
  { id: 'truss-creative-street', name: 'TRUSS文創大街', unitPrice: 900 },
  { id: 'board-wall-transformer', name: '木板牆變電站', unitPrice: 900 },
  { id: 'board-wall-nursery', name: '木板牆育嬰室', unitPrice: 900 },
]

const searchQuery = ref('')

const { data: adData, status } = useFetch('/api/admin/business/advertising', {
  query: computed(() => ({ q: searchQuery.value })),
  watch: [searchQuery],
})

const totalAmount = computed(() => {
  if (!adData.value) return 0
  const items = (adData.value as any).items || []
  return items.reduce((sum: number, item: any) => sum + (item.quantity * item.unitPrice), 0)
})
</script>

<template>
  <div>
    <div class="mb-6">
      <h1 class="text-2xl font-bold text-gray-900">廣告位置</h1>
      <p class="mt-1 text-sm text-gray-500">管理廣告位置租借資料</p>
    </div>

    <!-- Search -->
    <div class="mb-6 rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
      <label class="block text-sm font-medium text-gray-700 mb-2">搜尋欄位填入</label>
      <input
        v-model="searchQuery"
        type="text"
        placeholder="輸入申請單位名稱"
        class="w-full max-w-md rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
      />
    </div>

    <!-- Loading -->
    <div v-if="status === 'pending'" class="flex justify-center py-12">
      <LucideLoader2 class="h-8 w-8 animate-spin text-teal-700" />
    </div>

    <!-- Ad Data -->
    <template v-else-if="adData && (adData as any).organizationName">
      <!-- Organization Info -->
      <div class="mb-6 rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
        <div class="grid gap-4 sm:grid-cols-3">
          <div>
            <span class="text-xs text-gray-400">申請單位</span>
            <p class="text-sm font-medium text-gray-900">{{ (adData as any).organizationName }}</p>
          </div>
          <div>
            <span class="text-xs text-gray-400">活動名稱</span>
            <p class="text-sm font-medium text-gray-700">{{ (adData as any).activityName }}</p>
          </div>
          <div>
            <span class="text-xs text-gray-400">活動期間</span>
            <p class="text-sm font-medium text-gray-700">{{ (adData as any).activityPeriod }}</p>
          </div>
        </div>
      </div>

      <!-- Advertising Positions Table -->
      <div class="rounded-xl border border-gray-200 bg-white shadow-sm overflow-hidden">
        <table class="min-w-full divide-y divide-gray-200">
          <thead class="bg-gray-50">
            <tr>
              <th class="px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">位置編號</th>
              <th class="px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">廣告位置</th>
              <th class="px-4 py-3 text-right text-xs font-medium uppercase tracking-wider text-gray-500">數量</th>
              <th class="px-4 py-3 text-right text-xs font-medium uppercase tracking-wider text-gray-500">單價</th>
              <th class="px-4 py-3 text-right text-xs font-medium uppercase tracking-wider text-gray-500">總價</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-gray-100">
            <tr
              v-for="pos in AD_POSITIONS"
              :key="pos.id"
              class="hover:bg-gray-50"
            >
              <td class="whitespace-nowrap px-4 py-3 text-sm text-gray-500">{{ pos.id }}</td>
              <td class="whitespace-nowrap px-4 py-3 text-sm font-medium text-gray-900">{{ pos.name }}</td>
              <td class="whitespace-nowrap px-4 py-3 text-sm text-right text-gray-700">
                {{ ((adData as any).items || []).find((i: any) => i.positionId === pos.id)?.quantity || 0 }}
              </td>
              <td class="whitespace-nowrap px-4 py-3 text-sm text-right text-gray-700">
                NT$ {{ pos.unitPrice.toLocaleString() }}
              </td>
              <td class="whitespace-nowrap px-4 py-3 text-sm text-right font-medium text-gray-900">
                NT$ {{ (((adData as any).items || []).find((i: any) => i.positionId === pos.id)?.quantity || 0) * pos.unitPrice }}
              </td>
            </tr>
          </tbody>
          <tfoot class="bg-gray-50">
            <tr>
              <td colspan="4" class="px-4 py-3 text-sm font-semibold text-gray-900 text-right">合計</td>
              <td class="px-4 py-3 text-sm font-bold text-right text-teal-700">
                NT$ {{ totalAmount.toLocaleString() }}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
    </template>

    <!-- Empty State -->
    <div v-else class="rounded-xl border-2 border-dashed border-gray-200 p-12 text-center">
      <LucideLayoutGrid class="mx-auto h-12 w-12 text-gray-300" />
      <p class="mt-4 text-gray-500">{{ searchQuery ? '找不到符合的申請單位' : '請輸入申請單位名稱查詢' }}</p>
    </div>
  </div>
</template>
