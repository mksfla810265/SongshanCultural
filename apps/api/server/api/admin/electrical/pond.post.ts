import { defineEventHandler } from 'h3'
import { schema } from '@vms/core'
import { requireEventRoles } from '../../../utils/authorization'
import { bodyInput } from '../../../utils/input'
import { validate } from '../../../utils/validation'
import { saveMetric } from '../../../services/electricalMetrics'

/** POST /api/admin/electrical/pond: the day's reading; saving it again replaces it. */
export default defineEventHandler(async (event) => {
  requireEventRoles(event, ['electrical'])
  const input = await validate(await bodyInput(event), {
    date: 'required|date',
    waterLevel: 'required|numeric|min:0|max:200',
    replenished: 'required|boolean',
    notes: 'nullable|string',
  })
  return saveMetric(event, schema.electricalPonds, 'pond', input.date, {
    waterLevel: Number(input.waterLevel),
    replenished: Boolean(Number(input.replenished)),
    notes: input.notes ?? null,
  })
})
