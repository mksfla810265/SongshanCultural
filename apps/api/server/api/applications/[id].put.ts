import { defineEventHandler, getRouterParam } from 'h3'
import { isRecord, type Input } from '../../utils/input'
import { SECTION_KEYS, sectionFromSlug, type SectionKey } from '../../services/applicationForm'
import { changeOwnApplication, freshPayload, updateSections } from '../../services/applicationWrites'
import { validationError } from '../../utils/errors'

/** PUT /api/applications/{id}: { section, data }, or several sections keyed by name. */
export default defineEventHandler((event) =>
  changeOwnApplication(event, getRouterParam(event, 'id'), async (tx, application, input, user) => {
    let sections: Partial<Record<SectionKey, Input>>
    if (input.section && input.data) {
      const key = sectionFromSlug(String(input.section))
      if (!key || !isRecord(input.data)) throw validationError({ section: ['未知的區段'] })
      sections = { [key]: input.data }
    } else {
      sections = Object.fromEntries(SECTION_KEYS.filter((key) => isRecord(input[key])).map((key) => [key, input[key]]))
    }
    await updateSections(tx, application, user, sections)
    return freshPayload(application.id, tx)
  }))
