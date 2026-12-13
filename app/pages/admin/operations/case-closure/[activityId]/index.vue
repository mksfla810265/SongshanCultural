<script setup lang="ts">
import ActivityTimeSummary from '~/components/admin/ActivityTimeSummary.vue'
import CaseClosureDoorAccessTable from '~/components/admin/CaseClosureDoorAccessTable.vue'
import CaseClosureTransitionDialog from '~/components/admin/CaseClosureTransitionDialog.vue'
import ChargeTotalsCards from '~/components/admin/ChargeTotalsCards.vue'
import {
  caseClosureContactLines,
  caseClosurePersonnel,
  caseClosureReopenMessage,
  closureStatusColors,
  closureStatusLabels,
  normalizeClosureStatus,
  type CaseClosureActivityInfo,
  type CaseClosurePersonnel,
  type CaseClosureReopenInfo,
  type ClosureStatus,
  type ClosureTransitionTarget,
  type LegacyClosureStatus,
} from '~/utils/caseClosure'
import { formatCaseClosurePrintNumber, prepareCaseClosureIntro } from '~/utils/caseClosurePrint'
import type { CaseClosureDoorAccessRecord } from '~/utils/doorAccess'
import { preparePrintAssets } from '~/utils/printAssets'
import { formatTwd } from '~~/shared/utils/currency'
import { formatPowerSignedAt } from '~~/shared/utils/power-signatures'

definePageMeta({ layout: 'admin' })

type SummaryTone = 'success' | 'warning' | 'danger' | 'neutral'

type CaseSummaryField = {
  label: string
  value: string
}

type CaseSummaryItem = {
  id: string
  title: string
  status: string
  tone: SummaryTone
  occurredAt?: string | null
  signature?: string | null
  signatureSavedAt?: string | null
  signatures?: { label: string; signature: string | null; savedAt?: string | null }[]
  doorAccess?: CaseClosureDoorAccessRecord
  photoFileIds?: string[]
  missingPhotoFileIds?: string[]
  fields: CaseSummaryField[]
}

type CaseSummarySection = {
  key: string
  label: string
  count: number
  hasData?: boolean
  items: CaseSummaryItem[]
  fields?: CaseSummaryField[]
  chargeTotals?: {
    purchaseQuantity: number
    returnQuantity: number
    purchaseAmount: number
    returnAmount: number
  }
}

type ClosureHistoryItem = {
  id: string
  action: 'started' | 'submitted' | 'returned' | 'completed' | 'reopened' | string
  label: string
  description?: string | null
  fromStatus?: ClosureStatus | null
  toStatus?: ClosureStatus | null
  actorName?: string | null
  actorRole?: string | null
  note?: string | null
  occurredAt?: string | null
}

interface CaseClosureDetail extends CaseClosurePersonnel, CaseClosureActivityInfo, CaseClosureReopenInfo {
  activityId: string
  activityName?: string
  organizationName?: string
  closureDueDate?: string
  closureStatus: ClosureStatus | LegacyClosureStatus
  caseSummary?: CaseSummarySection[]
  closureHistory?: ClosureHistoryItem[]
  attachmentsPurged?: boolean
  attachmentsPurgeMessage?: string | null
}

interface PrintableClosureRecord extends CaseClosurePersonnel {
  activity: CaseClosureActivityInfo & {
    id: string
    name?: string | null
    organizationName?: string | null
  }
  garbageBags: {
    purchased: number
    returned: number
    used: number
  }
  caseSummary?: CaseSummarySection[]
  closure: {
    status: ClosureStatus
    evaluationNotes?: string | null
    recordedAt?: string | null
    history: ClosureHistoryItem[]
  }
}

const route = useRoute()
const activityId = computed(() => route.params.activityId as string)
const authStore = useAuthStore()
const notificationStore = useNotificationStore()
const selectedActivity = ref<ClosureTransitionTarget | null>(null)
const printRecord = shallowRef<PrintableClosureRecord | null>(null)
const printRequest = shallowRef<AbortController | null>(null)
const printing = computed(() => printRequest.value !== null)

watch(activityId, () => {
  selectedActivity.value = null
  printRequest.value?.abort()
  printRequest.value = null
  printRecord.value = null
}, { flush: 'sync' })
onScopeDispose(() => printRequest.value?.abort())

const canPrint = computed(() =>
  authStore.roles.some(role => role === 'operations_manager' || role === 'admin'),
)

const { data: caseData, status, refresh } = useFetch<CaseClosureDetail>(
  computed(() => `/api/admin/operations/case-closure/${activityId.value}`),
)
const printSummary = computed(() => printRecord.value?.caseSummary ?? caseData.value?.caseSummary ?? [])
const printableSections = computed(() => printSummary.value.filter(section =>
  section.hasData ?? (section.count > 0 || section.items.length > 0),
))
const printCharges = computed(() => printSummary.value.find(section => section.key === 'charges'))
const hasGarbageBagRecords = computed(() => {
  const bags = printRecord.value?.garbageBags
  return Boolean(printCharges.value?.count || bags?.purchased || bags?.returned || bags?.used)
})
const printGarbageBagAmount = computed(() => {
  const totals = printCharges.value?.chargeTotals
  return totals ? totals.purchaseAmount - totals.returnAmount : null
})
const sectionIcons: Record<string, string> = {
  handover: 'LucideClipboardCheck',
  power: 'LucideZap',
  doorAccess: 'LucideDoorOpen',
  safety: 'LucideShieldCheck',
  equipment: 'LucidePackage',
  charges: 'LucideReceipt',
  violations: 'LucideFileWarning',
  anomalies: 'LucideMessageSquareWarning',
  meetings: 'LucideMessageSquare',
}

