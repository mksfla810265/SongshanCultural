import { defineEventHandler, getRouterParam } from 'h3'
import { httpError } from '../../../utils/errors'
import { isoOrNull } from '../../../utils/taipeiTime'
import { validate } from '../../../utils/validation'
import { sectionFromSlug } from '../../../services/applicationForm'
import { changeOwnApplication, sectionInput, updateSection } from '../../../services/applicationWrites'

/** POST /api/applications/{id}/auto-save: saves what has been typed so far in one section. */
export default defineEventHandler((event) =>
  changeOwnApplication(event, getRouterParam(event, 'id'), async (tx, application, input, user) => {
    const { section } = await validate(input, { section: 'required|string', data: 'required|array' })
    const key = sectionFromSlug(section)
    if (!key) throw httpError(422, `未知的區段: ${section}`)
    await updateSection(tx, application, user, key, sectionInput(input))
    return { success: true, savedAt: isoOrNull(new Date()) }
  }))
