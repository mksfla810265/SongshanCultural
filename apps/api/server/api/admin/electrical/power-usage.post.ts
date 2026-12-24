import { defineEventHandler } from 'h3'
import { schema } from '@vms/core'
import { requireEventRoles } from '../../../utils/authorization'
import { bodyInput } from '../../../utils/input'
import { validate } from '../../../utils/validation'
import { saveMetric } from '../../../services/electricalMetrics'

/** POST /api/admin/electrical/power-usage: the day's reading; saving it again replaces it. */
export default defineEventHandler(async (event) => {
  requireEventRoles(event, ['electrical'])
  const input = await validate(await bodyInput(event), {
    date: 'required|date',
    kwh: 'required|numeric|min:0|max:999999',
    notes: 'nullable|string',
  })
  return saveMetric(event, schema.electricalPowerUsages, 'power_usage', input.date, {
    kwh: Number(input.kwh),
    notes: input.notes ?? null,
  })
})
