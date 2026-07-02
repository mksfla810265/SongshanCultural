<script setup lang="ts">
import { getVenueNames } from '~~/shared/constants/venues'

definePageMeta({ layout: 'admin' })

interface ActivityDetail {
  id: string
  activityName?: string
  organizationName?: string
  venueId?: string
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
  secondaryContact?: {
    name?: string
    phone?: string
    email?: string
  }
  secondaryContacts?: Array<{
    name?: string
    phone?: string
  }>
  activityType?: string
  admissionType?: string
  activityDescription?: string
  status?: string
  vehicle?: {
    licensePlates?: Array<string | {
      plateNumber?: string
      name?: string
    }>
  }
  licensePlates?: Array<string | {
    plateNumber?: string
    name?: string
  }>
}

type LicensePlateSource = Array<string | {
  plateNumber?: string
  name?: string
}>

interface VehicleSection {
  licensePlates?: LicensePlateSource
}

interface VehicleSectionPayload extends VehicleSection {
  vehicle?: VehicleSection
  data?: VehicleSection | {
    vehicle?: VehicleSection
  }
}

const route = useRoute()
const { can } = usePermission()
const activityId = computed(() => route.params.activityId as string)
const canUseVenueOpsTools = computed(() => can('write', 'venue-ops'))

const { data: activity, status, error } = useFetch<ActivityDetail>(
  computed(() => `/api/admin/venue-ops/activities/${activityId.value}`),
)

const { data: vehicleSection } = useFetch<VehicleSectionPayload>(
  computed(() => `/api/applications/${activityId.value}/vehicle`),
)

const sections = [
  { key: 'handover', label: '點交 點回', icon: 'ClipboardCheck', description: '場地點交與點回確認簽名' },
  { key: 'power', label: '用電確認', icon: 'Zap', description: '用電設備與電力需求檢核' },
  { key: 'safety', label: '安全檢查', icon: 'ShieldCheck', description: '消防安全與現場動線檢核' },
  { key: 'equipment', label: '設備物品', icon: 'Package', description: '設備借用、物品數量與狀態紀錄' },
  { key: 'garbage', label: '垃圾袋追加', icon: 'Trash2', description: '追加垃圾袋與費用紀錄' },
  { key: 'violation', label: '違規紀錄', icon: 'AlertTriangle', description: '現場違規或異常事項紀錄' },
  { key: 'meeting', label: '協調會議紀錄', icon: 'MessageSquare', description: '協調會議與後續追蹤事項' },
]

const venueText = computed(() => {
  if (activity.value?.venueName) return activity.value.venueName
  const names = getVenueNames(activity.value?.venueIds || [])
  return names.length ? names.join('、') : '-'
})

const backupContacts = computed(() => {
  if (activity.value?.secondaryContacts?.length) return activity.value.secondaryContacts
  return activity.value?.secondaryContact ? [activity.value.secondaryContact] : []
})

const licensePlateRows = computed(() => normalizeLicensePlates(getLicensePlateSource()))

const hasLicensePlates = computed(() => licensePlateRows.value.length > 0)

function dateRange(start?: string, end?: string) {
  if (!start && !end) return '-'
  return `${start || '-'} ~ ${end || '-'}`
}

function getLicensePlateSource(): LicensePlateSource | undefined {
  const vehiclePayload = vehicleSection.value
  const vehicleData = vehiclePayload?.data

  return activity.value?.vehicle?.licensePlates
    ?? activity.value?.licensePlates
    ?? vehiclePayload?.licensePlates
    ?? vehiclePayload?.vehicle?.licensePlates
    ?? vehicleData?.licensePlates
    ?? vehicleData?.vehicle?.licensePlates
}

function normalizeLicensePlates(value: LicensePlateSource | undefined) {
  if (!Array.isArray(value)) return []

  return value
    .map((item) => {
      if (typeof item === 'string') return item.trim()
      return item?.plateNumber?.trim() ?? ''
    })
    .filter(Boolean)
}

function csvCell(value: string) {
  return `"${value.replace(/"/g, '""')}"`
}

function downloadLicensePlates() {
  if (!hasLicensePlates.value || import.meta.server) return

  const rows = [
    ['car_plate_number'],
    ...licensePlateRows.value.map(plate => [plate]),
  ]
  const csv = `\uFEFF${rows.map(row => row.map(csvCell).join(',')).join('\r\n')}\r\n`
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  const filenameParts = [
    activity.value?.organizationName,
    activity.value?.activityName,
    'car_plates',
  ].filter(Boolean)

  link.href = url
  link.download = `${filenameParts.join('_').replace(/[\\/:*?"<>|]/g, '_')}.csv`
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}
</script>

