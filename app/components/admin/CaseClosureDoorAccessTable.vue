<script setup lang="ts">
import {
  actualTimeLabel,
  doorAccessDayPeriodLabels,
  doorAccessPeriods,
  doorAccessTimeStatus,
  formatDoorAccessDate,
  formatDoorAccessSignatureStatus,
  formatDoorAccessStageLabel,
  type CaseClosureDoorAccessRecord,
  type DoorAccessApplicationPeriods,
} from '~/utils/doorAccess'

interface Signature {
  label: string
  signature: string | null
  savedAt?: string | null
}

const props = defineProps<{
  items: {
    id: string
    title: string
    doorAccess?: CaseClosureDoorAccessRecord
    signatures?: Signature[]
  }[]
  applicationPeriods?: DoorAccessApplicationPeriods
  print?: boolean
}>()

const venues = computed(() => {
  const groups = new Map<string, { name: string; rows: { id: string; record: CaseClosureDoorAccessRecord; signatures: Signature[] }[] }>()

  for (const item of props.items) {
    const record = item.doorAccess
    if (!record) continue

    const group = groups.get(record.venueId) ?? { name: item.title, rows: [] }
    group.rows.push({ id: item.id, record, signatures: item.signatures ?? [] })
    groups.set(record.venueId, group)
  }

  return Array.from(groups, ([id, group]) => {
    const periods = doorAccessPeriods(id, group.rows.map(row => row.record), props.applicationPeriods)

    return {
      id,
      name: group.name,
      rows: group.rows.map(({ id, record, signatures }) => {
        const periodLabels = record.isExtra ? [] : doorAccessDayPeriodLabels(record.date, periods)
        const savedSignatures = signatures.filter(signature => signature.signature)

        return {
          id,
          record,
          stageLabel: periodLabels.join('；') || formatDoorAccessStageLabel(record.stageLabel),
          timeStatus: doorAccessTimeStatus(record),
          signatureStatus: formatDoorAccessSignatureStatus(record, savedSignatures.length, 2),
          signatures,
          savedSignatures,
        }
      }),
    }
  })
})

function signatureSavedAt(value: string) {
  return new Intl.DateTimeFormat('zh-TW', {
    dateStyle: 'short',
    timeStyle: 'short',
    hour12: false,
  }).format(new Date(value))
}
</script>

<template>
  <div :class="print ? 'print-door-access' : 'min-w-0 space-y-3 overflow-x-auto'">
    <div
      v-for="venue in venues"
      :key="venue.id"
      :class="print ? 'print-door-access-venue' : 'min-w-[44rem] overflow-hidden rounded-lg border border-gray-200 bg-white'"
    >
      <table :class="print ? 'print-table print-door-access-table' : 'w-full table-fixed text-left text-sm'">
        <caption :class="print ? 'print-door-access-caption' : 'px-3 py-2 text-left font-semibold text-gray-900'">
          {{ venue.name }}
        </caption>
        <colgroup v-if="!print">
          <col class="w-[18%]">
          <col class="w-[16%]">
          <col class="w-[30%]">
          <col class="w-[20%]">
          <col class="w-[16%]">
        </colgroup>
        <thead :class="print ? '' : 'bg-gray-50 text-xs font-medium text-gray-600'">
          <tr>
            <th scope="col" :class="print ? '' : 'px-3 py-2'">使用日期</th>
            <th scope="col" :class="print ? '' : 'px-3 py-2'">原申請時段</th>
            <th scope="col" :class="print ? '' : 'px-3 py-2'">實際使用時段</th>
            <th scope="col" :class="print ? '' : 'px-3 py-2'">狀態</th>
            <template v-if="print">
              <th scope="col">申請單位簽章</th>
              <th scope="col">場地驗收簽章</th>
            </template>
            <th v-else scope="col" class="px-3 py-2">簽名進度</th>
          </tr>
        </thead>
        <tbody :class="print ? '' : 'divide-y divide-gray-100'">
          <tr v-for="row in venue.rows" :key="row.id" :class="{ 'align-top hover:bg-gray-50': !print }">
            <td :class="print ? '' : 'px-3 py-2'">
              <time :datetime="row.record.date" class="whitespace-nowrap font-medium">{{ formatDoorAccessDate(row.record.date) }}</time>
              <span class="whitespace-nowrap">（{{ row.record.weekday }}）</span>
              <div v-if="row.stageLabel" class="text-xs">{{ row.stageLabel }}</div>
            </td>
            <td :class="print ? '' : 'px-3 py-2'">
              <span class="whitespace-nowrap tabular-nums">{{ row.record.scheduledEntryTime }}–{{ row.record.scheduledExitTime }}</span>
            </td>
            <td :class="print ? '' : 'px-3 py-2'">
              <span class="tabular-nums">{{ actualTimeLabel(row.record) }}</span>
            </td>
            <td :class="print ? '' : 'px-3 py-2'">
              <span :class="print ? '' : ['inline-block rounded px-1.5 py-0.5 text-xs font-medium', row.timeStatus.color]">
                {{ row.timeStatus.label }}
              </span>
              <p v-if="row.record.notEnteredReason" class="mt-1 whitespace-pre-wrap text-xs [overflow-wrap:anywhere]">
                {{ row.record.notEnteredReason }}
              </p>
            </td>
            <template v-if="print">
              <td v-for="signature in row.signatures" :key="signature.label">
                <img
                  v-if="signature.signature"
                  :src="signature.signature"
                  :alt="`${signature.label}簽章`"
                  class="print-door-access-signature"
                  data-print-signature
                >
                <span v-else>—</span>
              </td>
            </template>
            <td v-else class="px-3 py-2">
              <details v-if="row.savedSignatures.length">
                <summary class="cursor-pointer whitespace-nowrap font-medium text-teal-700" aria-label="查看簽章">
                  {{ row.signatureStatus }}
                </summary>
                <div class="mt-1 space-y-2">
                  <div v-for="signature in row.savedSignatures" :key="signature.label" class="text-xs">
                    <p>{{ signature.label }}</p>
                    <img :src="signature.signature || undefined" :alt="`${signature.label}簽章`" class="h-10 w-24 object-contain" loading="lazy">
                    <time v-if="signature.savedAt" :datetime="signature.savedAt" class="break-words text-gray-500">{{ signatureSavedAt(signature.savedAt) }}</time>
                  </div>
                </div>
              </details>
              <span v-else class="whitespace-nowrap text-gray-500">{{ row.signatureStatus }}</span>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>