const toneClasses: Record<SummaryTone, string> = {
  success: 'bg-emerald-50 text-emerald-700 ring-emerald-100',
  warning: 'bg-amber-50 text-amber-700 ring-amber-100',
  danger: 'bg-red-50 text-red-700 ring-red-100',
  neutral: 'bg-gray-100 text-gray-600 ring-gray-200',
}

const historyIconClasses: Record<string, string> = {
  started: 'bg-teal-100 text-teal-700',
  submitted: 'bg-blue-100 text-blue-700',
  returned: 'bg-amber-100 text-amber-700',
  completed: 'bg-emerald-100 text-emerald-700',
  reopened: 'bg-violet-100 text-violet-700',
}

const actorRoleLabels: Record<string, string> = {
  operations_staff: '承辦人員',
  operations_manager: '管理人',
  operations: '維運人員',
  admin: '總管理員',
  super_admin: '系統管理員',
}

const summaryItems = computed(() => {
  const item = caseData.value

  return [
    { label: '活動名稱', value: item?.activityName },
    { label: '活動單位', value: item?.organizationName },
  ]
})

const normalizedClosureStatus = computed<ClosureStatus>(() =>
  normalizeClosureStatus(caseData.value?.closureStatus) ?? 'pending',
)
const reopenMessage = computed(() =>
  caseData.value ? caseClosureReopenMessage(caseData.value, normalizedClosureStatus.value) : null,
)
const transitionActivity = computed<ClosureTransitionTarget | null>(() => {
  const detail = caseData.value
  if (!detail?.allowedClosureTransitions?.length) return null

  return {
    id: activityId.value,
    activityName: detail.activityName,
    closureStatus: normalizedClosureStatus.value,
    allowedClosureTransitions: detail.allowedClosureTransitions,
    reopenUntil: detail.reopenUntil,
    reopenUntilAt: detail.reopenUntilAt,
  }
})

function formatDateTime(value?: string | null): string {
  if (!value) {
    return '未填寫'
  }

  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return value.replaceAll('-', '/')
  }

  const date = new Date(value)
  if (Number.isNaN(date.getTime())) {
    return value
  }

  return new Intl.DateTimeFormat('zh-TW', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(date)
}

function displayFieldValue(value: string): string {
  return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(value)
    ? formatDateTime(value)
    : value
}

function summaryPhotoUrl(fileId: string) {
  return `/api/files/${encodeURIComponent(fileId)}/view`
}

function historyIcon(action: string) {
  return {
    started: 'LucideFlag',
    submitted: 'LucideSend',
    returned: 'LucideUndo2',
    completed: 'LucideBadgeCheck',
    reopened: 'LucideRotateCcw',
  }[action] || 'LucideCircle'
}

function historyDescription(history: ClosureHistoryItem): string {
  if (history.description) {
    return history.description
  }

  return {
    started: '案件進入結案作業流程。',
    submitted: '承辦人員已完成彙整，送交管理人審核。',
    returned: '管理人將案件退回承辦人員處理。',
    completed: '案件已完成審核並正式結案。',
    reopened: '已解除結案，案件回到管理人階段。',
  }[history.action] || '結案作業狀態已更新。'
}

function historyStatusLabel(status?: ClosureStatus | null): string {
  return status ? closureStatusLabels[status] || status : '未設定'
}

function actorText(history: ClosureHistoryItem): string {
  const role = history.actorRole ? actorRoleLabels[history.actorRole] || history.actorRole : ''
  return [history.actorName, role].filter(Boolean).join('｜') || '未記錄操作人員'
}

async function printClosureRecord() {
  if (!canPrint.value || printing.value) return

  const request = new AbortController()
  printRequest.value = request
  const { signal } = request
  try {
    const record = await $fetch<PrintableClosureRecord>(
      `/api/admin/operations/case-closure/${activityId.value}/print`,
      { signal },
    )
    if (signal.aborted) return

    printRecord.value = record
    await nextTick()
    if (signal.aborted) return

    const printArea = document.getElementById('case-closure-print-area')
    await preparePrintAssets(printArea)
    if (signal.aborted) return

    prepareCaseClosureIntro(printArea)
    window.print()
  } catch (error: any) {
    if (signal.aborted) return

    notificationStore.add(
      'error',
      '列印失敗',
      error?.data?.message || '無法取得結案列印資料，請稍後再試。',
      4000,
    )
  } finally {
    if (printRequest.value === request) printRequest.value = null
  }
}

</script>

