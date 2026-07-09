<script setup lang="ts">
type EquipmentAction = 'borrow' | 'return'

type EquipmentLineItem = {
  name: string
  quantity: number
}

type EquipmentOperation = {
  id: string
  sequence: number
  action: EquipmentAction
  items: EquipmentLineItem[]
  operatedAt: string
  operatorId?: string | null
  operatorName: string
  operatorRole?: string | null
}

type EquipmentBorrowSheet = {
  version: number
  operations: EquipmentOperation[]
  signatures: Record<string, string>
  returnCompleted: boolean
  returnCompletedAt?: string | null
}

const props = defineProps<{
  activityId: string
  basePath: '/admin/operations' | '/admin/venue-ops'
}>()

const authStore = useAuthStore()

const activityUrl = computed(() => `/api/admin/venue-ops/activities/${props.activityId}`)
const equipmentUrl = computed(() => `/api/admin/venue-ops/activities/${props.activityId}/equipment`)

const { data: activity, status: activityStatus } = useFetch(activityUrl)
const { data: savedEquipment, status: equipmentStatus } = useFetch(equipmentUrl)

const equipmentOptions = [
  { name: '桌子', unit: '張' },
  { name: '椅子', unit: '張' },
]

const operations = ref<EquipmentOperation[]>([])
const signatures = ref<Record<string, string>>({
  applicant: '',
  operations: '',
  venueOps: '',
})
const returnCompleted = ref(false)
const returnCompletedAt = ref<string | null>(null)
const hydrated = ref(false)

const modalAction = ref<EquipmentAction | null>(null)
const selectedItems = ref<Record<string, boolean>>({})
const draftQuantities = ref<Record<string, number>>({})
const savingAction = ref(false)
const savingCompletion = ref(false)
const saveError = ref('')

const isLoading = computed(() => (
  activityStatus.value === 'pending' || equipmentStatus.value === 'pending'
))

const activityName = computed(() => (activity.value as any)?.activityName || '')
const organizationName = computed(() => (activity.value as any)?.organizationName || '')

const operatorName = computed(() => (
  authStore.user?.name
  || authStore.user?.email
  || '未命名使用者'
))

const allItemNames = computed(() => {
  const names = new Set<string>()
  for (const operation of operations.value) {
    for (const item of operation.items) names.add(item.name)
  }
  return Array.from(names)
})

const summaryRows = computed(() => allItemNames.value.map((name) => {
  const borrowed = totalByAction(name, 'borrow')
  const returned = totalByAction(name, 'return')
  return {
    name,
    borrowed,
    returned,
    outstanding: borrowed - returned,
  }
}))

const hasOutstandingItems = computed(() => summaryRows.value.some(row => row.outstanding > 0))
const hasAnyBorrowedItems = computed(() => summaryRows.value.some(row => row.borrowed > 0))
const isBalanced = computed(() => hasAnyBorrowedItems.value && summaryRows.value.every(row => row.outstanding === 0))
const canCompleteReturn = computed(() => (
  isBalanced.value
  && !!signatures.value.applicant
  && !!signatures.value.operations
  && !!signatures.value.venueOps
))

const modalTitle = computed(() => (modalAction.value === 'return' ? '新增歸還紀錄' : '新增借用紀錄'))
const modalSubmitLabel = computed(() => (modalAction.value === 'return' ? '確認歸還' : '確認借用'))

const selectableItems = computed(() => {
  if (modalAction.value !== 'return') return equipmentOptions
  return equipmentOptions.filter(item => outstandingQuantity(item.name) > 0)
})

const selectedLineItems = computed(() => selectableItems.value
  .filter(item => selectedItems.value[item.name])
  .map(item => ({
    name: item.name,
    unit: item.unit,
    quantity: draftQuantities.value[item.name] || 0,
    max: modalAction.value === 'return' ? outstandingQuantity(item.name) : undefined,
  })))

