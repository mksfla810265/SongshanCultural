<script setup lang="ts">
import { PopoverClose, PopoverContent, PopoverPortal, PopoverRoot, PopoverTrigger } from 'radix-vue'
import { getVenueById, normalizeVenueId } from '~~/shared/constants/venues'
import { formatCalendarDateRange } from '~~/shared/utils/date'

const stages = [
  { key: 'moveIn', label: '進場' },
  { key: 'activity', label: '活動' },
  { key: 'moveOut', label: '撤場' },
] as const

type DateRange = { start?: string | null, end?: string | null }
type ActivityPeriod = Partial<Record<(typeof stages)[number]['key'], DateRange | null>>
type VenueActivityPeriod = ActivityPeriod & { venueId: string, venueName?: string | null }

interface ActivityTimeBasicInfo {
  venueIds?: string[] | null
  venueApplicationDates?: VenueActivityPeriod | VenueActivityPeriod[] | null
  moveInStartDate?: string | null
  moveInEndDate?: string | null
  activityStartDate?: string | null
  activityEndDate?: string | null
  moveOutStartDate?: string | null
  moveOutEndDate?: string | null
}

interface VenuePeriods {
  id: string
  name: string
  periods: ActivityPeriod[]
}

const props = defineProps<{ basicInfo?: ActivityTimeBasicInfo | null }>()
const titleId = useId()

const venues = computed(() => {
  const info = props.basicInfo
  if (!info) return []

  const stored = info.venueApplicationDates
  const periods = Array.isArray(stored) ? stored : (stored ? [stored] : [])
  const groups = new Map<string, VenuePeriods>()

  for (const period of periods) {
    const id = normalizeVenueId(period.venueId)
    const name = period.venueName?.trim() || getVenueById(id)?.name || id || '未指定場地'
    const group = groups.get(id)
    if (group) group.periods.push(period)
    else groups.set(id, { id, name, periods: [period] })
  }

  const legacyPeriod = {
    moveIn: { start: info.moveInStartDate, end: info.moveInEndDate },
    activity: { start: info.activityStartDate, end: info.activityEndDate },
    moveOut: { start: info.moveOutStartDate, end: info.moveOutEndDate },
  }

  for (const venueId of info.venueIds ?? []) {
    const id = normalizeVenueId(venueId)
    if (id && !groups.has(id)) {
      groups.set(id, {
        id,
        name: getVenueById(id)?.name || id,
        periods: periods.length ? [] : [legacyPeriod],
      })
    }
  }

  if (!groups.size && Object.values(legacyPeriod).some(range => range.start || range.end)) {
    return [{ id: '', name: '未指定場地', periods: [legacyPeriod] }]
  }

  return [...groups.values()]
})

const singlePeriod = computed(() => venues.value.length === 1 && venues.value[0]?.periods.length === 1
  ? venues.value[0].periods[0]
  : undefined)
</script>

<template>
  <dl v-if="singlePeriod" class="grid w-fit max-w-full grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm leading-5">
    <template v-for="stage in stages" :key="stage.key">
      <dt class="whitespace-nowrap font-medium text-gray-500">{{ stage.label }}</dt>
      <dd class="min-w-0 break-words tabular-nums text-gray-800">
        {{ formatCalendarDateRange(singlePeriod[stage.key]?.start, singlePeriod[stage.key]?.end) }}
      </dd>
    </template>
  </dl>

  <PopoverRoot v-else-if="venues.length">
    <PopoverTrigger as-child>
      <button
        type="button"
        class="inline-flex min-h-9 items-center gap-1.5 rounded-sm text-left text-xs font-medium whitespace-nowrap text-teal-700 hover:text-teal-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600"
        @click.stop
      >
        <LucideCalendarRange class="h-4 w-4 shrink-0" aria-hidden="true" />
        <span class="underline underline-offset-4">查看時段明細</span>
      </button>
    </PopoverTrigger>

    <PopoverPortal>
      <PopoverContent
        side="bottom"
        align="start"
        :side-offset="8"
        :collision-padding="12"
        hide-when-detached
        :aria-labelledby="titleId"
        class="z-50 flex max-h-[min(30rem,var(--radix-popover-content-available-height))] w-max max-w-[calc(100vw-1.5rem)] flex-col rounded-xl border border-gray-200 bg-white text-sm text-gray-900 shadow-xl"
      >
        <header class="flex shrink-0 items-center justify-between gap-4 border-b border-gray-100 px-4 py-2">
          <h3 :id="titleId" class="font-semibold">活動時間</h3>
          <PopoverClose as-child>
            <button
              type="button"
              aria-label="關閉活動時間"
              class="rounded-md p-2 text-gray-500 hover:bg-gray-100 hover:text-gray-800 focus-visible:outline-2 focus-visible:outline-teal-600"
            >
              <LucideX class="h-4 w-4" aria-hidden="true" />
            </button>
          </PopoverClose>
        </header>

        <div class="grid min-h-0 grid-cols-2 content-start gap-2 overflow-y-auto overscroll-contain p-2 sm:gap-3 sm:p-4" tabindex="0" role="region" aria-label="各場地使用時段">
          <template v-for="venue in venues" :key="venue.id">
            <section
              v-for="(period, index) in venue.periods.length ? venue.periods : [null]"
              :key="index"
              class="min-w-0 space-y-1.5 rounded-lg bg-gray-50 p-2 sm:p-3"
            >
              <h4 class="break-words text-xs font-semibold sm:text-sm">{{ venue.name }}</h4>
              <p v-if="venue.periods.length > 1" class="text-xs font-medium text-gray-600">時段 {{ index + 1 }}</p>
              <dl v-if="period" class="grid grid-cols-[auto_minmax(0,1fr)] items-baseline gap-x-1 gap-y-1 text-xs leading-4 sm:gap-x-2 sm:text-sm sm:leading-5">
                <template v-for="stage in stages" :key="stage.key">
                  <dt class="whitespace-nowrap font-medium text-gray-500">{{ stage.label }}</dt>
                  <dd class="min-w-0 tabular-nums text-gray-800">
                    <template v-for="(endpoint, endpointIndex) in formatCalendarDateRange(period[stage.key]?.start, period[stage.key]?.end).split('－')" :key="endpointIndex">
                      <wbr v-if="endpointIndex > 0">
                      <span class="inline-block max-w-full break-words">{{ endpointIndex > 0 ? `－${endpoint}` : endpoint }}</span>
                    </template>
                  </dd>
                </template>
              </dl>
              <p v-else class="text-xs text-gray-500">尚無使用時段</p>
            </section>
          </template>
        </div>
      </PopoverContent>
    </PopoverPortal>
  </PopoverRoot>

  <span v-else class="text-sm text-gray-500">—</span>
</template>
