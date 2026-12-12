<script setup lang="ts">
import type { ApplicationStatus } from '~~/shared/types'

defineProps<{ status: ApplicationStatus }>()

const statusDisplay: Record<ApplicationStatus, { label: string, className: string }> = {
  draft: { label: '填寫中', className: 'bg-gray-100 text-gray-700' },
  submitted: { label: '審核中', className: 'bg-amber-100 text-amber-800' },
  reviewing: { label: '審核中', className: 'bg-amber-100 text-amber-800' },
  approved: { label: '已核准', className: 'bg-emerald-100 text-emerald-800' },
  rejected: { label: '已退回', className: 'bg-red-100 text-red-800' },
  closed: { label: '已結案', className: 'bg-indigo-100 text-indigo-800' },
}
</script>

<template>
  <span
    class="inline-flex shrink-0 rounded-full px-2.5 py-1 text-xs font-medium"
    :class="statusDisplay[status]?.className ?? 'bg-gray-100 text-gray-700'"
  >
    {{ statusDisplay[status]?.label ?? status }}
  </span>
</template>
