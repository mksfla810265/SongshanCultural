<script setup lang="ts">
import { useIntervalFn } from '@vueuse/core'
import {
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogOverlay,
  DialogPortal,
  DialogRoot,
  DialogTitle,
  DialogTrigger,
  RangeCalendarCell,
  RangeCalendarCellTrigger,
  RangeCalendarGrid,
  RangeCalendarGridBody,
  RangeCalendarGridHead,
  RangeCalendarGridRow,
  RangeCalendarHeadCell,
  RangeCalendarHeader,
  RangeCalendarHeading,
  RangeCalendarNext,
  RangeCalendarPrev,
  RangeCalendarRoot,
  TabsContent,
  TabsList,
  TabsRoot,
  TabsTrigger,
  type DateRange,
} from 'radix-vue'
import { onBeforeRouteLeave } from 'vue-router'
import ActivityTimeSummary from '~/components/admin/ActivityTimeSummary.vue'
import ActivityUnitsPagination from '~/components/admin/ActivityUnitsPagination.vue'
import CaseClosurePrintDocument from '~/components/admin/CaseClosurePrintDocument.vue'
import { caseClosureReopenMessage } from '~/utils/caseClosure'
import {
  caseClosureArchiveHandlers,
  selectCaseClosureArchiveActivities,
  type CaseClosureArchiveActivity,
} from '~/utils/caseClosureArchive'
import { getVenueNames } from '~~/shared/constants/venues'
import { formatCalendarDateRange } from '~~/shared/utils/date'

definePageMeta({ layout: 'admin' })

const authStore = useAuthStore()
const notifications = useNotificationStore()
const { data: activities, status, refresh } = useFetch<CaseClosureArchiveActivity[]>('/api/admin/operations/file-download', {
  key: computed(() => `case-closure-archive:${authStore.userId}:${authStore.roles.join(',')}`),
  default: () => [],
})
const { download, progress, isDownloading, printRecord, printDocument } = useCaseClosureArchive()
const downloadPanel = useTemplateRef<HTMLElement>('downloadPanel')

onBeforeRouteLeave(() => !isDownloading.value)
watch(isDownloading, (busy) => {
  if (busy) downloadPanel.value?.focus()
}, { flush: 'post' })

