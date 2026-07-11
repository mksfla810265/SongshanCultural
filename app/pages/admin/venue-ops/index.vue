<script setup lang="ts">
import dayjs from 'dayjs'
import { getVenueNames } from '~~/shared/constants/venues'
import type { Role } from '~~/shared/constants/roles'

definePageMeta({ layout: 'admin' })

interface StaffUser {
  id: string
  name: string
  account: string
  email?: string | null
  role: Role
}

interface ActivityAssignment {
  id: string
  assignee: StaffUser
  assigner?: StaffUser | null
  assignedAt?: string
}

interface ActivityAttachment {
  id: string
  fileId?: string
  section: string
  label: string
  name: string
  filename?: string
  size?: number
  mimeType?: string
  missing?: boolean
}

interface VenueOpsActivity {
  id: string
  activityName?: string
  organizationName?: string
  venueIds?: string[]
  venueName?: string
  moveInStartDate?: string
  moveInEndDate?: string
  activityStartDate?: string
  activityEndDate?: string
  moveOutStartDate?: string
  moveOutEndDate?: string
  primaryContact?: {
    name?: string
    phone?: string
    email?: string
  }
  businessContacts?: PersonnelEntry[] | null
  activityType?: string
  admissionType?: string
  activityDescription?: string
  assignments?: ActivityAssignment[]
  attachments?: ActivityAttachment[]
}

interface PersonnelEntry {
  name?: string | null
  phone?: string | null
  responsibility?: string | null
}

const today = dayjs().format('YYYY-MM-DD')
const route = useRoute()
const router = useRouter()
const initialDate = routeDate(route.query.date) || today
const centerDate = ref(initialDate)
const selectedDate = ref(initialDate)
const selectedOrganizationNames = ref<string[]>([])
const slideDirection = ref<'left' | 'right'>('right')

const venueOpsSections = [
  { key: 'handover', label: '點交點回', icon: 'ClipboardCheck' },
  { key: 'power', label: '用電確認', icon: 'Zap' },
  { key: 'safety', label: '安全檢查', icon: 'ShieldCheck' },
  { key: 'equipment', label: '借用單', icon: 'Package' },
  { key: 'garbage', label: '垃圾袋追加', icon: 'Trash2' },
  { key: 'violation', label: '違規紀錄', icon: 'AlertTriangle' },
  { key: 'meeting', label: '協調會議紀錄', icon: 'MessageSquare' },
]

const { data: rawActivities, status, error } = useFetch<VenueOpsActivity[]>('/api/admin/venue-ops/activities', {
  query: computed(() => ({ date: selectedDate.value })),
  watch: [selectedDate],
  default: () => [],
})

const visibleDates = computed(() =>
  Array.from({ length: 7 }, (_, index) => dayjs(centerDate.value).add(index - 3, 'day')),
)

const weekStartDate = computed(() => visibleDates.value[0].format('YYYY-MM-DD'))
const weekEndDate = computed(() => visibleDates.value[6].format('YYYY-MM-DD'))
const selectedDateTitle = computed(() => dayjs(selectedDate.value).format('YYYY/MM/DD'))

const availableOrganizationOptions = computed(() => {
  const options = new Map<string, string>()
  for (const activity of rawActivities.value) {
    const organizationName = activity.organizationName?.trim()
    if (organizationName) {
      const activityName = activity.activityName?.trim() || '未命名活動'
      options.set(organizationName, `${activityName}(${organizationName})`)
    }
  }
  return Array.from(options, ([name, label]) => ({ name, label }))
    .sort((a, b) => a.label.localeCompare(b.label, 'zh-Hant'))
})

const availableOrganizationNames = computed(() => availableOrganizationOptions.value.map(option => option.name))

const allOrganizationsSelected = computed(() =>
  availableOrganizationNames.value.length > 0
  && availableOrganizationNames.value.every(organizationName => selectedOrganizationNames.value.includes(organizationName)),
)

