<script setup lang="ts">
definePageMeta({ layout: 'admin' })

const route = useRoute()
const activityId = computed(() => route.params.activityId as string)

const { data: activity, status } = useFetch(`/api/admin/venue-ops/activities/${activityId.value}`)

const sections = [
  { key: 'handover', label: '點交 點回', icon: 'ClipboardCheck', description: '場地點交與點回確認簽名' },
  { key: 'power', label: '接拆電', icon: 'Zap', description: '電氣技師接電與拆電確認' },
  { key: 'safety', label: '安檢', icon: 'ShieldCheck', description: '消防安全和動線檢核' },
  { key: 'equipment', label: '設備租借', icon: 'Package', description: '園區設備租借管理' },
  { key: 'garbage', label: '加購垃圾袋', icon: 'Trash2', description: '垃圾袋購買紀錄' },
  { key: 'violation', label: '勸導單', icon: 'AlertTriangle', description: '違規事項記錄' },
  { key: 'meeting', label: '協調會議紀錄', icon: 'MessageSquare', description: '協調會議紀錄與決議事項' },
]
</script>

<template>
  <div>
    <!-- Loading -->
    <div v-if="status === 'pending'" class="flex justify-center py-12">
      <LucideLoader2 class="h-8 w-8 animate-spin text-teal-700" />
    </div>

    <template v-else-if="activity">
      <!-- Header -->
      <div class="mb-6">
        <NuxtLink to="/admin/venue-ops" class="mb-2 inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-700">
          <LucideArrowLeft class="h-4 w-4" />
          返回場務列表
        </NuxtLink>
        <h1 class="text-2xl font-bold text-gray-900">{{ (activity as any).activityName }}</h1>
        <p class="mt-1 text-sm text-gray-500">{{ (activity as any).organizationName }} · {{ (activity as any).venueName }}</p>
      </div>

      <!-- Activity info summary -->
      <div class="mb-6 rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
        <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <span class="text-xs text-gray-400">活動期間</span>
            <p class="text-sm font-medium">{{ (activity as any).activityStartDate }} ~ {{ (activity as any).activityEndDate }}</p>
          </div>
          <div>
            <span class="text-xs text-gray-400">主要聯絡人</span>
            <p class="text-sm font-medium">{{ (activity as any).primaryContact?.name }}</p>
          </div>
          <div>
            <span class="text-xs text-gray-400">聯絡電話</span>
            <p class="text-sm font-medium">{{ (activity as any).primaryContact?.phone }}</p>
          </div>
          <div>
            <span class="text-xs text-gray-400">狀態</span>
            <p class="text-sm font-medium">{{ (activity as any).status }}</p>
          </div>
        </div>
      </div>

      <!-- Section cards -->
      <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <NuxtLink
          v-for="section in sections"
          :key="section.key"
          :to="`/admin/venue-ops/${activityId}/${section.key}`"
          class="rounded-xl border border-gray-200 bg-white p-5 shadow-sm hover:border-teal-200 hover:shadow-md transition-all"
        >
          <component :is="`Lucide${section.icon}`" class="h-6 w-6 text-teal-600" />
          <h3 class="mt-3 font-semibold text-gray-900">{{ section.label }}</h3>
          <p class="mt-1 text-sm text-gray-500">{{ section.description }}</p>
        </NuxtLink>
      </div>
    </template>
  </div>
</template>
