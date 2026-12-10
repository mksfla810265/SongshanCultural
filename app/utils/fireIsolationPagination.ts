import { preparePrintAssets } from './printAssets'

interface PrintPage {
  sheet: HTMLElement
  content: HTMLElement
  table: HTMLTableElement
  scheduleHeading: HTMLTableSectionElement
  schedule: HTMLTableSectionElement
}

function copy<T extends HTMLElement>(element: T, deep = true): T {
  return element.cloneNode(deep) as T
}

function paginateVenue(source: HTMLElement, output: HTMLElement) {
  const content = source.querySelector<HTMLElement>('.sheet-content')!
  const heading = content.querySelector<HTMLElement>('.sheet-heading')!
  const details = content.querySelector<HTMLTableElement>('.form-details')!
  const table = content.querySelector<HTMLTableElement>('.isolation-details')!
  const columns = table.querySelector<HTMLTableColElement>('colgroup')!
  const reasons = table.querySelector<HTMLTableSectionElement>('.isolation-reasons')!
  const scheduleHeading = table.querySelector<HTMLTableSectionElement>('.schedule-heading')!
  const schedule = table.querySelector<HTMLTableSectionElement>('.schedule-body')!
  const review = table.querySelector<HTMLTableSectionElement>('.review-area')!
  const stamps = source.querySelector<HTMLElement>('.stamp-section')!

  function startPage(first: boolean): PrintPage {
    const page = {
      sheet: copy(source, false),
      content: copy(content, false),
      table: copy(table, false),
      scheduleHeading: copy(scheduleHeading),
      schedule: copy(schedule, false),
    }

    page.content.append(copy(heading))
    if (first) page.content.append(copy(details))
    page.table.append(copy(columns))
    if (first) page.table.append(copy(reasons))
    page.table.append(page.scheduleHeading, page.schedule)
    page.content.append(page.table)
    page.sheet.append(page.content)
    output.append(page.sheet)
    return page
  }

  function removeEmptySchedule(page: PrintPage) {
    if (page.schedule.rows.length) return
    page.scheduleHeading.remove()
    page.schedule.remove()
  }

  let page = startPage(true)
  const pageHeight = Number.parseFloat(getComputedStyle(page.sheet).minHeight)
  for (const sourceRow of Array.from(schedule.rows)) {
    const row = copy(sourceRow)
    page.schedule.append(row)
    if (page.content.getBoundingClientRect().height <= pageHeight) continue

    row.remove()
    removeEmptySchedule(page)
    page = startPage(false)
    page.schedule.append(row)
  }

  const finalReview = copy(review)
  const finalStamps = copy(stamps)
  page.table.append(finalReview)
  page.sheet.append(finalStamps)
  if (page.content.getBoundingClientRect().height + finalStamps.getBoundingClientRect().height <= pageHeight) return

  finalReview.remove()
  finalStamps.remove()
  const lastRow = page.schedule.lastElementChild
  if (lastRow) lastRow.remove()
  removeEmptySchedule(page)

  page = startPage(false)
  if (lastRow) page.schedule.append(lastRow)
  removeEmptySchedule(page)
  page.table.append(finalReview)
  page.sheet.append(finalStamps)
}

/** Keep a venue's review and signatures on its final sheet, using the actual A4 layout. */
export async function prepareFireIsolationPrint(root: HTMLElement | null) {
  if (!root) return
  const output = root.querySelector<HTMLElement>('[data-print-pages]')!
  const sources = root.querySelectorAll<HTMLElement>('[data-print-sources] > .print-sheet')

  root.setAttribute('data-measuring-print', '')
  try {
    await preparePrintAssets(root)
    output.replaceChildren()
    for (const source of sources) paginateVenue(source, output)
  } finally {
    root.removeAttribute('data-measuring-print')
  }
}