<template>
  <div>
    <div v-if="status === 'pending'" class="flex justify-center py-12">
      <LucideLoader2 class="h-8 w-8 animate-spin text-teal-700" />
    </div>

    <template v-else-if="caseData">
      <div class="mb-6">
        <NuxtLink to="/admin/operations/case-closure" class="mb-2 inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-700">
          <LucideArrowLeft class="h-4 w-4" />
          返回結案列表
        </NuxtLink>
        <div class="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h1 class="text-2xl font-bold text-gray-900">結案資訊</h1>
            <p class="mt-1 text-sm text-gray-500">檢視活動資料、案件總整理與完整結案歷程。</p>
          </div>
          <div class="flex flex-wrap items-center justify-end gap-2 self-end sm:self-auto">
            <div v-if="transitionActivity || canPrint" class="flex items-center gap-2 whitespace-nowrap">
              <button
                v-if="transitionActivity"
                type="button"
                class="inline-flex items-center gap-2 rounded-lg border border-transparent bg-teal-700 px-3 py-2 text-sm font-medium text-white hover:bg-teal-800"
                @click="selectedActivity = transitionActivity"
              >
                <LucideRotateCcw v-if="normalizedClosureStatus === 'completed'" class="h-4 w-4" />
                <LucideSend v-else class="h-4 w-4" />
                {{ normalizedClosureStatus === 'completed' ? '解除結案' : '送呈' }}
              </button>
              <button
                v-if="canPrint"
                type="button"
                class="inline-flex items-center gap-2 rounded-lg border border-teal-700 bg-white px-3 py-2 text-sm font-medium text-teal-700 hover:bg-teal-50 disabled:cursor-wait disabled:opacity-60"
                :disabled="printing"
                @click="printClosureRecord"
              >
                <LucideLoader2 v-if="printing" class="h-4 w-4 animate-spin" />
                <LucidePrinter v-else class="h-4 w-4" />
                列印結案紀錄
              </button>
            </div>
            <span
              class="inline-flex w-fit rounded-full px-3 py-1 text-xs font-medium ring-1"
              :class="closureStatusColors[normalizedClosureStatus]"
            >
              {{ closureStatusLabels[normalizedClosureStatus] }}
            </span>
            <span
              v-if="reopenMessage"
              class="rounded-full bg-amber-50 px-3 py-1 text-xs font-medium text-amber-800 ring-1 ring-amber-200"
            >
              {{ reopenMessage }}
            </span>
          </div>
        </div>
      </div>

      <div
        v-if="caseData.attachmentsPurged"
        class="mb-6 flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-amber-800"
      >
        <LucideArchiveX class="mt-0.5 h-5 w-5 shrink-0" />
        <p class="font-semibold">{{ caseData.attachmentsPurgeMessage || '已超過結案兩個月後，資料已被刪除' }}</p>
      </div>

      <section class="mb-6 rounded-lg border border-gray-200 bg-white p-5 shadow-sm">
        <h2 class="mb-4 text-lg font-semibold text-gray-900">活動資訊</h2>
        <div class="mb-4 flex flex-wrap gap-2">
          <span
            v-for="person in caseClosurePersonnel(caseData)"
            :key="person.label"
            class="max-w-full break-words rounded-full px-3 py-1 text-xs font-medium"
            :class="person.color"
          >
            {{ person.label }}：{{ person.value }}
          </span>
        </div>
        <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div v-for="item in summaryItems" :key="item.label">
            <span class="text-xs text-gray-400">{{ item.label }}</span>
            <p class="mt-1 whitespace-pre-wrap text-sm font-medium text-gray-800">{{ item.value || '未填寫' }}</p>
          </div>
          <div>
            <span class="text-xs text-gray-400">聯絡人</span>
            <div class="mt-1 space-y-1 break-words text-sm font-medium text-gray-800">
              <p v-for="contact in caseClosureContactLines(caseData)" :key="contact">{{ contact }}</p>
            </div>
          </div>
          <div>
            <span class="text-xs text-gray-400">結案期限</span>
            <p class="mt-1 text-sm font-medium text-gray-800">{{ caseData.closureDueDate || '未填寫' }}</p>
          </div>
        </div>
        <div class="mt-5 border-t border-gray-100 pt-4">
          <ActivityTimeSummary :basic-info="caseData" inline />
        </div>
      </section>

      <section class="mb-6 rounded-lg border border-gray-200 bg-white p-5 shadow-sm">
        <div class="mb-4">
          <h2 class="text-lg font-semibold text-gray-900">案件結案總整理</h2>
          <p class="mt-1 text-sm text-gray-500">點選各項目可展開查看此申請案的完整紀錄。</p>
        </div>

        <div class="space-y-3">
          <details
            v-for="section in caseData.caseSummary || []"
            :key="section.key"
            class="group overflow-hidden rounded-xl border border-gray-200 bg-white open:border-teal-200"
          >
            <summary
              class="flex cursor-pointer list-none items-center gap-3 px-4 py-3.5 hover:bg-gray-50"
            >
              <span class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-teal-50 text-teal-700">
                <component :is="sectionIcons[section.key] || 'LucideFiles'" class="h-4 w-4" />
              </span>
              <span class="min-w-0 flex-1 font-medium text-gray-900">{{ section.label }}</span>
              <span v-if="!section.chargeTotals" class="inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-gray-100 px-1.5 text-xs font-semibold tabular-nums text-gray-600">
                {{ section.count }}
              </span>
              <LucideChevronDown class="h-4 w-4 shrink-0 text-gray-400 transition-transform group-open:rotate-180" />
            </summary>

            <div class="border-t border-gray-100 bg-gray-50/70 p-4">
              <template v-if="section.chargeTotals">
                <h3 class="mb-3 text-sm font-semibold text-gray-900">垃圾袋</h3>
                <ChargeTotalsCards v-bind="section.chargeTotals" />
              </template>
              <div v-if="section.fields?.length" class="mb-4 rounded-lg border border-gray-200 bg-white p-4">
                <h3 class="mb-3 font-semibold text-gray-900">用電申請資料</h3>
                <dl class="grid gap-3 lg:grid-cols-2">
                  <div v-for="field in section.fields" :key="field.label" class="text-sm">
                    <dt class="text-gray-400">{{ field.label }}</dt>
                    <dd class="mt-1 whitespace-pre-wrap break-words text-gray-700">{{ displayFieldValue(field.value) }}</dd>
                  </div>
                </dl>
              </div>
              <CaseClosureDoorAccessTable
                v-if="section.key === 'doorAccess' && section.items[0]?.doorAccess"
                :items="section.items"
                :application-periods="caseData.venueApplicationDates"
              />
              <div
                v-else-if="section.items.length"
                class="grid gap-3"
                :class="section.key === 'power' ? 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3' : 'xl:grid-cols-2'"
              >
                <article
                  v-for="item in section.items"
                  :key="`${section.key}-${item.id}`"
                  class="rounded-lg border border-gray-200 bg-white p-4"
                  :class="{ 'col-span-full': section.key === 'power' && item.signatures?.length }"
                >
                  <div class="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h3 class="font-semibold text-gray-900">{{ item.title }}</h3>
                      <p v-if="section.key !== 'handover' && item.occurredAt" class="mt-1 text-xs text-gray-400">
                        <time :datetime="item.occurredAt">{{ formatDateTime(item.occurredAt) }}</time>
                      </p>
                    </div>
                    <span
                      class="rounded-full px-2.5 py-1 text-xs font-medium ring-1"
                      :class="toneClasses[item.tone]"
                    >
                      {{ item.status }}
                    </span>
                  </div>

                  <div v-if="section.key === 'power' && !item.signatures?.length" class="mt-4 max-w-64">
                    <template v-if="item.signature">
                      <PowerSignaturePreview
                        :signature="item.signature"
                        :alt="`${item.title}的簽名`"
                        class="h-24 rounded-lg border-gray-200"
                      />
                      <p class="mt-1.5 flex flex-wrap gap-x-1 text-xs text-gray-500">
                        <span>簽名儲存時間</span>
                        <time v-if="item.signatureSavedAt" :datetime="item.signatureSavedAt">{{ formatPowerSignedAt(item.signatureSavedAt) }}</time>
                        <span v-else>未記錄</span>
                      </p>
                    </template>
                    <div
                      v-else
                      aria-disabled="true"
                      class="flex h-24 cursor-not-allowed items-center justify-center rounded-lg border border-gray-200 bg-gray-100 text-sm text-gray-400"
                    >
                      尚未簽名
                    </div>
                  </div>

                  <dl v-if="item.fields.length" class="mt-4 space-y-2 border-t border-gray-100 pt-3">
                    <div
                      v-for="field in item.fields"
                      :key="`${item.id}-${field.label}`"
                      class="grid gap-1 text-sm sm:grid-cols-[110px_1fr]"
                    >
                      <dt class="text-gray-400">{{ field.label }}</dt>
                      <dd class="whitespace-pre-wrap break-words text-gray-700">{{ displayFieldValue(field.value) }}</dd>
                    </div>
                  </dl>

                  <div
                    v-if="item.signatures?.length"
                    class="mt-4 grid grid-cols-2 gap-3"
                    :class="section.key === 'power' ? 'md:grid-cols-3 lg:grid-cols-6' : 'max-w-lg'"
                  >
                    <div v-for="signature in item.signatures" :key="signature.label" class="flex min-w-0 flex-col">
                      <p class="mb-2 flex-1 text-sm text-gray-500">{{ signature.label }}</p>
                      <PowerSignaturePreview
                        v-if="section.key === 'power' && signature.signature"
                        :signature="signature.signature"
                        :alt="`${item.title}的${signature.label}簽名`"
                        class="aspect-[2/1] rounded-lg border-gray-200"
                      />
                      <img
                        v-else-if="signature.signature"
                        :src="signature.signature"
                        :alt="`${item.title}的${signature.label}簽名`"
                        class="h-24 w-full rounded-lg border border-gray-200 bg-white object-contain"
                      >
                      <div
                        v-else
                        class="flex items-center justify-center rounded-lg border border-gray-200 bg-gray-100 text-sm text-gray-400"
                        :class="section.key === 'power' ? 'aspect-[2/1]' : 'h-24'"
                      >
                        尚未簽名
                      </div>
                      <p v-if="signature.signature && signature.savedAt !== undefined" class="mt-1.5 flex flex-wrap gap-x-1 text-xs text-gray-500">
                        <span>簽名儲存時間</span>
                        <time v-if="signature.savedAt" :datetime="signature.savedAt">{{ section.key === 'power' ? formatPowerSignedAt(signature.savedAt) : formatDateTime(signature.savedAt) }}</time>
                        <span v-else>未記錄</span>
                      </p>
                    </div>
                  </div>

                  <div v-if="item.photoFileIds?.length" class="mt-4 border-t border-gray-100 pt-3">
                    <h4 class="mb-2 text-sm font-medium text-gray-700">{{ section.key === 'safety' ? '檢查照片' : '異常照片' }}</h4>
                    <div class="grid grid-cols-2 gap-2 sm:grid-cols-3">
                      <template v-for="(fileId, index) in item.photoFileIds" :key="fileId">
                        <span v-if="item.missingPhotoFileIds?.includes(fileId)" class="rounded-lg border border-gray-200 px-3 py-2 text-sm text-amber-700">照片 {{ index + 1 }} 已清除</span>
                        <a
                          v-else
                          :href="summaryPhotoUrl(fileId)"
                          target="_blank"
                          rel="noopener noreferrer"
                          class="block overflow-hidden rounded-lg border border-gray-200 bg-gray-50 hover:border-teal-400 focus-visible:outline-2 focus-visible:outline-teal-500"
                        >
                          <img
                            :src="summaryPhotoUrl(fileId)"
                            :alt="`${item.title}照片 ${index + 1}`"
                            class="aspect-[4/3] w-full object-contain"
                            loading="lazy"
                          >
                        </a>
                      </template>
                    </div>
                  </div>
                </article>
              </div>
              <div v-else-if="!section.chargeTotals" class="py-6 text-center text-sm text-gray-400">
                此申請案目前沒有{{ section.label }}。
              </div>
            </div>
          </details>
        </div>
      </section>

      <section class="rounded-lg border border-gray-200 bg-white p-5 shadow-sm">
        <div class="mb-5 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 class="text-lg font-semibold text-gray-900">結案紀錄時間軸</h2>
            <p class="mt-1 text-sm text-gray-500">完整保留每次狀態變更、操作人員、時間與處理說明。</p>
          </div>
          <span
            v-if="caseData.closureHistory?.length"
            class="rounded-full bg-gray-100 px-3 py-1 text-xs font-medium text-gray-600"
          >
            共 {{ caseData.closureHistory.length }} 筆
          </span>
        </div>

        <ol v-if="caseData.closureHistory?.length" class="relative space-y-0">
          <li
            v-for="(history, index) in caseData.closureHistory"
            :key="history.id"
            class="relative grid grid-cols-[44px_minmax(0,1fr)] gap-4 pb-7 last:pb-0"
          >
            <div
              v-if="index < caseData.closureHistory.length - 1"
              class="absolute bottom-0 left-[21px] top-11 w-px bg-gray-200"
            />
            <span
              class="relative z-10 flex h-11 w-11 items-center justify-center rounded-full ring-4 ring-white"
              :class="historyIconClasses[history.action] || 'bg-gray-100 text-gray-600'"
            >
              <component :is="historyIcon(history.action)" class="h-5 w-5" />
            </span>
            <article
              class="min-w-0 rounded-xl border bg-white p-4 shadow-sm"
              :class="index === caseData.closureHistory.length - 1 ? 'border-teal-200 ring-1 ring-teal-50' : 'border-gray-200'"
            >
              <div class="flex flex-wrap items-start justify-between gap-2">
                <div class="min-w-0">
                  <div class="flex flex-wrap items-center gap-2">
                    <p class="font-semibold text-gray-900">{{ history.label }}</p>
                    <span
                      v-if="index === caseData.closureHistory.length - 1"
                      class="rounded-full bg-teal-50 px-2 py-0.5 text-xs font-medium text-teal-700"
                    >
                      最新
                    </span>
                  </div>
                  <p class="mt-1 text-sm leading-6 text-gray-600">{{ historyDescription(history) }}</p>
                </div>
                <span class="shrink-0 text-xs font-medium text-gray-400">步驟 {{ index + 1 }}</span>
              </div>

              <div
                v-if="history.fromStatus || history.toStatus"
                class="mt-4 flex flex-wrap items-center gap-2 rounded-lg bg-gray-50 px-3 py-2.5 text-sm"
              >
                <span class="mr-1 text-xs font-medium text-gray-400">狀態</span>
                <span
                  v-if="history.fromStatus"
                  class="rounded-full px-2.5 py-1 text-xs font-medium ring-1"
                  :class="closureStatusColors[history.fromStatus]"
                >
                  {{ historyStatusLabel(history.fromStatus) }}
                </span>
                <span v-else class="text-xs text-gray-400">建立</span>
                <LucideArrowRight class="h-4 w-4 text-gray-300" />
                <span
                  v-if="history.toStatus"
                  class="rounded-full px-2.5 py-1 text-xs font-medium ring-1"
                  :class="closureStatusColors[history.toStatus]"
                >
                  {{ historyStatusLabel(history.toStatus) }}
                </span>
                <span v-else class="text-xs text-gray-400">{{ historyStatusLabel(history.toStatus) }}</span>
              </div>

              <div v-if="history.note" class="mt-4 rounded-lg border border-amber-100 bg-amber-50/70 px-3 py-2.5">
                <p class="text-xs font-medium text-amber-700">處理說明</p>
                <p class="mt-1 whitespace-pre-wrap break-words text-sm leading-6 text-gray-700">{{ history.note }}</p>
              </div>

              <div class="mt-4 flex flex-col gap-2 border-t border-gray-100 pt-3 text-xs text-gray-500 sm:flex-row sm:items-center sm:justify-between">
                <span class="inline-flex items-center gap-1.5">
                  <LucideUserRound class="h-3.5 w-3.5 text-gray-400" />
                  {{ actorText(history) }}
                </span>
                <time class="inline-flex items-center gap-1.5 tabular-nums" :datetime="history.occurredAt || undefined">
                  <LucideClock3 class="h-3.5 w-3.5 text-gray-400" />
                  {{ formatDateTime(history.occurredAt) }}
                </time>
              </div>
            </article>
          </li>
        </ol>
        <div v-else class="rounded-lg border-2 border-dashed border-gray-200 px-4 py-10 text-center">
          <LucideHistory class="mx-auto h-8 w-8 text-gray-300" />
          <p class="mt-3 text-sm text-gray-500">尚無結案操作紀錄。</p>
        </div>
      </section>
    </template>

    <div v-else class="rounded-lg border-2 border-dashed border-gray-200 p-12 text-center">
      <LucideFileQuestion class="mx-auto h-12 w-12 text-gray-300" />
      <p class="mt-4 text-gray-500">找不到這筆結案資料。</p>
    </div>

    <CaseClosureTransitionDialog v-model="selectedActivity" :refresh="refresh" />

    <Teleport to="body">
      <article v-if="printRecord" id="case-closure-print-area" aria-hidden="true">
        <div data-print-intro-pages />
        <div data-print-intro-source>
          <div data-print-intro-details>
            <header>
              <img
                class="print-header-logo"
                src="/images/songshan-cultural-park-logo.jpg"
                alt="松山文創園區"
                width="600"
                height="247"
                loading="eager"
              >
              <div>
                <h1>活動結案紀錄</h1>
                <p>案件編號：{{ formatCaseClosurePrintNumber(printRecord.activity.id) }}</p>
              </div>
            </header>

            <section class="print-activity-section">
              <h2>活動資訊</h2>
              <dl class="print-grid">
                <div><dt>活動名稱</dt><dd>{{ printRecord.activity.name || '—' }}</dd></div>
                <div><dt>活動單位</dt><dd>{{ printRecord.activity.organizationName || '—' }}</dd></div>
                <div class="print-contact">
                  <dt>聯絡人</dt>
                  <dd class="min-w-0 break-words">
                    <span v-for="contact in caseClosureContactLines(printRecord.activity)" :key="contact" class="block">{{ contact }}</span>
                  </dd>
                </div>
                <div v-for="person in caseClosurePersonnel(printRecord)" :key="person.label">
                  <dt>{{ person.label }}</dt>
                  <dd>{{ person.value }}</dd>
                </div>
                <div><dt>結案狀態</dt><dd>{{ closureStatusLabels[printRecord.closure.status] || printRecord.closure.status }}</dd></div>
              </dl>
            </section>
          </div>
          <div class="print-schedule">
            <ActivityTimeSummary :basic-info="printRecord.activity" inline stack-stages />
          </div>
          <table class="print-table print-signoff-table" aria-label="結案簽核表">
            <thead>
              <tr>
                <th scope="col">維運管理單位</th>
                <th scope="col">業務承辦單位</th>
                <th scope="col">會計</th>
                <th scope="col">決行</th>
              </tr>
            </thead>
            <tbody><tr><td /><td /><td /><td /></tr></tbody>
          </table>
        </div>

        <template v-for="section in printableSections" :key="section.key">
          <section class="print-start-page print-summary-section">
            <h2>{{ section.label }}</h2>
            <ChargeTotalsCards v-if="section.chargeTotals" v-bind="section.chargeTotals" class="print-summary-charges" />

            <dl v-if="section.fields?.length" class="print-summary-fields">
              <div v-for="field in section.fields" :key="field.label">
                <dt>{{ field.label }}</dt>
                <dd>{{ displayFieldValue(field.value) }}</dd>
              </div>
            </dl>

            <CaseClosureDoorAccessTable
              v-if="section.key === 'doorAccess' && section.items[0]?.doorAccess"
              :items="section.items"
              :application-periods="printRecord.activity.venueApplicationDates"
              print
            />
            <table v-else-if="section.key === 'meetings' && section.items.length" class="print-table print-meeting-table">
              <thead>
                <tr><th>場次</th><th>會議時間</th><th>建立人員</th><th>簽署狀態</th><th>會議紀錄</th></tr>
              </thead>
              <tbody>
                <tr v-for="item in section.items" :key="item.id">
                  <td>{{ item.title }}</td>
                  <td>{{ formatDateTime(item.occurredAt) }}</td>
                  <td>{{ item.fields.find(field => field.label === '建立人員')?.value || '—' }}</td>
                  <td>{{ item.status }}</td>
                  <td>{{ item.fields.find(field => field.label === '已簽署技術會議紀錄')?.value || '—' }}</td>
                </tr>
              </tbody>
            </table>

            <template v-else>
              <article
                v-for="item in section.items"
                :key="item.id"
                class="print-summary-item"
                :class="{ 'print-summary-item-with-photos': item.photoFileIds?.length }"
              >
                <h3>{{ item.title }} <span>{{ item.status }}</span></h3>
                <p v-if="section.key !== 'handover' && item.occurredAt" class="print-summary-meta">
                  <time :datetime="item.occurredAt">{{ formatDateTime(item.occurredAt) }}</time>
                </p>
                <dl v-if="item.fields.length" class="print-summary-fields">
                  <div v-for="field in item.fields" :key="field.label">
                    <dt>{{ field.label }}</dt>
                    <dd>{{ displayFieldValue(field.value) }}</dd>
                  </div>
                </dl>

                <div
                  v-if="item.signature || item.signatures?.length"
                  class="print-summary-signatures"
                  :class="{
                    'print-summary-power-signature': section.key === 'power',
                    'print-summary-power-signature-group': section.key === 'power' && item.signatures?.length,
                  }"
                >
                  <div
                    v-for="signature in item.signatures ?? [{ label: '', signature: item.signature, savedAt: item.signatureSavedAt ?? null }]"
                    :key="signature.label"
                  >
                    <p v-if="signature.label" class="print-summary-meta">{{ signature.label }}</p>
                    <template v-if="signature.signature">
                      <div class="print-summary-signature-image">
                        <img
                          :src="signature.signature"
                          :alt="`${item.title}的${signature.label}簽名`"
                          data-print-signature
                          :data-print-rotate-portrait="section.key === 'power' ? '' : null"
                          class="block h-full w-full object-contain"
                        >
                      </div>
                      <p v-if="signature.savedAt !== undefined" class="print-summary-meta">
                        簽名儲存時間
                        <time v-if="signature.savedAt" :datetime="signature.savedAt">{{ section.key === 'power' ? formatPowerSignedAt(signature.savedAt) : formatDateTime(signature.savedAt) }}</time>
                        <span v-else>未記錄</span>
                      </p>
                    </template>
                    <p v-else class="print-summary-meta">尚未簽名</p>
                  </div>
                </div>

                <div v-if="item.photoFileIds?.length" class="print-summary-photos">
                  <h4>{{ section.key === 'safety' ? '檢查照片' : '異常照片' }}</h4>
                  <div class="print-summary-photo-grid">
                    <template v-for="(fileId, index) in item.photoFileIds" :key="fileId">
                      <p v-if="item.missingPhotoFileIds?.includes(fileId)" class="print-summary-meta">照片 {{ index + 1 }} 已清除</p>
                      <img v-else :src="summaryPhotoUrl(fileId)" :alt="`${item.title}照片 ${index + 1}`" loading="eager">
                    </template>
                  </div>
                </div>
              </article>
            </template>

          </section>
        </template>

        <section v-if="hasGarbageBagRecords" class="print-start-page print-garbage-section">
          <h2>垃圾袋使用數量</h2>
          <table class="print-table print-garbage-table">
            <thead>
              <tr>
                <th>購買</th><th>退回</th><th>實際使用</th>
                <th>{{ printGarbageBagAmount !== null && printGarbageBagAmount < 0 ? '應退金額' : '應付金額' }}</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>{{ printRecord.garbageBags.purchased }}</td>
                <td>{{ printRecord.garbageBags.returned }}</td>
                <td>{{ printRecord.garbageBags.used }}</td>
                <td>{{ printGarbageBagAmount === null ? '—' : formatTwd(Math.abs(printGarbageBagAmount)) }}</td>
              </tr>
            </tbody>
          </table>
        </section>

        <section
          v-if="printRecord.closure.history.length || printRecord.closure.evaluationNotes?.trim()"
          class="print-start-page print-history-section"
        >
          <h2>結案紀錄</h2>
          <p v-if="printRecord.closure.evaluationNotes" class="print-notes">
            <strong>結案說明：</strong>{{ printRecord.closure.evaluationNotes }}
          </p>
          <table v-if="printRecord.closure.history.length" class="print-table print-history-table">
            <thead><tr><th>時間</th><th>紀錄</th><th>處理人員</th><th>說明</th></tr></thead>
            <tbody>
              <tr v-for="history in printRecord.closure.history" :key="history.id">
                <td>{{ formatDateTime(history.occurredAt) }}</td>
                <td>{{ history.label }}</td>
                <td>{{ actorText(history) }}</td>
                <td>{{ history.note || historyDescription(history) }}</td>
              </tr>
            </tbody>
          </table>
        </section>
      </article>
    </Teleport>
  </div>
