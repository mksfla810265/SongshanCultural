import { defineEventHandler } from 'h3'
import { filePayload, requireViewableFile } from '../../utils/storedFile'

/** File metadata. */
export default defineEventHandler(async event => filePayload(await requireViewableFile(event)))