const activities = computed(() => {
  if (selectedOrganizationNames.value.length === 0) return []

  return rawActivities.value.filter(activity =>
    selectedOrganizationNames.value.includes(activity.organizationName?.trim() || ''),
  )
})

const currentActivityCount = computed(() => activities.value.length)

watch(selectedDate, (date) => {
  if (routeDate(route.query.date) === date) return

  router.replace({
    query: {
      ...route.query,
      date,
    },
  })
})

watch(
  () => route.query.date,
  (date) => {
    const nextDate = routeDate(date)
    if (!nextDate || nextDate === selectedDate.value) return

    selectedDate.value = nextDate
    centerDate.value = nextDate
  },
)

watch(availableOrganizationNames, (organizationNames) => {
  selectedOrganizationNames.value = [...organizationNames]
}, { immediate: true })

const { data: activityCounts } = useAsyncData<Record<string, number>>(
  'venue-ops-activity-counts',
  async () => {
    const entries = await Promise.all(
      visibleDates.value.map(async (date) => {
        const dateText = date.format('YYYY-MM-DD')
        const items = await $fetch<VenueOpsActivity[]>('/api/admin/venue-ops/activities', {
          query: { date: dateText },
        })

        return [dateText, items.length] as const
      }),
    )

    return Object.fromEntries(entries)
  },
  {
    watch: [centerDate],
    default: () => ({}),
  },
)

function weekdayLabel(date: dayjs.Dayjs) {
  return ['日', '一', '二', '三', '四', '五', '六'][date.day()]
}

function routeDate(value: unknown) {
  const dateText = Array.isArray(value) ? value[0] : value
  if (typeof dateText !== 'string') return null
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateText)) return null
  const date = dayjs(dateText)
  return date.isValid() && date.format('YYYY-MM-DD') === dateText ? dateText : null
}

function selectDate(date: dayjs.Dayjs) {
  selectedDate.value = date.format('YYYY-MM-DD')
}

function shiftWeek(days: number) {
  slideDirection.value = days > 0 ? 'right' : 'left'
  const selectedOffset = Math.max(
    -3,
    Math.min(3, dayjs(selectedDate.value).diff(dayjs(centerDate.value), 'day')),
  )
  const nextCenter = dayjs(centerDate.value).add(days, 'day')
  centerDate.value = nextCenter.format('YYYY-MM-DD')
  selectedDate.value = nextCenter.add(selectedOffset, 'day').format('YYYY-MM-DD')
}

function activityCount(date: dayjs.Dayjs) {
  return activityCounts.value?.[date.format('YYYY-MM-DD')] || 0
}

function toggleOrganization(organizationName: string) {
  if (selectedOrganizationNames.value.includes(organizationName)) {
    selectedOrganizationNames.value = selectedOrganizationNames.value.filter(name => name !== organizationName)
    return
  }

  selectedOrganizationNames.value = [...selectedOrganizationNames.value, organizationName]
}

function toggleAllOrganizations() {
  selectedOrganizationNames.value = allOrganizationsSelected.value ? [] : [...availableOrganizationNames.value]
}

function venueText(activity: VenueOpsActivity) {
  if (activity.venueName) return activity.venueName
  const names = getVenueNames(activity.venueIds || [])
  return names.length ? names.join('、') : '-'
}

function normalizeContactRows(entries?: PersonnelEntry[] | null) {
  return (entries ?? [])
    .map((entry) => ({
      name: entry?.name?.trim() ?? '',
      phone: entry?.phone?.trim() ?? '',
      responsibility: entry?.responsibility?.trim() ?? '',
    }))
    .filter((entry) => entry.name || entry.phone || entry.responsibility)
}

function primaryContactNameText(activity: VenueOpsActivity) {
  const names = normalizeContactRows(activity.businessContacts)
    .map(person => person.name)
    .filter(Boolean)

  if (names.length) return names.join('、')

  return activity.primaryContact?.name || '-'
}

