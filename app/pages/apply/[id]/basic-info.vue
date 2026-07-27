<script setup lang="ts">
import { useForm, useField } from 'vee-validate'
import { toTypedSchema } from '@vee-validate/zod'
import { basicInfoSchema, type BasicInfoForm } from '~~/shared/schemas'
import { VENUES } from '~~/shared/constants/venues'
import { calculateBasicInfoCompletionPercent } from '~~/shared/utils/basic-info-progress'

definePageMeta({ layout: 'applicant' })

const route = useRoute()
const applicationId = route.params.id as string
const notificationStore = useNotificationStore()

const { data: existing } = await useFetch(`/api/applications/${applicationId}/basic-info`)
const { data: application } = await useFetch(`/api/applications/${applicationId}`)

interface VenueDateRange {
  start: string
  end: string
}

interface ApplicantInfo {
  id?: string | null
  name?: string | null
  phone?: string | null
}

interface BusinessContact {
  name?: string | null
  phone?: string | null
}

type MaybeArray<T> = T | T[] | null | undefined

interface VenueApplicationDates {
  venueId: string
  venueName?: string
  moveIn?: VenueDateRange
  activity?: VenueDateRange
  moveOut?: VenueDateRange
}

interface ApplicationWithApplicant {
  applicant?: ApplicantInfo | null
  basicInfo?: (Record<string, any> & {
    businessContacts?: MaybeArray<BusinessContact>
    primaryContact?: BusinessContact | null
  }) | null
}

