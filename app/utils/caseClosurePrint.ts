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
