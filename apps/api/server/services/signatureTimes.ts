import { sameSignature } from '@vms/core'
import { isRecord } from '../utils/input'
import { isoOrNull, parseTaipei } from '../utils/taipeiTime'
import { validate } from '../utils/validation'

/** Signatures kept inside a JSON document, with when each was made. */

type Signatures = Record<string, string>

/** The applicant's and venue operations' signatures; '' while not signed. */
export function bothSignatures(value: unknown): { applicant: string; venueOps: string } {
  const signature = (key: string) => (isRecord(value) && typeof value[key] === 'string' ? value[key] : '')
  return { applicant: signature('applicant'), venueOps: signature('venueOps') }
}

/**
 * When each signature was made: an unchanged one keeps its time, a new one
 * gets the time the page sent (it may have been drawn earlier) or now.
 */
export async function signatureTimesFor(sent: unknown, signatures: Signatures, previous?: unknown): Promise<Record<string, string | null>> {
  const { signatureSavedAt } = await validate(isRecord(sent) ? sent : {}, {
    signatureSavedAt: 'sometimes|nullable|array',
    'signatureSavedAt.*': 'nullable|date',
  })
  const before = isRecord(previous) ? previous : {}
  return Object.fromEntries(Object.entries(signatures).map(([key, signature]) => {
    if (signature.trim() === '') return [key, null]
    const time = isoOrNull(parseTaipei(signatureSavedAt?.[key]))
    return sameSignature(before.signatures?.[key], signature)
      ? [key, before.signatureSavedAt?.[key] ?? time]
      : [key, time ?? isoOrNull(new Date())]
  }))
}
