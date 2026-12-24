import { defineEventHandler } from 'h3'
import { streamStoredFile } from '../../../utils/storedFile'

export default defineEventHandler(event => streamStoredFile(event, 'attachment'))
