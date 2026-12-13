import type { CaseClosureActivityInfo, CaseClosurePersonnel, ClosureStatus } from './caseClosure'
import type { CaseClosureDoorAccessRecord } from './doorAccess'

export type SummaryTone = 'success' | 'warning' | 'danger' | 'neutral'

type CaseSummaryField = {
  label: string
  value: string
}

type CaseSummaryItem = {
  id: string
  title: string
  status: string
  tone: SummaryTone
  occurredAt?: string | null
  signature?: string | null
  signatureSavedAt?: string | null
  signatures?: { label: string; signature: string | null; savedAt?: string | null }[]
  doorAccess?: CaseClosureDoorAccessRecord
  photoFileIds?: string[]
  missingPhotoFileIds?: string[]
  fields: CaseSummaryField[]
}

export type CaseSummarySection = {
  key: string
  label: string
  count: number
  hasData?: boolean
  items: CaseSummaryItem[]
  fields?: CaseSummaryField[]
  chargeTotals?: {
    purchaseQuantity: number
    returnQuantity: number
    purchaseAmount: number
    returnAmount: number
  }
}

export type ClosureHistoryItem = {
  id: string
  action: 'started' | 'submitted' | 'returned' | 'completed' | 'reopened' | string
  label: string
  description?: string | null
  fromStatus?: ClosureStatus | null
  toStatus?: ClosureStatus | null
  actorName?: string | null
  actorRole?: string | null
  note?: string | null
  occurredAt?: string | null
}

export interface PrintableClosureRecord extends CaseClosurePersonnel {
  activity: CaseClosureActivityInfo & {
    id: string
    name?: string | null
    organizationName?: string | null
  }
  garbageBags: {
    purchased: number
    returned: number
    used: number
  }
  caseSummary?: CaseSummarySection[]
  closure: {
    status: ClosureStatus
    evaluationNotes?: string | null
    recordedAt?: string | null
    history: ClosureHistoryItem[]
  }
}

const actorRoleLabels: Record<string, string> = {
  operations_staff: '承辦人員',
  operations_manager: '管理人',
  operations: '維運人員',
  admin: '總管理員',
  super_admin: '系統管理員',
}

export function formatCaseClosurePrintDateTime(value?: string | null): string {
  if (!value) {
    return '未填寫'
  }

  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return value.replaceAll('-', '/')
  }

  const date = new Date(value)
  if (Number.isNaN(date.getTime())) {
    return value
  }

  return new Intl.DateTimeFormat('zh-TW', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(date)
}

export function displayFieldValue(value: string): string {
  return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(value)
    ? formatCaseClosurePrintDateTime(value)
    : value
}

export function summaryPhotoUrl(fileId: string) {
  return `/api/files/${encodeURIComponent(fileId)}/view`
}

export function historyDescription(history: ClosureHistoryItem): string {
  if (history.description) {
    return history.description
  }

  return {
    started: '案件進入結案作業流程。',
    submitted: '承辦人員已完成彙整，送交管理人審核。',
    returned: '管理人將案件退回承辦人員處理。',
    completed: '案件已完成審核並正式結案。',
    reopened: '已解除結案，案件回到管理人階段。',
  }[history.action] || '結案作業狀態已更新。'
}

export function actorText(history: ClosureHistoryItem): string {
  const role = history.actorRole ? actorRoleLabels[history.actorRole] || history.actorRole : ''
  return [history.actorName, role].filter(Boolean).join('｜') || '未記錄操作人員'
}

export function formatCaseClosurePrintNumber(activityId: string): string {
  // FNV-1a gives the same case a stable prefix every time it is printed.
  let hash = 2166136261
  for (const character of activityId) {
    hash = Math.imul(hash ^ character.charCodeAt(0), 16777619)
  }

  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'
  const base = alphabet.length
  const code = (hash >>> 0) % (base ** 3)
  const prefix = alphabet.charAt(Math.floor(code / (base ** 2)))
    + alphabet.charAt(Math.floor(code / base) % base)
    + alphabet.charAt(code % base)

  return `${prefix}-${activityId.padStart(6, '0')}`
}