</template>

<style>
#case-closure-print-area {
  display: none;
  box-sizing: border-box;
  margin: 0;
  padding: 0;
  background: #fff;
  color: #111;
  font-family: Arial, "Noto Sans TC", sans-serif;
  font-size: 10pt;
  print-color-adjust: exact;
}

#case-closure-print-area[data-measuring-intro] {
  position: fixed;
  top: 0;
  left: -10000px;
  display: block;
  width: 186mm;
  visibility: hidden;
}

#case-closure-print-area [data-print-intro-pages]:not(:empty) + [data-print-intro-source] {
  display: none;
}

#case-closure-print-area .print-intro-page,
#case-closure-print-area .print-intro-page-content {
  display: flow-root;
}

#case-closure-print-area .print-intro-page {
  position: relative;
  /* A4 less the two 12 mm margins, with room for print-engine rounding. */
  min-height: 272.5mm;
}

#case-closure-print-area .print-intro-page > .print-signoff-table {
  position: absolute;
  inset-inline-start: 0;
  bottom: 0;
}

@media print {
  @page {
    size: A4 portrait;
    margin: 12mm;
  }

  body > * {
    display: none !important;
  }

  body > #case-closure-print-area {
    position: static;
    display: block !important;
    width: 100%;
    max-width: 100%;
  }

  #case-closure-print-area .print-intro-page + .print-intro-page {
    page-break-before: always;
    break-before: page;
  }
}

