/**
 * Creates the Blob containers the application uses (private), skipping any
 * that exist. Uses AZURE_STORAGE_* from packages/core/.env.
 *
 *   npm run blob:init -w @vms/core
 */
import { createContainers } from '../src/blob.ts'

const created = await createContainers()
console.log(created.length ? `Created: ${created.join(', ')}` : 'All containers already exist.')
