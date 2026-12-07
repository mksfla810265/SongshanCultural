<script setup lang="ts">
import { handleCaseClosureLockedError } from '~/utils/apiError'
import { OPERATIONS_ACTIVITY_SEARCH_API, type ActivitySearchPath } from '~~/shared/constants/activity-search'

type EquipmentAction = 'borrow' | 'return'

type EquipmentLineItem = {
  name: string
  quantity: number
}

type EquipmentOption = {
  key: string
  name: string
  unit: string
  isOther?: boolean
}

type EquipmentOperation = {
  id: string
  sequence: number
  action: EquipmentAction
  items: EquipmentLineItem[]
  quantityConfirmed: boolean
  operatedAt: string
  operatorId?: string | null
  operatorName: string
  operatorRole?: string | null
}

type EquipmentBorrowSheet = {
  version: number
  operations: EquipmentOperation[]
  signatures: Record<string, string>
  signatureSaved?: Record<string, boolean>
  signatureSavedAt?: Record<string, string | null>
  returnCompleted: boolean
  returnCompletedAt?: string | null
  returnCompletedById?: string | null
  returnCompletedByName?: string | null
  returnCompletedByRole?: string | null
}

const props = defineProps<{
  activityId: string
  basePath: '/admin/operations' | ActivitySearchPath
}>()

const authStore = useAuthStore()
const readOnly = useActivitySearchReadOnly()
const operationsSearch = useOperationsActivitySearch()

const activityUrl = computed(() => operationsSearch.value
  ? `${OPERATIONS_ACTIVITY_SEARCH_API}/${props.activityId}`
  : `/api/admin/venue-ops/activities/${props.activityId}`)
const equipmentUrl = computed(() => `${activityUrl.value}/${operationsSearch.value ? 'sections/equipment' : 'equipment'}`)
const equipmentWriteUrl = computed(() => props.basePath === '/admin/operations'
  ? `/api/admin/operations/activities/${props.activityId}/equipment`
  : `/api/admin/venue-ops/activities/${props.activityId}/equipment`)

const { data: activity, status: activityStatus } = useFetch(activityUrl)
const { data: savedEquipment, status: equipmentStatus } = useFetch(equipmentUrl)

const OTHER_ITEM_KEY = '__other__'
const equipmentOptions: EquipmentOption[] = [
  { key: '軌道燈(4000k)', name: '軌道燈(4000k)', unit: '個' },
  { key: '軌道燈(黃光3000k)', name: '軌道燈(黃光3000k)', unit: '個' },
  { key: 'A3告示牌(直式)', name: 'A3告示牌(直式)', unit: '個' },
  { key: '紅絨', name: '紅絨', unit: '份' },
  { key: '折疊桌', name: '折疊桌', unit: '張' },
  { key: '折疊椅', name: '折疊椅', unit: '張' },
  { key: '動力線(延長線)', name: '動力線(延長線)', unit: '條' },
  { key: '掃把', name: '掃把', unit: '支' },
  { key: '畚箕', name: '畚箕', unit: '個' },
  { key: '拖把水桶組', name: '拖把水桶組', unit: '組' },
  { key: '刮水刀', name: '刮水刀', unit: '支' },
  { key: '移動式麥克風擴大機(MIPRO)', name: '移動式麥克風擴大機(MIPRO)', unit: '台' },
  { key: OTHER_ITEM_KEY, name: '其他', unit: '件', isOther: true },
]

const operations = ref<EquipmentOperation[]>([])
const signatures = ref<Record<string, string>>({
  applicant: '',
  venueOps: '',
})
const signatureUnits = [
  { key: 'applicant', label: '活動單位' },
  { key: 'venueOps', label: '場務單位' },
]
const signatureSaved = ref<Record<string, boolean>>(blankSignatureSaved())
const signatureSavedAt = ref<Record<string, string | null>>(blankSignatureSavedAt())
const returnCompleted = ref(false)
const returnCompletedAt = ref<string | null>(null)
const returnCompletedById = ref<string | null>(null)
const returnCompletedByName = ref<string | null>(null)
const returnCompletedByRole = ref<string | null>(null)
const hydrated = ref(false)

