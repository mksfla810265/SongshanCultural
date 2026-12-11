<script setup lang="ts">
import { PopoverClose, PopoverContent, PopoverPortal, PopoverRoot, PopoverTrigger } from 'radix-vue'
import { getVenueById, normalizeVenueId } from '~~/shared/constants/venues'
import { formatActivityDateRange } from '~/utils/activityDateRange'

const stages = [
  { key: 'moveIn', label: '進場' },
  { key: 'activity', label: '活動' },
  { key: 'moveOut', label: '撤場' },
] as const

type DateRange = { start?: string | null, end?: string | null }
type ActivityPeriod = Partial<Record<(typeof stages)[number]['key'], DateRange | null>> & {
  other?: string | null
}
type VenueActivityPeriod = ActivityPeriod & { venueId: string, venueName?: string | null }

interface ActivityTimeBasicInfo {
  venueIds?: string[] | null
  venueName?: string | null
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

const props = defineProps<{ basicInfo?: ActivityTimeBasicInfo | null, inline?: boolean, stackStages?: boolean, showSingleVenue?: boolean }>()
const titleId = useId()

const storedPeriods = computed(() => {
  const stored = props.basicInfo?.venueApplicationDates
  const periods = Array.isArray(stored) ? stored : (stored ? [stored] : [])
  return periods.filter(period => period && typeof period.venueId === 'string')
})

const venueIds = computed(() => {
  const ids = props.basicInfo?.venueIds
  if (!Array.isArray(ids)) return []
  return ids.filter(id => typeof id === 'string').map(normalizeVenueId).filter(Boolean)
})

const legacyPeriod = computed(() => ({
  moveIn: { start: props.basicInfo?.moveInStartDate, end: props.basicInfo?.moveInEndDate },
  activity: { start: props.basicInfo?.activityStartDate, end: props.basicInfo?.activityEndDate },
  moveOut: { start: props.basicInfo?.moveOutStartDate, end: props.basicInfo?.moveOutEndDate },
}))

function venueLabel(id: string, name?: string | null) {
  return (typeof name === 'string' ? name.trim() : '') || getVenueById(id)?.name || id || '未指定場地'
}

function dateRangeText(range?: DateRange | null) {
  return formatActivityDateRange(
    typeof range?.start === 'string' ? range.start : undefined,
    typeof range?.end === 'string' ? range.end : undefined,
  )
}

const venues = computed(() => {
  const groups = new Map<string, VenuePeriods>()

  for (const period of storedPeriods.value) {
    const id = normalizeVenueId(period.venueId)
    const group = groups.get(id)
    if (group) group.periods.push(period)
    else groups.set(id, { id, name: venueLabel(id, period.venueName), periods: [period] })
  }

  for (const id of venueIds.value) {
    if (!groups.has(id)) {
      groups.set(id, {
        id,
        name: venueLabel(id),
        periods: storedPeriods.value.length ? [] : [legacyPeriod.value],
      })
    }
  }

  if (!groups.size && Object.values(legacyPeriod.value).some(range => range.start || range.end)) {
    return [{ id: '', name: '未指定場地', periods: [legacyPeriod.value] }]
  }

  return [...groups.values()]
})

const singleVenueSummary = computed(() => {
  if (venues.value.length !== 1) return

  const [venue] = venues.value
  if (props.showSingleVenue || venue?.periods.length === 1) return venue
})

const inlineVenues = computed<VenuePeriods[]>(() => {
  if (storedPeriods.value.length) {
    return venues.value.map(venue => venue.periods.length ? venue : { ...venue, periods: [{}] })
  }

  const venueName = props.basicInfo?.venueName
  const names = [...new Set(venueIds.value.map(id => venueLabel(id)))]
  const name = (typeof venueName === 'string' ? venueName.trim() : '') || names.join('、')
  if (!name && !Object.values(legacyPeriod.value).some(range => range.start || range.end)) return []

  return [{ id: '', name: name || '未指定場地', periods: [legacyPeriod.value] }]
})

function periodNote(period: ActivityPeriod) {
  return typeof period.other === 'string' ? period.other.trim() : ''
}

const showNotes = computed(() => inlineVenues.value.some(venue => venue.periods.some(periodNote)))
</script>

<template>
  <div
    v-if="props.inline && inlineVenues.length"
    class="overflow-x-auto print:overflow-visible"
    tabindex="0"
    role="region"
    aria-label="各場地使用時段"
  >
    <table class="print-table w-full min-w-128 border-collapse text-left text-sm print:min-w-0">
      <colgroup v-if="props.stackStages">
        <col class="w-1/4">
        <col :class="showNotes ? 'w-1/2' : 'w-3/4'">
        <col v-if="showNotes" class="w-1/4">
      </colgroup>
      <thead class="bg-gray-50 text-gray-600">
        <tr>
          <th scope="col" class="whitespace-nowrap px-3 py-2 font-medium">場地</th>
          <th v-if="props.stackStages" scope="col" class="whitespace-nowrap px-3 py-2 font-medium">使用時段</th>
          <template v-else>
            <th v-for="stage in stages" :key="stage.key" scope="col" class="whitespace-nowrap px-3 py-2 font-medium">
              {{ stage.label }}日期
            </th>
          </template>
          <th v-if="showNotes" scope="col" class="whitespace-nowrap px-3 py-2 font-medium">備註</th>
        </tr>
      </thead>
      <tbody
        v-for="venue in inlineVenues"
        :key="venue.id"
        class="divide-y divide-gray-100 border-t border-gray-100 text-gray-800"
      >
        <tr v-for="(period, index) in venue.periods" :key="index" class="align-top">
          <th v-if="index === 0" :rowspan="venue.periods.length" scope="rowgroup" class="px-3 py-2 align-top font-medium">
            {{ venue.name }}
          </th>
          <td v-if="props.stackStages" class="px-3 py-2 tabular-nums">
            <span v-if="venue.periods.length > 1" class="mb-1 block text-xs font-medium">時段 {{ index + 1 }}</span>
            <dl class="grid grid-cols-[auto_minmax(0,1fr)] gap-x-2">
              <template v-for="stage in stages" :key="stage.key">
                <dt class="whitespace-nowrap">{{ stage.label }}</dt>
                <dd>{{ dateRangeText(period[stage.key]) }}</dd>
              </template>
            </dl>
          </td>
          <template v-else>
            <td v-for="stage in stages" :key="stage.key" class="px-3 py-2 tabular-nums">
              <span v-if="stage.key === 'moveIn' && venue.periods.length > 1" class="block text-xs font-medium">時段 {{ index + 1 }}</span>
              {{ dateRangeText(period[stage.key]) }}
            </td>
          </template>
          <td v-if="showNotes" class="px-3 py-2 whitespace-pre-line">{{ periodNote(period) || '—' }}</td>
        </tr>
      </tbody>
    </table>
  </div>

  <div v-else-if="!props.inline && singleVenueSummary" class="space-y-1">
    <p v-if="props.showSingleVenue" class="break-words text-sm font-semibold text-gray-900">{{ singleVenueSummary.name }}</p>
    <div v-for="(period, index) in singleVenueSummary.periods" :key="index" class="space-y-1">
      <p v-if="singleVenueSummary.periods.length > 1" class="text-xs font-medium text-gray-600">時段 {{ index + 1 }}</p>
      <dl class="grid w-fit max-w-full grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm leading-5">
        <template v-for="stage in stages" :key="stage.key">
          <dt class="whitespace-nowrap font-medium text-gray-500">{{ stage.label }}</dt>
          <dd class="min-w-0 break-words tabular-nums text-gray-800">
            {{ dateRangeText(period[stage.key]) }}
          </dd>
        </template>
      </dl>
    </div>
  </div>

  <PopoverRoot v-else-if="!props.inline && venues.length">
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
                    <template v-for="(endpoint, endpointIndex) in dateRangeText(period[stage.key]).split('－')" :key="endpointIndex">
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
