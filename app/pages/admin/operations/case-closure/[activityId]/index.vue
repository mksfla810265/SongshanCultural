<script setup lang="ts">
import ActivityTimeSummary from '~/components/admin/ActivityTimeSummary.vue'
import CaseClosureDoorAccessTable from '~/components/admin/CaseClosureDoorAccessTable.vue'
import CaseClosurePrintDocument from '~/components/admin/CaseClosurePrintDocument.vue'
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
import {
  actorText,
  displayFieldValue,
  formatCaseClosurePrintDateTime,
  historyDescription,
  summaryPhotoUrl,
  type CaseSummarySection,
  type ClosureHistoryItem,
  type PrintableClosureRecord,
  type SummaryTone,
} from '~/utils/caseClosurePrint'
import { formatPowerSignedAt } from '~~/shared/utils/power-signatures'

definePageMeta({ layout: 'admin' })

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

const route = useRoute()
const activityId = computed(() => route.params.activityId as string)
const authStore = useAuthStore()
const notificationStore = useNotificationStore()
const selectedActivity = ref<ClosureTransitionTarget | null>(null)
const printRecord = shallowRef<PrintableClosureRecord | null>(null)
const printDocument = useTemplateRef<InstanceType<typeof CaseClosurePrintDocument>>('printDocument')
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

function historyIcon(action: string) {
  return {
    started: 'LucideFlag',
    submitted: 'LucideSend',
    returned: 'LucideUndo2',
    completed: 'LucideBadgeCheck',
    reopened: 'LucideRotateCcw',
  }[action] || 'LucideCircle'
}

function historyStatusLabel(status?: ClosureStatus | null): string {
  return status ? closureStatusLabels[status] || status : '未設定'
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

    if (!printDocument.value) return
    await printDocument.value.prepare()
    if (signal.aborted) return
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
        <p class="font-semibold">{{ caseData.attachmentsPurgeMessage || '結案附件已清理' }}</p>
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
                        <time :datetime="item.occurredAt">{{ formatCaseClosurePrintDateTime(item.occurredAt) }}</time>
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
                        <time v-if="signature.savedAt" :datetime="signature.savedAt">{{ section.key === 'power' ? formatPowerSignedAt(signature.savedAt) : formatCaseClosurePrintDateTime(signature.savedAt) }}</time>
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
                  {{ formatCaseClosurePrintDateTime(history.occurredAt) }}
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
      <CaseClosurePrintDocument v-if="printRecord" ref="printDocument" :record="printRecord" />
    </Teleport>
  </div>
</template>
