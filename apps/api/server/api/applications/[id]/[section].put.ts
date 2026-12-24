import { defineEventHandler, getRouterParam } from 'h3'
import { httpError } from '../../../utils/errors'
import { queryInput } from '../../../utils/input'
import { sectionFromSlug } from '../../../services/applicationForm'
import { sectionResponse } from '../../../services/applicationSections'
import { changeOwnApplication, sectionInput, updateSection } from '../../../services/applicationWrites'

const isTrue = (value: unknown) => ['1', 'true', 'on', 'yes'].includes(String(value).toLowerCase())

/** PUT /api/applications/{id}/{section}: saves a section; ?validate=1 also requires the step to be complete. */
export default defineEventHandler((event) =>
  changeOwnApplication(event, getRouterParam(event, 'id'), async (tx, application, input, user) => {
    const slug = getRouterParam(event, 'section') ?? ''
    const key = sectionFromSlug(slug)
    if (!key) throw httpError(404, `未知的區段: ${slug}`)

    const { validate: bodyFlag, ...fields } = input
    const check = isTrue(queryInput(event).validate) || isTrue(bodyFlag)
    await updateSection(tx, application, user, key, sectionInput(fields), { check })
    return sectionResponse(application, slug, tx)
  }))
