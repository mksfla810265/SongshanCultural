import { getDb, schema } from '@vms/core'
import type { Db } from '../utils/db'
import { isoOrNull } from '../utils/taipeiTime'
import { isBlank, list, pick } from '../utils/values'
import { canonicalVenueId, normalizeVenueIds, venueName } from '../utils/venueCatalog'
import {
  isFirePlanExempt, isFormEditable, isFormLocked, SECTION_KEYS, venueIdsOf, type Application, type BasicInfo, type Sections,
} from './applicationForm'
import { sectionPayload } from './applicationSections'
import { rowsByApplication, sectionsOf, usersById, type CaseClosure, type User } from './applications'
import { assignmentPayload, assignmentsByApplication, type Assignment } from './assignments'
import { filesById, formAttachmentIds, formAttachmentsPayload, type UploadedFile } from './attachments'
import { retentionPayload } from './caseRetention'
import {
  currentMeetingSequence, latestMeetingFirst, meetingsByApplication, meetingSummary, type Meeting,
} from './coordinationMeetings'
import { personPayload, personSummary } from './people'
import { effectiveStatus, revisionCount, workflowLogsOf, type WorkflowLogs } from './workflow'

/** Activities as the operations and venue operations pages show them. */

export interface Activity {
  application: Application
  sections: Sections
  applicant: User | null
  meetingSetter: User | null
  assignments: Assignment[]
  meetings: Meeting[]
  closure: CaseClosure | null
  logs: WorkflowLogs
  files: ReadonlyMap<string, UploadedFile>
}

/** Everything the payloads below need, with one query per table however many activities there are. */
export async function loadActivities(applications: readonly Application[], db: Db = getDb()): Promise<Activity[]> {
  const ids = applications.map((application) => application.id)
  const sections = await sectionsOf(ids, db, SECTION_KEYS.filter((key) => key !== 'rules' && key !== 'regulations'))
  const users = await usersById(applications.flatMap((row) => [row.applicantId, row.coordinationMeetingSetBy]), db)
  const assignments = await assignmentsByApplication(ids, db)
  const meetings = await meetingsByApplication(ids, db)
  const closures = await rowsByApplication(schema.caseClosures, ids, db)
  const logs = await workflowLogsOf(ids, db)
  const files = await filesById([
    ...[...sections.values()].flatMap(formAttachmentIds),
    ...[...meetings.values()].flat().map((meeting) => meeting.operationsFileId),
  ], db)
  return applications.map((application) => ({
    application,
    sections: sections.get(application.id)!,
    applicant: users.get(application.applicantId) ?? null,
    meetingSetter: users.get(application.coordinationMeetingSetBy ?? 0) ?? null,
    assignments: assignments.get(application.id) ?? [],
    meetings: meetings.get(application.id) ?? [],
    closure: closures.get(application.id) ?? null,
    logs: logs.get(application.id)!,
    files,
  }))
}

/** Where a case stands, for the progress badge. */
function caseProgress({ application, applicant, logs }: Activity) {
  const passwordConfigured = Boolean(applicant?.password)
  const status = effectiveStatus(application, logs)
  const revisions = revisionCount(application, logs)
  const progress = (stage: string, label: string, description: string, applicantSubmitted: boolean) =>
    ({ stage, label, description, passwordConfigured, applicantSubmitted, revisionCount: revisions })

  if (status === 'approved') return progress('approved', '已核准', '維運單位已完成核准。', true)
  if (status === 'closed') return progress('under_review', '已結案', '案件已結案。', true)
  if (status === 'reviewing') return progress('under_review', '審核中', '活動單位已送出資料，等待維運單位審核。', true)
  if (revisions > 0 && isFormEditable(application)) {
    return progress('revision_in_progress', `第 ${revisions} 次重填中`, '活動單位可修改維運單位重新開放的區塊。', false)
  }
  return passwordConfigured
    ? progress('password_provided', '填寫中', '活動單位可使用維運人員設定的帳號密碼登入，無需自行變更。', false)
    : progress('password_not_set', '尚未開放', '尚未設定活動單位登入密碼。', false)
}

export function applicantPayload(applicant: User | null) {
  if (!applicant) return null
  const { id, name, account, phone, password } = applicant
  return { id: String(id), name, account, phone, passwordConfigured: password !== '' }
}

function basicFields(basicInfo: BasicInfo | null) {
  return {
    moveInStartDate: basicInfo?.moveInStartDate ?? null,
    moveInEndDate: basicInfo?.moveInEndDate ?? null,
    activityStartDate: basicInfo?.activityStartDate ?? null,
    activityEndDate: basicInfo?.activityEndDate ?? null,
    moveOutStartDate: basicInfo?.moveOutStartDate ?? null,
    moveOutEndDate: basicInfo?.moveOutEndDate ?? null,
    businessContacts: basicInfo?.businessContacts ?? [],
    primaryContact: basicInfo?.primaryContact ?? null,
    secondaryContact: basicInfo?.secondaryContact ?? null,
    activityType: basicInfo?.activityType ?? null,
    admissionType: basicInfo?.admissionType ?? null,
    activityDescription: basicInfo?.activityDescription ?? null,
  }
}

