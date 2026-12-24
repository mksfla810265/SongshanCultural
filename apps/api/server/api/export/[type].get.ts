import { defineEventHandler, getRouterParam, setHeader } from 'h3'
import { asc, eq } from 'drizzle-orm'
import { getDb, schema } from '@vms/core'
import { ALL_DEPARTMENTS, requireEventRoles } from '../../utils/authorization'
import { hasAnyRole } from '../../utils/authUser'
import { forbidden, httpError } from '../../utils/errors'
import { queryInput } from '../../utils/input'
import { requireSessionUser } from '../../utils/session'
import { isoOrNull } from '../../utils/taipeiTime'
import { venueIdsOf } from '../../services/applicationForm'

type Cell = string | number | null | undefined

function toCsv(rows: Cell[][]): string {
  const cell = (value: Cell) => {
    const text = String(value ?? '')
    return /[",\s]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text
  }
  // The byte order mark tells Excel the file is UTF-8.
  return `\uFEFF${rows.map((row) => `${row.map(cell).join(',')}\n`).join('')}`
}

async function applicationRows(): Promise<Cell[][]> {
  const infos = schema.applicationBasicInfos
  const rows = await getDb().select({ application: schema.applications, basicInfo: infos }).from(schema.applications)
    .leftJoin(infos, eq(infos.applicationId, schema.applications.id))
    .orderBy(asc(schema.applications.id))
  return [
    ['ID', '狀態', '單位', '活動名稱', '場地', '開始', '結束', '建立時間'],
    ...rows.map(({ application, basicInfo }) => [
      application.id,
      application.status,
      basicInfo?.organizationName,
      basicInfo?.activityName,
      venueIdsOf(basicInfo).join(','),
      basicInfo?.activityStartDate,
      basicInfo?.activityEndDate,
      isoOrNull(application.createdAt),
    ]),
  ]
}

async function visitorCountRows(): Promise<Cell[][]> {
  const rows = await getDb().select().from(schema.visitorCounts).orderBy(asc(schema.visitorCounts.date))
  return [['日期', '總入園人數', '備註'], ...rows.map((row) => [row.date, row.totalCount, row.notes])]
}

const EXPORTS: Record<string, () => Promise<Cell[][]>> = {
  applications: applicationRows,
  'visitor-count': visitorCountRows,
}

/** GET /api/export/{type}: a CSV download. */
export default defineEventHandler(async (event) => {
  requireEventRoles(event, ALL_DEPARTMENTS)
  const type = getRouterParam(event, 'type') ?? ''
  if (type === 'applications' && !hasAnyRole(requireSessionUser(event), ['business'])) {
    throw forbidden('僅業務人員或系統管理員可匯出申請案。')
  }
  if ((queryInput(event).format ?? 'csv') !== 'csv') {
    throw httpError(422, 'Only CSV format is currently supported')
  }
  if (!Object.hasOwn(EXPORTS, type)) throw httpError(404, `未知的匯出類型: ${type}`)

  const csv = toCsv(await EXPORTS[type]!())
  setHeader(event, 'Content-Type', 'text/csv; charset=UTF-8')
  setHeader(event, 'Content-Disposition', `attachment; filename="${type}.csv"`)
  return csv
})