const canSubmitModal = computed(() => {
  if (selectedLineItems.value.length === 0) return false
  return selectedLineItems.value.every((item) => {
    if (item.quantity <= 0) return false
    if (modalAction.value === 'return' && item.max !== undefined) return item.quantity <= item.max
    return true
  })
})

watch(
  [activityStatus, equipmentStatus],
  () => {
    if (hydrated.value || isLoading.value) return
    hydrateFromSavedData()
    hydrated.value = true
  },
  { immediate: true },
)

function hydrateFromSavedData() {
  const sheet = findSavedSheet()
  if (sheet) {
    operations.value = normalizeOperations(sheet.operations)
    signatures.value = {
      applicant: sheet.signatures?.applicant || '',
      operations: sheet.signatures?.operations || '',
      venueOps: sheet.signatures?.venueOps || '',
    }
    returnCompleted.value = !!sheet.returnCompleted
    returnCompletedAt.value = sheet.returnCompletedAt || null
    return
  }

  const oldEquipment = findOldEquipment()
  if (oldEquipment.length) {
    operations.value = [{
      id: createOperationId(),
      sequence: 1,
      action: 'borrow',
      items: oldEquipment,
      operatedAt: new Date().toISOString(),
      operatorName: '系統匯入',
    }]
  }
}

function findSavedSheet(): EquipmentBorrowSheet | null {
  const section = savedEquipment.value as any
  const act = activity.value as any
  const candidates = [
    section?.equipmentBorrowSheet,
    section?.data?.equipmentBorrowSheet,
    act?.equipmentBorrowSheet,
  ]

  return candidates.find(candidate => candidate?.operations?.length) || null
}

function findOldEquipment(): EquipmentLineItem[] {
  const section = savedEquipment.value as any
  const act = activity.value as any
  const source = Array.isArray(section?.equipment)
    ? section.equipment
    : Array.isArray(act?.equipment)
      ? act.equipment
      : []

  return source
    .map((item: any) => ({
      name: String(item.name || '').trim(),
      quantity: normalizeQuantity(item.quantity),
    }))
    .filter((item: EquipmentLineItem) => item.name && item.quantity > 0)
}

function normalizeOperations(source: any[]): EquipmentOperation[] {
  return source.map((operation, index) => ({
    id: operation.id || createOperationId(),
    sequence: Number(operation.sequence) || index + 1,
    action: operation.action === 'return' ? 'return' : 'borrow',
    items: Array.isArray(operation.items)
      ? operation.items
        .map((item: any) => ({
          name: String(item.name || '').trim(),
          quantity: normalizeQuantity(item.quantity),
        }))
        .filter((item: EquipmentLineItem) => item.name && item.quantity > 0)
      : [],
    operatedAt: operation.operatedAt || new Date().toISOString(),
    operatorId: operation.operatorId ?? null,
    operatorName: operation.operatorName || '未記錄',
    operatorRole: operation.operatorRole ?? null,
  })).filter(operation => operation.items.length > 0)
}

function normalizeQuantity(value: unknown) {
  const quantity = Number(value)
  if (!Number.isFinite(quantity)) return 0
  return Math.max(0, Math.floor(quantity))
}

function totalByAction(name: string, action: EquipmentAction) {
  return operations.value.reduce((total, operation) => {
    if (operation.action !== action) return total
    return total + operation.items
      .filter(item => item.name === name)
      .reduce((sum, item) => sum + item.quantity, 0)
  }, 0)
}

function outstandingQuantity(name: string) {
  return totalByAction(name, 'borrow') - totalByAction(name, 'return')
}

function openActionModal(action: EquipmentAction) {
  if (action === 'return' && !hasOutstandingItems.value) return

  modalAction.value = action
  selectedItems.value = {}
  draftQuantities.value = {}
}

function closeActionModal() {
  if (savingAction.value) return
  modalAction.value = null
}

