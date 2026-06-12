<script setup lang="ts">
definePageMeta({
  layout: 'admin',
})

const { user } = useAuth()
const { can } = usePermission()

const { data: todayActivities } = useFetch('/api/admin/venue-ops/today')
</script>

<template>
  <div>
    <div class="mb-8">
      <h1 class="text-2xl font-bold text-gray-900">
        {{ user?.name }}，您好
      </h1>
      <p class="mt-1 text-sm text-gray-500">後臺管理總覽</p>
    </div>

    <div class="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <div class="rounded-lg border border-gray-200 bg-white p-5 shadow-sm">
        <div class="flex items-center gap-3">
          <div class="rounded-lg bg-teal-50 p-2.5">
            <LucideCalendarDays class="h-5 w-5 text-teal-700" />
          </div>
          <div>
            <p class="text-sm text-gray-500">今日活動</p>
            <p class="text-2xl font-bold text-gray-900">
              {{ (todayActivities as any[])?.length || 0 }}
            </p>
          </div>
        </div>
      </div>

      <div v-if="can('read', 'venue-ops')" class="rounded-lg border border-gray-200 bg-white p-5 shadow-sm">
        <div class="flex items-center gap-3">
          <div class="rounded-lg bg-amber-50 p-2.5">
            <LucideClipboardList class="h-5 w-5 text-amber-700" />
          </div>
          <div>
            <p class="text-sm text-gray-500">場務待處理</p>
            <p class="text-2xl font-bold text-gray-900">-</p>
          </div>
        </div>
      </div>

      <div v-if="can('read', 'electrical')" class="rounded-lg border border-gray-200 bg-white p-5 shadow-sm">
        <div class="flex items-center gap-3">
          <div class="rounded-lg bg-blue-50 p-2.5">
            <LucideZap class="h-5 w-5 text-blue-700" />
          </div>
          <div>
            <p class="text-sm text-gray-500">機電待處理</p>
            <p class="text-2xl font-bold text-gray-900">-</p>
          </div>
        </div>
      </div>
    </div>

    <div class="rounded-lg border border-gray-200 bg-white p-6 shadow-sm">
      <h2 class="mb-4 text-lg font-semibold text-gray-900">快速連結</h2>
      <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <NuxtLink
          v-if="can('read', 'venue-ops')"
          to="/admin/venue-ops"
          class="flex items-center gap-3 rounded-lg border border-gray-100 p-4 transition-colors hover:bg-gray-50"
        >
          <LucideClipboardList class="h-5 w-5 text-teal-600" />
          <span class="text-sm font-medium text-gray-700">場務活動查詢</span>
        </NuxtLink>

        <NuxtLink
          v-if="can('read', 'security')"
          to="/admin/security/handover-schedule"
          class="flex items-center gap-3 rounded-lg border border-gray-100 p-4 transition-colors hover:bg-gray-50"
        >
          <LucideShield class="h-5 w-5 text-teal-600" />
          <span class="text-sm font-medium text-gray-700">點交點回時程</span>
        </NuxtLink>

        <NuxtLink
          v-if="can('read', 'electrical')"
          to="/admin/electrical/schedule"
          class="flex items-center gap-3 rounded-lg border border-gray-100 p-4 transition-colors hover:bg-gray-50"
        >
          <LucideZap class="h-5 w-5 text-teal-600" />
          <span class="text-sm font-medium text-gray-700">機電時程表</span>
        </NuxtLink>

        <NuxtLink
          to="/admin/daily"
          class="flex items-center gap-3 rounded-lg border border-gray-100 p-4 transition-colors hover:bg-gray-50"
        >
          <LucideList class="h-5 w-5 text-teal-600" />
          <span class="text-sm font-medium text-gray-700">每日活動總覽</span>
        </NuxtLink>

        <NuxtLink
          to="/admin/anomaly"
          class="flex items-center gap-3 rounded-lg border border-gray-100 p-4 transition-colors hover:bg-gray-50"
        >
          <LucideAlertTriangle class="h-5 w-5 text-teal-600" />
          <span class="text-sm font-medium text-gray-700">異常通報</span>
        </NuxtLink>

        <NuxtLink
          v-if="can('read', 'search')"
          to="/admin/search"
          class="flex items-center gap-3 rounded-lg border border-gray-100 p-4 transition-colors hover:bg-gray-50"
        >
          <LucideSearch class="h-5 w-5 text-teal-600" />
          <span class="text-sm font-medium text-gray-700">活動查詢</span>
        </NuxtLink>
      </div>
    </div>
  </div>
</template>
