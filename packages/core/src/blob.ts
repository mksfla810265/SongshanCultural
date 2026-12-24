import { ManagedIdentityCredential } from '@azure/identity'
import { BlobServiceClient, type ContainerClient } from '@azure/storage-blob'
import { blobSettings } from './env.ts'

/**
 * Containers. All are private: files reach browsers only through the API,
 * which checks permissions and sets the response headers.
 */
export const CONTAINERS = {
  /** Uploaded attachments, keyed by uploaded_files.path (uploads/YYYY/MM/file_xxx.ext). */
  attachments: 'attachments',
  /** Signature images. */
  signatures: 'signatures',
  /** Database dumps written by the scheduler. */
  backups: 'backups',
} as const

export type ContainerName = (typeof CONTAINERS)[keyof typeof CONTAINERS]

let service: BlobServiceClient | undefined

export function getBlobService(): BlobServiceClient {
  if (!service) {
    const settings = blobSettings()
    service = settings.kind === 'connection-string'
      ? BlobServiceClient.fromConnectionString(settings.connectionString)
      : new BlobServiceClient(
          settings.accountUrl,
          new ManagedIdentityCredential(settings.clientId ? { clientId: settings.clientId } : {}),
        )
  }
  return service
}

export function getContainer(name: ContainerName): ContainerClient {
  return getBlobService().getContainerClient(name)
}

/**
 * Creates any missing container, private. For local development (Azurite)
 * and first deployment: `npm run blob:init -w @vms/core`.
 */
export async function createContainers(): Promise<ContainerName[]> {
  const created: ContainerName[] = []
  for (const name of Object.values(CONTAINERS)) {
    const result = await getContainer(name).createIfNotExists()
    if (result.succeeded) created.push(name)
  }
  return created
}
