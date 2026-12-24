import { attachmentsPurgedAt, closedAt, retentionEnd } from '@vms/core'
import { isoOrNull } from '../utils/taipeiTime'
import type { CaseClosure } from './applications'

/** When a closed case's attachments are deleted and whether they have been. */
export function retentionPayload(closure: CaseClosure | null | undefined) {
  const purgedAt = attachmentsPurgedAt(closure)
  return {
    attachmentsPurgeAt: isoOrNull(retentionEnd(closedAt(closure))),
    attachmentsPurgedAt: isoOrNull(purgedAt),
    attachmentsPurged: purgedAt !== null,
    attachmentsPurgeMessage: purgedAt ? '結案附件已清理' : null,
  }
}
