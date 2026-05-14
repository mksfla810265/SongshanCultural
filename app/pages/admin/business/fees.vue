<script setup lang="ts">
definePageMeta({ layout: 'admin' })

const searchQuery = ref('')

const { data: feesData, status } = useFetch('/api/admin/business/fees', {
  query: computed(() => ({ q: searchQuery.value })),
  watch: [searchQuery],
})
</script>

<template>
  <div>
    <div class="mb-6">
      <h1 class="text-2xl font-bold text-gray-900">租燈和垃圾清運費用</h1>
      <p class="mt-1 text-sm text-gray-500">同步場務設備租借與加購垃圾袋頁面資料</p>
    </div>

    <!-- Search -->
    <div class="mb-6 rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
      <label class="block text-sm font-medium text-gray-700 mb-2">搜尋申請單位</label>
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

    <!-- Fees Data -->
    <div v-else-if="feesData && (feesData as any[]).length > 0" class="space-y-6">
      <div
        v-for="item in (feesData as any[])"
        :key="item.activityId"
        class="rounded-xl border border-gray-200 bg-white shadow-sm"
      >
        <!-- Header -->
        <div class="border-b border-gray-100 p-5">
          <h3 class="font-semibold text-gray-900">{{ item.activityName }}</h3>
          <p class="mt-1 text-sm text-gray-500">{{ item.organizationName }}</p>
        </div>

        <div class="p-5 space-y-6">
          <!-- Track Lighting -->
          <div class="rounded-lg bg-blue-50 p-4">
            <div class="flex items-center gap-2 mb-2">
              <LucideLightbulb class="h-5 w-5 text-blue-600" />
              <h4 class="font-medium text-blue-900">軌道燈租借</h4>
            </div>
            <div class="grid gap-4 sm:grid-cols-3">
              <div>
                <span class="text-xs text-blue-600">租借數量</span>
                <p class="text-lg font-bold text-blue-900">
                  {{ item.trackLighting?.quantity ?? 0 }} 個
                  <span class="text-xs font-normal text-blue-500">(系統自動填入)</span>
                </p>
              </div>
              <div>
                <span class="text-xs text-blue-600">單價</span>
                <p class="text-sm font-medium text-blue-800">NT$ {{ item.trackLighting?.unitPrice ?? 0 }}</p>
              </div>
              <div>
                <span class="text-xs text-blue-600">總價</span>
                <p class="text-lg font-bold text-blue-900">
                  NT$ {{ item.trackLighting?.totalPrice ?? 0 }}
                </p>
              </div>
            </div>
          </div>

          <!-- Garbage Bags -->
          <div class="rounded-lg bg-green-50 p-4">
            <div class="flex items-center gap-2 mb-2">
              <LucideTrash2 class="h-5 w-5 text-green-600" />
              <h4 class="font-medium text-green-900">加購垃圾袋</h4>
            </div>
            <div class="grid gap-4 sm:grid-cols-3">
              <div>
                <span class="text-xs text-green-600">加購數量</span>
                <p class="text-lg font-bold text-green-900">
                  {{ item.garbageBags?.quantity ?? 0 }} 個
                  <span class="text-xs font-normal text-green-500">(系統自動填入)</span>
                </p>
              </div>
              <div>
                <span class="text-xs text-green-600">單價</span>
                <p class="text-sm font-medium text-green-800">NT$ {{ item.garbageBags?.unitPrice ?? 0 }}</p>
              </div>
              <div>
                <span class="text-xs text-green-600">總價</span>
                <p class="text-lg font-bold text-green-900">
                  NT$ {{ item.garbageBags?.totalPrice ?? 0 }}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Empty State -->
    <div v-else class="rounded-xl border-2 border-dashed border-gray-200 p-12 text-center">
      <LucideReceipt class="mx-auto h-12 w-12 text-gray-300" />
      <p class="mt-4 text-gray-500">{{ searchQuery ? '找不到符合的資料' : '請輸入申請單位名稱查詢' }}</p>
    </div>
  </div>
</template>