function primaryContactPhoneText(activity: VenueOpsActivity) {
  const phones = normalizeContactRows(activity.businessContacts)
    .map(person => person.phone)
    .filter(Boolean)

  if (phones.length) return phones.join('、')

  return activity.primaryContact?.phone || '-'
}

function assignerText(activity: VenueOpsActivity) {
  const assignment = activity.assignments?.find((item) => item.assigner)
  return assignment?.assigner?.name ? `由 ${assignment.assigner.name} 指派` : ''
}

function formatSize(bytes?: number) {
  if (!bytes) return ''
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function downloadUrl(attachment: ActivityAttachment) {
  return `/api/files/${attachment.fileId || attachment.id}/download`
}
</script>

<template>
  <div class="space-y-6">
    <div>
      <div class="flex flex-wrap items-center gap-3">
        <h1 class="text-2xl font-semibold text-gray-900">場務活動查詢</h1>
        <span class="inline-flex items-center gap-1 rounded-full bg-teal-50 px-3 py-1 text-sm font-semibold text-teal-700 ring-1 ring-teal-100">
          <LucideCalendarCheck class="h-4 w-4" />
          {{ currentActivityCount }}
        </span>
      </div>
      <p class="mt-1 text-sm text-gray-500">依日期與活動單位檢視每日場務活動資料</p>
    </div>

    <div class="rounded-lg border border-gray-200 bg-white p-4 shadow-sm">
      <div class="grid grid-cols-[auto_1fr_auto] items-center gap-3">
        <button
          type="button"
          class="inline-flex h-10 w-10 items-center justify-center rounded-md border border-gray-200 text-gray-600 hover:border-teal-300 hover:text-teal-700"
          title="往前七天"
          @click="shiftWeek(-7)"
        >
          <LucideChevronLeft class="h-5 w-5" />
        </button>

        <div class="overflow-x-auto overflow-y-hidden">
          <Transition :name="slideDirection === 'right' ? 'week-slide-right' : 'week-slide-left'" mode="out-in">
            <div :key="centerDate" class="grid min-w-[28rem] grid-cols-7 gap-2">
              <button
                v-for="date in visibleDates"
                :key="date.format('YYYY-MM-DD')"
                type="button"
                class="relative min-h-16 rounded-md border px-2 py-2 text-center transition-colors"
                :class="[
                  selectedDate === date.format('YYYY-MM-DD')
                    ? 'border-teal-600 bg-teal-50 text-teal-800'
                    : 'border-gray-200 bg-white text-gray-700 hover:border-teal-300',
                  date.format('YYYY-MM-DD') === today ? 'ring-1 ring-teal-200' : '',
                ]"
                @click="selectDate(date)"
              >
                <span
                  class="absolute right-1.5 top-1.5 min-w-5 rounded-full px-1.5 py-0.5 text-[11px] font-semibold leading-4"
                  :class="activityCount(date) > 0 ? 'bg-teal-700 text-white' : 'bg-gray-100 text-gray-400'"
                >
                  {{ activityCount(date) }}
                </span>
                <span class="block text-xs">週{{ weekdayLabel(date) }}</span>
                <span class="mt-1 block text-sm font-semibold">{{ date.format('MM/DD') }}</span>
                <span v-if="date.format('YYYY-MM-DD') === today" class="mt-1 block text-[11px] text-teal-700">今天</span>
              </button>
            </div>
          </Transition>
        </div>

        <button
          type="button"
          class="inline-flex h-10 w-10 items-center justify-center rounded-md border border-gray-200 text-gray-600 hover:border-teal-300 hover:text-teal-700"
          title="往後七天"
          @click="shiftWeek(7)"
        >
          <LucideChevronRight class="h-5 w-5" />
        </button>
      </div>

      <fieldset class="mt-4 space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <legend class="text-sm font-medium text-gray-700">活動單位</legend>
          <label
            v-if="availableOrganizationNames.length"
            class="flex w-fit cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm transition-colors"
            :class="allOrganizationsSelected
              ? 'border-teal-500 bg-teal-50 text-teal-700'
              : 'border-gray-200 text-gray-600 hover:border-gray-300'"
          >
            <input
              type="checkbox"
              :checked="allOrganizationsSelected"
              class="rounded border-gray-300 text-teal-600 focus:ring-teal-500"
              @change="toggleAllOrganizations"
            >
            全選
          </label>
        </div>

        <div v-if="availableOrganizationNames.length === 0" class="rounded-lg border-2 border-dashed border-gray-200 py-6 text-center text-sm text-gray-500">
          當天沒有可篩選的活動單位
        </div>

        <div v-else class="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          <label
            v-for="option in availableOrganizationOptions"
            :key="option.name"
            class="flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm transition-colors"
            :class="selectedOrganizationNames.includes(option.name)
              ? 'border-teal-500 bg-teal-50 text-teal-700'
              : 'border-gray-200 hover:border-gray-300'"
          >
            <input
              type="checkbox"
              :value="option.name"
              :checked="selectedOrganizationNames.includes(option.name)"
              class="rounded border-gray-300 text-teal-600 focus:ring-teal-500"
              @change="toggleOrganization(option.name)"
            >
            {{ option.label }}
          </label>
        </div>
      </fieldset>
    </div>

    <div class="flex items-center justify-between">
      <h2 class="text-lg font-semibold text-gray-900">{{ selectedDateTitle }} 場務活動</h2>
      <span class="text-sm text-gray-500">共 {{ activities.length }} 件</span>
    </div>

    <p v-if="error" class="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
      活動資料載入失敗
    </p>

    <div v-if="status === 'pending'" class="flex justify-center py-12">
      <LucideLoader2 class="h-8 w-8 animate-spin text-teal-700" />
    </div>

    <div v-else-if="activities.length > 0" class="space-y-4">
      <div
        v-for="activity in activities"
        :key="activity.id"
        class="rounded-lg border border-gray-200 bg-white shadow-sm"
      >
        <div class="border-b border-gray-100 p-5">
          <div class="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <h3 class="font-semibold text-gray-900">{{ activity.activityName || '未命名活動' }}</h3>
              <p class="mt-1 text-sm text-gray-500">{{ activity.organizationName || '-' }}</p>
            </div>
            <div class="flex flex-col items-start gap-1 sm:items-end">
              <span class="inline-flex w-fit rounded-md bg-gray-50 px-2.5 py-1 text-xs font-medium text-gray-600">
                #{{ activity.id }}
              </span>
              <span v-if="assignerText(activity)" class="text-xs text-gray-500">
                {{ assignerText(activity) }}
              </span>
              <NuxtLink
                :to="{ path: `/admin/venue-ops/${activity.id}`, query: { date: selectedDate } }"
                class="mt-2 inline-flex items-center gap-1.5 rounded-md bg-teal-700 px-3 py-2 text-sm font-medium text-white hover:bg-teal-800"
              >
                <LucideExternalLink class="h-4 w-4" />
                查看詳情
              </NuxtLink>
            </div>
          </div>
        </div>

        <div class="grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <span class="text-xs text-gray-400">活動日期</span>
            <p class="text-sm font-medium text-gray-700">{{ activity.activityStartDate || '-' }} ~ {{ activity.activityEndDate || '-' }}</p>
          </div>
          <div>
            <span class="text-xs text-gray-400">進場日期</span>
            <p class="text-sm font-medium text-gray-700">{{ activity.moveInStartDate || '-' }} ~ {{ activity.moveInEndDate || '-' }}</p>
          </div>
          <div>
            <span class="text-xs text-gray-400">退場日期</span>
            <p class="text-sm font-medium text-gray-700">{{ activity.moveOutStartDate || '-' }} ~ {{ activity.moveOutEndDate || '-' }}</p>
          </div>
          <div>
            <span class="text-xs text-gray-400">使用場地</span>
            <p class="text-sm font-medium text-gray-700">{{ venueText(activity) }}</p>
          </div>
          <div>
            <span class="text-xs text-gray-400">主要聯絡人</span>
            <p class="text-sm font-medium text-gray-700">{{ primaryContactNameText(activity) }}</p>
          </div>
          <div>
            <span class="text-xs text-gray-400">聯絡電話</span>
            <p class="text-sm font-medium text-gray-700">{{ primaryContactPhoneText(activity) }}</p>
          </div>
        </div>

        <div class="border-t border-gray-100 px-5 py-4">
          <div class="mb-3 flex items-center gap-2 text-sm font-medium text-gray-800">
            <LucidePaperclip class="h-4 w-4 text-teal-700" />
            附件
          </div>

          <div v-if="activity.attachments?.length" class="grid gap-2 lg:grid-cols-2">
            <div
              v-for="attachment in activity.attachments"
              :key="`${attachment.label}-${attachment.id}`"
              class="flex items-center justify-between gap-3 rounded-md border border-gray-200 px-3 py-2"
            >
              <div class="min-w-0">
                <p class="truncate text-sm font-medium text-gray-800">
                  {{ attachment.label }}：{{ attachment.name }}
                </p>
                <p class="mt-0.5 text-xs text-gray-500">
                  {{ attachment.section }}
                  <span v-if="formatSize(attachment.size)"> · {{ formatSize(attachment.size) }}</span>
                  <span v-if="attachment.missing" class="text-red-600"> · 檔案不存在</span>
                </p>
              </div>

              <a
                v-if="!attachment.missing"
                :href="downloadUrl(attachment)"
                :download="attachment.name"
                class="inline-flex shrink-0 items-center gap-1 rounded-md border border-gray-200 px-2.5 py-1.5 text-xs font-medium text-gray-700 hover:border-teal-300 hover:text-teal-700"
              >
                <LucideDownload class="h-3.5 w-3.5" />
                下載
              </a>
            </div>
          </div>

          <p v-else class="text-sm text-gray-500">尚無附件</p>
        </div>

        <div class="border-t border-gray-100 px-5 py-4">
          <div class="mb-3 flex items-center gap-2 text-sm font-medium text-gray-800">
            <LucideSettings class="h-4 w-4 text-teal-700" />
            操作
          </div>

          <div class="flex flex-wrap gap-2">
            <NuxtLink
              v-for="section in venueOpsSections"
              :key="section.key"
              :to="`/admin/venue-ops/${activity.id}/${section.key}`"
              class="inline-flex items-center gap-1.5 rounded-md border border-gray-200 bg-gray-50 px-3 py-2 text-sm font-medium text-gray-700 hover:border-teal-300 hover:text-teal-700"
            >
              <component :is="`Lucide${section.icon}`" class="h-4 w-4" />
              {{ section.label }}
            </NuxtLink>
          </div>
        </div>
      </div>
    </div>

    <div v-else class="rounded-lg border-2 border-dashed border-gray-200 p-12 text-center">
      <LucideCalendarX class="mx-auto h-12 w-12 text-gray-300" />
      <p class="mt-4 text-gray-500">該日期沒有場務活動</p>
    </div>
  </div>
</template>

<style scoped>
.week-slide-right-enter-active,
.week-slide-right-leave-active,
.week-slide-left-enter-active,
.week-slide-left-leave-active {
  transition: opacity 180ms ease, transform 220ms ease;
}

.week-slide-right-enter-from {
  opacity: 0;
  transform: translateX(24px);
}

.week-slide-right-leave-to {
  opacity: 0;
  transform: translateX(-24px);
}

.week-slide-left-enter-from {
  opacity: 0;
  transform: translateX(-24px);
}

.week-slide-left-leave-to {
  opacity: 0;
  transform: translateX(24px);
}
</style>
