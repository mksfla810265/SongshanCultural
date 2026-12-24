import { defineEventHandler, setResponseStatus } from 'h3'
import { schema } from '@vms/core'
import { requireEventRoles } from '../../../utils/authorization'
import { bodyInput } from '../../../utils/input'
import { toDateOnly } from '../../../utils/taipeiTime'
import { validate } from '../../../utils/validation'
import { saveForDate } from '../../../services/datedRecords'

/** POST /api/admin/visitor-count: the day's visitors; saving it again replaces it. */
export default defineEventHandler(async (event) => {
  requireEventRoles(event, ['security'])
  const input = await validate(await bodyInput(event), {
    date: 'required|date',
    totalCount: 'required|integer|min:0|max:4294967295',
    notes: 'nullable|string',
  })
  const { id, created } = await saveForDate(schema.visitorCounts, toDateOnly(input.date)!, {
    totalCount: Number(input.totalCount),
    notes: input.notes ?? null,
  })
  setResponseStatus(event, created ? 201 : 200)
  return { id: String(id), success: true }
})
