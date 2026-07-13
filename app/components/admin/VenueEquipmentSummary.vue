<script setup lang="ts">
import { getVenueById, normalizeVenueId } from '~~/shared/constants/venues'

interface SummaryEquipmentItem {
  id: string
  name: string
  dimensions?: string | null
  quantity: number
  unit?: string | null
}

interface SummaryVenue {
  venueId: string
  venueName: string
  hasEquipment?: boolean
  requiresSignatures?: boolean
  equipment?: SummaryEquipmentItem[]
}

interface SummaryPayload {
  id?: string
  venueIds?: string[]
  venues?: SummaryVenue[]
}

interface ActivityDetail {
  id: string
  venueId?: string
  venueIds?: string[]
}

const props = defineProps<{
  activityId: string
  apiPath: string
  handoverPath: string
}>()

const { data, status, error } = useFetch<SummaryPayload>(() => props.apiPath)
const { data: activity } = useFetch<ActivityDetail>(
  computed(() => `/api/admin/venue-ops/activities/${props.activityId}`),
)

const venues = computed(() => mergeVenues(data.value, activity.value))
const totalEquipmentCount = computed(() =>
  venues.value.reduce((total, venue) => total + venue.equipment.length, 0),
)

function mergeVenues(payload?: SummaryPayload | null, activityDetail?: ActivityDetail | null) {
  const byId = new Map<string, SummaryVenue>()

  for (const venue of payload?.venues ?? []) {
    if (!venue?.venueId) continue
    byId.set(normalizeVenueId(venue.venueId), venue)
  }

  const ids = normalizeVenueIds([
    ...(payload?.venueIds ?? []),
    ...(activityDetail?.venueIds ?? []),
    activityDetail?.venueId,
    ...Array.from(byId.keys()),
  ])

  return ids.map((venueId) => {
    const source = byId.get(venueId)
    const equipment = normalizeEquipment(source?.equipment)

    return {
      venueId,
      venueName: source?.venueName || getVenueById(venueId)?.name || venueId,
      equipment,
      hasEquipment: equipment.length > 0,
      requiresSignatures: equipment.length > 0,
    }
  })
}

function normalizeVenueIds(values: Array<string | null | undefined>) {
  return Array.from(new Set(
    values
      .map(value => value?.trim())
      .filter((value): value is string => !!value)
      .map(value => normalizeVenueId(value)),
  ))
}

function normalizeEquipment(items: SummaryVenue['equipment']) {
  if (!Array.isArray(items)) return []

  return items
    .map((item, index) => ({
      id: item.id || `${item.name || 'equipment'}-${index}`,
      name: String(item.name || '').trim(),
      dimensions: item.dimensions ?? null,
      quantity: normalizeQuantity(item.quantity),
      unit: item.unit ?? null,
    }))
    .filter(item => item.name && item.quantity > 0)
}

function normalizeQuantity(value: unknown) {
  const quantity = Number(value)
  if (!Number.isFinite(quantity)) return 0
  return Math.max(0, Math.floor(quantity))
}
</script>

<template>
  <section class="rounded-lg border border-gray-200 bg-white p-5 shadow-sm">
    <div class="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h2 class="text-base font-semibold text-gray-900">申請場地與設備</h2>
        <p class="mt-1 text-sm text-gray-500">
          依活動申請場地顯示設備清單
        </p>
      </div>
      <NuxtLink
        :to="handoverPath"
        class="inline-flex w-fit items-center gap-1.5 rounded-md bg-teal-700 px-3 py-2 text-sm font-medium text-white transition-colors hover:bg-teal-800"
      >
        <LucideClipboardCheck class="h-4 w-4" />
        前往點交
      </NuxtLink>
    </div>

    <div
      v-if="status === 'pending' && !venues.length"
      class="py-6 text-center text-sm text-gray-500"
    >
      載入場地設備中...
    </div>

    <p
      v-if="error"
      class="mb-4 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800"
    >
      設備資料暫時無法載入，已先顯示活動申請場地。
    </p>

    <div
      v-if="venues.length"
      class="space-y-4"
    >
      <div
        v-for="venue in venues"
        :key="venue.venueId"
        class="rounded-lg border border-gray-200"
      >
        <div class="flex flex-col gap-2 border-b border-gray-100 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 class="font-medium text-gray-900">
              {{ venue.venueName }}
            </h3>
            <p class="text-xs text-gray-500">
              {{ venue.venueId }}
            </p>
          </div>
          <div class="flex flex-wrap gap-2">
            <span class="rounded-full bg-gray-100 px-2.5 py-1 text-xs font-medium text-gray-600">
              {{ venue.equipment.length }} 筆設備
            </span>
            <span
              v-if="venue.requiresSignatures"
              class="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-700"
            >
              點交需活動單位、維運、場務簽名
            </span>
          </div>
        </div>

        <div
          v-if="venue.equipment.length"
          class="overflow-x-auto"
        >
          <table class="w-full text-sm">
            <thead class="bg-gray-50 text-left text-xs text-gray-500">
              <tr>
                <th class="px-3 py-2 font-medium">
                  設備名稱
                </th>
                <th class="px-3 py-2 font-medium">
                  尺寸
                </th>
                <th class="px-3 py-2 text-right font-medium">
                  數量
                </th>
                <th class="px-3 py-2 font-medium">
                  單位
                </th>
              </tr>
            </thead>
            <tbody class="divide-y divide-gray-100">
              <tr
                v-for="item in venue.equipment"
                :key="item.id"
              >
                <td class="px-3 py-2 font-medium text-gray-800">
                  {{ item.name }}
                </td>
                <td class="px-3 py-2 text-gray-600">
                  {{ item.dimensions || '-' }}
                </td>
                <td class="px-3 py-2 text-right text-gray-700">
                  {{ item.quantity }}
                </td>
                <td class="px-3 py-2 text-gray-600">
                  {{ item.unit || '-' }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <p
          v-else
          class="px-4 py-4 text-sm text-gray-500"
        >
          此場地目前沒有設備資料
        </p>
      </div>
    </div>

    <p
      v-else-if="status !== 'pending'"
      class="py-6 text-center text-sm text-gray-500"
    >
      尚無申請場地資料
    </p>

    <div class="mt-4 text-xs text-gray-400">
      共 {{ venues.length }} 個場地 · {{ totalEquipmentCount }} 筆設備
    </div>
  </section>
</template>