#case-closure-print-area header {
  display: grid;
  grid-template-columns: 30mm minmax(0, 1fr) 30mm;
  align-items: start;
  column-gap: 4mm;
  margin-bottom: 8mm;
  border-bottom: 2px solid #0f766e;
  padding-bottom: 4mm;
  text-align: center;
}

#case-closure-print-area .print-header-logo {
  display: block;
  width: 100%;
  height: auto;
}

#case-closure-print-area h1 {
  margin: 0 0 2mm;
  font-size: 20pt;
}

#case-closure-print-area h2 {
  margin: 0 0 3mm;
  font-size: 13pt;
}

#case-closure-print-area section:not(.print-activity-section) {
  margin-bottom: 7mm;
}

#case-closure-print-area .print-start-page {
  page-break-before: always;
  break-before: page;
}

#case-closure-print-area .print-garbage-section {
  break-inside: avoid;
  page-break-inside: avoid;
}

#case-closure-print-area section h2 {
  break-after: avoid;
  page-break-after: avoid;
}

#case-closure-print-area .print-summary-section h2 {
  border-bottom: 0.25mm solid #0f766e;
  padding-bottom: 1mm;
}

#case-closure-print-area .print-summary-item {
  margin: 2mm 0;
  border: 0.25mm solid #d1d5db;
  padding: 2.5mm;
  break-inside: avoid;
  page-break-inside: avoid;
}