const keyword = ref('')
const reopenFilter = ref('all')
const attachmentFilter = ref('all')
const page = ref(1)
const pageSize = 15
const now = ref(Date.now())
const minute = 60_000
const hour = 60 * minute
const day = 24 * hour
const attachmentWarningMs = 7 * day
const dateTimeFormatter = new Intl.DateTimeFormat('zh-TW', {
  timeZone: 'Asia/Taipei',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

type AttachmentState = 'purged' | 'overdue' | 'unknown' | 'soon' | 'retained'
const attachmentRowBackground: Partial<Record<AttachmentState, string>> = {
  purged: 'bg-linear-to-r from-rose-50 to-white',
  overdue: 'bg-linear-to-r from-rose-50 to-white',
  soon: 'bg-linear-to-r from-amber-50 to-white',
}

useIntervalFn(() => { now.value = Date.now() }, minute)

function formatDateTime(value: string | null | undefined) {
  if (!value) return '—'
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value.replaceAll('-', '/')
  const time = Date.parse(value)
  return Number.isFinite(time) ? dateTimeFormatter.format(time) : '—'
}

function getAttachmentStatus(activity: CaseClosureArchiveActivity, time: number): {
  value: AttachmentState
  label: string
  deadline?: string | null
  color: string
} {
  const deadline = activity.attachmentsPurgeAt
  const remaining = Date.parse(deadline ?? '') - time
  const purgedBeforeClose = Date.parse(activity.attachmentsPurgedAt ?? '') < Date.parse(activity.closedAt ?? '')
  if (!purgedBeforeClose && (activity.attachmentsPurged || activity.attachmentsPurgedAt)) {
    return { value: 'purged', label: '附件已清理', deadline: activity.attachmentsPurgedAt, color: 'text-rose-800' }
  }
  if (!Number.isFinite(remaining)) {
    return { value: 'unknown', label: '尚無刪除期限', deadline: null, color: 'text-gray-600' }
  }
  if (remaining <= 0) {
    return { value: 'overdue', label: '已達刪除期限', deadline, color: 'text-rose-800' }
  }

  const totalHours = Math.floor(remaining / hour)
  const days = Math.floor(remaining / day)
  const label = days ? `剩 ${days} 天 ${totalHours % 24} 小時`
    : totalHours ? `剩 ${totalHours} 小時 ${Math.floor(remaining / minute) % 60} 分鐘`
      : remaining >= minute ? `剩 ${Math.floor(remaining / minute)} 分鐘` : '剩不到 1 分鐘'

  return remaining <= attachmentWarningMs
    ? { value: 'soon', label, deadline, color: 'text-amber-900' }
    : { value: 'retained', label, deadline, color: 'text-teal-800' }
}

const closedActivities = computed(() => (activities.value ?? [])
  .filter(activity => activity.applicationStatus === 'closed' && activity.closureStatus === 'completed')
  .sort((left, right) => (Date.parse(right.closedAt ?? '') || 0) - (Date.parse(left.closedAt ?? '') || 0)),
)

const filteredRows = computed(() => {
  const term = keyword.value.trim().toLocaleLowerCase()
  return closedActivities.value.map((activity) => {
    const venues = getVenueNames(activity.venueIds ?? []).join('、') || activity.venueName || '—'
    const handlers = caseClosureArchiveHandlers(activity).join('、')
    const reopenDeadline = activity.reopenUntilAt || activity.reopenUntil
    const reopenExpired = activity.reopenState === 'expired'
      || Date.parse(activity.reopenUntilAt ?? '') < now.value
    const canReopen = !reopenExpired && activity.allowedClosureTransitions?.includes('review-manager') === true
    const reopenReason = reopenExpired ? '已過解除期限' : caseClosureReopenMessage(activity, 'completed')
    const attachment = getAttachmentStatus(activity, now.value)
    const rowBackground = attachmentRowBackground[attachment.value]
      ?? (canReopen ? '' : 'bg-linear-to-r from-slate-100 to-white')

    return { activity, venues, handlers, reopenDeadline, canReopen, reopenReason, attachment, rowBackground }
  }).filter(({ activity, venues, handlers, canReopen, attachment }) =>
    (!term || [activity.activityName, activity.organizationName, handlers, venues]
      .some(value => value?.toLocaleLowerCase().includes(term)))
    && (reopenFilter.value === 'all' || (reopenFilter.value === 'reopenable') === canReopen)
    && (attachmentFilter.value === 'all' || attachment.value === attachmentFilter.value),
  )
})

const totalPages = computed(() => Math.max(1, Math.ceil(filteredRows.value.length / pageSize)))
const pagedRows = computed(() => filteredRows.value.slice((page.value - 1) * pageSize, page.value * pageSize))

watch([keyword, reopenFilter, attachmentFilter], () => { page.value = 1 })
watch(totalPages, count => { page.value = Math.min(page.value, count) })

const dialogOpen = ref(false)
const downloadMode = ref<'range' | 'year'>('range')
const downloadOptions = [
  { value: 'range', label: '自訂區間' },
  { value: 'year', label: '年度' },
] as const
const downloadError = ref('')
const calendarRange = shallowRef<DateRange>({ start: undefined, end: undefined })
const rangeStart = shallowRef<DateRange['start']>()
const selectedYear = ref<number>()
const yearPageSize = 12
const currentYear = Number(new Intl.DateTimeFormat('en', { timeZone: 'Asia/Taipei', year: 'numeric' }).format(now.value))
const firstVisibleYear = ref(currentYear - 7)
const lastVisibleYear = computed(() => firstVisibleYear.value + yearPageSize - 1)
const yearOptions = computed(() => Array.from({ length: yearPageSize }, (_, index) => firstVisibleYear.value + index))

const selectedRange = computed(() => {
  if (downloadMode.value === 'year') {
    return selectedYear.value ? { start: `${selectedYear.value}-01-01`, end: `${selectedYear.value}-12-31` } : null
  }
  const { start, end } = calendarRange.value
  return start && end ? { start: start.toString(), end: end.toString() } : null
})
const selectedCount = computed(() => selectedRange.value && status.value === 'success'
  ? selectCaseClosureArchiveActivities(activities.value ?? [], selectedRange.value).length
  : null,
)
const canDownload = computed(() => selectedCount.value !== null && selectedCount.value > 0 && !isDownloading.value)

watch([dialogOpen, downloadMode], () => { rangeStart.value = calendarRange.value.start })
watch([downloadMode, selectedRange], () => { downloadError.value = '' })

function setDialogOpen(open: boolean) {
  if (isDownloading.value) return
  dialogOpen.value = open
  if (open) {
    downloadError.value = ''
    void refresh()
  }
}

function shiftYears(direction: -1 | 1) {
  firstVisibleYear.value = Math.max(1000, Math.min(10_000 - yearPageSize, firstVisibleYear.value + direction * yearPageSize))
}

async function submitDownload() {
  const range = selectedRange.value
  if (!range || !canDownload.value) return
  downloadError.value = ''

  try {
    const result = await download(range)
    if (!result.count) {
      downloadError.value = '所選區間沒有活動日期重疊的已結案案件。'
      void refresh()
      return
    }
    dialogOpen.value = false
    if (result.missingAttachmentCount) {
      notifications.add('warning', 'ZIP 已產生', `共打包 ${result.count} 件結案資料，${result.missingAttachmentCount} 個附件未能納入。`)
    } else {
      notifications.add('success', 'ZIP 已產生', `共打包 ${result.count} 件結案資料。`)
    }
  } catch (error) {
    downloadError.value = error instanceof Error ? error.message : '下載失敗，請稍後再試。'
  }
}
</script>

<template>
  <div class="space-y-6">
    <DialogRoot :open="dialogOpen" @update:open="setDialogOpen">
      <header class="flex flex-wrap items-center justify-between gap-3">
        <h1 class="text-2xl font-semibold text-gray-900">檔案下載</h1>
        <DialogTrigger as-child>
          <button
            type="button"
            class="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
          >
            <LucideDownload class="h-4 w-4" aria-hidden="true" />
            下載結案檔案
          </button>
        </DialogTrigger>
      </header>

      <DialogPortal>
        <DialogOverlay class="fixed inset-0 z-60" :class="isDownloading ? 'bg-gray-950/65' : 'bg-gray-950/45'" />
        <DialogContent
          class="fixed top-1/2 left-1/2 z-60 max-h-[calc(100dvh-2rem)] w-[calc(100%_-_2rem)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl bg-white shadow-xl focus:outline-none"
          :class="!isDownloading && downloadMode === 'range' ? 'max-w-3xl' : 'max-w-lg'"
        >
          <header v-if="!isDownloading" class="flex justify-between gap-4 border-b border-gray-100 px-5 py-4 sm:px-6">
            <div>
              <DialogTitle class="text-lg font-semibold text-gray-900">下載結案檔案</DialogTitle>
              <DialogDescription class="mt-1 text-sm text-gray-600">
                活動日期與所選區間重疊的結案案件，列印紀錄和附件會一併打包成 ZIP。
              </DialogDescription>
            </div>
            <DialogClose as-child>
              <button
                type="button"
                aria-label="關閉"
                class="self-start rounded-md p-2 text-gray-500 hover:bg-gray-100 hover:text-gray-800"
              >
                <LucideX class="h-5 w-5" aria-hidden="true" />
              </button>
            </DialogClose>
          </header>
          <div v-else ref="downloadPanel" tabindex="-1" class="space-y-4 px-6 py-8 text-center focus:outline-none">
            <div class="mx-auto grid size-12 place-items-center rounded-full bg-teal-50 text-teal-700">
              <LucideLoader2 class="size-6 motion-safe:animate-spin" aria-hidden="true" />
            </div>
            <div>
              <DialogTitle class="text-lg font-semibold text-gray-900">下載中，請稍候</DialogTitle>
              <DialogDescription class="mt-1 text-sm text-gray-600">請保持此頁面開啟，打包完成後會開始下載 ZIP。</DialogDescription>
            </div>
            <div class="space-y-2" role="status">
              <p class="text-sm font-medium tabular-nums text-teal-900">
                {{ progress.total ? `已打包 ${progress.completed}／${progress.total} 件` : '正在確認符合條件的案件…' }}
              </p>
              <progress
                v-if="progress.total"
                aria-label="結案檔案打包進度"
                class="h-2 w-full accent-teal-700"
                :value="progress.completed"
                :max="progress.total"
              />
            </div>
          </div>

          <form v-if="!isDownloading" class="space-y-4 px-5 py-4 sm:px-6" @submit.prevent="submitDownload">
            <TabsRoot v-model="downloadMode" class="space-y-4">
              <TabsList aria-label="下載區間選擇方式" class="grid grid-cols-2 gap-1 rounded-lg bg-gray-100 p-1">
                <TabsTrigger
                  v-for="option in downloadOptions"
                  :key="option.value"
                  :value="option.value"
                  class="rounded-md px-3 py-2 text-sm font-medium text-gray-600 focus-visible:outline-2 focus-visible:outline-teal-700 data-[state=active]:bg-white data-[state=active]:text-teal-800 data-[state=active]:shadow-sm"
                >
                  {{ option.label }}
                </TabsTrigger>
              </TabsList>

              <TabsContent value="range">
                <RangeCalendarRoot
                  v-slot="{ grid, weekDays }"
                  v-model="calendarRange"
                  locale="zh-TW"
                  calendar-label="活動日期區間"
                  :number-of-months="2"
                  fixed-weeks
                  prevent-deselect
                  class="rounded-xl border border-gray-200 px-2 py-3 sm:px-4"
                  @update:start-value="rangeStart = $event"
                >
                  <RangeCalendarHeader class="mb-2 flex items-center justify-between gap-1">
                    <div class="flex items-center">
                      <RangeCalendarPrev :prev-page="date => date.subtract({ years: 1 })" aria-label="前一年" class="calendar-nav">
                        <LucideChevronsLeft class="h-4 w-4" aria-hidden="true" />
                      </RangeCalendarPrev>
                      <RangeCalendarPrev aria-label="前一個月" class="calendar-nav">
                        <LucideChevronLeft class="h-4 w-4" aria-hidden="true" />
                      </RangeCalendarPrev>
                    </div>
                  <RangeCalendarHeading class="sr-only" />
                    <div class="flex items-center">
                      <RangeCalendarNext aria-label="下一個月" class="calendar-nav">
                        <LucideChevronRight class="h-4 w-4" aria-hidden="true" />
                      </RangeCalendarNext>
                      <RangeCalendarNext :next-page="date => date.add({ years: 1 })" aria-label="後一年" class="calendar-nav">
                        <LucideChevronsRight class="h-4 w-4" aria-hidden="true" />
                      </RangeCalendarNext>
                    </div>
                  </RangeCalendarHeader>

                  <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-6">
                    <RangeCalendarGrid v-for="month in grid" :key="month.value.toString()" class="w-full table-fixed text-center">
                      <caption class="pb-1 text-sm font-semibold text-gray-900">{{ month.value.year }} 年 {{ month.value.month }} 月</caption>
                      <RangeCalendarGridHead>
                        <RangeCalendarGridRow>
                          <RangeCalendarHeadCell v-for="weekday in weekDays" :key="weekday" class="py-2 text-xs font-medium text-gray-500">
                            {{ weekday }}
                          </RangeCalendarHeadCell>
                        </RangeCalendarGridRow>
                      </RangeCalendarGridHead>
                      <RangeCalendarGridBody>
                        <RangeCalendarGridRow v-for="week in month.rows" :key="week[0]?.toString()">
                          <RangeCalendarCell v-for="date in week" :key="date.toString()" :date="date" class="py-0.5">
                            <RangeCalendarCellTrigger :day="date" :month="month.value" class="calendar-day" />
                          </RangeCalendarCell>
                        </RangeCalendarGridRow>
                      </RangeCalendarGridBody>
                    </RangeCalendarGrid>
                  </div>
                </RangeCalendarRoot>
                <p v-if="!selectedRange" class="mt-2 text-sm text-gray-600" aria-live="polite">
                  {{ rangeStart ? '請選擇結束日。' : '請選擇開始日和結束日。' }}
                </p>
              </TabsContent>

              <TabsContent value="year">
                <fieldset class="rounded-xl border border-gray-200 p-3 sm:p-4">
                  <legend class="sr-only">選擇活動年度</legend>
                  <div class="mb-3 flex items-center justify-between">
                    <button type="button" aria-label="查看更早的年份" class="calendar-nav" :disabled="firstVisibleYear <= 1000" @click="shiftYears(-1)">
                      <LucideChevronLeft class="h-4 w-4" aria-hidden="true" />
                    </button>
                    <p class="text-sm font-semibold text-gray-900" aria-live="polite">{{ firstVisibleYear }}－{{ lastVisibleYear }}</p>
                    <button type="button" aria-label="查看之後的年份" class="calendar-nav" :disabled="lastVisibleYear >= 9999" @click="shiftYears(1)">
                      <LucideChevronRight class="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                  <div class="grid grid-cols-3 gap-2 sm:grid-cols-4">
                    <label v-for="year in yearOptions" :key="year" class="cursor-pointer">
                      <input v-model="selectedYear" name="archive-year" type="radio" :value="year" class="peer sr-only">
                      <span class="block rounded-lg border border-gray-200 px-2 py-2.5 text-center text-sm font-medium tabular-nums text-gray-700 hover:border-teal-500 hover:bg-teal-50 peer-checked:border-teal-700 peer-checked:bg-teal-700 peer-checked:text-white peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-teal-700">
                        {{ year }} 年
                      </span>
                    </label>
                  </div>
                </fieldset>
              </TabsContent>
            </TabsRoot>

            <div v-if="selectedRange" class="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-sm tabular-nums">
              <p class="font-medium text-gray-800">
                下載區間 {{ formatCalendarDateRange(selectedRange.start, selectedRange.end) }}
              </p>
              <p role="status" :class="selectedCount ? 'text-teal-800' : 'text-gray-600'">
                <template v-if="selectedCount !== null">符合條件 <strong>{{ selectedCount }}</strong> 件</template>
                <template v-else-if="status === 'error'">無法取得案件數</template>
                <template v-else>正在確認案件數…</template>
              </p>
              <button
                v-if="status === 'error'"
                type="button"
                class="font-medium text-teal-800 underline underline-offset-2"
                @click="refresh()"
              >
                重新查詢
              </button>
            </div>
            <p v-if="downloadError" role="alert" class="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800">
              {{ downloadError }}
            </p>
            <div class="flex flex-wrap justify-end gap-2 border-t border-gray-100 pt-4">
              <DialogClose as-child>
                <button type="button" class="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50">
                  取消
                </button>
              </DialogClose>
              <button
                type="submit"
                :disabled="!canDownload"
                class="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <LucideDownload class="h-4 w-4" aria-hidden="true" />
                確認下載
              </button>
            </div>
          </form>
        </DialogContent>
      </DialogPortal>
    </DialogRoot>

    <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(14rem,1fr)_auto_auto]">
      <label class="relative sm:col-span-2 lg:col-span-1">
        <span class="sr-only">搜尋結案案件</span>
        <LucideSearch class="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-gray-400" aria-hidden="true" />
        <input
          v-model="keyword"
          type="search"
          placeholder="搜尋活動、申請單位、承辦或場地"
          class="w-full rounded-lg border border-gray-300 bg-white py-2.5 pr-3 pl-9 text-sm text-gray-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-100"
        >
      </label>
      <label class="flex items-center gap-2 rounded-lg border border-gray-300 bg-white px-3 text-sm focus-within:border-teal-600">
        <span class="shrink-0 font-medium text-gray-700">解除結案</span>
        <select v-model="reopenFilter" class="w-full rounded-sm py-2.5 text-gray-800 focus-visible:outline-2 focus-visible:outline-teal-600">
          <option value="all">全部</option>
          <option value="reopenable">可解除</option>
          <option value="blocked">無法解除</option>
        </select>
      </label>
      <label class="flex items-center gap-2 rounded-lg border border-gray-300 bg-white px-3 text-sm focus-within:border-teal-600">
        <span class="shrink-0 font-medium text-gray-700">附件狀態</span>
        <select v-model="attachmentFilter" class="w-full rounded-sm py-2.5 text-gray-800 focus-visible:outline-2 focus-visible:outline-teal-600">
          <option value="all">全部</option>
          <option value="retained">保留中</option>
          <option value="soon">7 天內到期</option>
          <option value="overdue">已達刪除期限</option>
          <option value="purged">已清理</option>
          <option value="unknown">尚無刪除期限</option>
        </select>
      </label>
    </div>

    <section class="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm" aria-label="已結案案件">
      <div class="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 px-4 py-3 sm:px-5">
        <h2 class="text-sm font-semibold text-gray-900">已結案案件</h2>
        <p v-if="status === 'success'" class="text-sm text-gray-500" aria-live="polite">共 {{ filteredRows.length }} 件</p>
      </div>
      <div v-if="status === 'pending' || status === 'idle'" role="status" class="flex items-center justify-center gap-2 px-4 py-12 text-sm text-gray-600">
        <LucideLoader2 class="h-5 w-5 animate-spin text-teal-700" aria-hidden="true" />
        載入結案案件中
      </div>
      <div v-else-if="status === 'error'" class="space-y-3 px-4 py-12 text-center text-sm">
        <p class="text-rose-800" role="alert">無法載入結案案件。</p>
        <button type="button" class="rounded-lg border border-gray-300 px-3 py-2 font-medium text-gray-700 hover:bg-gray-50" @click="refresh()">
          重新載入
        </button>
      </div>
      <p v-else-if="!pagedRows.length" class="px-4 py-12 text-center text-sm text-gray-600">
        {{ closedActivities.length ? '查無符合條件的案件。' : '目前沒有已結案案件。' }}
      </p>
      <div v-else class="overflow-x-auto" role="region" aria-label="結案案件表格" tabindex="0">
        <table class="w-full min-w-3xl text-left text-sm">
          <thead class="bg-gray-50 text-gray-600">
            <tr>
              <th scope="col" class="w-[28%] px-4 py-3 font-medium sm:pl-5">活動／申請單位</th>
              <th scope="col" class="w-[22%] px-4 py-3 font-medium">活動時間</th>
              <th scope="col" class="px-4 py-3 font-medium whitespace-nowrap">結案時間</th>
              <th scope="col" class="px-4 py-3 font-medium whitespace-nowrap">解除結案</th>
              <th scope="col" class="px-4 py-3 font-medium whitespace-nowrap">附件刪除期限</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-gray-100 border-t border-gray-100 text-gray-800">
            <tr v-for="row in pagedRows" :key="row.activity.id" :class="row.rowBackground" class="align-top">
              <th scope="row" class="px-4 py-4 text-left font-normal sm:pl-5">
                <NuxtLink
                  :to="`/admin/operations/case-closure/${row.activity.id}`"
                  class="break-words font-semibold text-teal-800 underline-offset-4 hover:underline"
                >
                  {{ row.activity.activityName || '未命名活動' }}
                </NuxtLink>
                <p class="mt-1 break-words text-gray-600">{{ row.activity.organizationName || '—' }}</p>
                <p v-if="row.handlers" class="mt-1 break-words text-xs text-gray-500">
                  承辦 {{ row.handlers }}
                </p>
              </th>
              <td class="px-4 py-4">
                <p class="mb-1 break-words text-xs text-gray-600">{{ row.venues }}</p>
                <ActivityTimeSummary :basic-info="row.activity" />
              </td>
              <td class="px-4 py-4 tabular-nums">
                <time v-if="row.activity.closedAt" :datetime="row.activity.closedAt">{{ formatDateTime(row.activity.closedAt) }}</time>
                <span v-else>—</span>
              </td>
              <td class="px-4 py-4">
                <span
                  class="inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs font-medium whitespace-nowrap ring-1 ring-inset"
                  :class="row.canReopen ? 'bg-teal-50 text-teal-800 ring-teal-200' : 'bg-slate-100 text-slate-800 ring-slate-200'"
                >
                  <LucideRotateCcw v-if="row.canReopen" class="h-3 w-3" aria-hidden="true" />
                  <LucideLockKeyhole v-else class="h-3 w-3" aria-hidden="true" />
                  {{ row.canReopen ? '可解除結案' : '無法解除結案' }}
                </span>
                <p v-if="row.canReopen && row.reopenDeadline" class="mt-1.5 whitespace-nowrap text-xs text-gray-600">
                  至 <time :datetime="row.reopenDeadline">{{ formatDateTime(row.reopenDeadline) }}</time>
                </p>
                <p v-else-if="row.reopenReason && row.reopenReason !== '無法解除結案'" class="mt-1.5 text-xs text-gray-600">
                  {{ row.reopenReason }}
                </p>
              </td>
              <td class="px-4 py-4 tabular-nums">
                <p :class="row.attachment.color" class="font-semibold whitespace-nowrap">{{ row.attachment.label }}</p>
                <time v-if="row.attachment.deadline" :datetime="row.attachment.deadline" class="mt-1 block whitespace-nowrap text-xs text-gray-600">
                  {{ formatDateTime(row.attachment.deadline) }}
                </time>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <ActivityUnitsPagination :page="page" :total-pages="totalPages" aria-label="結案案件分頁" @change="page = $event" />
    </section>

    <CaseClosurePrintDocument v-if="printRecord" ref="printDocument" :record="printRecord" />
  </div>
</template>

<style scoped>
.calendar-nav {
  display: grid;
  place-items: center;
  width: 2rem;
  height: 2rem;
  color: var(--color-gray-600);
  border-radius: var(--radius-md);
}

.calendar-nav:hover:not(:disabled) {
  background-color: var(--color-gray-100);
  color: var(--color-teal-800);
}

.calendar-nav:disabled {
  opacity: 0.4;
}

.calendar-day {
  display: grid;
  min-height: 2.125rem;
  place-items: center;
  font-size: var(--text-sm);
  font-variant-numeric: tabular-nums;
  cursor: pointer;
  border-radius: var(--radius-md);
}

.calendar-day:hover,
.calendar-day[data-highlighted],
.calendar-day[data-selected] {
  color: var(--color-teal-900);
  background-color: var(--color-teal-100);
}

.calendar-day[data-selection-start],
.calendar-day[data-selection-end] {
  color: white;
  background-color: var(--color-teal-700);
  font-weight: 600;
}

.calendar-day[data-disabled],
.calendar-day[data-outside-view] {
  color: var(--color-gray-400);
  background-color: transparent;
  cursor: default;
}

.calendar-nav:focus-visible,
.calendar-day:focus-visible {
  outline: 2px solid var(--color-teal-700);
  outline-offset: 1px;
}
</style>