function normalizeDateInput(value: unknown): string {
  if (!value || typeof value !== 'string') return ''
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) return ''
  const y = parsed.getFullYear()
  const m = String(parsed.getMonth() + 1).padStart(2, '0')
  const d = String(parsed.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function getDefaultBasicInfoValues(): BasicInfoForm {
  return {
    organizationName: '',
    activityName: '',
    venueIds: [],
    moveInStartDate: '',
    moveInEndDate: '',
    activityStartDate: '',
    activityEndDate: '',
    moveOutStartDate: '',
    moveOutEndDate: '',
    primaryContact: { name: '', phone: '' },
    companyPhone: '',
    secondaryContacts: [{ name: '', phone: '' }],
    activityType: '',
    admissionType: '',
    activityDescription: '',
    unifiedBusinessNumber: '',
  }
}

function normalizeBasicInfoValues(value: unknown): BasicInfoForm {
  const defaults = getDefaultBasicInfoValues()
  if (!value) return defaults

  const data = value as Partial<BasicInfoForm> & {
    secondaryContact?: { name?: string; phone?: string } | null
  }
  const legacySecondaryContact = data.secondaryContact
  const secondaryContacts = Array.isArray(data.secondaryContacts)
    ? data.secondaryContacts
    : (legacySecondaryContact?.name || legacySecondaryContact?.phone ? [legacySecondaryContact] : defaults.secondaryContacts)

  return {
    ...defaults,
    ...data,
    primaryContact: {
      name: data.primaryContact?.name ?? '',
      phone: data.primaryContact?.phone ?? '',
    },
    companyPhone: data.companyPhone ?? '',
    secondaryContacts: secondaryContacts.length > 0
      ? secondaryContacts.map((contact) => ({
          name: contact?.name ?? '',
          phone: contact?.phone ?? '',
        }))
      : defaults.secondaryContacts,
    moveInStartDate: normalizeDateInput((data as any).moveInStartDate),
    moveInEndDate: normalizeDateInput((data as any).moveInEndDate),
    activityStartDate: normalizeDateInput((data as any).activityStartDate),
    activityEndDate: normalizeDateInput((data as any).activityEndDate),
    moveOutStartDate: normalizeDateInput((data as any).moveOutStartDate),
    moveOutEndDate: normalizeDateInput((data as any).moveOutEndDate),
    activityType: data.activityType ?? '',
    admissionType: data.admissionType ?? '',
  }
}

const validationSchema = toTypedSchema(basicInfoSchema)

const { handleSubmit, values, setValues } = useForm<BasicInfoForm>({
  validationSchema,
  initialValues: normalizeBasicInfoValues(existing.value),
})

const liveStepperProgress = useState<Record<string, Record<string, unknown>>>(
  `application-stepper-live-progress-${applicationId}`,
  () => ({}),
)

watch(
  () => existing.value,
  (next) => {
    if (!next) return
    setValues(normalizeBasicInfoValues(next))
  },
  { immediate: true },
)

watch(
  () => ({
    organizationName: values.organizationName ?? '',
    activityName: values.activityName ?? '',
    venueIds: [...(values.venueIds ?? [])],
    moveInStartDate: values.moveInStartDate ?? '',
    moveInEndDate: values.moveInEndDate ?? '',
    activityStartDate: values.activityStartDate ?? '',
    activityEndDate: values.activityEndDate ?? '',
    moveOutStartDate: values.moveOutStartDate ?? '',
    moveOutEndDate: values.moveOutEndDate ?? '',
    primaryContact: {
      name: values.primaryContact?.name ?? '',
      phone: values.primaryContact?.phone ?? '',
    },
    companyPhone: values.companyPhone ?? '',
    secondaryContacts: (values.secondaryContacts ?? []).map(contact => ({
      name: contact?.name ?? '',
      phone: contact?.phone ?? '',
    })),
    activityType: values.activityType ?? '',
    admissionType: values.admissionType ?? '',
    activityDescription: values.activityDescription ?? '',
    unifiedBusinessNumber: values.unifiedBusinessNumber ?? '',
  }),
  (basicInfoData) => {
    liveStepperProgress.value = {
      ...liveStepperProgress.value,
      'basic-info': basicInfoData,
    }
  },
  { immediate: true },
)

const minSelectableDate = computed(() => '1900-01-01')

const organizationName = useField<string>('organizationName')
const activityName = useField<string>('activityName')
const venueIds = useField<string[]>('venueIds')
const moveInStartDate = useField<string>('moveInStartDate')
const moveInEndDate = useField<string>('moveInEndDate')
const activityStartDate = useField<string>('activityStartDate')
const activityEndDate = useField<string>('activityEndDate')
const moveOutStartDate = useField<string>('moveOutStartDate')
const moveOutEndDate = useField<string>('moveOutEndDate')
const activityType = useField<string>('activityType')
const admissionType = useField<string>('admissionType')
const activityDescription = useField<string>('activityDescription')
const unifiedBusinessNumber = useField<string>('unifiedBusinessNumber')

const dateFieldPrevious = reactive<Record<string, string>>({
  moveInStartDate: values.moveInStartDate ?? '',
  moveInEndDate: values.moveInEndDate ?? '',
  activityStartDate: values.activityStartDate ?? '',
  activityEndDate: values.activityEndDate ?? '',
  moveOutStartDate: values.moveOutStartDate ?? '',
  moveOutEndDate: values.moveOutEndDate ?? '',
})

const hasInitialDateData = computed(() =>
  [
    values.moveInStartDate,
    values.moveInEndDate,
    values.activityStartDate,
    values.activityEndDate,
    values.moveOutStartDate,
    values.moveOutEndDate,
  ].some((v) => Boolean(v)),
)

const selectedVenueNames = computed(() => {
  const ids = venueIds.value.value ?? []
  return VENUES.filter((venue) => ids.includes(venue.id)).map((venue) => venue.name)
})

function toArray<T>(value: MaybeArray<T>): T[] {
  if (Array.isArray(value)) return value
  return value == null ? [] : [value]
}

const applicationDetail = computed(() => application.value as ApplicationWithApplicant | null)
const applicant = computed(() => applicationDetail.value?.applicant ?? null)
const applicantInfoSource = computed(() => applicationDetail.value?.basicInfo ?? (existing.value as ApplicationWithApplicant['basicInfo'] | null))
const applicantContacts = computed(() => {
  const info = applicantInfoSource.value
  const businessContacts = toArray(info?.businessContacts)
    .map((contact) => ({
      name: contact?.name?.trim() ?? '',
      phone: contact?.phone?.trim() ?? '',
    }))
    .filter((contact) => contact.name || contact.phone)

  if (businessContacts.length > 0) return businessContacts

  const primaryContact = info?.primaryContact
  if (primaryContact?.name || primaryContact?.phone) {
    return [{
      name: primaryContact.name?.trim() ?? '',
      phone: primaryContact.phone?.trim() ?? '',
    }]
  }

  if (applicant.value?.name || applicant.value?.phone) {
    return [{
      name: applicant.value.name?.trim() ?? '',
      phone: applicant.value.phone?.trim() ?? '',
    }]
  }

  return []
})

const venueDateDisplayGroups = computed(() => {
  const selectedIds = venueIds.value.value ?? []
  const data = existing.value as {
    venueApplicationDates?: VenueApplicationDates[] | null
  } | null
  const venueDates = data?.venueApplicationDates ?? []

  return selectedIds.map((venueId) => {
    const venue = VENUES.find((item) => item.id === venueId)
    const entries = venueDates
      .filter((item) => item.venueId === venueId)
      .map((item) => ({
        moveIn: item.moveIn ?? { start: '', end: '' },
        activity: item.activity ?? { start: '', end: '' },
        moveOut: item.moveOut ?? { start: '', end: '' },
      }))

    return {
      venueId,
      venueName: venue?.name ?? venueDates.find((item) => item.venueId === venueId)?.venueName ?? venueId,
      entries: entries.length > 0
        ? entries
        : [{
            moveIn: { start: moveInStartDate.value.value ?? '', end: moveInEndDate.value.value ?? '' },
            activity: { start: activityStartDate.value.value ?? '', end: activityEndDate.value.value ?? '' },
            moveOut: { start: moveOutStartDate.value.value ?? '', end: moveOutEndDate.value.value ?? '' },
          }],
    }
  })
})

function displayText(value?: string | null) {
  return value?.trim() || '-'
}

function formatDateRange(start?: string | null, end?: string | null) {
  if (start && end) return `${start} ~ ${end}`
  if (start) return `${start} ~`
  if (end) return `~ ${end}`
  return '-'
}

function onUnifiedBusinessNumberInput() {
  const currentValue = unifiedBusinessNumber.value.value ?? ''
  unifiedBusinessNumber.value.value = currentValue.replace(/\D/g, '').slice(0, 8)
}

function hasOverlap(aStart: string, aEnd: string, bStart: string, bEnd: string) {
  return aStart <= bEnd && bStart <= aEnd
}

function shiftDate(value: string, days: number) {
  const date = new Date(`${value}T00:00:00`)
  if (Number.isNaN(date.getTime())) return value
  date.setDate(date.getDate() + days)
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function diffDays(from: string, to: string) {
  const a = new Date(`${from}T00:00:00`)
  const b = new Date(`${to}T00:00:00`)
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return 0
  return Math.round((b.getTime() - a.getTime()) / (1000 * 60 * 60 * 24))
}

function applyLinkedDateAdjustment(field: keyof Pick<BasicInfoForm, 'moveInStartDate' | 'moveInEndDate' | 'activityStartDate' | 'activityEndDate' | 'moveOutStartDate' | 'moveOutEndDate'>) {
  const pushRange = (
    prevEnd: string,
    nextStart: string,
    nextEnd: string,
    setStartField: keyof Pick<BasicInfoForm, 'moveInStartDate' | 'activityStartDate' | 'moveOutStartDate'>,
    setEndField: keyof Pick<BasicInfoForm, 'moveInEndDate' | 'activityEndDate' | 'moveOutEndDate'>,
  ) => {
    if (!prevEnd || !nextStart || !nextEnd) return
    const shiftedStart = shiftDate(prevEnd, 1)
    const delta = diffDays(nextStart, shiftedStart)
    setDateField(setStartField, shiftedStart)
    setDateField(setEndField, shiftDate(nextEnd, delta))
  }

  const pullPrevEnd = (
    prevEnd: string,
    nextStart: string,
    prevEndField: keyof Pick<BasicInfoForm, 'moveInEndDate' | 'activityEndDate'>,
  ) => {
    if (!prevEnd || !nextStart) return
    setDateField(prevEndField, shiftDate(nextStart, -1))
  }

  if (field === 'moveInStartDate' || field === 'moveInEndDate') {
    pushRange(
      moveInEndDate.value.value ?? '',
      activityStartDate.value.value ?? '',
      activityEndDate.value.value ?? '',
      'activityStartDate',
      'activityEndDate',
    )
    pushRange(
      activityEndDate.value.value ?? '',
      moveOutStartDate.value.value ?? '',
      moveOutEndDate.value.value ?? '',
      'moveOutStartDate',
      'moveOutEndDate',
    )
  }
  if (field === 'activityStartDate') {
    pullPrevEnd(
      moveInEndDate.value.value ?? '',
      activityStartDate.value.value ?? '',
      'moveInEndDate',
    )
    pushRange(
      activityEndDate.value.value ?? '',
      moveOutStartDate.value.value ?? '',
      moveOutEndDate.value.value ?? '',
      'moveOutStartDate',
      'moveOutEndDate',
    )
  }
  if (field === 'activityEndDate') {
    pushRange(
      activityEndDate.value.value ?? '',
      moveOutStartDate.value.value ?? '',
      moveOutEndDate.value.value ?? '',
      'moveOutStartDate',
      'moveOutEndDate',
    )
  }
  if (field === 'moveOutStartDate') {
    pullPrevEnd(
      activityEndDate.value.value ?? '',
      moveOutStartDate.value.value ?? '',
      'activityEndDate',
    )
  }
}

function setDateField(
  field: keyof Pick<BasicInfoForm, 'moveInStartDate' | 'moveInEndDate' | 'activityStartDate' | 'activityEndDate' | 'moveOutStartDate' | 'moveOutEndDate'>,
  value: string,
) {
  switch (field) {
    case 'moveInStartDate': moveInStartDate.value.value = value; break
    case 'moveInEndDate': moveInEndDate.value.value = value; break
    case 'activityStartDate': activityStartDate.value.value = value; break
    case 'activityEndDate': activityEndDate.value.value = value; break
    case 'moveOutStartDate': moveOutStartDate.value.value = value; break
    case 'moveOutEndDate': moveOutEndDate.value.value = value; break
  }
}

function getDateField(
  field: keyof Pick<BasicInfoForm, 'moveInStartDate' | 'moveInEndDate' | 'activityStartDate' | 'activityEndDate' | 'moveOutStartDate' | 'moveOutEndDate'>,
) {
  switch (field) {
    case 'moveInStartDate': return moveInStartDate.value.value ?? ''
    case 'moveInEndDate': return moveInEndDate.value.value ?? ''
    case 'activityStartDate': return activityStartDate.value.value ?? ''
    case 'activityEndDate': return activityEndDate.value.value ?? ''
    case 'moveOutStartDate': return moveOutStartDate.value.value ?? ''
    case 'moveOutEndDate': return moveOutEndDate.value.value ?? ''
  }
}

function validateDateField(
  field: keyof Pick<BasicInfoForm, 'moveInStartDate' | 'moveInEndDate' | 'activityStartDate' | 'activityEndDate' | 'moveOutStartDate' | 'moveOutEndDate'>,
) {
  const value = getDateField(field)
  if (!value) return true

  const rollbackValue = hasInitialDateData.value ? (dateFieldPrevious[field] ?? '') : ''
  const snapshot = {
    moveInStartDate: moveInStartDate.value.value ?? '',
    moveInEndDate: moveInEndDate.value.value ?? '',
    activityStartDate: activityStartDate.value.value ?? '',
    activityEndDate: activityEndDate.value.value ?? '',
    moveOutStartDate: moveOutStartDate.value.value ?? '',
    moveOutEndDate: moveOutEndDate.value.value ?? '',
  }
  const restoreSnapshot = () => {
    moveInStartDate.value.value = snapshot.moveInStartDate
    moveInEndDate.value.value = snapshot.moveInEndDate
    activityStartDate.value.value = snapshot.activityStartDate
    activityEndDate.value.value = snapshot.activityEndDate
    moveOutStartDate.value.value = snapshot.moveOutStartDate
    moveOutEndDate.value.value = snapshot.moveOutEndDate
  }

  applyLinkedDateAdjustment(field)

  const ranges = [
    { start: moveInStartDate.value.value ?? '', end: moveInEndDate.value.value ?? '', label: '進場' },
    { start: activityStartDate.value.value ?? '', end: activityEndDate.value.value ?? '', label: '活動' },
    { start: moveOutStartDate.value.value ?? '', end: moveOutEndDate.value.value ?? '', label: '撤場' },
  ]

  const startPoints = ranges.filter((range) => range.start)
  for (let i = 0; i < startPoints.length; i++) {
    for (let j = i + 1; j < startPoints.length; j++) {
      if (startPoints[i].start === startPoints[j].start) {
        restoreSnapshot()
        setDateField(field, rollbackValue)
        notificationStore.add('warning', '日期不可用', `${startPoints[i].label}與${startPoints[j].label}起日不可相同`, 5000)
        return false
      }
    }
  }

  const endPoints = ranges.filter((range) => range.end)
  for (let i = 0; i < endPoints.length; i++) {
    for (let j = i + 1; j < endPoints.length; j++) {
      if (endPoints[i].end === endPoints[j].end) {
        restoreSnapshot()
        setDateField(field, rollbackValue)
        notificationStore.add('warning', '日期不可用', `${endPoints[i].label}與${endPoints[j].label}訖日不可相同`, 5000)
        return false
      }
    }
  }

  for (const range of ranges) {
    if ((range.start && !range.end) || (!range.start && range.end)) continue
    if (range.start && range.end && range.start > range.end) {
      restoreSnapshot()
      setDateField(field, rollbackValue)
      notificationStore.add('warning', '日期不可用', `${range.label}起日不可晚於訖日`, 5000)
      return false
    }
  }

  const completedRanges = ranges.filter((r) => r.start && r.end)
  for (let i = 0; i < completedRanges.length; i++) {
    for (let j = i + 1; j < completedRanges.length; j++) {
      if (completedRanges[i].start === completedRanges[j].start || completedRanges[i].end === completedRanges[j].end) {
        restoreSnapshot()
        setDateField(field, rollbackValue)
        notificationStore.add('warning', '日期不可用', `${completedRanges[i].label}與${completedRanges[j].label}起日或訖日不可相同`, 5000)
        return false
      }
      if (hasOverlap(completedRanges[i].start, completedRanges[i].end, completedRanges[j].start, completedRanges[j].end)) {
        restoreSnapshot()
        setDateField(field, rollbackValue)
        notificationStore.add('warning', '日期重疊', `${completedRanges[i].label}與${completedRanges[j].label}時間不可重疊`, 5000)
        return false
      }
    }
  }

  dateFieldPrevious[field] = getDateField(field)
  dateFieldPrevious.moveInEndDate = moveInEndDate.value.value ?? ''
  dateFieldPrevious.activityStartDate = activityStartDate.value.value ?? ''
  dateFieldPrevious.activityEndDate = activityEndDate.value.value ?? ''
  dateFieldPrevious.moveOutStartDate = moveOutStartDate.value.value ?? ''
  dateFieldPrevious.moveOutEndDate = moveOutEndDate.value.value ?? ''
  return true
}

async function saveFn(data: BasicInfoForm) {
  await $fetch(`/api/applications/${applicationId}/basic-info`, {
    method: 'PUT',
    body: cleanBasicInfoPayload(data),
  })
}

const { isSaving, lastSavedAt, saveNow } = useAutoSave({
  data: computed(() => values as BasicInfoForm),
  saveFn,
})

const completionPercent = computed(() =>
  calculateBasicInfoCompletionPercent(values),
)

function toggleVenue(venueId: string) {
  const current = venueIds.value.value ?? []
  if (current.includes(venueId)) {
    venueIds.value.value = current.filter((id: string) => id !== venueId)
  } else {
    venueIds.value.value = [...current, venueId]
  }
}

function cleanBasicInfoPayload(data: BasicInfoForm) {
  const secondary = (data.secondaryContacts ?? [])
    .map((contact) => ({
      name: contact.name?.trim() ?? '',
      phone: contact.phone?.trim() ?? '',
    }))
    .filter((contact) => contact.name || contact.phone)

  return {
    ...data,
    primaryContact: {
      name: data.primaryContact?.name?.trim() ?? '',
      phone: data.primaryContact?.phone?.trim() ?? '',
    },
    companyPhone: data.companyPhone?.trim() ?? '',
    secondaryContacts: secondary,
  }
}

const activityTypes = ['展覽', '演出', '市集', '講座', '工作坊', '其他']
const admissionTypes = ['免費', '售票', '邀請制', '其他']

const isSubmitting = ref(false)

const onSubmit = handleSubmit(
  async (formValues) => {
    isSubmitting.value = true
    try {
      await saveFn(formValues)
      await navigateTo(`/apply/${applicationId}/venue-layout`)
    } catch (error) {
      console.error('[basic-info] submit failed:', error)
      notificationStore.add('error', '儲存失敗', '請稍後再試', 5000)
    } finally {
      isSubmitting.value = false
    }
  },
  () => {
    notificationStore.add('warning', '資料尚未完成', '請確認必填欄位已填寫完成', 5000)
  },
)
</script>

<template>
  <div class="space-y-6">
    <div class="flex items-center justify-between">
      <div>
        <h1 class="flex items-center gap-3 text-2xl font-bold text-gray-900">
          申請單位基本資料
          <span
            class="inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium"
            :class="completionPercent >= 100 ? 'bg-success/10 text-success' : 'bg-secondary-100 text-secondary-700'"
          >
            {{ completionPercent }}%
          </span>
        </h1>
        <p class="mt-1 text-sm text-gray-500">請確認申請資訊並填寫活動資料</p>
      </div>
      <div class="flex items-center gap-3">
        <span v-if="isSaving" class="text-xs text-gray-400">儲存中...</span>
        <span v-else-if="lastSavedAt" class="text-xs text-gray-400">已自動儲存</span>
        <button
          type="button"
          class="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors"
          :disabled="isSaving"
          @click="saveNow"
        >
          儲存
        </button>
      </div>
    </div>

    <form class="space-y-6" @submit.prevent="onSubmit">
      <FormSection title="申請資訊" :collapsible="false">
        <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div class="rounded-lg bg-gray-50 p-4">
            <p class="text-xs font-medium text-gray-500">申請單位</p>
            <p class="mt-1 text-sm font-semibold text-gray-900">{{ displayText(organizationName.value.value) }}</p>
          </div>
          <div class="rounded-lg bg-gray-50 p-4">
            <p class="text-xs font-medium text-gray-500">統一編號</p>
            <p class="mt-1 text-sm font-semibold text-gray-900">{{ displayText(unifiedBusinessNumber.value.value) }}</p>
          </div>
          <div class="rounded-lg bg-gray-50 p-4">
            <p class="text-xs font-medium text-gray-500">活動名稱</p>
            <p class="mt-1 text-sm font-semibold text-gray-900">{{ displayText(activityName.value.value) }}</p>
          </div>
          <div class="rounded-lg bg-gray-50 p-4 sm:col-span-2 lg:col-span-3">
            <p class="text-xs font-medium text-gray-500">連絡電話</p>
            <div v-if="applicantContacts.length" class="mt-3 space-y-2">
              <div
                v-for="(contact, index) in applicantContacts"
                :key="index"
                class="grid gap-2 rounded-md bg-white p-3 text-sm sm:grid-cols-2"
              >
                <p>
                  <span class="text-gray-500">申請人：</span>
                  <span class="font-medium text-gray-900">{{ displayText(contact.name) }}</span>
                </p>
                <p>
                  <span class="text-gray-500">電話：</span>
                  <span class="font-medium text-gray-900">{{ displayText(contact.phone) }}</span>
                </p>
              </div>
            </div>
            <p v-else class="mt-1 text-sm font-semibold text-gray-900">-</p>
          </div>
          <div class="rounded-lg bg-gray-50 p-4 sm:col-span-2 lg:col-span-3">
            <p class="text-xs font-medium text-gray-500">租用場地</p>
            <div v-if="selectedVenueNames.length" class="mt-2 flex flex-wrap gap-2">
              <span v-for="name in selectedVenueNames" :key="name" class="rounded-full bg-teal-50 px-3 py-1 text-xs font-medium text-teal-700">
                {{ name }}
              </span>
            </div>
            <p v-else class="mt-1 text-sm font-semibold text-gray-900">-</p>
          </div>
          <div class="rounded-lg bg-gray-50 p-4 sm:col-span-2 lg:col-span-3">
            <p class="text-xs font-medium text-gray-500">使用時段</p>
            <div v-if="venueDateDisplayGroups.length" class="mt-3 space-y-3">
              <div
                v-for="group in venueDateDisplayGroups"
                :key="group.venueId"
                class="rounded-lg border border-gray-200 bg-white p-3"
              >
                <p class="text-sm font-semibold text-gray-900">{{ group.venueName }}</p>
                <div class="mt-2 space-y-2">
                  <div
                    v-for="(entry, index) in group.entries"
                    :key="index"
                    class="grid gap-2 rounded-md bg-gray-50 p-3 text-sm sm:grid-cols-3"
                  >
                    <p><span class="text-gray-500">進場：</span><span class="font-medium text-gray-900">{{ formatDateRange(entry.moveIn.start, entry.moveIn.end) }}</span></p>
                    <p><span class="text-gray-500">活動：</span><span class="font-medium text-gray-900">{{ formatDateRange(entry.activity.start, entry.activity.end) }}</span></p>
                    <p><span class="text-gray-500">撤場：</span><span class="font-medium text-gray-900">{{ formatDateRange(entry.moveOut.start, entry.moveOut.end) }}</span></p>
                  </div>
                </div>
              </div>
            </div>
            <p v-else class="mt-1 text-sm font-semibold text-gray-900">-</p>
          </div>
        </div>
      </FormSection>

      <FormSection title="活動類型" access-key="basic-info.activity-type" :collapsible="false">
        <div class="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <FormField label="活動類型" name="activityType" required>
            <select
              v-model="activityType.value.value"
              class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
              :class="activityType.value.value ? 'text-gray-900' : 'text-gray-400'"
            >
              <option value="" disabled hidden>請選擇活動類型</option>
              <option v-for="t in activityTypes" :key="t" :value="t">{{ t }}</option>
            </select>
          </FormField>
          <FormField label="入場方式" name="admissionType" required>
            <select
              v-model="admissionType.value.value"
              class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
              :class="admissionType.value.value ? 'text-gray-900' : 'text-gray-400'"
            >
              <option value="" disabled hidden>請選擇入場方式</option>
              <option v-for="t in admissionTypes" :key="t" :value="t">{{ t }}</option>
            </select>
          </FormField>
        </div>
        <FormField label="活動說明" name="activityDescription" required>
          <textarea v-model="activityDescription.value.value" rows="4" class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500" />
        </FormField>
      </FormSection>

    </form>
  </div>
</template>
