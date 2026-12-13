import {
  caseClosureArchiveAttachmentName,
  caseClosureArchiveFolder,
  normalizeCaseClosureArchiveRange,
  selectCaseClosureArchiveActivities,
  uniqueCaseClosureArchiveName,
  type CaseClosureArchiveActivity,
  type CaseClosureArchiveRange,
} from '~/utils/caseClosureArchive'
import type { PrintableClosureRecord } from '~/utils/caseClosurePrint'

interface ArchiveRecord {
  record: PrintableClosureRecord
  attachments: { id: string, filename: string, missing: boolean }[]
}

const archiveEndpoint = '/api/admin/operations/file-download'

function saveArchive(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.append(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

function responseStatus(error: unknown) {
  return (error as { statusCode?: number } | null)?.statusCode
}

export function useCaseClosureArchive() {
  const progress = ref({ completed: 0, total: 0 })
  const isDownloading = ref(false)
  const printRecord = shallowRef<PrintableClosureRecord | null>(null)
  const printDocument = shallowRef<{ prepare: () => Promise<HTMLElement> } | null>(null)
  let activeDownload: AbortController | undefined

  onScopeDispose(() => activeDownload?.abort())

  async function download(selection: CaseClosureArchiveRange) {
    const range = normalizeCaseClosureArchiveRange(selection)
    if (!range) throw new Error('請選擇有效的下載區間。')
    if (isDownloading.value) throw new Error('結案檔案正在準備中。')

    const controller = new AbortController()
    const { signal } = controller
    activeDownload = controller
    isDownloading.value = true
    progress.value = { completed: 0, total: 0 }

    try {
      const rows = await $fetch<CaseClosureArchiveActivity[]>(archiveEndpoint, { signal, cache: 'no-store' })
      const activities = selectCaseClosureArchiveActivities(rows, range)
      progress.value.total = activities.length
      if (!activities.length) return { count: 0, missingAttachmentCount: 0 }

      const [{ BlobReader, BlobWriter, TextReader, ZipWriter }, { renderCaseClosurePdf }] = await Promise.all([
        import('@zip.js/zip.js'),
        import('~/utils/caseClosurePdf'),
      ])
      const zip = new ZipWriter<Blob>(new BlobWriter('application/zip'), { level: 0, useWebWorkers: false })
      const year = range.start.slice(0, 4)
      const dateLabel = range.start === `${year}-01-01` && range.end === `${year}-12-31`
        ? year
        : `${range.start} 至 ${range.end}`
      const root = `結案檔案 ${dateLabel}`
      const takenFolders = new Set<string>()
      let missingAttachmentCount = 0

      for (const activity of activities) {
        const title = activity.activityName || activity.id
        signal.throwIfAborted()
        const payload = await $fetch<ArchiveRecord>(`${archiveEndpoint}/${encodeURIComponent(activity.id)}`, { signal, cache: 'no-store' })
          .catch((error: unknown) => {
            if (responseStatus(error) === 404) throw new Error(`「${title}」的結案狀態已變更，請重新下載。`)
            throw error
          })
        const folder = `${root}/${uniqueCaseClosureArchiveName(caseClosureArchiveFolder(activity), takenFolders)}`
        printRecord.value = payload.record
        await nextTick()
        if (!printDocument.value) throw new Error('無法開啟結案列印版面。')
        const report = await renderCaseClosurePdf(await printDocument.value.prepare(), signal)
        printRecord.value = null
        await zip.add(`${folder}/結案紀錄.pdf`, new BlobReader(report), { signal })

        const takenAttachments = new Set<string>()
        const missing: string[] = []
        for (const attachment of payload.attachments) {
          if (attachment.missing) {
            missing.push(attachment.filename)
            continue
          }

          const response = await fetch(`/api/files/${encodeURIComponent(attachment.id)}/download`, { signal, cache: 'no-store' })
          if (response.status === 404 || response.status === 410) {
            await response.body?.cancel()
            missing.push(attachment.filename)
            continue
          }
          if (!response.ok || !response.body) {
            await response.body?.cancel()
            throw new Error(`「${title}」的附件下載失敗（${response.status}），請重試。`)
          }

          const name = caseClosureArchiveAttachmentName(attachment.filename, attachment.id)
          const extension = name.match(/\.[a-z\d]{1,12}$/i)?.[0] ?? ''
          const filename = uniqueCaseClosureArchiveName(name, takenAttachments, extension)
          await zip.add(`${folder}/附件/${filename}`, response.body, { signal })
        }

        if (missing.length) {
          missingAttachmentCount += missing.length
          const notice = `以下附件已清理或找不到，未包含在此下載檔案中。\r\n\r\n${missing.join('\r\n')}`
          await zip.add(`${folder}/缺少的附件.txt`, new TextReader(notice), { signal })
        }
        progress.value.completed++
      }

      const archive = await zip.close()
      signal.throwIfAborted()
      saveArchive(archive, `${root}.zip`)
      return { count: activities.length, missingAttachmentCount }
    } finally {
      printRecord.value = null
      isDownloading.value = false
      activeDownload = undefined
    }
  }

  return { download, isDownloading, progress, printRecord, printDocument }
}
