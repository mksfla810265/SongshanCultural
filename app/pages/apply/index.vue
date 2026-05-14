<script setup lang="ts">
definePageMeta({
  layout: 'applicant',
})

const { data: applications, status } = useFetch('/api/applications')
const isCreating = ref(false)

async function createApplication() {
  isCreating.value = true
  try {
    const result = await $fetch('/api/applications', { method: 'POST', body: {} })
    navigateTo(`/apply/${(result as any).id}/basic-info`)
  } catch (e) {
    useNotificationStore().add('error', '建立失敗', '無法建立新的申請案')
  } finally {
    isCreating.value = false
  }
}
</script>

<template>
  <div>
    <div class="mb-6 flex items-center justify-between">
      <div>
        <h1 class="text-2xl font-bold text-gray-900">場地使用申請</h1>
        <p class="mt-1 text-sm text-gray-500">管理您的場地使用申請案</p>
      </div>
      <button
        :disabled="isCreating"
        class="flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-50 transition-colors"
        @click="createApplication"
      >
        <LucidePlus class="h-4 w-4" />
        新增申請
      </button>
    </div>

    <!-- Loading state -->
    <div v-if="status === 'pending'" class="flex justify-center py-12">
      <LucideLoader2 class="h-8 w-8 animate-spin text-teal-700" />
    </div>

    <!-- Empty state -->
    <div
      v-else-if="!applications || (applications as any[]).length === 0"
      class="rounded-xl border-2 border-dashed border-gray-200 p-12 text-center"
    >
      <LucideFileText class="mx-auto h-12 w-12 text-gray-300" />
      <h3 class="mt-4 text-lg font-medium text-gray-900">尚無申請案</h3>
      <p class="mt-2 text-sm text-gray-500">點擊上方按鈕建立新的場地使用申請</p>
    </div>

    <!-- Application list -->
    <div v-else class="space-y-3">
      <NuxtLink
        v-for="app in (applications as any[])"
        :key="app.id"
        :to="`/apply/${app.id}/basic-info`"
        class="block rounded-xl border border-gray-200 bg-white p-5 shadow-sm hover:border-teal-200 hover:shadow-md transition-all"
      >
        <div class="flex items-center justify-between">
          <div>
            <h3 class="font-medium text-gray-900">
              {{ app.basicInfo?.activityName || '未命名申請案' }}
            </h3>
            <p class="mt-1 text-sm text-gray-500">
              {{ app.basicInfo?.organizationName || '未填寫單位名稱' }}
            </p>
          </div>
          <span
            class="rounded-full px-3 py-1 text-xs font-medium"
            :class="{
              'bg-gray-100 text-gray-600': app.status === 'draft',
              'bg-blue-100 text-blue-700': app.status === 'submitted',
              'bg-amber-100 text-amber-700': app.status === 'in_review',
              'bg-green-100 text-green-700': app.status === 'approved',
              'bg-red-100 text-red-700': app.status === 'rejected',
            }"
          >
            {{ { draft: '草稿', submitted: '已送出', in_review: '審核中', approved: '已核准', rejected: '已退件', completed: '已結案' }[app.status as string] || app.status }}
          </span>
        </div>
        <div class="mt-3 flex items-center gap-4 text-xs text-gray-400">
          <span>建立時間：{{ app.createdAt }}</span>
          <span>更新時間：{{ app.updatedAt }}</span>
        </div>
      </NuxtLink>
    </div>
  </div>
</template>