const modalAction = ref<EquipmentAction | null>(null)
const selectedItems = ref<Record<string, boolean>>({})
const draftQuantities = ref<Record<string, number>>({})
const customItemName = ref('')
const savingAction = ref(false)
const savingConfirmationId = ref<string | null>(null)
const savingCompletion = ref(false)
const savingSignature = ref<string | null>(null)
const saveError = ref('')
const pendingSignatureKey = ref<string | null>(null)
const signatureSuccessKey = ref<string | null>(null)
const quantityConfirmationWarning = ref(false)

const isLoading = computed(() => (
  activityStatus.value === 'pending' || equipmentStatus.value === 'pending'
))

const activityName = computed(() => (activity.value as any)?.activityName || '')
const organizationName = computed(() => (activity.value as any)?.organizationName || '')

const operatorName = computed(() => (
  authStore.user?.name
  || authStore.user?.account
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
const allOperationsQuantityConfirmed = computed(() => (
  operations.value.length > 0
  && operations.value.every(operation => operation.quantityConfirmed)
))
const hasSavedSignature = computed(() => signatureUnits.some(unit => signatureSaved.value[unit.key]))
const canOperateEquipment = computed(() => !readOnly.value && !returnCompleted.value && !hasSavedSignature.value)
const canCompleteReturn = computed(() => (
  !readOnly.value
  && isBalanced.value
  && !returnCompleted.value
  && allOperationsQuantityConfirmed.value
  && areAllSignaturesSaved(signatureSaved.value)
  && !!signatures.value.applicant
  && !!signatures.value.venueOps
))

const modalTitle = computed(() => (modalAction.value === 'return' ? '新增歸還紀錄' : '新增借用紀錄'))
const modalSubmitLabel = computed(() => (modalAction.value === 'return' ? '確認歸還' : '確認借用'))

const selectableItems = computed<EquipmentOption[]>(() => {
  if (modalAction.value !== 'return') return equipmentOptions
  return summaryRows.value
    .filter(item => item.outstanding > 0)
    .map(item => ({
      key: item.name,
      name: item.name,
      unit: '',
    }))
})

const selectedLineItems = computed(() => selectableItems.value
  .filter(item => selectedItems.value[item.key])
  .map(item => ({
    key: item.key,
    name: item.isOther ? customItemName.value.trim() : item.name,
    displayName: item.isOther ? (customItemName.value.trim() || item.name) : item.name,
    unit: item.unit,
    quantity: draftQuantities.value[item.key] || 0,
    max: modalAction.value === 'return' ? outstandingQuantity(item.name) : undefined,
  })))

const canSubmitModal = computed(() => {
  if (selectedLineItems.value.length === 0) return false
  return selectedLineItems.value.every((item) => {
    if (!item.name) return false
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
    const nextSignatures = normalizeSignatures(sheet.signatures)
    const nextSignatureSaved = normalizeSignatureSaved(sheet.signatureSaved, nextSignatures, !!sheet.returnCompleted)
    const nextSignatureSavedAt = normalizeSignatureSavedAt(sheet.signatureSavedAt, nextSignatures, sheet.returnCompletedAt, !!sheet.returnCompleted)
    operations.value = normalizeOperations(
      sheet.operations,
      signatureUnits.some(unit => !!nextSignatures[unit.key]),
    )
    signatures.value = nextSignatures
    signatureSaved.value = nextSignatureSaved
    signatureSavedAt.value = nextSignatureSavedAt
    returnCompleted.value = !!sheet.returnCompleted
    returnCompletedAt.value = sheet.returnCompletedAt || null
    returnCompletedById.value = sheet.returnCompletedById || null
    returnCompletedByName.value = sheet.returnCompletedByName || null
    returnCompletedByRole.value = sheet.returnCompletedByRole || null
    persistRecoveredSignatureTimestamps(sheet, nextSignatures, nextSignatureSaved, nextSignatureSavedAt)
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
      quantityConfirmed: false,
    }]
  }
}

function findSavedSheet(): EquipmentBorrowSheet | null {
  const section = savedEquipment.value as any
  const act = activity.value as any
  const sectionData = section?.data ?? {}
  const candidates = [
    mergeSheetMetadata(section?.equipmentBorrowSheet, section),
    mergeSheetMetadata(sectionData?.equipmentBorrowSheet, sectionData),
    mergeSheetMetadata(act?.equipmentBorrowSheet, act),
  ]

  return candidates.find(candidate => candidate?.operations?.length) || null
}

function mergeSheetMetadata(sheet: any, source: any): EquipmentBorrowSheet | null {
  if (!sheet) return null
  return {
    ...sheet,
    signatures: sheet.signatures ?? source?.signatures,
    signatureSaved: sheet.signatureSaved ?? source?.signatureSaved,
    signatureSavedAt: sheet.signatureSavedAt ?? source?.signatureSavedAt,
    returnCompleted: sheet.returnCompleted ?? source?.returnCompleted ?? false,
    returnCompletedAt: sheet.returnCompletedAt ?? source?.returnCompletedAt ?? null,
    returnCompletedById: sheet.returnCompletedById ?? source?.returnCompletedById ?? null,
    returnCompletedByName: sheet.returnCompletedByName ?? source?.returnCompletedByName ?? null,
    returnCompletedByRole: sheet.returnCompletedByRole ?? source?.returnCompletedByRole ?? null,
  }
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

function normalizeOperations(source: any[], legacyQuantityConfirmed = false): EquipmentOperation[] {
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
    quantityConfirmed: operation.quantityConfirmed === true || legacyQuantityConfirmed,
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
  if (!canOperateEquipment.value) return
  if (action === 'return' && !hasOutstandingItems.value) return

  modalAction.value = action
  selectedItems.value = {}
  draftQuantities.value = {}
  customItemName.value = ''
}

function closeActionModal() {
  if (savingAction.value) return
  modalAction.value = null
}

function toggleItem(item: EquipmentOption, checked: boolean) {
  selectedItems.value = {
    ...selectedItems.value,
    [item.key]: checked,
  }

  if (checked) {
    draftQuantities.value = {
      ...draftQuantities.value,
      [item.key]: modalAction.value === 'return'
        ? Math.min(1, outstandingQuantity(item.name))
        : 1,
    }
  }
  else if (item.isOther) {
    customItemName.value = ''
  }
}

function setDraftQuantity(key: string, value: string | number) {
  const quantity = normalizeQuantity(value)
  const max = modalAction.value === 'return' ? outstandingQuantity(key) : Number.POSITIVE_INFINITY
  draftQuantities.value = {
    ...draftQuantities.value,
    [key]: Math.min(quantity, max),
  }
}

function adjustDraftQuantity(key: string, delta: number) {
  setDraftQuantity(key, (draftQuantities.value[key] || 0) + delta)
}

async function submitModal() {
  if (!canOperateEquipment.value) return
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
      quantityConfirmed: false,
    },
  ]
  const nextSignatures = returnCompleted.value ? blankSignatures() : signatures.value
  const nextSignatureSaved = returnCompleted.value ? blankSignatureSaved() : signatureSaved.value
  const nextSignatureSavedAt = returnCompleted.value ? blankSignatureSavedAt() : signatureSavedAt.value

  try {
    applySavedSheet(await saveSheet(nextOperations, nextSignatures, nextSignatureSaved, nextSignatureSavedAt, false, null))
    modalAction.value = null
  }
  catch (err) {
    console.error('Failed to save equipment operation:', err)
    if (handleCaseClosureLockedError(err)) return
    saveError.value = '儲存失敗，請稍後再試。'
  }
  finally {
    savingAction.value = false
  }
}

async function setQuantityConfirmed(operationId: string, checked: boolean) {
  if (!canOperateEquipment.value || savingConfirmationId.value) return

  const nextOperations = operations.value.map(operation => (
    operation.id === operationId
      ? { ...operation, quantityConfirmed: checked }
      : operation
  ))

  savingConfirmationId.value = operationId
  saveError.value = ''

  try {
    applySavedSheet(await saveSheet(
      nextOperations,
      signatures.value,
      signatureSaved.value,
      signatureSavedAt.value,
      false,
      null,
    ))
  }
  catch (err) {
    console.error('Failed to save equipment quantity confirmation:', err)
    if (handleCaseClosureLockedError(err)) return
    saveError.value = '數量確認狀態儲存失敗，請稍後再試。'
  }
  finally {
    savingConfirmationId.value = null
  }
}

async function completeReturn() {
  if (!canCompleteReturn.value) return

  savingCompletion.value = true
  saveError.value = ''
  const completedAt = new Date().toISOString()
  const completedById = authStore.userId || null
  const completedByName = operatorName.value
  const completedByRole = authStore.role || null

  try {
    applySavedSheet(await saveSheet(
      operations.value,
      signatures.value,
      signatureSaved.value,
      signatureSavedAt.value,
      true,
      completedAt,
      completedById,
      completedByName,
      completedByRole,
    ))
  }
  catch (err) {
    console.error('Failed to complete equipment return:', err)
    if (handleCaseClosureLockedError(err)) return
    saveError.value = '歸還完畢儲存失敗，請稍後再試。'
  }
  finally {
    savingCompletion.value = false
  }
}

async function saveSignature(key: string) {
  if (readOnly.value) return
  if (!allOperationsQuantityConfirmed.value) {
    quantityConfirmationWarning.value = true
    return
  }
  if (returnCompleted.value || signatureSaved.value[key] || !signatures.value[key]) return
  pendingSignatureKey.value = key
}

function closeSignatureConfirm() {
  if (savingSignature.value) return
  pendingSignatureKey.value = null
}

async function confirmSaveSignature() {
  const key = pendingSignatureKey.value
  if (readOnly.value || !key || returnCompleted.value || signatureSaved.value[key] || !signatures.value[key]) {
    pendingSignatureKey.value = null
    return
  }

  savingSignature.value = key
  saveError.value = ''
  const savedAt = new Date().toISOString()

  try {
    const nextSignatureSaved = {
      ...signatureSaved.value,
      [key]: true,
    }
    const nextSignatureSavedAt = {
      ...signatureSavedAt.value,
      [key]: savedAt,
    }
    applySavedSheet(await saveSheet(operations.value, signatures.value, nextSignatureSaved, nextSignatureSavedAt, false, null))
    pendingSignatureKey.value = null
    signatureSuccessKey.value = key
  }
  catch (err) {
    console.error('Failed to save equipment return signature:', err)
    if (handleCaseClosureLockedError(err)) return
    saveError.value = `${signatureLabel(key)}簽名儲存失敗，請稍後再試。`
  }
  finally {
    savingSignature.value = null
  }
}

function closeSignatureSuccess() {
  signatureSuccessKey.value = null
}

async function saveSheet(
  nextOperations: EquipmentOperation[],
  nextSignatures: Record<string, string>,
  nextSignatureSaved: Record<string, boolean>,
  nextSignatureSavedAt: Record<string, string | null>,
  nextReturnCompleted: boolean,
  nextReturnCompletedAt: string | null,
  nextReturnCompletedById: string | null = null,
  nextReturnCompletedByName: string | null = null,
  nextReturnCompletedByRole: string | null = null,
) {
  const equipmentBorrowSheet: EquipmentBorrowSheet = {
    version: 1,
    operations: nextOperations,
    signatures: nextSignatures,
    signatureSaved: nextSignatureSaved,
    signatureSavedAt: nextSignatureSavedAt,
    returnCompleted: nextReturnCompleted,
    returnCompletedAt: nextReturnCompletedAt,
    returnCompletedById: nextReturnCompletedById,
    returnCompletedByName: nextReturnCompletedByName,
    returnCompletedByRole: nextReturnCompletedByRole,
  }

  const response = await $fetch<any>(equipmentWriteUrl.value, {
    method: 'POST',
    body: {
      equipmentBorrowSheet,
      equipment: buildOutstandingEquipment(nextOperations),
      signatureSaved: nextSignatureSaved,
      signatureSavedAt: nextSignatureSavedAt,
      returnCompleted: nextReturnCompleted,
      returnCompletedAt: nextReturnCompletedAt,
      returnCompletedById: nextReturnCompletedById,
      returnCompletedByName: nextReturnCompletedByName,
      returnCompletedByRole: nextReturnCompletedByRole,
    },
  })

  const savedSheet = response?.equipmentBorrowSheet
    ?? response?.data?.equipmentBorrowSheet

  if (!savedSheet) {
    throw new Error('Backend did not return equipmentBorrowSheet')
  }

  return {
    ...equipmentBorrowSheet,
    ...savedSheet,
    operations: savedSheet.operations ?? nextOperations,
    signatures: savedSheet.signatures ?? nextSignatures,
    signatureSaved: savedSheet.signatureSaved ?? nextSignatureSaved,
    signatureSavedAt: savedSheet.signatureSavedAt ?? nextSignatureSavedAt,
    returnCompleted: savedSheet.returnCompleted ?? nextReturnCompleted,
    returnCompletedAt: savedSheet.returnCompletedAt ?? nextReturnCompletedAt,
    returnCompletedById: savedSheet.returnCompletedById ?? nextReturnCompletedById,
    returnCompletedByName: savedSheet.returnCompletedByName ?? nextReturnCompletedByName,
    returnCompletedByRole: savedSheet.returnCompletedByRole ?? nextReturnCompletedByRole,
  } as EquipmentBorrowSheet
}

function applySavedSheet(sheet: EquipmentBorrowSheet) {
  const nextSignatures = normalizeSignatures(sheet.signatures)
  operations.value = normalizeOperations(
    sheet.operations,
    signatureUnits.some(unit => !!nextSignatures[unit.key]),
  )
  signatures.value = nextSignatures
  signatureSaved.value = normalizeSignatureSaved(sheet.signatureSaved, nextSignatures, !!sheet.returnCompleted)
  signatureSavedAt.value = normalizeSignatureSavedAt(sheet.signatureSavedAt, nextSignatures, sheet.returnCompletedAt, !!sheet.returnCompleted)
  returnCompleted.value = !!sheet.returnCompleted
  returnCompletedAt.value = sheet.returnCompletedAt || null
  returnCompletedById.value = sheet.returnCompletedById || null
  returnCompletedByName.value = sheet.returnCompletedByName || null
  returnCompletedByRole.value = sheet.returnCompletedByRole || null
  if (returnCompleted.value) modalAction.value = null
}

async function persistRecoveredSignatureTimestamps(
  sheet: EquipmentBorrowSheet,
  nextSignatures: Record<string, string>,
  nextSignatureSaved: Record<string, boolean>,
  nextSignatureSavedAt: Record<string, string | null>,
) {
  if (readOnly.value || !hasMissingSignatureTimestamp(sheet.signatureSavedAt, nextSignatures)) return

  try {
    applySavedSheet(await saveSheet(
      normalizeOperations(
        sheet.operations,
        signatureUnits.some(unit => !!nextSignatures[unit.key]),
      ),
      nextSignatures,
      nextSignatureSaved,
      nextSignatureSavedAt,
      !!sheet.returnCompleted,
      sheet.returnCompletedAt || null,
    ))
  }
  catch (err) {
    if (handleCaseClosureLockedError(err)) return

    console.error('Failed to persist recovered signature timestamps:', err)
  }
}

function hasMissingSignatureTimestamp(
  source: Record<string, string | null> | undefined,
  currentSignatures: Record<string, string>,
) {
  return Boolean(
    (currentSignatures.applicant && !source?.applicant)
    || (currentSignatures.venueOps && !source?.venueOps),
  )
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
    venueOps: '',
  }
}

