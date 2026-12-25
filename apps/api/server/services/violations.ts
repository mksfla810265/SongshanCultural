import { and, desc, eq, like } from 'drizzle-orm'
import { loadSignatureImages, schema } from '@vms/core'
import type { Db, SignatureTx, Tx } from '../utils/db'
import { forbidden, httpError, notFound, validationError } from '../utils/errors'
import { isRecord, toId, type Input } from '../utils/input'
import { sanitizeRichText } from '../utils/richText'
import { recordPayload } from '../utils/rows'
import type { SessionUser } from '../utils/authUser'
import { isoOrNull, toDateOnly } from '../utils/taipeiTime'
import { SIGNATURE_RULES, validate } from '../utils/validation'
import { isBlank, list } from '../utils/values'
import type { Application } from './applicationForm'

/** Violation records: advisory notices (勸導單) and contract penalties (履約單). */

export type Violation = typeof schema.venueOpsViolations.$inferSelect

const table = schema.venueOpsViolations

const CONTRACT_PENALTY = 4000

const VIOLATION_ITEMS = [
  '於建築體、結構及管線進行釘、敲、槌、漆、接觸、吊掛等任何有破壞疑慮之工法。',
  '於園區內吸菸、使用任何形式之明火(噴燈、瓦斯、焊接、打火機、蠟燭...等)',
  '搬運貨物未直接運送進場地(車輛)內，佔用公共區域，影響通行。',
  '未安排工作人員進行動線管制，排隊人潮佔用公共區域，影響環境秩序、安全。',
  '結構、裝置、擺放物遮蔽園區消防栓、機電設備、機房、空調開關。',
  '使用範圍內避難方向燈、緊急照明燈、滅火器等未依消防相關法規於明顯處配置。',
  '未偕同園區機電人員進行用電安全檢核，自行接拆園區電力設備及線路。',
  '於室內使用布幕、地毯、人工草皮等配置，未現場檢附防焰標章。',
  '於工區內置放、飲用酒精性飲料及嚼食檳榔，及未禁止有醉意之人員進行工作。',
]

const SIGNERS = ['reinspectionPerson', 'representative'] as const
type Signer = (typeof SIGNERS)[number]

function perSigner<T>(value: unknown, read: (item: any) => T): Record<Signer, T> {
  const source = isRecord(value) ? value : {}
  return Object.fromEntries(SIGNERS.map((key) => [key, read(source[key])])) as Record<Signer, T>
}

/** A record as the applicant sees it. */
export function violationPayload(row: Violation) {
  return recordPayload(table, row)
}

/** A record for staff, who also sign it. */
export function violationRecordPayload(row: Violation) {
  return {
    ...violationPayload(row),
    signatures: perSigner(row.signatures, (value) => (typeof value === 'string' ? value : '')),
    signatureSaved: perSigner(row.signatureSaved, Boolean),
    signatureSavedAt: perSigner(row.signatureSavedAt, (value) => value ?? null),
    ...(row.documentType === 'contract' ? { penaltyAmount: CONTRACT_PENALTY } : {}),
  }
}

/** The violation named in the URL, which must belong to the application. */
export async function requireViolation(application: Application, id: unknown, db: Db): Promise<Violation> {
  const [row] = await db.select().from(table).where(eq(table.id, toId(id) ?? 0))
  if (row?.applicationId !== application.id) throw notFound()
  return row
}

async function violationInput(input: Input) {
  const isAdvisory = input.documentType === 'advisory'
  const payload = await validate(input, {
    documentType: 'required|in:advisory,contract',
    issuedOn: 'required|date',
    improvementDeadline: [isAdvisory && 'required', 'nullable', 'date', 'after_or_equal:issuedOn'],
    reason: `required|string|max:${isAdvisory ? 5000 : 20000}`,
    violationItems: [isAdvisory && isBlank(input.otherViolation) && 'required', 'nullable', 'array', 'max:9'],
    'violationItems.*': ['string', (value, fail) => {
      if (!VIOLATION_ITEMS.includes(value)) fail('包含無效的違規事項')
    }],
    otherViolation: [isAdvisory && isBlank(input.violationItems) && 'required', 'nullable', 'string', 'max:1000'],
    issuedBy: 'required|string|max:255',
    description: 'nullable|string|max:20000',
    reinspectionPerson: 'nullable|string|max:255',
    representative: 'nullable|string|max:255',
  }, {
    'documentType.in': '單據類型必須為勸導單或履約單',
    'improvementDeadline.after_or_equal': '改善期限不得早於發單日',
    'violationItems.required': '勸導單請至少選擇一項違規事項或填寫其他事項',
    'otherViolation.required': '勸導單請至少選擇一項違規事項或填寫其他事項',
  })
  const reason = isAdvisory ? payload.reason as string : sanitizeRichText(payload.reason)
  if (reason === null) throw validationError({ reason: ['請填寫違規事由'] })
  return {
    values: {
      documentType: payload.documentType as string,
      issuedOn: toDateOnly(payload.issuedOn)!,
      improvementDeadline: isAdvisory ? toDateOnly(payload.improvementDeadline) : null,
      reason,
      violationItems: [...new Set(list<string>(payload.violationItems))],
      otherViolation: (payload.otherViolation ?? null) as string | null,
      issuedBy: payload.issuedBy as string,
      description: (isAdvisory ? payload.description ?? null : null) as string | null,
      penaltyAmount: isAdvisory ? null : CONTRACT_PENALTY,
    },
    signers: {
      reinspectionPerson: (payload.reinspectionPerson ?? null) as string | null,
      representative: (payload.representative ?? null) as string | null,
    },
  }
}

