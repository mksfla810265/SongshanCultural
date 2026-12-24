import type { H3Event } from 'h3'
import { eq } from 'drizzle-orm'
import { schema } from '@vms/core'
import type { Tx } from '../utils/db'
import { forbidden, httpError, notFound, validationError } from '../utils/errors'
import { isRecord, type Input } from '../utils/input'
import type { SessionUser } from '../utils/authUser'
import { requireSessionUser } from '../utils/session'
import {
  isFormEditable, isSectionEditable, keepEditableFields, SECTION_KEYS, type Application, type SectionKey,
} from './applicationForm'
import { basicInfoOf, requireReadableApplication, sectionsOf } from './applications'
import { checkStep, checkSubmission } from './applicationChecks'
import { applicationPayload, saveSection } from './applicationSections'
import { changeCase } from './caseWrites'
import { recordSubmitted, touchApplication } from './workflow'

/** Applicants filling in their own form. Admin may do so for them, without the form's locks. */

function requireOwner(application: Application, user: SessionUser) {
  if (user.roles.includes('admin')) return
  if (user.roles.includes('applicant') && application.applicantId === user.id) return
  throw forbidden('僅活動單位可修改自己的申請案。')
}

function requireEditable(application: Application, user: SessionUser, section?: string) {
  if (!user.roles.includes('applicant')) return
  if (section === undefined ? isFormEditable(application) : isSectionEditable(application, section)) return
  throw httpError(423, '此申請頁面目前已鎖定；請等待維運人員開放後再修改。')
}

/** What the applicant may change of the data sent; refuses when that is nothing. */
function editableData(application: Application, user: SessionUser, key: SectionKey, data: Input): Input {
  if (!user.roles.includes('applicant')) return data
  const editable = keepEditableFields(application, key, data)
  if (Object.keys(data).length > 0 && Object.keys(editable).length === 0) {
    throw httpError(423, '本次修改的表單區塊尚未開放，請等待維運人員開放後再修改。')
  }
  return editable
}

/** changeCase() for the application's owner (or admin). */
export function changeOwnApplication<T>(
  event: H3Event,
  id: unknown,
  task: (tx: Tx, application: Application, input: Input, user: SessionUser) => Promise<T>,
): Promise<T> {
  const user = requireSessionUser(event)
  return changeCase(event, id, async (tx, application, input) => {
    await requireReadableApplication(application.id, user, tx)
    requireOwner(application, user)
    return task(tx, application, input, user)
  })
}

/** Saves one section sent by the form; with `check`, only when the step is complete. */
export async function updateSection(
  tx: Tx,
  application: Application,
  user: SessionUser,
  key: SectionKey,
  data: Input,
  { check = false } = {},
) {
  requireEditable(application, user, key)
  if (check) {
    const problem = await checkStep(key, data, await basicInfoOf(application.id, tx), tx)
    if (problem) throw validationError(problem.errors, problem.headline)
  }
  await saveSection(application, key, editableData(application, user, key, data), tx)
  await touchApplication(application.id, tx)
}

/** PUT /applications/{id}: either { section, data } or several sections keyed by name. */
export async function updateSections(tx: Tx, application: Application, user: SessionUser, sections: Partial<Record<SectionKey, Input>>) {
  const keys = SECTION_KEYS.filter((key) => sections[key] !== undefined)
  // Refuse the whole request before saving any of it.
  for (const key of keys) requireEditable(application, user, key)
  for (const key of keys) {
    await saveSection(application, key, editableData(application, user, key, sections[key]!), tx)
  }
  await touchApplication(application.id, tx)
}

export async function submitApplication(tx: Tx, application: Application, user: SessionUser) {
  requireEditable(application, user)
  const errors = await checkSubmission((await sectionsOf([application.id], tx)).get(application.id)!, tx)
  if (Object.keys(errors).length > 0) throw validationError(errors, '申請資料不完整')

  const now = new Date()
  const changes = {
    status: 'reviewing' as const,
    submittedAt: application.submittedAt ?? now,
    formReopenedAt: null,
    formReopenedBy: null,
    editableSections: [],
    editableBlocks: [],
    updatedAt: now,
  }
  await tx.update(schema.applications).set(changes).where(eq(schema.applications.id, application.id))
  const submitted: Application = { ...application, ...changes }
  await recordSubmitted(submitted, user.id, tx)
  return submitted
}

/** The application as it is after a change made in this transaction. */
export async function freshPayload(applicationId: number, tx: Tx) {
  const [application] = await tx.select().from(schema.applications).where(eq(schema.applications.id, applicationId))
  if (!application) throw notFound()
  return applicationPayload(application, tx)
}

/** A section's fields: the body itself, or its "data". */
export function sectionInput(input: Input): Input {
  return input.data !== null && typeof input.data === 'object' ? (isRecord(input.data) ? input.data : {}) : input
}