<template>
  <div class="space-y-6">
    <div v-if="status === 'pending'" class="flex justify-center py-12">
      <LucideLoader2 class="h-8 w-8 animate-spin text-teal-700" />
    </div>

    <p v-else-if="error" class="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
      活動詳情載入失敗
    </p>

    <template v-else-if="activity">
      <div>
        <div class="mb-3 flex flex-wrap gap-2">
          <NuxtLink to="/admin/operations" class="inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-700">
            <LucideArrowLeft class="h-4 w-4" />
            返回被指派活動
          </NuxtLink>
          <NuxtLink to="/admin/venue-ops" class="inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-700">
            <LucideSearch class="h-4 w-4" />
            場務活動查詢
          </NuxtLink>
        </div>

        <div class="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h1 class="text-2xl font-bold text-gray-900">{{ activity.activityName || '未命名活動' }}</h1>
            <p class="mt-1 text-sm text-gray-500">{{ activity.organizationName || '-' }} · {{ venueText }}</p>
          </div>
          <span class="inline-flex w-fit rounded-md bg-gray-50 px-2.5 py-1 text-xs font-medium text-gray-600">
            #{{ activity.id }}
          </span>
        </div>
      </div>

      <section class="rounded-lg border border-gray-200 bg-white p-5 shadow-sm">
        <h2 class="mb-4 text-base font-semibold text-gray-900">活動資訊</h2>
        <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <span class="text-xs text-gray-400">活動日期</span>
            <p class="text-sm font-medium text-gray-700">{{ dateRange(activity.activityStartDate, activity.activityEndDate) }}</p>
          </div>
          <div>
            <span class="text-xs text-gray-400">進場日期</span>
            <p class="text-sm font-medium text-gray-700">{{ dateRange(activity.moveInStartDate, activity.moveInEndDate) }}</p>
          </div>
          <div>
            <span class="text-xs text-gray-400">退場日期</span>
            <p class="text-sm font-medium text-gray-700">{{ dateRange(activity.moveOutStartDate, activity.moveOutEndDate) }}</p>
          </div>
          <div>
            <span class="text-xs text-gray-400">使用場地</span>
            <p class="text-sm font-medium text-gray-700">{{ venueText }}</p>
          </div>
          <div>
            <span class="text-xs text-gray-400">活動類型</span>
            <p class="text-sm font-medium text-gray-700">{{ activity.activityType || '-' }}</p>
          </div>
          <div>
            <span class="text-xs text-gray-400">入場方式</span>
            <p class="text-sm font-medium text-gray-700">{{ activity.admissionType || '-' }}</p>
          </div>
          <div>
            <span class="text-xs text-gray-400">狀態</span>
            <p class="text-sm font-medium text-gray-700">{{ activity.status || '-' }}</p>
          </div>
          <div>
            <span class="text-xs text-gray-400">活動編號</span>
            <p class="text-sm font-medium text-gray-700">#{{ activity.id }}</p>
          </div>
          <div class="sm:col-span-2 lg:col-span-4">
            <span class="text-xs text-gray-400">活動說明</span>
            <p class="mt-1 whitespace-pre-line text-sm text-gray-700">{{ activity.activityDescription || '-' }}</p>
          </div>
        </div>
      </section>

      <section class="rounded-lg border border-gray-200 bg-white p-5 shadow-sm">
        <h2 class="mb-4 text-base font-semibold text-gray-900">聯絡資訊</h2>
        <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <span class="text-xs text-gray-400">主要聯絡人</span>
            <p class="text-sm font-medium text-gray-700">{{ activity.primaryContact?.name || '-' }}</p>
          </div>
          <div>
            <span class="text-xs text-gray-400">主要電話</span>
            <p class="text-sm font-medium text-gray-700">{{ activity.primaryContact?.phone || '-' }}</p>
          </div>
          <div class="sm:col-span-2">
            <span class="text-xs text-gray-400">備援聯絡人</span>
            <div v-if="backupContacts.length" class="mt-1 space-y-1">
              <p v-for="(contact, index) in backupContacts" :key="index" class="text-sm font-medium text-gray-700">
                {{ contact.name || '-' }} / {{ contact.phone || '-' }}
              </p>
            </div>
            <p v-else class="text-sm font-medium text-gray-700">-</p>
          </div>
        </div>
      </section>

      <section>
        <h2 class="mb-3 text-base font-semibold text-gray-900">下載項目</h2>
        <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <button
            type="button"
            class="rounded-lg border border-gray-200 bg-white p-5 text-left shadow-sm transition-all hover:border-teal-200 hover:shadow-md disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:border-gray-200 disabled:hover:shadow-sm"
            :disabled="!hasLicensePlates"
            @click="downloadLicensePlates"
          >
            <LucideDownload class="h-6 w-6 text-teal-600" />
            <h3 class="mt-3 font-semibold text-gray-900">下載車輛車牌資料</h3>
            <p class="mt-1 text-sm text-gray-500">
              {{ hasLicensePlates ? `共 ${licensePlateRows.length} 筆車牌資料` : '尚無已填寫車牌資料' }}
            </p>
          </button>
        </div>
      </section>

      <section v-if="canUseVenueOpsTools">
        <h2 class="mb-3 text-base font-semibold text-gray-900">場務操作項目</h2>
        <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <NuxtLink
            v-for="section in sections"
            :key="section.key"
            :to="`/admin/venue-ops/${activityId}/${section.key}`"
            class="rounded-lg border border-gray-200 bg-white p-5 shadow-sm transition-all hover:border-teal-200 hover:shadow-md"
          >
            <component :is="`Lucide${section.icon}`" class="h-6 w-6 text-teal-600" />
            <h3 class="mt-3 font-semibold text-gray-900">{{ section.label }}</h3>
            <p class="mt-1 text-sm text-gray-500">{{ section.description }}</p>
          </NuxtLink>
        </div>
      </section>
    </template>
  </div>
</template>
