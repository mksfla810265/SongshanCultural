interface HandoverSheet {
  completed?: boolean
  signatures?: { applicant?: string }
  signatureSaved?: { applicant?: boolean }
  signatureSavedAt?: { applicant?: string | null }
}

export interface VenueHandoverRecord {
  venueId: string
  venueName: string
  hasEquipment: boolean
  handover?: { venueItemsConfirmed?: boolean } | null
  equipmentHandoverSheet?: HandoverSheet | null
  signatures?: { applicant?: string }
  return?: {
    cleanupConfirmed?: boolean
    equipmentHandoverSheet?: HandoverSheet | null
    signatures?: { applicant?: string }
  } | null
}

interface ApplicantStep {
  completed: boolean
  signedAt: string | null
}

export interface VenueHandoverStatus {
  venueId: string
  venueName: string
  handover: ApplicantStep | null
  return: ApplicantStep | null
}

export function isVenueHandoverCompleted(venue: Pick<VenueHandoverRecord, 'hasEquipment' | 'handover' | 'equipmentHandoverSheet'>) {
  return Boolean(venue.handover?.venueItemsConfirmed && (!venue.hasEquipment || venue.equipmentHandoverSheet?.completed))
}

function applicantStep(
  sheet: HandoverSheet | null | undefined,
  applicantSignature: string | undefined,
  venueCompleted: boolean,
): ApplicantStep {
  const signedAt = sheet?.signatureSavedAt?.applicant || null
  return {
    completed: Boolean(venueCompleted || signedAt || sheet?.signatureSaved?.applicant || applicantSignature || sheet?.signatures?.applicant),
    signedAt,
  }
}

export function summarizeVenueHandovers(venues: VenueHandoverRecord[]): VenueHandoverStatus[] {
  return venues.map((venue) => {
    const hasHandover = venue.hasEquipment || Boolean(venue.handover || venue.return)
    const handoverCompleted = isVenueHandoverCompleted(venue)
    const returnRecord = venue.return
    return {
      venueId: venue.venueId,
      venueName: venue.venueName,
      handover: hasHandover
        ? applicantStep(venue.equipmentHandoverSheet, venue.signatures?.applicant, handoverCompleted)
        : null,
      return: handoverCompleted
        ? applicantStep(returnRecord?.equipmentHandoverSheet, returnRecord?.signatures?.applicant, !!returnRecord?.cleanupConfirmed)
        : null,
    }
  })
}

const taipeiDateTime = new Intl.DateTimeFormat('zh-TW', {
  timeZone: 'Asia/Taipei',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
})

export function formatVenueHandoverDateTime(value: string | null | undefined) {
  if (!value) return '-'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '-' : taipeiDateTime.format(date)
}
