<script setup lang="ts">
interface MetricChartSeries {
  key: string
  label: string
  colorClass: string
}

interface MetricChartItem {
  id: string
  date: string
  values: Record<string, number>
  colors?: Record<string, string>
  annotations?: Record<string, string>
  annotationClasses?: Record<string, string>
}

const props = defineProps<{
  items: MetricChartItem[]
  series: MetricChartSeries[]
  unit: string
  maxValue?: number
  emptyMessage?: string
}>()

const chartMax = computed(() => {
  if (props.maxValue) return props.maxValue

  const highestValue = Math.max(
    0,
    ...props.items.flatMap(item => props.series.map(series => Number(item.values[series.key]) || 0)),
  )

  return Math.max(10, Math.ceil(highestValue / 10) * 10)
})

const yAxisTicks = computed(() => [1, 0.75, 0.5, 0.25, 0].map(ratio => chartMax.value * ratio))
const isDense = computed(() => props.items.length > 31)
const hasDenseLabels = computed(() => props.items.length > 12)
const dateLabelStep = computed(() => Math.max(1, Math.ceil(props.items.length / 12)))
const activeItemId = ref<string | null>(null)
const activeItem = computed(() => props.items.find(item => item.id === activeItemId.value))

function barHeight(value: number) {
  if (value <= 0) return '0%'
  return `${Math.max(1.5, Math.min(100, value / chartMax.value * 100))}%`
}

function annotationBottom(value: number) {
  return `${Math.min(91, Math.max(3, value / chartMax.value * 100 + 2))}%`
}

function annotationText(value: string) {
  return hasDenseLabels.value ? '!' : value
}

function showDateLabel(index: number) {
  if (props.items.length <= 12) return true
  return index === 0 || index === props.items.length - 1 || index % dateLabelStep.value === 0
}

function formatNumber(value: number) {
  return Number.isInteger(value) ? String(value) : value.toFixed(1)
}

function formatDate(value: string) {
  const [, month, date] = value.split('-')
  return month && date ? `${month}/${date}` : value
}
</script>

<template>
  <div>
    <div class="mb-4 flex flex-wrap items-center gap-4 text-xs text-gray-600">
      <span v-for="chartSeries in series" :key="chartSeries.key" class="inline-flex items-center gap-1.5">
        <span class="h-3 w-3 rounded-sm" :class="chartSeries.colorClass" />
        {{ chartSeries.label }}
      </span>
    </div>

    <div v-if="items.length" class="flex">
      <div class="mr-2 flex h-64 w-12 shrink-0 flex-col justify-between text-right text-xs text-gray-500">
        <span v-for="tick in yAxisTicks" :key="tick">{{ formatNumber(tick) }}</span>
      </div>

      <div class="min-w-0 flex-1 overflow-hidden pb-2">
        <div class="w-full">
          <div class="relative h-64 border-b border-l border-gray-300">
            <div class="pointer-events-none absolute inset-0 flex flex-col justify-between">
              <div v-for="tick in yAxisTicks" :key="tick" class="border-t border-dashed border-gray-200 first:border-gray-300" />
            </div>

            <div class="absolute inset-0 flex items-end px-1 sm:px-3">
              <div
                v-for="item in items"
                :key="item.id"
                class="flex h-full min-w-0 flex-1 items-end justify-center pt-3"
                :class="isDense ? 'gap-0 px-px' : 'gap-1 px-1'"
                tabindex="0"
                @mouseenter="activeItemId = item.id"
                @mouseleave="activeItemId = null"
                @focus="activeItemId = item.id"
                @blur="activeItemId = null"
              >
                <div
                  v-for="chartSeries in series"
                  :key="chartSeries.key"
                  class="relative flex h-full min-w-0 flex-1 items-end justify-center"
                >
                  <span
                    v-if="item.annotations?.[chartSeries.key]"
                    class="absolute left-1/2 z-10 -translate-x-1/2 whitespace-nowrap rounded px-1.5 py-0.5 text-[10px] font-semibold shadow-sm"
                    :class="item.annotationClasses?.[chartSeries.key] || 'bg-gray-900 text-white'"
                    :style="{ bottom: annotationBottom(item.values[chartSeries.key] || 0) }"
                  >
                    {{ annotationText(item.annotations[chartSeries.key]) }}
                  </span>
                  <div
                    class="h-0 w-full rounded-t transition-all"
                    :class="[
                      item.colors?.[chartSeries.key] || chartSeries.colorClass,
                      isDense ? 'max-w-none' : 'max-w-6',
                    ]"
                    :style="{ height: barHeight(item.values[chartSeries.key] || 0) }"
                    :title="`${item.date} ${chartSeries.label}：${formatNumber(item.values[chartSeries.key] || 0)} ${unit}${item.annotations?.[chartSeries.key] ? `（${item.annotations[chartSeries.key]}）` : ''}`"
                    role="img"
                    :aria-label="`${item.date} ${chartSeries.label} ${formatNumber(item.values[chartSeries.key] || 0)} ${unit}${item.annotations?.[chartSeries.key] ? ` ${item.annotations[chartSeries.key]}` : ''}`"
                  />
                </div>
              </div>
            </div>

            <div
              v-if="activeItem"
              class="pointer-events-none absolute left-3 top-3 z-30 min-w-36 rounded-lg bg-gray-900/95 px-3 py-2 text-xs text-white shadow-lg"
              role="tooltip"
            >
              <p class="mb-1 font-semibold">{{ activeItem.date }}</p>
              <p
                v-for="chartSeries in series"
                :key="chartSeries.key"
                class="flex items-center gap-1.5 whitespace-nowrap"
              >
                <span class="h-2 w-2 rounded-sm" :class="activeItem.colors?.[chartSeries.key] || chartSeries.colorClass" />
                <span>{{ chartSeries.label }}：{{ formatNumber(activeItem.values[chartSeries.key] || 0) }} {{ unit }}</span>
                <span v-if="activeItem.annotations?.[chartSeries.key]" class="text-gray-300">
                  （{{ activeItem.annotations[chartSeries.key] }}）
                </span>
              </p>
            </div>
          </div>

          <div class="flex px-3 pt-2">
            <div
              v-for="(item, index) in items"
              :key="item.id"
              class="min-w-0 flex-1 px-0.5 text-center text-[10px] text-gray-500"
            >
              <span v-if="showDateLabel(index)" class="whitespace-nowrap">{{ formatDate(item.date) }}</span>
            </div>
          </div>
        </div>
      </div>
    </div>

    <div v-else class="flex h-64 items-center justify-center rounded-lg border border-dashed border-gray-200 text-sm text-gray-400">
      {{ emptyMessage || '所選期間尚無資料' }}
    </div>

    <p class="mt-2 text-xs text-gray-400">Y 軸單位：{{ unit }}</p>
  </div>
</template>
