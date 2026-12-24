import { getDb } from '@vms/core'
import type { Db, Tx } from '../utils/db'
import { validationError } from '../utils/errors'
import { isoOrNull } from '../utils/taipeiTime'
import {
  BLOCK_KEYS, blockSection, editableBlocks, isFormEditable, isFormLocked, sectionsOfBlocks, venueIdsOf, type Application,
} from './applicationForm'
import { basicInfoOf } from './applications'
import { updateApplication } from './caseWrites'
import { historyPayload, recordReopened } from './workflow'

/** Operations reopening parts of a submitted form for the applicant to correct. */

export const NOT_HANDLER = '僅限本案被指派的維運人員操作。'

export function requireReopenable(application: Application) {
  if (!application.submittedAt) {
    throw validationError({ blocks: ['活動單位尚未首次送出，無法啟動重新填寫。'] })
  }
  if (application.status === 'closed') {
    throw validationError({ blocks: ['已結案的申請無法重新開放。'] })
  }
}

/** Opens exactly these blocks; with none left open the application goes back under review. */
export async function openBlocks(
  tx: Tx,
  application: Application,
  blocks: readonly string[],
  userId: number,
  { startsRevision }: { startsRevision: boolean },
): Promise<Application> {
  const open = BLOCK_KEYS.filter((key) => blocks.includes(key))
  if (startsRevision) await recordReopened(application, open, userId, tx)
  return updateApplication(tx, application, {
    editableBlocks: open,
    editableSections: sectionsOfBlocks(open),
    formReopenedAt: open.length > 0 ? new Date() : null,
    formReopenedBy: open.length > 0 ? userId : null,
    status: open.length > 0 ? 'draft' : 'reviewing',
  })
}

function managementMessage(application: Application, canManage: boolean): string {
  if (canManage) {
    return isFormEditable(application)
      ? '活動單位目前正在重填，仍可再次發起；系統會預先帶入目前開放的區塊。'
      : '按下「啟動重新填寫」，選擇要開放的區塊後確認。'
  }
  return application.status === 'closed'
    ? '案件已結案，無法再重新開放表單。'
    : '活動單位首次送出後，才可啟動重新填寫。'
}

/** What the form management page shows. */
export async function formAccessPayload(application: Application, db: Db = getDb()) {
  const basicInfo = await basicInfoOf(application.id, db)
  const history = await historyPayload(application, db)
  const canManage = application.submittedAt !== null && application.status !== 'closed'
  const open = new Set(editableBlocks(application))
  return {
    activity: {
      id: String(application.id),
      activityName: basicInfo?.activityName ?? null,
      organizationName: basicInfo?.organizationName ?? null,
      venueIds: venueIdsOf(basicInfo),
      applicationStatus: history.currentStatus,
      submittedAt: isoOrNull(application.submittedAt),
      formLocked: isFormLocked(application),
      canManageFormBlocks: canManage,
      canStartRevision: canManage,
      managementMessage: managementMessage(application, canManage),
    },
    blocks: BLOCK_KEYS.map((key) => ({ key, section: blockSection(key), locked: !open.has(key) })),
    history,
  }
}