function normalizeSignatures(source: Record<string, string> | undefined) {
  return {
    applicant: source?.applicant || '',
    venueOps: source?.venueOps || '',
  }
}

function blankSignatureSaved() {
  return {
    applicant: false,
    venueOps: false,
  }
}

function blankSignatureSavedAt() {
  return {
    applicant: null,
    venueOps: null,
  }
}

function normalizeSignatureSaved(
  source: Record<string, boolean> | undefined,
  currentSignatures: Record<string, string>,
  completed: boolean,
) {
  if (completed) {
    return {
      applicant: true,
      venueOps: true,
    }
  }

  return {
    applicant: !!source?.applicant || !!currentSignatures.applicant,
    venueOps: !!source?.venueOps || !!currentSignatures.venueOps,
  }
}

function normalizeSignatureSavedAt(
  source: Record<string, string | null> | undefined,
  currentSignatures: Record<string, string>,
  completedAt: string | null | undefined,
  completed: boolean,
) {
  const fallbackAt = completedAt || new Date().toISOString()

  if (completed) {
    return {
      applicant: source?.applicant || (currentSignatures.applicant ? fallbackAt : null),
      venueOps: source?.venueOps || (currentSignatures.venueOps ? fallbackAt : null),
    }
  }

  return {
    applicant: source?.applicant || (currentSignatures.applicant ? fallbackAt : null),
    venueOps: source?.venueOps || (currentSignatures.venueOps ? fallbackAt : null),
  }
}

