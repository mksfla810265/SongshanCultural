import { toROCYear, toTaipeiTimestamp } from '~~/shared/utils/date'
import type { FireIsolationPeriodInput, FireIsolationProgressInput } from '~~/shared/utils/fire-isolation-progress'
import { activityContactText, type ActivityListContacts } from './activityContacts'

interface FireIsolationPrintFields extends FireIsolationProgressInput {
  reasons?: {
    dustAndConstruction?: boolean | null
    smokeAndFlash?: boolean | null
    other?: string | null
  } | null
}

export interface FireIsolationPrintActivity extends ActivityListContacts {
  id: string
  activityName?: string | null
  organizationName?: string | null
  submittedAt?: string | null
  moveInStartDate?: string | null
  moveOutEndDate?: string | null
  fireIsolation?: FireIsolationPrintFields | null
}

export interface FireIsolationPrintFormData {
  applicationNumber: string
  activityName: string
  organizationName: string
  submittedDate: string
  contactName: string
  landline: string
  mobile: string
  unclassifiedPhone: string
  venueName: string
  reasons: { dust: boolean, flash: boolean, smoke: boolean, other: string }
  scheduleRows: Array<{ date: string, time: string }>
}

// Fixed codes keep printed numbers stable when an activity's venues change order.
const venueSerialNumbers = new Map([
  ['warehouse-1', '01'],
  ['warehouse-2', '02'],
  ['warehouse-3', '03'],
  ['warehouse-4', '04'],
  ['warehouse-5', '05'],
  ['multi-function-hall', '06'],
  ['north-tobacco-factory', '07'],
  ['north-tobacco-factory-east', '08'],
  ['north-tobacco-factory-west', '09'],
  ['south-tobacco-factory', '10'],
  ['creative-space', '11'],
  ['mens-bathhouse', '12'],
  ['kitchen', '13'],
  ['art-alley-space', '14'],
  ['art-different-space', '15'],
  ['art-thought-space', '16'],
  ['art-realm-space', '17'],
  ['cultural-exchange-center', '18'],
  ['inspection-room', '19'],
  ['baroque-garden', '20'],
  ['creative-street-full', '21'],
  ['creative-street-east', '22'],
  ['creative-street-west', '23'],
  ['coconut-boulevard', '24'],
  ['coconut-entrance', '25'],
  ['office-courtyard', '26'],
  ['ecological-pond-boardwalk', '27'],
  ['maple-boulevard', '28'],
  ['small-roundabout', '29'],
  ['songyan-entrance', '30'],
])

// Taiwan fixed-line numbering plan, with local subscriber numbers as a fallback.
const landlinePatterns = [
  /^(?:02[235-8]|04[23])\d{7}$/,
  /^(?:03[2-689]|04[78]|049[2-9]|05[2-7]|06[235-79]|07[2-9]|08[478])\d{6}$/,
  /^(?:(?:037|089)[2-9]|082[2-57-9])\d{5}$/,
  /^(?:08266|0836[2-9])\d{4}$/,
  /^[2-9]\d{6,7}$/,
]

function classifyPhone(phone: string) {
  const number = phone.normalize('NFKC')
    .replace(/^(?:聯絡電話|電話|市話|手機|tel\.?|mobile)\s*:?\s*/i, '')
    .replace(/\s*(?:分機|ext\.?|x|#)\s*\d+\s*$/i, '')
    .replace(/[\s().-]/g, '')
    .replace(/^(?:\+886|00886)0?/, '0')

  if (/^(?:09[0-8]|08[56])\d{7}$/.test(number) && !number.startsWith('0969')) return 'mobile'
  if (landlinePatterns.some(pattern => pattern.test(number))) return 'landline'
  return 'unclassifiedPhone'
}

function contactPhones(activity: ActivityListContacts) {
  const phones = activityContactText(activity, 'phone')
    .split(/[、,，;；/／\r\n]+/)
    .map(phone => phone.trim())
    .filter(phone => phone && phone !== '-')
  const groups = { landline: [] as string[], mobile: [] as string[], unclassifiedPhone: [] as string[] }
  for (const phone of new Set(phones)) {
    groups[classifyPhone(phone)].push(phone)
  }
  return {
    landline: groups.landline.join('、'),
    mobile: groups.mobile.join('、'),
    unclassifiedPhone: groups.unclassifiedPhone.join('、'),
  }
}

function taipeiDateTime(value?: string | null) {
  const text = value?.trim()
  if (!text || !/^\d{4}-\d{2}-\d{2}(?:[T ]|$)/.test(text)) return ''

  const datetime = text.replace(' ', 'T')
  const localTime = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?$/.test(datetime)
  const parsed = new Date(localTime ? `${datetime}+08:00` : datetime)
  return Number.isNaN(parsed.getTime()) ? '' : toTaipeiTimestamp(parsed)
}

function monthDay(date: string) {
  return `${date.slice(5, 7)}月${date.slice(8, 10)}日`
}

function scheduleRows(periods: FireIsolationPeriodInput[]): FireIsolationPrintFormData['scheduleRows'] {
  const slots = periods
    .map(period => ({ start: taipeiDateTime(period.startTime), end: taipeiDateTime(period.endTime) }))
    .filter(period => period.start || period.end)
    .sort((a, b) => (a.start || a.end).localeCompare(b.start || b.end) || a.end.localeCompare(b.end))
    .map(({ start, end }) => {
      const date = start && end && start.slice(0, 10) !== end.slice(0, 10)
        ? `${monthDay(start)}～${monthDay(end)}`
        : monthDay(start || end)
      return { date, time: `${start.slice(11, 16)}～${end.slice(11, 16)}` }
    })

  return Array.from({ length: Math.max(3, slots.length) }, (_, row) =>
    slots[row] ?? { date: '', time: '' },
  )
}

export function createFireIsolationPrintForms(activity: FireIsolationPrintActivity): FireIsolationPrintFormData[] {
  const isolation = activity.fireIsolation
  if (isolation?.needsFireIsolation !== true) return []

  const firstSubmission = taipeiDateTime(activity.submittedAt)
  const contactName = activityContactText(activity, 'name')
  const flash = isolation.reasons?.smokeAndFlash === true
  const fields = {
    activityName: activity.activityName?.trim() ?? '',
    organizationName: activity.organizationName?.trim() ?? '',
    submittedDate: firstSubmission ? `${toROCYear(Number(firstSubmission.slice(0, 4)))}年${monthDay(firstSubmission)}` : '',
    contactName: contactName === '-' ? '' : contactName,
    ...contactPhones(activity),
    reasons: {
      dust: isolation.reasons?.dustAndConstruction === true,
      flash,
      smoke: isolation.hasSmokeEffects === 'yes' || (!isolation.hasSmokeEffects && flash),
      other: isolation.reasons?.other?.trim() ?? '',
    },
  }

  const activitySerialNumber = activity.id.padStart(6, '0')
  const numberedVenueIds = new Set<string>()
  return (isolation.isolationSchedules ?? []).map((schedule, index) => {
    const venueId = schedule.venueId?.trim()
    const venueSerialNumber = venueId && !numberedVenueIds.has(venueId)
      ? venueSerialNumbers.get(venueId) ?? `V-${encodeURIComponent(venueId)}`
      : `L-${String(index + 1).padStart(2, '0')}`
    if (venueId) numberedVenueIds.add(venueId)

    return {
      ...fields,
      applicationNumber: `FI-${activitySerialNumber}-${venueSerialNumber}`,
      venueName: schedule.venueName?.trim() || venueId || '',
      scheduleRows: scheduleRows(schedule.periods ?? []),
    }
  })
}
