<script setup lang="ts">
import { apiErrorMessage, handleCaseClosureLockedError } from '~/utils/apiError'
import { OPERATIONS_ACTIVITY_SEARCH_API, type ActivitySearchPath } from '~~/shared/constants/activity-search'

type ChargeAction = 'purchase' | 'return'

type ChargeRecord = {
  id: string
  action: ChargeAction
  quantity: number
  unitPrice: number
  total: number
  timestamp: string | null
}

const props = withDefaults(defineProps<{
  activityId: string
  basePath: '/admin/operations' | ActivitySearchPath
  date?: string
}>(), {
  date: '',
})

const unitPrice = 500
const readOnly = useActivitySearchReadOnly()
const operationsSearch = useOperationsActivitySearch()
const activityUrl = computed(() => operationsSearch.value
  ? `${OPERATIONS_ACTIVITY_SEARCH_API}/${props.activityId}`
  : `/api/admin/venue-ops/activities/${props.activityId}`)
const chargesUrl = computed(() => `${activityUrl.value}/${operationsSearch.value ? 'sections/charges' : 'charges'}`)
const chargesWriteUrl = computed(() => props.basePath === '/admin/operations'
  ? `/api/admin/operations/activities/${props.activityId}/charges`
  : `/api/admin/venue-ops/activities/${props.activityId}/charges`)

const { data: activity, status: activityStatus } = useFetch<any>(activityUrl)
const { data: savedRecords, status: recordsStatus, error: recordsError } = useFetch<ChargeRecord[]>(chargesUrl, {
  default: () => [],
})

const records = computed(() => {
  if (!Array.isArray(savedRecords.value)) return []

  return [...savedRecords.value].sort((left, right) => {
    const leftTime = left.timestamp ? Date.parse(left.timestamp) : Number.POSITIVE_INFINITY
    const rightTime = right.timestamp ? Date.parse(right.timestamp) : Number.POSITIVE_INFINITY
    const normalizedLeftTime = Number.isNaN(leftTime) ? Number.POSITIVE_INFINITY : leftTime
    const normalizedRightTime = Number.isNaN(rightTime) ? Number.POSITIVE_INFINITY : rightTime

    if (normalizedLeftTime !== normalizedRightTime) {
      return normalizedLeftTime - normalizedRightTime
    }

    return left.id.localeCompare(right.id, undefined, { numeric: true })
  })
})
const modalAction = ref<ChargeAction | null>(null)
const quantity = ref(1)
const saving = ref(false)
const saveError = ref('')

const isLoading = computed(() => activityStatus.value === 'pending' || recordsStatus.value === 'pending')
const purchaseQuantity = computed(() => totalQuantity('purchase'))
const returnQuantity = computed(() => totalQuantity('return'))
const netQuantity = computed(() => purchaseQuantity.value - returnQuantity.value)
const purchaseAmount = computed(() => purchaseQuantity.value * unitPrice)
const returnAmount = computed(() => returnQuantity.value * unitPrice)
const netAmount = computed(() => purchaseAmount.value - returnAmount.value)
const draftTotal = computed(() => normalizeQuantity(quantity.value) * unitPrice)
const modalTitle = computed(() => modalAction.value === 'return' ? '新增退回紀錄' : '新增購買紀錄')
const submitLabel = computed(() => modalAction.value === 'return' ? '確認退回' : '確認購買')

const backRoute = computed(() => ({
  path: `${props.basePath}/${props.activityId}`,
  query: props.date ? { date: props.date } : undefined,
}))

function totalQuantity(action: ChargeAction) {
  return records.value.reduce((sum, record) => (
    record.action === action ? sum + Number(record.quantity || 0) : sum
  ), 0)
}

function openModal(action: ChargeAction) {
  if (readOnly.value) return
  modalAction.value = action
  quantity.value = 1
  saveError.value = ''
}

function closeModal() {
  if (saving.value) return
  modalAction.value = null
  saveError.value = ''
}

function normalizeQuantity(value: unknown) {
  const nextValue = Number(value)
  if (!Number.isFinite(nextValue)) return 1
  return Math.min(100000, Math.max(1, Math.floor(nextValue)))
}

function setQuantity(value: string | number) {
  quantity.value = normalizeQuantity(value)
}

function adjustQuantity(delta: number) {
  setQuantity(quantity.value + delta)
}

async function submitRecord() {
  if (readOnly.value || !modalAction.value || saving.value) return

  saving.value = true
  saveError.value = ''

  try {
    const record = await $fetch<ChargeRecord>(chargesWriteUrl.value, {
      method: 'POST',
      body: {
        action: modalAction.value,
        quantity: normalizeQuantity(quantity.value),
      },
    })

    savedRecords.value = [record, ...records.value]
    modalAction.value = null
  }
  catch (error: any) {
    console.error('Failed to save charge record:', error)
    if (handleCaseClosureLockedError(error)) {
      modalAction.value = null
      return
    }

    saveError.value = apiErrorMessage(error) || '收費紀錄儲存失敗，請稍後再試。'
  }
  finally {
    saving.value = false
  }
}