function areAllSignaturesSaved(source: Record<string, boolean>) {
  return !!source.applicant && !!source.venueOps
}

function signatureLabel(key: string) {
  const labels: Record<string, string> = {
    applicant: '活動單位',
    venueOps: '場務單位',
  }
  return labels[key] || '此欄位'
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
                {{ readOnly ? '檢視已登錄的借用及歸還紀錄。' : '以每次操作建立借用或歸還紀錄。' }}
              </p>
            </div>
            <div v-if="!readOnly" class="flex gap-2">
              <button
                type="button"
                :disabled="!canOperateEquipment"
                class="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50"
                @click="openActionModal('borrow')"
              >
                <LucidePlus class="h-4 w-4" />
                借用
              </button>
              <button
                type="button"
                :disabled="!canOperateEquipment || !hasOutstandingItems"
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
            <table class="w-full min-w-[920px] text-sm">
              <thead>
                <tr class="bg-gray-50 text-left text-xs font-medium uppercase tracking-wider text-gray-500">
                  <th class="px-5 py-3">次序</th>
                  <th class="px-5 py-3">狀態</th>
                  <th class="px-5 py-3">內容</th>
                  <th class="px-5 py-3">操作者</th>
                  <th class="px-5 py-3">操作時間</th>
                  <th class="px-5 py-3">數量確認</th>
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
                  <td class="px-5 py-4">
                    <label class="inline-flex items-center gap-2 text-sm text-gray-700">
                      <input
                        type="checkbox"
                        :checked="operation.quantityConfirmed"
                        :disabled="!canOperateEquipment || !!savingConfirmationId"
                        class="h-4 w-4 rounded border-gray-300 text-teal-600 focus:ring-teal-500 disabled:cursor-not-allowed disabled:opacity-50"
                        @change="setQuantityConfirmed(operation.id, ($event.target as HTMLInputElement).checked)"
                      />
                      <span>已與單位確認數量無誤</span>
                      <LucideLoader2
                        v-if="savingConfirmationId === operation.id"
                        class="h-4 w-4 animate-spin text-teal-600"
                      />
                    </label>
                  </td>
                </tr>
                <tr v-if="operations.length === 0">
                  <td colspan="6" class="px-5 py-10 text-center text-sm text-gray-400">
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
            <div
              v-if="!readOnly && !allOperationsQuantityConfirmed"
              class="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800"
            >
              請先勾選每筆借用或歸還紀錄的「已與單位確認數量無誤」，才能進行簽名。
            </div>
            <UnitSignatureSet
              v-model="signatures"
              :disabled="readOnly || returnCompleted"
              :blocked="!allOperationsQuantityConfirmed"
              :units="signatureUnits"
              :saved-signatures="signatureSaved"
              :saved-at="signatureSavedAt"
              :saving-key="savingSignature"
              @blocked="quantityConfirmationWarning = true"
              @save-signature="saveSignature"
            />
            <button
              v-if="!readOnly && !returnCompleted"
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

          <div
            v-if="returnCompleted"
            class="mt-3 rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800"
          >
            <p>
              已於 {{ formatDateTime(returnCompletedAt) }} 完成歸還簽名。
            </p>
            <p class="mt-1">
              由 {{ returnCompletedByName || '未記錄' }} 確認歸還完畢。
            </p>
          </div>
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
      v-if="!readOnly && modalAction"
      class="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/45 p-4"
      role="dialog"
      aria-modal="true"
      @keydown.esc="closeActionModal"
    >
      <div class="flex max-h-[calc(100vh-2rem)] w-full max-w-2xl flex-col rounded-lg bg-white shadow-xl">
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

        <div class="min-h-0 space-y-5 overflow-y-auto px-5 py-4">
          <div>
            <h3 class="mb-3 text-sm font-medium text-gray-700">選擇物品</h3>
            <div class="grid gap-3 sm:grid-cols-2">
              <div
                v-for="item in selectableItems"
                :key="item.key"
                class="rounded-lg border border-gray-200 px-4 py-3 hover:bg-gray-50"
              >
                <label class="flex cursor-pointer items-center gap-3">
                  <input
                    type="checkbox"
                    :checked="!!selectedItems[item.key]"
                    class="h-4 w-4 rounded border-gray-300 text-teal-600 focus:ring-teal-500"
                    @change="toggleItem(item, ($event.target as HTMLInputElement).checked)"
                  />
                  <span class="text-sm font-medium text-gray-800">{{ item.name }}</span>
                  <span v-if="modalAction === 'return'" class="ml-auto text-xs text-gray-500">
                    可歸還 {{ outstandingQuantity(item.name) }}
                  </span>
                </label>
                <input
                  v-if="item.isOther && selectedItems[item.key]"
                  v-model="customItemName"
                  type="text"
                  maxlength="100"
                  aria-label="其他物品名稱"
                  placeholder="請輸入物品名稱"
                  class="mt-3 h-9 w-full rounded-md border border-gray-300 px-3 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                />
                <p
                  v-if="item.isOther && selectedItems[item.key] && !customItemName.trim()"
                  class="mt-1.5 text-xs text-red-600"
                >
                  請輸入其他物品名稱後再送出。
                </p>
              </div>
            </div>
          </div>

          <div v-if="selectedLineItems.length" class="rounded-lg border border-gray-200">
            <div class="border-b border-gray-100 px-4 py-3 text-sm font-medium text-gray-700">
              數量調整
            </div>
            <div
              v-for="item in selectedLineItems"
              :key="item.key"
              class="flex items-center justify-between gap-3 border-b border-gray-100 px-4 py-3 last:border-b-0"
            >
              <div>
                <p class="text-sm font-medium text-gray-900">{{ item.displayName }}</p>
                <p v-if="item.max !== undefined" class="text-xs text-gray-500">
                  最多可歸還 {{ item.max }}
                </p>
              </div>
              <div class="flex items-center gap-2">
                <button
                  type="button"
                  class="inline-flex h-8 w-8 items-center justify-center rounded-md border border-gray-300 text-gray-600 hover:bg-gray-50"
                  @click="adjustDraftQuantity(item.key, -1)"
                >
                  <LucideMinus class="h-4 w-4" />
                </button>
                <input
                  :value="draftQuantities[item.key] || 0"
                  type="number"
                  min="0"
                  :max="item.max"
                  class="h-8 w-20 rounded-md border border-gray-300 px-2 text-center text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                  @input="setDraftQuantity(item.key, ($event.target as HTMLInputElement).value)"
                />
                <button
                  type="button"
                  class="inline-flex h-8 w-8 items-center justify-center rounded-md border border-gray-300 text-gray-600 hover:bg-gray-50"
                  @click="adjustDraftQuantity(item.key, 1)"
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

    <div
      v-if="!readOnly && quantityConfirmationWarning"
      class="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/45 p-4"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="quantity-confirmation-warning-title"
      @keydown.esc="quantityConfirmationWarning = false"
    >
      <div class="w-full max-w-md rounded-lg bg-white shadow-xl">
        <div class="border-b border-gray-100 px-5 py-4">
          <h2 id="quantity-confirmation-warning-title" class="text-lg font-semibold text-gray-900">
            尚未完成數量確認
          </h2>
        </div>
        <div class="px-5 py-4 text-sm leading-6 text-gray-700">
          請先勾選每筆借用或歸還紀錄的「已與單位確認數量無誤」，完成後才能點選簽名。
        </div>
        <div class="flex justify-end border-t border-gray-100 px-5 py-4">
          <button
            type="button"
            class="rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800"
            @click="quantityConfirmationWarning = false"
          >
            確定
          </button>
        </div>
      </div>
    </div>

    <div
      v-if="!readOnly && pendingSignatureKey"
      class="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/45 p-4"
      role="dialog"
      aria-modal="true"
      @keydown.esc="closeSignatureConfirm"
    >
      <div class="w-full max-w-md rounded-lg bg-white shadow-xl">
        <div class="border-b border-gray-100 px-5 py-4">
          <h2 class="text-lg font-semibold text-gray-900">確認儲存簽名</h2>
        </div>

        <div class="space-y-3 px-5 py-4 text-sm text-gray-700">
          <p>
            請確認「{{ signatureLabel(pendingSignatureKey) }}」簽名是否正確。
          </p>
          <p class="font-medium text-red-700">
            儲存成功後不得清除或重新簽名。
          </p>
        </div>

        <div class="flex justify-end gap-2 border-t border-gray-100 px-5 py-4">
          <button
            type="button"
            :disabled="!!savingSignature"
            class="rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
            @click="closeSignatureConfirm"
          >
            取消
          </button>
          <button
            type="button"
            :disabled="!!savingSignature"
            class="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50"
            @click="confirmSaveSignature"
          >
            <LucideLoader2 v-if="savingSignature" class="h-4 w-4 animate-spin" />
            <LucideSave v-else class="h-4 w-4" />
            確認儲存
          </button>
        </div>
      </div>
    </div>

    <div
      v-if="signatureSuccessKey"
      class="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/45 p-4"
      role="dialog"
      aria-modal="true"
      @keydown.esc="closeSignatureSuccess"
    >
      <div class="w-full max-w-md rounded-lg bg-white shadow-xl">
        <div class="border-b border-gray-100 px-5 py-4">
          <h2 class="text-lg font-semibold text-gray-900">簽名已儲存</h2>
        </div>

        <div class="space-y-3 px-5 py-4 text-sm text-gray-700">
          <p>
            「{{ signatureLabel(signatureSuccessKey) }}」簽名已正確儲存。
          </p>
          <p class="text-gray-500">
            上傳時間：{{ formatDateTime(signatureSavedAt[signatureSuccessKey]) }}
          </p>
        </div>

        <div class="flex justify-end border-t border-gray-100 px-5 py-4">
          <button
            type="button"
            class="rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800"
            @click="closeSignatureSuccess"
          >
            確定
          </button>
        </div>
      </div>
    </div>
  </div>
</template>