/**
 * The next number of the day, such as 20260715_A01. Callers hold
 * VIOLATION_NUMBER_LOCK, taken before their transaction started.
 */
async function nextNumber(tx: Tx, issuedOn: string, documentType: string): Promise<string> {
  const isContract = documentType === 'contract'
  const column = isContract ? table.contractNumber : table.advisoryNumber
  const prefix = `${issuedOn.replaceAll('-', '')}_${isContract ? 'C' : 'A'}`
  const [latest] = await tx.select({ number: column }).from(table)
    .where(like(column, `${prefix.replace('_', '\\_')}%`)).orderBy(desc(column)).limit(1)
  const sequence = latest ? Number(latest.number!.slice(-2)) + 1 : 1
  if (sequence > 99) throw httpError(422, `${issuedOn} 的${documentType}單號已達每日上限`)
  return prefix + String(sequence).padStart(2, '0')
}

export const VIOLATION_NUMBER_LOCK = 'vms:violation-numbers'

export async function createViolation(tx: Tx, application: Application, input: Input): Promise<Violation> {
  const { values, signers } = await violationInput(input)
  const number = await nextNumber(tx, values.issuedOn, values.documentType)
  const now = new Date()
  const [result] = await tx.insert(table).values({
    ...values,
    ...signers,
    applicationId: application.id,
    [values.documentType === 'contract' ? 'contractNumber' : 'advisoryNumber']: number,
    signatures: perSigner(null, () => ''),
    signatureSaved: perSigner(null, () => false),
    signatureSavedAt: perSigner(null, () => null),
    createdAt: now,
    updatedAt: now,
  })
  return requireViolation(application, result.insertId, tx)
}

/** Changes a record; its number, type and signatures stay. */
export async function updateViolation(tx: Tx, application: Application, input: Input, id: unknown) {
  const violation = await requireViolation(application, id, tx)
  if (violation.documentType !== input.documentType) throw httpError(422, '不可變更單據類型')
  const { values } = await violationInput(input)
  await tx.update(table).set({ ...values, updatedAt: new Date() }).where(eq(table.id, violation.id))
  const saved = await requireViolation(application, violation.id, tx)
  await loadSignatureImages(tx, 'violation', [saved])
  return violationRecordPayload(saved)
}

export async function deleteViolation(tx: SignatureTx, application: Application, id: unknown) {
  const violation = await requireViolation(application, id, tx)
  await tx.signatureFiles.remove('violation', violation)
  await tx.delete(table).where(and(eq(table.id, violation.id), eq(table.applicationId, application.id)))
}

export async function signViolation(tx: SignatureTx, application: Application, input: Input, id: unknown, user: SessionUser) {
  const violation = await requireViolation(application, id, tx)
  const payload = await validate(input, { key: `required|in:${SIGNERS.join(',')}`, signature: ['required', ...SIGNATURE_RULES] })
  const key = payload.key as Signer
  if (key === 'reinspectionPerson' && !user.roles.includes('venue_ops')) throw forbidden('沒有權限儲存此單位簽名。')

  const current = violationRecordPayload(violation)
  if (current.signatureSaved[key]) throw httpError(409, '此簽名已儲存，不可覆寫')
  const now = new Date()
  const signatures = { [key]: payload.signature }
  await tx.signatureFiles.save('violation', application.id, { signatures })
  await tx.update(table).set({
    signatures: { ...current.signatures, ...signatures },
    signatureSaved: { ...current.signatureSaved, [key]: true },
    signatureSavedAt: { ...current.signatureSavedAt, [key]: isoOrNull(now) },
    updatedAt: now,
  }).where(eq(table.id, violation.id))
  const saved = await requireViolation(application, violation.id, tx)
  await loadSignatureImages(tx, 'violation', [saved])
  return violationRecordPayload(saved)
}