function meetingFields({ application, meetings, meetingSetter }: Activity, withSetter: boolean) {
  return {
    sequence: currentMeetingSequence(application, meetings),
    meetingAt: isoOrNull(application.coordinationMeetingAt),
    setAt: isoOrNull(application.coordinationMeetingSetAt),
    setBy: withSetter ? personPayload(meetingSetter) : null,
  }
}

function statusFields(activity: Activity) {
  const { application, logs } = activity
  const formLocked = isFormLocked(application)
  return {
    applicationStatus: effectiveStatus(application, logs),
    submittedAt: isoOrNull(application.submittedAt),
    formReopenedAt: isoOrNull(application.formReopenedAt),
    formReopenedBy: application.formReopenedBy === null ? null : String(application.formReopenedBy),
    formLocked,
    canEdit: !formLocked,
    caseProgress: caseProgress(activity),
  }
}

/** For the operations pages: handing out cases, and the cases assigned to someone. */
export function assignedActivityPayload(activity: Activity, { withSetter = false } = {}) {
  const { application, sections, applicant, assignments, closure, files } = activity
  const { basicInfo } = sections
  const assignmentPayloads = assignments.map(assignmentPayload)
  return {
    id: String(application.id),
    activityName: basicInfo?.activityName ?? null,
    organizationName: basicInfo?.organizationName ?? null,
    applicant: applicant && { ...applicantPayload(applicant), email: applicant.email },
    venueIds: venueIdsOf(basicInfo),
    ...basicFields(basicInfo),
    phoneList: list(basicInfo?.phoneList),
    coordinationMeeting: meetingFields(activity, withSetter),
    ...statusFields(activity),
    assignment: assignmentPayloads[0] ?? null,
    assignments: assignmentPayloads,
    attachments: formAttachmentsPayload(sections, files, { withUploadTime: true }),
    ...retentionPayload(closure),
  }
}

function fireIsolationPayload(sections: Sections) {
  const section = sectionPayload('fireIsolation', sections)
  return section && {
    ...pick(section, [
      'needsFireIsolation', 'siteManager', 'isolationSchedules', 'reasons', 'hasWoodwork', 'hasSmokeEffects', 'safetyResponsibility',
    ]),
    updatedAt: isoOrNull(sections.fireIsolation!.updatedAt),
  }
}

/** For the venue operations pages. `venueId` is the venue the list is filtered by. */
export function venueActivityPayload(activity: Activity, venueId: string | null = null) {
  const { application, sections, applicant, assignments, closure, files } = activity
  const { basicInfo } = sections
  const venueIds = normalizeVenueIds(venueIdsOf(basicInfo))
  const shownVenueId = venueId ? canonicalVenueId(venueId) : venueIds[0] ?? null
  return {
    id: String(application.id),
    activityName: basicInfo?.activityName ?? null,
    organizationName: basicInfo?.organizationName ?? null,
    venueId: shownVenueId,
    venueIds,
    venueName: shownVenueId && venueName(shownVenueId),
    ...basicFields(basicInfo),
    venueApplicationDates: basicInfo?.venueApplicationDates ?? [],
    elseDate: basicInfo?.elseDate ?? null,
    fireProtectionPlanExempt: isFirePlanExempt(basicInfo),
    fireIsolation: fireIsolationPayload(sections),
    coordinationMeeting: meetingFields(activity, false),
    coordinationMeetings: [] as ReturnType<typeof meetingSummary>[],
    attachments: formAttachmentsPayload(sections, files),
    ...retentionPayload(closure),
    vehicle: null as Record<string, any> | null,
    vehicleUpdatedAt: null as string | null,
    applicant: applicantPayload(applicant),
    ...statusFields(activity),
    assignments: assignments.map(({ row, assignee, assigner }) => ({
      id: String(row.id),
      assignee: assignee && personSummary(assignee),
      assigner: assigner && personSummary(assigner),
      assignedAt: isoOrNull(row.assignedAt),
    })),
  }
}

/** A single activity: the list entry plus what only the detail page shows. */
export function venueActivityDetailPayload(activity: Activity) {
  const { sections, meetings, files } = activity
  const { vehicle, faq } = sections
  const vehicleUpdatedAt = isoOrNull(vehicle?.updatedAt)
  const answers = (isBlank(faq?.data) ? {} : faq!.data) as Record<string, unknown>
  return {
    ...venueActivityPayload(activity),
    coordinationMeeting: meetingFields(activity, true),
    coordinationMeetings: [...meetings].sort(latestMeetingFirst)
      .map((meeting) => meetingSummary(meeting, files.get(meeting.operationsFileId ?? ''))),
    vehicle: vehicle && {
      ...pick(sectionPayload('vehicle', sections)!, ['responsiblePerson', 'contactPhone', 'licensePlates']),
      updatedAt: vehicleUpdatedAt,
    },
    vehicleUpdatedAt,
    inspection: sectionPayload('inspection', sections),
    faq: faq && { specialRequests: answers.specialRequests ?? null, systemFeedback: answers.systemFeedback ?? null },
  }
}
