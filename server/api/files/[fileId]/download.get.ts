import { streamStoredFile } from '~~/server/utils/storedFile'

export default defineEventHandler(event => streamStoredFile(event, 'attachment'))
