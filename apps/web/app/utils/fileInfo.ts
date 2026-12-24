import type { FileInfo } from '~/components/form/FileUpload.vue'

export async function resolveFileInfo(file: FileInfo): Promise<FileInfo> {
  if (!file.id) return file

  const metadata = await $fetch<FileInfo & { filename?: string }>(`/api/files/${file.id}`)
  return {
    ...file,
    ...metadata,
    name: metadata.name ?? metadata.filename ?? file.name,
  }
}
