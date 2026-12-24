import { defineEventHandler, getRouterParam } from 'h3'
import { requireSessionUser } from '../../../utils/session'
import { requireReadableApplication } from '../../../services/applications'
import { venuePowerSuppliesPayload } from '../../../services/powerSupplies'

/** GET /api/applications/{id}/venue-power-supplies: the power available in each requested venue. */
export default defineEventHandler(async (event) =>
  venuePowerSuppliesPayload(await requireReadableApplication(getRouterParam(event, 'id'), requireSessionUser(event))))