#case-closure-print-area .print-summary-item-with-photos {
  page-break-inside: auto;
  break-inside: auto;
}

#case-closure-print-area .print-summary-item h3 {
  margin: 0;
  font-weight: 700;
}

#case-closure-print-area .print-summary-item h3 span {
  margin-left: 2mm;
  font-weight: 400;
}

#case-closure-print-area .print-summary-fields {
  display: grid;
  gap: 1mm;
  margin: 1mm 0 0;
}

#case-closure-print-area .print-summary-fields div {
  display: grid;
  grid-template-columns: 31mm minmax(0, 1fr);
  gap: 2mm;
}

#case-closure-print-area .print-summary-fields dd {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

#case-closure-print-area .print-summary-signatures {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 3mm;
  max-width: 124mm;
  margin-top: 2mm;
}

#case-closure-print-area .print-summary-item-with-photos .print-summary-signatures {
  page-break-inside: avoid;
  break-inside: avoid;
}

#case-closure-print-area .print-summary-photos {
  margin-top: 3mm;
}

#case-closure-print-area .print-summary-photos h4 {
  margin: 0 0 1mm;
  font-weight: 700;
  page-break-after: avoid;
  break-after: avoid;
}

#case-closure-print-area .print-summary-photo-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 2mm;
}

#case-closure-print-area .print-summary-photo-grid img {
  width: 100%;
  height: 45mm;
  border: 0.25mm solid #d1d5db;
  object-fit: contain;
  page-break-inside: avoid;
  break-inside: avoid;
}

