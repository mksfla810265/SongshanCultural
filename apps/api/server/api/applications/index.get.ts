import { defineEventHandler, setHeader } from 'h3'
import { and, count, desc, eq, inArray, like, or, type SQL } from 'drizzle-orm'
import { getDb, schema } from '@vms/core'
import { hasAnyRole } from '../../utils/authUser'
import { forbidden } from '../../utils/errors'
import { queryInput } from '../../utils/input'
import { serializeRow } from '../../utils/rows'
import { requireSessionUser } from '../../utils/session'
import { isoOrNull } from '../../utils/taipeiTime'
import { isBlank, text } from '../../utils/values'
import {
  formLockPayload, isDocumentSection, SECTION_KEYS, SECTION_TABLES, type Sections,
} from '../../services/applicationForm'
import { basicInfoListPayload } from '../../services/applicationSections'
import { sectionsOf } from '../../services/applications'
import { effectiveStatus, revisionCount, workflowLogsOf } from '../../services/workflow'

/** Sections as stored: the column names, not the form's field names. */
function storedSections(sections: Sections) {
  return Object.fromEntries(SECTION_KEYS.map((key) => {
    const row = sections[key]
    if (!row) return [key, null]
    return [key, isDocumentSection(key)
      ? (row as { data: unknown }).data ?? []
      : serializeRow(SECTION_TABLES[key], row, { naming: 'snake' })]
  }))
}

const positive = (value: unknown, fallback: number) => {
  const number = Math.trunc(Number(value ?? fallback))
  return Number.isFinite(number) && number > 0 ? number : fallback
}

/** GET /api/applications: applicants get their own applications; operations, business and admin all of them. */
export default defineEventHandler(async (event) => {
  const user = requireSessionUser(event)
  const readsAll = hasAnyRole(user, ['operations', 'business'])
  if (!readsAll && !user.roles.includes('applicant')) {
    throw forbidden('目前帳號無權存取活動單位申請清單。')
  }

  const query = queryInput(event)
  const db = getDb()
  const conditions: (SQL | undefined)[] = [eq(schema.users.role, 'applicant')]
  if (!readsAll) conditions.push(eq(schema.applications.applicantId, user.id))
  const status = text(query.status)
  if (status) conditions.push(inArray(schema.applications.status, status.split(',') as any[]))
  const search = text(query.q)
  if (search) {
    conditions.push(or(
      like(schema.applicationBasicInfos.organizationName, `%${search}%`),
      like(schema.applicationBasicInfos.activityName, `%${search}%`),
    ))
  }

  const page = positive(query.page, 1)
  const pageSize = positive(query.pageSize, 20)
  const where = and(...conditions)
  const [total] = await db.select({ value: count() }).from(schema.applications)
    .innerJoin(schema.users, eq(schema.users.id, schema.applications.applicantId))
    .leftJoin(schema.applicationBasicInfos, eq(schema.applicationBasicInfos.applicationId, schema.applications.id))
    .where(where)
  const rows = await db.select({ application: schema.applications, applicant: schema.users }).from(schema.applications)
    .innerJoin(schema.users, eq(schema.users.id, schema.applications.applicantId))
    .leftJoin(schema.applicationBasicInfos, eq(schema.applicationBasicInfos.applicationId, schema.applications.id))
    .where(where)
    .orderBy(desc(schema.applications.updatedAt), desc(schema.applications.id))
    .limit(pageSize).offset((page - 1) * pageSize)

  const ids = rows.map(({ application }) => application.id)
  const sectionsById = await sectionsOf(ids)
  const logsById = await workflowLogsOf(ids)

  setHeader(event, 'X-Total-Count', String(total!.value))
  setHeader(event, 'X-Page', String(page))
  setHeader(event, 'X-Per-Page', String(pageSize))
  return rows.map(({ application, applicant }) => {
    const sections = sectionsById.get(application.id)!
    const logs = logsById.get(application.id)!
    const locks = formLockPayload(application)
    return {
      id: String(application.id),
      status: effectiveStatus(application, logs),
      currentRevision: revisionCount(application, logs),
      applicantId: String(application.applicantId),
      applicant: {
        id: String(applicant.id),
        name: applicant.name,
        account: applicant.account,
        email: applicant.email,
        phone: applicant.phone,
        role: applicant.role,
      },
      completionStatus: isBlank(application.completionStatus) ? {} : application.completionStatus,
      businessVerifiedAt: isoOrNull(application.businessVerifiedAt),
      submittedAt: isoOrNull(application.submittedAt),
      formReopenedAt: isoOrNull(application.formReopenedAt),
      formReopenedBy: application.formReopenedBy === null ? null : String(application.formReopenedBy),
      formLocked: !locks.canEdit,
      ...locks,
      basicInfo: basicInfoListPayload(sections.basicInfo),
      sections: storedSections(sections),
      createdAt: isoOrNull(application.createdAt),
      updatedAt: isoOrNull(application.updatedAt),
    }
  })
})
