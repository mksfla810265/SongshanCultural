<script setup lang="ts">
import type { ActivitySearchPath } from '~~/shared/constants/activity-search'

const props = withDefaults(defineProps<{
  activityId: string
  basePath: '/admin/operations' | ActivitySearchPath
  title?: string
  date?: string
}>(), {
  title: '操作項目',
  date: '',
})

const { can } = usePermission()
const readOnly = useActivitySearchReadOnly()

const sections = computed(() => [
  { key: 'handover', label: '點交點回紀錄', icon: 'ClipboardCheck', description: '活動交接與現場確認紀錄' },
  { key: 'power', label: '接拆電', icon: 'Zap', description: '接電、拆電與用電確認' },
  { key: 'safety', label: '安全檢查', icon: 'ShieldCheck', description: '初檢、待改善項目與複檢紀錄' },
  { key: 'equipment', label: '借用單', icon: 'Package', description: '設備借用、歸還與簽名紀錄' },
  { key: 'charges', label: '收費項目', icon: 'Receipt', description: '垃圾袋購買、退回與收費紀錄' },
  { key: 'violation', label: '違規紀錄', icon: 'AlertTriangle', description: '違規事項與處理紀錄' },
  {
    key: 'door-access',
    label: '開關門紀錄',
    icon: 'DoorOpen',
    description: readOnly.value || props.basePath === '/admin/operations'
      ? '檢視各場地每日實際進離場時間與雙方簽章'
      : '記錄各場地每日實際進離場時間與雙方簽章',
  },
  ...(can('read', 'anomaly')
    ? [{ key: 'anomalies', label: '活動異常紀錄', icon: 'MessageSquareWarning', description: '活動異常、照片與處理歷程' }]
    : []),
  ...(props.basePath === '/admin/operations'
    ? [
        { key: 'meeting', label: '技術會議', icon: 'MessageSquare', description: '技術會議紀錄與簽署檔案' },
        { key: 'form-access', label: '表單開放管理', icon: 'ListChecks', description: '逐頁開放或鎖定活動單位表單' },
      ]
    : []),
])

function sectionRoute(sectionKey: string) {
  if (sectionKey === 'form-access' || sectionKey === 'anomalies' || sectionKey === 'charges' || sectionKey === 'door-access') {
    return {
      path: `${props.basePath}/${props.activityId}/${sectionKey}`,
      query: props.date ? { date: props.date } : undefined,
    }
  }

  return `${props.basePath}/${props.activityId}/${sectionKey}`
}
</script>

<template>
  <section>
    <h2 class="mb-3 text-base font-semibold text-gray-900">{{ title }}</h2>
    <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <NuxtLink
        v-for="section in sections"
        :key="section.key"
        :to="sectionRoute(section.key)"
        class="rounded-lg border border-gray-200 bg-white p-5 shadow-sm transition-all hover:border-teal-200 hover:shadow-md"
      >
        <component :is="`Lucide${section.icon}`" class="h-6 w-6 text-teal-600" />
        <h3 class="mt-3 font-semibold text-gray-900">{{ section.label }}</h3>
        <p class="mt-1 text-sm text-gray-500">{{ section.description }}</p>
      </NuxtLink>
    </div>
  </section>
</template>
