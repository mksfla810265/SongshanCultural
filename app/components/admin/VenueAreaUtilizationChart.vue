<script setup lang="ts">
interface VenueAreaUtilization {
  areaId: string
  areaName: string
  venueCount: number
  usedVenueDays: number
  totalVenueDays: number
  utilizationRate: number
}

interface PieSegment {
  area: VenueAreaUtilization
  color: string
  share: number
  startPercent: number
  endPercent: number
}

const props = defineProps<{
  areas: VenueAreaUtilization[]
  mode: 'pie' | 'bar'
}>()

const colors = [
  '#0f766e',
  '#2563eb',
  '#d97706',
  '#dc2626',
  '#7c3aed',
  '#0891b2',
  '#65a30d',
  '#c2410c',
  '#4b5563',
]

const totalUsedVenueDays = computed(() =>
  props.areas.reduce((sum, area) => sum + area.usedVenueDays, 0),
)

const pieSegments = computed<PieSegment[]>(() => {
  if (totalUsedVenueDays.value === 0) return []

  let startPercent = 0

  return props.areas.flatMap((area, index) => {
    if (area.usedVenueDays === 0) return []

    const share = (area.usedVenueDays / totalUsedVenueDays.value) * 100
    const segment = {
      area,
      color: areaColor(index),
      share,
      startPercent,
      endPercent: startPercent + share,
    }
    startPercent = segment.endPercent

    return [segment]
  })
})

function areaColor(index: number) {
  return colors[index % colors.length]
}

function clampedRate(rate: number) {
  return Math.min(Math.max(rate, 0), 100)
}

function formatRate(rate: number) {
  return rate.toLocaleString('zh-TW', { minimumFractionDigits: 0, maximumFractionDigits: 2 })
}

function formatNumber(value: number) {
  return value.toLocaleString('zh-TW')
}

function pieShare(area: VenueAreaUtilization) {
  if (totalUsedVenueDays.value === 0) return 0
  return (area.usedVenueDays / totalUsedVenueDays.value) * 100
}

function polarPoint(percent: number) {
  const radians = ((percent * 360) - 90) * Math.PI / 180
  return {
    x: 50 + 48 * Math.cos(radians),
    y: 50 + 48 * Math.sin(radians),
  }
}

function pieSlicePath(segment: PieSegment) {
  const start = polarPoint(segment.startPercent / 100)
  const end = polarPoint(segment.endPercent / 100)
  const largeArc = segment.share > 50 ? 1 : 0

  return `M 50 50 L ${start.x} ${start.y} A 48 48 0 ${largeArc} 1 ${end.x} ${end.y} Z`
}

function chartLabel(area: VenueAreaUtilization) {
  return `${area.areaName}使用率 ${formatRate(area.utilizationRate)}%`
}
</script>

<template>
  <div v-if="areas.length === 0" class="py-12 text-center text-sm text-gray-500">
    尚無區域使用率資料
  </div>

  <div
    v-else-if="mode === 'bar'"
    class="space-y-4"
    role="img"
    aria-label="各區場地使用率柱狀圖"
  >
    <div
      v-for="(area, index) in props.areas"
      :key="area.areaId"
      class="grid grid-cols-[minmax(0,1fr)_4.5rem] items-center gap-x-3 gap-y-2 sm:grid-cols-[minmax(10rem,14rem)_minmax(0,1fr)_4.5rem]"
      :aria-label="chartLabel(area)"
    >
      <div class="min-w-0 sm:col-start-1 sm:row-start-1">
        <p class="text-sm font-medium text-gray-700">{{ area.areaName }}</p>
        <p class="mt-0.5 text-xs text-gray-400">
          {{ area.venueCount }} 個場地・{{ formatNumber(area.usedVenueDays) }}/{{ formatNumber(area.totalVenueDays) }} 場地日
        </p>
      </div>
      <div class="col-span-2 h-3 overflow-hidden rounded-full bg-gray-100 sm:col-span-1 sm:col-start-2 sm:row-start-1">
        <div
          class="h-full rounded-full transition-[width] duration-300"
          :style="{
            width: `${clampedRate(area.utilizationRate)}%`,
            backgroundColor: areaColor(index),
          }"
        />
      </div>
      <p class="col-start-2 row-start-1 text-right text-sm font-semibold tabular-nums text-gray-800 sm:col-start-3">
        {{ formatRate(area.utilizationRate) }}%
      </p>
    </div>
  </div>

  <div v-else class="grid items-center gap-8 lg:grid-cols-[18rem_minmax(0,1fr)]">
    <div class="flex justify-center">
      <div
        v-if="totalUsedVenueDays === 0"
        class="grid h-64 w-64 place-items-center rounded-full bg-gray-100 text-center sm:h-72 sm:w-72"
      >
        <p class="max-w-36 text-sm font-medium leading-6 text-gray-500">本期尚無使用紀錄</p>
      </div>

      <svg
        v-else
        viewBox="0 0 100 100"
        class="h-64 w-64 drop-shadow-sm sm:h-72 sm:w-72"
        role="img"
        :aria-label="`各區共使用 ${formatNumber(totalUsedVenueDays)} 場地日的占比圓餅圖`"
      >
        <template v-if="pieSegments.length === 1">
          <circle cx="50" cy="50" r="48" :fill="pieSegments[0].color">
            <title>{{ pieSegments[0].area.areaName }}，占全部使用場地日 100%</title>
          </circle>
        </template>
        <template v-else>
          <path
            v-for="segment in pieSegments"
            :key="segment.area.areaId"
            :d="pieSlicePath(segment)"
            :fill="segment.color"
            stroke="white"
            stroke-width="0.8"
          >
            <title>
              {{ segment.area.areaName }}，{{ formatNumber(segment.area.usedVenueDays) }} 場地日，占 {{ formatRate(segment.share) }}%
            </title>
          </path>
        </template>
      </svg>
    </div>

    <div class="grid border-t border-gray-100 sm:grid-cols-2">
      <div
        v-for="(area, index) in props.areas"
        :key="area.areaId"
        class="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 border-b border-gray-100 py-3 sm:px-3"
      >
        <span class="h-3 w-3 rounded-sm" :style="{ backgroundColor: areaColor(index) }" />
        <div class="min-w-0">
          <p class="text-sm font-medium text-gray-700">{{ area.areaName }}</p>
          <p class="mt-0.5 text-xs text-gray-400">
            {{ area.venueCount }} 個場地・使用率 {{ formatRate(area.utilizationRate) }}%
          </p>
        </div>
        <div class="text-right tabular-nums">
          <p class="whitespace-nowrap text-sm font-semibold text-gray-800">{{ formatNumber(area.usedVenueDays) }} 場地日</p>
          <p class="mt-0.5 text-xs text-gray-400">占 {{ formatRate(pieShare(area)) }}%</p>
        </div>
      </div>
    </div>
  </div>
</template>