#case-closure-print-area .print-summary-signature-image {
  height: 17mm;
  overflow: hidden;
  border: 0.25mm solid #d1d5db;
}

#case-closure-print-area .print-summary-power-signature {
  display: block;
  max-width: 84mm;
}

#case-closure-print-area .print-summary-power-signature-group {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  max-width: none;
}

#case-closure-print-area .print-summary-power-signature .print-summary-signature-image {
  height: 21mm;
}

#case-closure-print-area .print-summary-meta {
  margin: 0.5mm 0;
  color: #374151;
  font-size: 9pt;
}

#case-closure-print-area .print-summary-charges {
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 2mm;
  break-inside: avoid;
}

#case-closure-print-area .print-summary-charges > div {
  padding: 2mm;
  box-shadow: none;
}

#case-closure-print-area .print-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 3mm 8mm;
  margin: 0;
}

#case-closure-print-area .print-grid div {
  display: grid;
  grid-template-columns: 24mm 1fr;
}

#case-closure-print-area .print-contact {
  grid-column: 1 / -1;
}

#case-closure-print-area .print-schedule {
  margin-top: 4mm;
}

#case-closure-print-area .print-schedule > div {
  overflow: visible;
}

#case-closure-print-area .print-schedule .print-table {
  min-width: 0;
}

