import { defineEventHandler } from 'h3'
import { schema } from '@vms/core'
import { requireEventRoles } from '../../../utils/authorization'
import { bodyInput } from '../../../utils/input'
import { toDateOnly } from '../../../utils/taipeiTime'
import { validate } from '../../../utils/validation'
import { saveForDate } from '../../../services/datedRecords'

/** POST /api/admin/venue-ops/schedule: replaces the duty roster of a day. */
export default defineEventHandler(async (event) => {
  requireEventRoles(event, ['venue_ops'])
  const input = await validate(await bodyInput(event), { date: 'required|date', data: 'required|array' })
  const date = toDateOnly(input.date)!
  await saveForDate(schema.venueOpsSchedules, date, { data: input.data })
  return { success: true, date, data: input.data }
})
