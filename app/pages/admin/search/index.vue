<script setup lang="ts">
definePageMeta({ layout: 'admin' })

const searchQuery = ref('')
const { data: results, status, refresh } = useFetch('/api/admin/search', {
  query: computed(() => ({ q: searchQuery.value })),
  immediate: false,
  watch: false,
})

async function handleSearch() {
  if (!searchQuery.value.trim()) return
  await refresh()
}

async function copyAsTemplate(applicationId: string) {
  try {
    const result = await $fetch(`/api/applications/${applicationId}/copy`, { method: 'POST' })
    useNotificationStore().add('success', '複製成功', '已建立新的申請案')
    navigateTo(`/apply/${(result as any).id}/basic-info`)
  } catch {
    useNotificationStore().add('error', '複製失敗', '請稍後再試')
  }
}
</script>

<template>
  <div>
    <div class="mb-6">
      <h1 class="text-2xl font-bold text-gray-900">活動單位資料查詢</h1>
      <p class="mt-1 text-sm text-gray-500">查詢歷年申請資料，可複製常至園區舉辦活動單位內容</p>
    </div>

    <!-- Search bar -->
    <div class="mb-6 rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
      <div class="flex gap-3">
        <div class="relative flex-1">
          <LucideSearch class="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <input
            v-model="searchQuery"
            type="text"
            placeholder="輸入公司名稱或統一編號"
            class="w-full rounded-lg border border-gray-300 py-2 pl-10 pr-3 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
            @keyup.enter="handleSearch"
          />
        </div>
        <button
          class="rounded-lg bg-teal-700 px-5 py-2 text-sm font-medium text-white hover:bg-teal-800"
          @click="handleSearch"
        >
          搜尋
        </button>
      </div>
    </div>

    <div v-if="status === 'pending'" class="flex justify-center py-12">
      <LucideLoader2 class="h-8 w-8 animate-spin text-teal-700" />
    </div>

    <div v-else-if="!results || (results as any[]).length === 0" class="rounded-xl border-2 border-dashed border-gray-200 p-12 text-center">
      <LucideSearchX class="mx-auto h-12 w-12 text-gray-300" />
      <p class="mt-4 text-gray-500">{{ searchQuery ? '查無資料' : '請輸入關鍵字查詢' }}</p>
    </div>

    <div v-else class="space-y-3">
      <div
        v-for="app in (results as any[])"
        :key="app.id"
        class="rounded-xl border border-gray-200 bg-white p-5 shadow-sm"
      >
        <div class="flex items-start justify-between">
          <div>
            <h3 class="font-semibold text-gray-900">{{ app.activityName }}</h3>
            <p class="mt-1 text-sm text-gray-600">{{ app.organizationName }}</p>
            <p class="mt-1 text-xs text-gray-400">統編：{{ app.unifiedBusinessNumber }}</p>
            <div class="mt-2 flex flex-wrap gap-2 text-xs text-gray-500">
              <span>{{ app.activityStartDate }} ~ {{ app.activityEndDate }}</span>
              <span>·</span>
              <span>{{ app.venueName }}</span>
            </div>
          </div>
          <div class="flex gap-2">
            <NuxtLink
              :to="`/admin/venue-ops/${app.id}`"
              class="rounded-md border border-gray-300 px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
            >
              查看
            </NuxtLink>
            <button
              class="rounded-md bg-teal-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-teal-800"
              @click="copyAsTemplate(app.id)"
            >
              複製為新申請
            </button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
