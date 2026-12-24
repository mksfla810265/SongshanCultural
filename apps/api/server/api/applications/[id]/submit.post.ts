import { defineEventHandler, getRouterParam } from 'h3'
import { isoOrNull } from '../../../utils/taipeiTime'
import { changeOwnApplication, submitApplication } from '../../../services/applicationWrites'

/** POST /api/applications/{id}/submit: sends the form in for review and locks it. */
export default defineEventHandler((event) =>
  changeOwnApplication(event, getRouterParam(event, 'id'), async (tx, application, _input, user) => {
    const submitted = await submitApplication(tx, application, user)
    return {
      id: String(submitted.id),
      status: submitted.status,
      submittedAt: isoOrNull(submitted.submittedAt),
    }
  }))
