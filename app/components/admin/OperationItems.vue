<script setup lang="ts">
const props = withDefaults(defineProps<{
  activityId: string
  basePath: '/admin/operations' | '/admin/venue-ops'
  title?: string
}>(), {
  title: '操作項目',
})

const sections = [
  { key: 'handover', label: '點交 點回', icon: 'ClipboardCheck', description: '場地點交與點回確認簽名' },
  { key: 'power', label: '用電確認', icon: 'Zap', description: '用電設備與電力需求檢核' },
  { key: 'safety', label: '安全檢查', icon: 'ShieldCheck', description: '消防安全與現場動線檢核' },
  { key: 'equipment', label: '設備物品', icon: 'Package', description: '設備借用、物品數量與狀態紀錄' },
  { key: 'garbage', label: '垃圾袋追加', icon: 'Trash2', description: '追加垃圾袋與費用紀錄' },
  { key: 'violation', label: '違規紀錄', icon: 'AlertTriangle', description: '現場違規或異常事項紀錄' },
  { key: 'meeting', label: '協調會議紀錄', icon: 'MessageSquare', description: '協調會議與後續追蹤事項' },
]
</script>

<template>
  <section>
    <h2 class="mb-3 text-base font-semibold text-gray-900">{{ title }}</h2>
    <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <NuxtLink
        v-for="section in sections"
        :key="section.key"
        :to="`${props.basePath}/${props.activityId}/${section.key}`"
        class="rounded-lg border border-gray-200 bg-white p-5 shadow-sm transition-all hover:border-teal-200 hover:shadow-md"
      >
        <component :is="`Lucide${section.icon}`" class="h-6 w-6 text-teal-600" />
        <h3 class="mt-3 font-semibold text-gray-900">{{ section.label }}</h3>
        <p class="mt-1 text-sm text-gray-500">{{ section.description }}</p>
      </NuxtLink>
    </div>
  </section>
</template>
