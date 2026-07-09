<script setup lang="ts">
const props = withDefaults(defineProps<{
  activityId: string
  basePath: '/admin/operations' | '/admin/venue-ops'
  title?: string
}>(), {
  title: '作業項目',
})

const sections = [
  { key: 'handover', label: '交接紀錄', icon: 'ClipboardCheck', description: '活動交接與現場確認紀錄' },
  { key: 'power', label: '接拆電', icon: 'Zap', description: '接電、拆電與用電確認' },
  { key: 'safety', label: '公安檢查', icon: 'ShieldCheck', description: '公安與安全檢查紀錄' },
  { key: 'equipment', label: '借用單', icon: 'Package', description: '設備借用、歸還與簽名紀錄' },
  { key: 'garbage', label: '垃圾袋', icon: 'Trash2', description: '垃圾袋加購與數量紀錄' },
  { key: 'violation', label: '違規紀錄', icon: 'AlertTriangle', description: '違規事項與處理紀錄' },
  { key: 'meeting', label: '協調會議', icon: 'MessageSquare', description: '協調會議與溝通紀錄' },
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