#case-closure-print-area .print-schedule tbody {
  break-inside: avoid;
}

#case-closure-print-area .print-schedule tbody td:first-child {
  border-left: 0;
}

#case-closure-print-area dt,
#case-closure-print-area th {
  font-weight: 700;
}

#case-closure-print-area dd {
  margin: 0;
}

#case-closure-print-area .print-table {
  box-sizing: border-box;
  width: calc(100% - 0.8mm);
  max-width: calc(100% - 0.8mm);
  margin-right: 0.4mm;
  margin-left: 0.4mm;
  border-collapse: separate;
  border-spacing: 0;
  table-layout: fixed;
}

#case-closure-print-area .print-table thead {
  display: table-header-group;
}

#case-closure-print-area .print-table tr {
  break-inside: avoid;
  page-break-inside: avoid;
}

#case-closure-print-area .print-table th,
#case-closure-print-area .print-table td {
  box-sizing: border-box;
  border: 0;
  border-right: 0.25mm solid #666;
  border-bottom: 0.25mm solid #666;
  padding: 2.5mm;
  overflow-wrap: anywhere;
  text-align: left;
  vertical-align: top;
  word-break: break-word;
}

#case-closure-print-area .print-table thead th {
  border-top: 0.25mm solid #666;
}

#case-closure-print-area .print-table tr > :first-child {
  border-left: 0.25mm solid #666;
}

#case-closure-print-area .print-signoff-table th {
  background: #f0f0f0;
  text-align: center;
}

#case-closure-print-area .print-signoff-table td {
  height: 24mm;
}

#case-closure-print-area .print-garbage-table th,
#case-closure-print-area .print-garbage-table td {
  width: 25%;
}

#case-closure-print-area .print-meeting-table th:nth-child(2) {
  width: 28%;
}

#case-closure-print-area .print-door-access-venue + .print-door-access-venue {
  margin-top: 3mm;
}

#case-closure-print-area .print-door-access-caption {
  padding-bottom: 1mm;
  text-align: left;
  font-weight: 700;
  break-after: avoid;
}

#case-closure-print-area .print-door-access-table th,
#case-closure-print-area .print-door-access-table td {
  padding: 1.2mm;
}

#case-closure-print-area .print-door-access-table th:nth-child(3) {
  width: 25%;
}

#case-closure-print-area .print-door-access-signature {
  width: 100%;
  height: 10mm;
  object-fit: contain;
}

#case-closure-print-area .print-history-table th:nth-child(1),
#case-closure-print-area .print-history-table td:nth-child(1) {
  width: 22%;
}

#case-closure-print-area .print-history-table th:nth-child(2),
#case-closure-print-area .print-history-table td:nth-child(2) {
  width: 17%;
}

#case-closure-print-area .print-history-table th:nth-child(3),
#case-closure-print-area .print-history-table td:nth-child(3) {
  width: 23%;
}

#case-closure-print-area .print-history-table th:nth-child(4),
#case-closure-print-area .print-history-table td:nth-child(4) {
  width: 38%;
}

#case-closure-print-area .print-notes {
  margin: 0 0 3mm;
  white-space: pre-wrap;
}
</style>
