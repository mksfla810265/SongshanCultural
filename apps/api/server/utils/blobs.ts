import { getContainer, type ContainerName } from '@vms/core'

/**
 * Deletes blobs whose database rows are already gone. A failure only leaves an
 * unused blob behind, so it is logged rather than reported to the user.
 */
export async function deleteBlobs(container: ContainerName, paths: readonly string[]) {
  const client = getContainer(container)
  for (const path of new Set(paths.filter(Boolean))) {
    try {
      await client.getBlobClient(path).deleteIfExists()
    } catch (error: any) {
      console.error(`[blob] ${container}/${path}: delete failed`, error?.message ?? error)
    }
  }
}

export async function putBlob(container: ContainerName, path: string, data: Buffer, contentType: string) {
  await getContainer(container).getBlockBlobClient(path)
    .uploadData(data, { blobHTTPHeaders: { blobContentType: contentType } })
}

/** The bytes, or null when there is no such blob. */
export async function readBlob(container: ContainerName, path: string): Promise<Buffer | null> {
  try {
    return await getContainer(container).getBlobClient(path).downloadToBuffer()
  } catch (error: any) {
    if (error?.statusCode === 404) return null
    throw error
  }
}