function toggleItem(name: string, checked: boolean) {
  selectedItems.value = {
    ...selectedItems.value,
    [name]: checked,
  }

  if (checked) {
    draftQuantities.value = {
      ...draftQuantities.value,
      [name]: modalAction.value === 'return'
        ? Math.min(1, outstandingQuantity(name))
        : 1,
    }
  }
}

function setDraftQuantity(name: string, value: string | number) {
  const quantity = normalizeQuantity(value)
  const max = modalAction.value === 'return' ? outstandingQuantity(name) : Number.POSITIVE_INFINITY
  draftQuantities.value = {
    ...draftQuantities.value,
    [name]: Math.min(quantity, max),
  }
}

function adjustDraftQuantity(name: string, delta: number) {
  setDraftQuantity(name, (draftQuantities.value[name] || 0) + delta)
}

async function submitModal() {
  if (!modalAction.value || !canSubmitModal.value) return

  savingAction.value = true
  saveError.value = ''

  const nextOperations = [
    ...operations.value,
    {
      id: createOperationId(),
      sequence: operations.value.length + 1,
      action: modalAction.value,
      items: selectedLineItems.value.map(item => ({
        name: item.name,
        quantity: item.quantity,
      })),
      operatedAt: new Date().toISOString(),
      operatorId: authStore.userId,
      operatorName: operatorName.value,
      operatorRole: authStore.role,
    },
  ]
  const nextSignatures = returnCompleted.value ? blankSignatures() : signatures.value

  try {
    applySavedSheet(await saveSheet(nextOperations, nextSignatures, false, null))
    modalAction.value = null
  }
  catch (err) {
    console.error('Failed to save equipment operation:', err)
    saveError.value = '儲存失敗，請稍後再試。'
  }
  finally {
    savingAction.value = false
  }
}

async function completeReturn() {
  if (!canCompleteReturn.value) return

  savingCompletion.value = true
  saveError.value = ''
  const completedAt = new Date().toISOString()

  try {
    applySavedSheet(await saveSheet(operations.value, signatures.value, true, completedAt))
  }
  catch (err) {
    console.error('Failed to complete equipment return:', err)
    saveError.value = '歸還完畢儲存失敗，請稍後再試。'
  }
  finally {
    savingCompletion.value = false
  }
}

async function saveSheet(
  nextOperations: EquipmentOperation[],
  nextSignatures: Record<string, string>,
  nextReturnCompleted: boolean,
  nextReturnCompletedAt: string | null,
) {
  const equipmentBorrowSheet: EquipmentBorrowSheet = {
    version: 1,
    operations: nextOperations,
    signatures: nextSignatures,
    returnCompleted: nextReturnCompleted,
    returnCompletedAt: nextReturnCompletedAt,
  }

  const response = await $fetch<any>(equipmentUrl.value, {
    method: 'POST',
    body: {
      equipmentBorrowSheet,
      equipment: buildOutstandingEquipment(nextOperations),
      returnCompleted: nextReturnCompleted,
      returnCompletedAt: nextReturnCompletedAt,
    },
  })

  if (!response?.equipmentBorrowSheet) {
    throw new Error('Backend did not return equipmentBorrowSheet')
  }

  return response.equipmentBorrowSheet as EquipmentBorrowSheet
}

function applySavedSheet(sheet: EquipmentBorrowSheet) {
  operations.value = normalizeOperations(sheet.operations)
  signatures.value = {
    applicant: sheet.signatures?.applicant || '',
    operations: sheet.signatures?.operations || '',
    venueOps: sheet.signatures?.venueOps || '',
  }
  returnCompleted.value = !!sheet.returnCompleted
  returnCompletedAt.value = sheet.returnCompletedAt || null
}