type IntroPage = {
  sheet: HTMLDivElement
  content: HTMLDivElement
}

/** Lay out the introductory pages at the same width and height as the A4 print area. */
export function prepareCaseClosureIntro(root: HTMLElement | null) {
  const pages = root?.querySelector<HTMLElement>('[data-print-intro-pages]')
  const source = root?.querySelector<HTMLElement>('[data-print-intro-source]')
  const details = source?.querySelector<HTMLElement>('[data-print-intro-details]')
  const signoff = source?.querySelector<HTMLTableElement>('.print-signoff-table')
  if (!root || !pages || !source || !details || !signoff) return

  const schedule = source.querySelector<HTMLTableElement>('.print-schedule table')
  const rows = Array.from(schedule?.tBodies ?? []).flatMap(group => {
    const venue = group.rows[0]?.querySelector('th')
    return Array.from(group.rows, row => {
      const copy = row.cloneNode(true) as HTMLTableRowElement
      if (venue && !copy.querySelector('th')) copy.prepend(venue.cloneNode(true))
      const heading = copy.querySelector('th')
      if (heading) heading.rowSpan = 1
      return copy
    })
  })

  const createPage = (): IntroPage => {
    const sheet = document.createElement('div')
    sheet.className = 'print-intro-page'
    const content = document.createElement('div')
    content.className = 'print-intro-page-content'
    sheet.append(content)
    pages.append(sheet)
    return { sheet, content }
  }

  function appendScheduleRow(page: IntroPage, row: HTMLTableRowElement) {
    let table = page.content.querySelector('table')
    if (!table && schedule) {
      const wrapper = document.createElement('div')
      wrapper.className = 'print-schedule'
      table = schedule.cloneNode(false) as HTMLTableElement
      for (const child of schedule.children) {
        if (child.tagName !== 'TBODY') table.append(child.cloneNode(true))
      }
      table.createTBody()
      wrapper.append(table)
      page.content.append(wrapper)
    }
    table?.tBodies[0]?.append(row)
  }

  root.setAttribute('data-measuring-intro', '')
  try {
    pages.replaceChildren()
    let page = createPage()
    const pageHeight = page.sheet.getBoundingClientRect().height
    const footer = signoff.cloneNode(true) as HTMLTableElement
    page.sheet.append(footer)
    const footerHeight = footer.getBoundingClientRect().height
    footer.remove()
    page.content.append(details.cloneNode(true))

    const contentHeight = () => page.content.getBoundingClientRect().height
    for (const row of rows) {
      appendScheduleRow(page, row)
      if (contentHeight() <= pageHeight) continue

      const wrapper = row.closest('.print-schedule')
      // An exceptionally tall row can flow naturally across physical sheets.
      if (page.content.childElementCount === 1 && wrapper?.querySelectorAll('tbody > tr').length === 1) continue
      row.remove()
      if (!wrapper?.querySelector('tbody > tr')) wrapper?.remove()
      page = createPage()
      appendScheduleRow(page, row)
    }

    if (contentHeight() + footerHeight > pageHeight) {
      const previousPage = page
      const lastRow = previousPage.content.querySelector<HTMLTableRowElement>('tbody > tr:last-child')
      if (lastRow) {
        page = createPage()
        appendScheduleRow(page, lastRow)
        const previousSchedule = previousPage.content.querySelector('.print-schedule')
        if (!previousSchedule?.querySelector('tbody > tr')) previousSchedule?.remove()
        if (!previousPage.content.childElementCount) previousPage.sheet.remove()
      }

      if (contentHeight() + footerHeight > pageHeight) {
        page = createPage()
        const header = details.querySelector('header')
        if (header) page.content.append(header.cloneNode(true))
      }
    }

    page.sheet.append(footer)
  } finally {
    root.removeAttribute('data-measuring-intro')
  }
}