function actionLabel(action: ChargeAction) {
  return action === 'return' ? '退回' : '購買'
}

function formatCurrency(value: number) {
  return new Intl.NumberFormat('zh-TW', {
    style: 'currency',
    currency: 'TWD',
    maximumFractionDigits: 0,
  }).format(value)
}

function formatDateTime(value: string | null) {
  if (!value) return '未記錄'

  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value

  return new Intl.DateTimeFormat('zh-TW', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date)
}
</script>

<template>
  <div>
    <div v-if="isLoading" class="flex justify-center py-12">
      <LucideLoader2 class="h-8 w-8 animate-spin text-teal-700" />
    </div>

    <template v-else>
      <div class="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <NuxtLink
            :to="backRoute"
            class="mb-2 inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-700"
          >
            <LucideArrowLeft class="h-4 w-4" />
            返回活動詳情
          </NuxtLink>
          <h1 class="text-2xl font-bold text-gray-900">收費項目</h1>
          <p v-if="activity" class="mt-1 text-sm text-gray-500">
            {{ activity.activityName }} · {{ activity.organizationName }}
          </p>
        </div>

        <div v-if="!readOnly" class="flex flex-wrap gap-2">
          <button
            type="button"
            class="inline-flex items-center gap-2 rounded-lg border border-teal-700 bg-white px-4 py-2 text-sm font-medium text-teal-700 hover:bg-teal-50"
            @click="openModal('return')"
          >
            <LucideUndo2 class="h-4 w-4" />
            新增退回紀錄
          </button>
          <button
            type="button"
            class="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800"
            @click="openModal('purchase')"
          >
            <LucidePlus class="h-4 w-4" />
            新增購買紀錄
          </button>
        </div>
      </div>

      <div v-if="recordsError" class="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
        收費紀錄載入失敗，請重新整理頁面。
      </div>

      <div class="mb-4 rounded-lg border border-blue-100 bg-blue-50 px-4 py-3 text-sm text-blue-800">
        目前收費項目僅有垃圾袋，每份固定 {{ formatCurrency(unitPrice) }}。購買與退回皆直接記錄數量，不需簽名。
      </div>

      <div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div class="rounded-lg border border-gray-200 bg-white p-5 shadow-sm">
          <p class="text-sm text-gray-500">購買數量</p>
          <p class="mt-2 text-2xl font-bold text-gray-900">{{ purchaseQuantity }} <span class="text-sm font-medium text-gray-500">份</span></p>
          <p class="mt-1 text-sm text-gray-500">{{ formatCurrency(purchaseAmount) }}</p>
        </div>
        <div class="rounded-lg border border-gray-200 bg-white p-5 shadow-sm">
          <p class="text-sm text-gray-500">退回數量</p>
          <p class="mt-2 text-2xl font-bold text-gray-900">{{ returnQuantity }} <span class="text-sm font-medium text-gray-500">份</span></p>
          <p class="mt-1 text-sm text-gray-500">{{ formatCurrency(returnAmount) }}</p>
        </div>
        <div class="rounded-lg border border-gray-200 bg-white p-5 shadow-sm">
          <p class="text-sm text-gray-500">淨數量</p>
          <p class="mt-2 text-2xl font-bold" :class="netQuantity < 0 ? 'text-red-700' : 'text-gray-900'">
            {{ netQuantity }} <span class="text-sm font-medium text-gray-500">份</span>
          </p>
          <p class="mt-1 text-sm text-gray-500">購買數量扣除退回數量</p>
        </div>
        <div class="rounded-lg border border-gray-200 bg-white p-5 shadow-sm">
          <p class="text-sm text-gray-500">總金額</p>
          <p class="mt-2 text-2xl font-bold" :class="netAmount < 0 ? 'text-red-700' : 'text-teal-700'">
            {{ formatCurrency(netAmount) }}
          </p>
          <p class="mt-1 text-sm text-gray-500">{{ netAmount < 0 ? '應退金額' : '應收金額' }}</p>
        </div>
      </div>

      <div class="mt-4 rounded-lg border border-gray-200 bg-white shadow-sm">
        <div class="flex items-center gap-2 border-b border-gray-100 px-5 py-4">
          <LucideHistory class="h-5 w-5 text-teal-600" />
          <h2 class="font-semibold text-gray-900">收費記錄</h2>
        </div>

        <div class="overflow-x-auto">
          <table class="w-full min-w-[640px] text-sm">
            <thead>
              <tr class="bg-gray-50 text-left text-xs font-medium uppercase tracking-wider text-gray-500">
                <th class="px-5 py-3">操作</th>
                <th class="px-5 py-3">項目</th>
                <th class="px-5 py-3 text-right">數量</th>
                <th class="px-5 py-3 text-right">金額</th>
                <th class="px-5 py-3 text-right">時間</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="record in records" :key="record.id" class="border-t border-gray-100">
                <td class="px-5 py-3">
                  <span
                    class="inline-flex rounded-full px-2.5 py-1 text-xs font-medium"
                    :class="record.action === 'return' ? 'bg-amber-50 text-amber-700' : 'bg-teal-50 text-teal-700'"
                  >
                    {{ actionLabel(record.action) }}
                  </span>
                </td>
                <td class="px-5 py-3 font-medium text-gray-900">垃圾袋</td>
                <td class="px-5 py-3 text-right text-gray-700">
                  {{ record.action === 'return' ? '-' : '+' }}{{ record.quantity }} 份
                </td>
                <td class="px-5 py-3 text-right font-medium" :class="record.action === 'return' ? 'text-amber-700' : 'text-teal-700'">
                  {{ record.action === 'return' ? '-' : '+' }}{{ formatCurrency(record.total) }}
                </td>
                <td class="px-5 py-3 text-right text-gray-500">{{ formatDateTime(record.timestamp) }}</td>
              </tr>
              <tr v-if="records.length === 0">
                <td colspan="5" class="px-5 py-10 text-center text-sm text-gray-400">
                  尚無購買或退回紀錄
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </template>

    <div
      v-if="!readOnly && modalAction"
      class="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/45 p-4"
      role="dialog"
      aria-modal="true"
      @keydown.esc="closeModal"
    >
      <div class="w-full max-w-lg rounded-lg bg-white shadow-xl">
        <div class="flex items-center justify-between border-b border-gray-100 px-5 py-4">
          <h2 class="text-lg font-semibold text-gray-900">{{ modalTitle }}</h2>
          <button
            type="button"
            class="rounded-md p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600"
            @click="closeModal"
          >
            <LucideX class="h-5 w-5" />
          </button>
        </div>

        <div class="space-y-5 px-5 py-4">
          <div class="rounded-lg border border-gray-200 bg-gray-50 px-4 py-3">
            <div class="flex items-center justify-between gap-3">
              <div>
                <p class="font-medium text-gray-900">垃圾袋</p>
                <p class="mt-1 text-sm text-gray-500">每份 {{ formatCurrency(unitPrice) }}</p>
              </div>
              <LucideTrash2 class="h-6 w-6 text-teal-600" />
            </div>
          </div>

          <div>
            <label for="charge-quantity" class="mb-2 block text-sm font-medium text-gray-700">數量</label>
            <div class="flex items-center gap-2">
              <button
                type="button"
                :disabled="quantity <= 1"
                class="inline-flex h-10 w-10 items-center justify-center rounded-md border border-gray-300 text-gray-600 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40"
                @click="adjustQuantity(-1)"
              >
                <LucideMinus class="h-4 w-4" />
              </button>
              <input
                id="charge-quantity"
                :value="quantity"
                type="number"
                min="1"
                max="100000"
                class="h-10 min-w-0 flex-1 rounded-md border border-gray-300 px-3 text-center text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                @input="setQuantity(($event.target as HTMLInputElement).value)"
              />
              <button
                type="button"
                class="inline-flex h-10 w-10 items-center justify-center rounded-md border border-gray-300 text-gray-600 hover:bg-gray-50"
                @click="adjustQuantity(1)"
              >
                <LucidePlus class="h-4 w-4" />
              </button>
            </div>
          </div>

          <div class="flex items-center justify-between rounded-lg bg-teal-50 px-4 py-3">
            <span class="text-sm font-medium text-teal-800">{{ modalAction === 'return' ? '退回金額' : '購買金額' }}</span>
            <span class="text-xl font-bold text-teal-800">{{ formatCurrency(draftTotal) }}</span>
          </div>

          <p v-if="saveError" class="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {{ saveError }}
          </p>
        </div>

        <div class="flex justify-end gap-2 border-t border-gray-100 px-5 py-4">
          <button
            type="button"
            :disabled="saving"
            class="rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
            @click="closeModal"
          >
            取消
          </button>
          <button
            type="button"
            :disabled="saving || quantity < 1"
            class="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50"
            @click="submitRecord"
          >
            <LucideLoader2 v-if="saving" class="h-4 w-4 animate-spin" />
            {{ submitLabel }}
          </button>
        </div>
      </div>
    </div>
  </div>
</template>