function buildOutstandingEquipment(source: EquipmentOperation[]) {
  const names = new Set<string>()
  for (const operation of source) {
    for (const item of operation.items) names.add(item.name)
  }

  return Array.from(names)
    .map(name => ({
      name,
      quantity: source.reduce((total, operation) => {
        const quantity = operation.items
          .filter(item => item.name === name)
          .reduce((sum, item) => sum + item.quantity, 0)
        return operation.action === 'borrow' ? total + quantity : total - quantity
      }, 0),
    }))
    .filter(item => item.quantity > 0)
}

function blankSignatures() {
  return {
    applicant: '',
    operations: '',
    venueOps: '',
  }
}

function createOperationId() {
  return globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`
}

function formatDateTime(value: string | null | undefined) {
  if (!value) return '-'
  return new Intl.DateTimeFormat('zh-TW', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(value))
}
</script>

<template>
  <div>
    <div v-if="isLoading" class="flex justify-center py-12">
      <LucideLoader2 class="h-8 w-8 animate-spin text-teal-700" />
    </div>

    <template v-else>
      <div class="mb-6">
        <NuxtLink
          :to="`${basePath}/${activityId}`"
          class="mb-2 inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-700"
        >
          <LucideArrowLeft class="h-4 w-4" />
          返回活動詳情
        </NuxtLink>
        <h1 class="text-2xl font-bold text-gray-900">借用單</h1>
        <p v-if="activityName || organizationName" class="mt-1 text-sm text-gray-500">
          {{ activityName }} · {{ organizationName }}
        </p>
      </div>

      <div class="space-y-5">
        <div class="rounded-lg border border-gray-200 bg-white p-5 shadow-sm">
          <div class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 class="flex items-center gap-2 text-base font-semibold text-gray-900">
                <LucideClipboardList class="h-5 w-5 text-teal-600" />
                操作狀態
              </h2>
              <p class="mt-1 text-sm text-gray-500">
                以每次操作建立借用或歸還紀錄。
              </p>
            </div>
            <div class="flex gap-2">
              <button
                type="button"
                class="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800"
                @click="openActionModal('borrow')"
              >
                <LucidePlus class="h-4 w-4" />
                借用
              </button>
              <button
                type="button"
                :disabled="!hasOutstandingItems"
                class="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
                @click="openActionModal('return')"
              >
                <LucideUndo2 class="h-4 w-4" />
                歸還
              </button>
            </div>
          </div>
        </div>

        <div class="rounded-lg border border-gray-200 bg-white shadow-sm">
          <div class="border-b border-gray-100 px-5 py-4">
            <h2 class="flex items-center gap-2 font-semibold text-gray-900">
              <LucideListChecks class="h-5 w-5 text-teal-600" />
              借用紀錄
            </h2>
          </div>

          <div class="overflow-x-auto">
            <table class="w-full min-w-[760px] text-sm">
              <thead>
                <tr class="bg-gray-50 text-left text-xs font-medium uppercase tracking-wider text-gray-500">
                  <th class="px-5 py-3">次序</th>
                  <th class="px-5 py-3">狀態</th>
                  <th class="px-5 py-3">內容</th>
                  <th class="px-5 py-3">操作者</th>
                  <th class="px-5 py-3">操作時間</th>
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="operation in operations"
                  :key="operation.id"
                  class="border-t border-gray-100"
                >
                  <td class="px-5 py-4 font-medium text-gray-900">
                    第 {{ operation.sequence }} 次
                  </td>
                  <td class="px-5 py-4">
                    <span
                      class="inline-flex rounded-full px-2.5 py-1 text-xs font-medium"
                      :class="operation.action === 'borrow' ? 'bg-teal-50 text-teal-700' : 'bg-amber-50 text-amber-700'"
                    >
                      {{ operation.action === 'borrow' ? '借用' : '歸還' }}
                    </span>
                  </td>
                  <td class="px-5 py-4 text-gray-700">
                    <div class="flex flex-wrap gap-2">
                      <span
                        v-for="item in operation.items"
                        :key="`${operation.id}-${item.name}`"
                        class="rounded-md bg-gray-100 px-2 py-1"
                      >
                        {{ item.name }} {{ item.quantity }}
                      </span>
                    </div>
                  </td>
                  <td class="px-5 py-4 text-gray-600">
                    {{ operation.operatorName }}
                  </td>
                  <td class="px-5 py-4 text-gray-600">
                    {{ formatDateTime(operation.operatedAt) }}
                  </td>
                </tr>
                <tr v-if="operations.length === 0">
                  <td colspan="5" class="px-5 py-10 text-center text-sm text-gray-400">
                    尚無借用或歸還紀錄
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <div class="rounded-lg border border-gray-200 bg-white p-5 shadow-sm">
          <h2 class="mb-4 flex items-center gap-2 font-semibold text-gray-900">
            <LucidePenLine class="h-5 w-5 text-teal-600" />
            歸還簽名
          </h2>

          <div v-if="!isBalanced" class="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
            借用與歸還數量尚未相符，需全數歸還後才能進行歸還簽名。
          </div>
          <div v-else class="space-y-4">
            <UnitSignatureSet v-model="signatures" />
            <button
              type="button"
              :disabled="!canCompleteReturn || savingCompletion"
              class="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-teal-700 px-5 py-3 text-sm font-medium text-white hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
              @click="completeReturn"
            >
              <LucideLoader2 v-if="savingCompletion" class="h-4 w-4 animate-spin" />
              <LucideCheckCircle2 v-else class="h-4 w-4" />
              歸還完畢
            </button>
          </div>

          <p v-if="returnCompleted" class="mt-3 text-sm text-green-700">
            已於 {{ formatDateTime(returnCompletedAt) }} 完成歸還簽名。
          </p>
        </div>

        <div class="rounded-lg border border-gray-200 bg-white shadow-sm">
          <div class="border-b border-gray-100 px-5 py-4">
            <h2 class="flex items-center gap-2 font-semibold text-gray-900">
              <LucideCalculator class="h-5 w-5 text-teal-600" />
              借用統計
            </h2>
          </div>

          <div class="overflow-x-auto">
            <table class="w-full min-w-[560px] text-sm">
              <thead>
                <tr class="bg-gray-50 text-left text-xs font-medium uppercase tracking-wider text-gray-500">
                  <th class="px-5 py-3">物品</th>
                  <th class="px-5 py-3 text-right">借出</th>
                  <th class="px-5 py-3 text-right">歸還</th>
                  <th class="px-5 py-3 text-right">未歸還</th>
                  <th class="px-5 py-3 text-right">狀態</th>
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="row in summaryRows"
                  :key="row.name"
                  class="border-t border-gray-100"
                >
                  <td class="px-5 py-3 font-medium text-gray-900">{{ row.name }}</td>
                  <td class="px-5 py-3 text-right text-gray-700">{{ row.borrowed }}</td>
                  <td class="px-5 py-3 text-right text-gray-700">{{ row.returned }}</td>
                  <td class="px-5 py-3 text-right font-medium" :class="row.outstanding === 0 ? 'text-green-700' : 'text-amber-700'">
                    {{ row.outstanding }}
                  </td>
                  <td class="px-5 py-3 text-right">
                    <span
                      class="inline-flex rounded-full px-2.5 py-1 text-xs font-medium"
                      :class="row.outstanding === 0 ? 'bg-green-50 text-green-700' : 'bg-amber-50 text-amber-700'"
                    >
                      {{ row.outstanding === 0 ? '已平衡' : '待歸還' }}
                    </span>
                  </td>
                </tr>
                <tr v-if="summaryRows.length === 0">
                  <td colspan="5" class="px-5 py-8 text-center text-sm text-gray-400">
                    尚無借用統計
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <p v-if="saveError" class="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {{ saveError }}
        </p>
      </div>
    </template>

    <div
      v-if="modalAction"
      class="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/45 p-4"
      role="dialog"
      aria-modal="true"
      @keydown.esc="closeActionModal"
    >
      <div class="w-full max-w-2xl rounded-lg bg-white shadow-xl">
        <div class="flex items-center justify-between border-b border-gray-100 px-5 py-4">
          <h2 class="text-lg font-semibold text-gray-900">{{ modalTitle }}</h2>
          <button
            type="button"
            class="rounded-md p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600"
            @click="closeActionModal"
          >
            <LucideX class="h-5 w-5" />
          </button>
        </div>

        <div class="space-y-5 px-5 py-4">
          <div>
            <h3 class="mb-3 text-sm font-medium text-gray-700">選擇物品</h3>
            <div class="grid gap-3 sm:grid-cols-2">
              <label
                v-for="item in selectableItems"
                :key="item.name"
                class="flex cursor-pointer items-center gap-3 rounded-lg border border-gray-200 px-4 py-3 hover:bg-gray-50"
              >
                <input
                  type="checkbox"
                  :checked="!!selectedItems[item.name]"
                  class="h-4 w-4 rounded border-gray-300 text-teal-600 focus:ring-teal-500"
                  @change="toggleItem(item.name, ($event.target as HTMLInputElement).checked)"
                />
                <span class="text-sm font-medium text-gray-800">{{ item.name }}</span>
                <span v-if="modalAction === 'return'" class="ml-auto text-xs text-gray-500">
                  可歸還 {{ outstandingQuantity(item.name) }}
                </span>
              </label>
            </div>
          </div>

          <div v-if="selectedLineItems.length" class="rounded-lg border border-gray-200">
            <div class="border-b border-gray-100 px-4 py-3 text-sm font-medium text-gray-700">
              數量調整
            </div>
            <div
              v-for="item in selectedLineItems"
              :key="item.name"
              class="flex items-center justify-between gap-3 border-b border-gray-100 px-4 py-3 last:border-b-0"
            >
              <div>
                <p class="text-sm font-medium text-gray-900">{{ item.name }}</p>
                <p v-if="item.max !== undefined" class="text-xs text-gray-500">
                  最多可歸還 {{ item.max }}
                </p>
              </div>
              <div class="flex items-center gap-2">
                <button
                  type="button"
                  class="inline-flex h-8 w-8 items-center justify-center rounded-md border border-gray-300 text-gray-600 hover:bg-gray-50"
                  @click="adjustDraftQuantity(item.name, -1)"
                >
                  <LucideMinus class="h-4 w-4" />
                </button>
                <input
                  :value="draftQuantities[item.name] || 0"
                  type="number"
                  min="0"
                  :max="item.max"
                  class="h-8 w-20 rounded-md border border-gray-300 px-2 text-center text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                  @input="setDraftQuantity(item.name, ($event.target as HTMLInputElement).value)"
                />
                <button
                  type="button"
                  class="inline-flex h-8 w-8 items-center justify-center rounded-md border border-gray-300 text-gray-600 hover:bg-gray-50"
                  @click="adjustDraftQuantity(item.name, 1)"
                >
                  <LucidePlus class="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>

          <p v-if="modalAction === 'return' && selectableItems.length === 0" class="text-sm text-gray-500">
            目前沒有可歸還的物品。
          </p>
        </div>

        <div class="flex justify-end gap-2 border-t border-gray-100 px-5 py-4">
          <button
            type="button"
            class="rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
            @click="closeActionModal"
          >
            取消
          </button>
          <button
            type="button"
            :disabled="!canSubmitModal || savingAction"
            class="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50"
            @click="submitModal"
          >
            <LucideLoader2 v-if="savingAction" class="h-4 w-4 animate-spin" />
            {{ modalSubmitLabel }}
          </button>
        </div>
      </div>
    </div>
  </div>
</template>
