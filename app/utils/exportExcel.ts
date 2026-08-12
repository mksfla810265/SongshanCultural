export async function exportRowsToExcel(
  filename: string,
  sheetName: string,
  rows: Array<Record<string, string | number>>,
) {
  const XLSX = await import('xlsx')
  const worksheet = XLSX.utils.json_to_sheet(rows)
  const workbook = XLSX.utils.book_new()

  XLSX.utils.book_append_sheet(workbook, worksheet, sheetName)
  XLSX.writeFile(workbook, filename)
}

interface PowerUsageExportReading {
  date: string
  kwh: number
}

interface PowerUsageCellLocation {
  sheetName: string
  address: string
}

export async function exportPowerUsageToExcel(readings: PowerUsageExportReading[]) {
  const XLSX = (await import('xlsx-js-style')).default
  const sortedReadings = [...readings].sort((a, b) => a.date.localeCompare(b.date))
  const readingsByDate = new Map(sortedReadings.map(reading => [reading.date, reading]))
  const years = [...new Set(sortedReadings.map(reading => Number(reading.date.slice(0, 4))))]
    .filter(Number.isFinite)
    .sort((a, b) => a - b)
  const workbook = XLSX.utils.book_new()
  const kwhLocations = new Map<string, PowerUsageCellLocation>()
  const worksheets = new Map<number, ReturnType<typeof XLSX.utils.aoa_to_sheet>>()
  const summaryLabels = ['平均', '最小', '最大', '總計']
  const dateHeaderStyle = {
    fill: { fgColor: { rgb: '2F5D24' } },
    font: { bold: true, color: { rgb: 'FFFFFF' } },
    alignment: { horizontal: 'center', vertical: 'center' },
    border: {
      top: { style: 'thin', color: { rgb: 'B7C9B3' } },
      bottom: { style: 'thin', color: { rgb: 'B7C9B3' } },
      left: { style: 'thin', color: { rgb: 'B7C9B3' } },
      right: { style: 'thin', color: { rgb: 'B7C9B3' } },
    },
  }
  const transparentHeaderStyle = {
    font: { bold: true, color: { rgb: '111827' } },
    alignment: { horizontal: 'center', vertical: 'center' },
    border: {
      top: { style: 'thin', color: { rgb: '9CA3AF' } },
      bottom: { style: 'thin', color: { rgb: '9CA3AF' } },
      left: { style: 'thin', color: { rgb: '9CA3AF' } },
      right: { style: 'thin', color: { rgb: '9CA3AF' } },
    },
  }
  const summaryStyle = {
    fill: { fgColor: { rgb: '6B371B' } },
    font: { bold: true, color: { rgb: 'FFFFFF' } },
    alignment: { horizontal: 'center', vertical: 'center' },
  }
  const dateBodyStyle = {
    fill: { fgColor: { rgb: '111111' } },
    font: { color: { rgb: 'F3F4F6' } },
    alignment: { horizontal: 'center', vertical: 'center' },
    border: {
      top: { style: 'thin', color: { rgb: '6B7280' } },
      bottom: { style: 'thin', color: { rgb: '6B7280' } },
      left: { style: 'thin', color: { rgb: '6B7280' } },
      right: { style: 'thin', color: { rgb: '6B7280' } },
    },
  }
  const transparentBodyStyle = {
    font: { color: { rgb: '111827' } },
    alignment: { horizontal: 'center', vertical: 'center' },
    border: {
      top: { style: 'thin', color: { rgb: 'D1D5DB' } },
      bottom: { style: 'thin', color: { rgb: 'D1D5DB' } },
      left: { style: 'thin', color: { rgb: 'D1D5DB' } },
      right: { style: 'thin', color: { rgb: 'D1D5DB' } },
    },
  }

  for (const year of years) {
    const sheetName = `${year} 年度`
    const rows: Array<Array<string | number | null>> = Array.from(
      { length: 37 },
      () => Array.from({ length: 25 }, () => null),
    )
    rows[0]![0] = '日期'

    for (let month = 1; month <= 12; month += 1) {
      const kwhColumn = month * 2 - 1
      rows[0]![kwhColumn] = `${month}月`
      rows[1]![kwhColumn] = 'KWH'
      rows[1]![kwhColumn + 1] = '度數'
    }

    for (let day = 1; day <= 31; day += 1) rows[day + 1]![0] = day
    summaryLabels.forEach((label, index) => { rows[33 + index]![0] = label })

    const worksheet = XLSX.utils.aoa_to_sheet(rows)
    worksheet['!merges'] = [
      { s: { r: 0, c: 0 }, e: { r: 1, c: 0 } },
      ...Array.from({ length: 12 }, (_, index) => ({
        s: { r: 0, c: index * 2 + 1 },
        e: { r: 0, c: index * 2 + 2 },
      })),
    ]
    worksheet['!cols'] = [
      { wch: 7 },
      ...Array.from({ length: 24 }, (_, index) => ({ wch: index % 2 === 0 ? 13 : 11 })),
    ]
    worksheet['!rows'] = [{ hpt: 24 }, { hpt: 22 }]
    worksheet['!freeze'] = { xSplit: 1, ySplit: 2 }

    for (let column = 0; column < 25; column += 1) {
      const firstHeader = XLSX.utils.encode_cell({ r: 0, c: column })
      const secondHeader = XLSX.utils.encode_cell({ r: 1, c: column })
      const style = column === 0 ? dateHeaderStyle : transparentHeaderStyle
      if (worksheet[firstHeader]) worksheet[firstHeader].s = style
      if (worksheet[secondHeader]) worksheet[secondHeader].s = style
    }

    for (let row = 2; row <= 32; row += 1) {
      for (let column = 0; column < 25; column += 1) {
        const address = XLSX.utils.encode_cell({ r: row, c: column })
        if (!worksheet[address]) worksheet[address] = { t: 's', v: '' }
        worksheet[address].s = column === 0 ? dateBodyStyle : transparentBodyStyle
        if (column === 0) worksheet[address].z = '0'
      }
    }

    for (let row = 33; row <= 36; row += 1) {
      for (let column = 0; column < 25; column += 1) {
        const address = XLSX.utils.encode_cell({ r: row, c: column })
        if (!worksheet[address]) worksheet[address] = { t: 's', v: '' }
        worksheet[address].s = summaryStyle
      }
    }

    for (const reading of sortedReadings.filter(reading => Number(reading.date.slice(0, 4)) === year)) {
      const [, monthText, dayText] = reading.date.split('-')
      const month = Number(monthText)
      const day = Number(dayText)
      if (!month || !day) continue

      const address = XLSX.utils.encode_cell({ r: day + 1, c: month * 2 - 1 })
      worksheet[address] = { t: 'n', v: reading.kwh, z: 'General', s: transparentBodyStyle }
      kwhLocations.set(reading.date, { sheetName, address })
    }

    worksheets.set(year, worksheet)
    XLSX.utils.book_append_sheet(workbook, worksheet, sheetName)
  }

  for (const reading of sortedReadings) {
    const current = kwhLocations.get(reading.date)
    if (!current) continue

    const date = new Date(`${reading.date}T00:00:00`)
    date.setDate(date.getDate() - 1)
    const previousDate = [
      date.getFullYear(),
      String(date.getMonth() + 1).padStart(2, '0'),
      String(date.getDate()).padStart(2, '0'),
    ].join('-')
    const previousReading = readingsByDate.get(previousDate)
    const previous = kwhLocations.get(previousDate)
    if (!previousReading || !previous) continue

    const worksheet = worksheets.get(Number(reading.date.slice(0, 4)))
    if (!worksheet) continue

    const currentCell = XLSX.utils.decode_cell(current.address)
    const usageAddress = XLSX.utils.encode_cell({ r: currentCell.r, c: currentCell.c + 1 })
    const previousReference = previous.sheetName === current.sheetName
      ? previous.address
      : `'${previous.sheetName}'!${previous.address}`
    worksheet[usageAddress] = {
      t: 'n',
      f: `${current.address}-${previousReference}`,
      v: Number((reading.kwh - previousReading.kwh).toFixed(2)),
      z: 'General',
      s: transparentBodyStyle,
    }
  }

  for (const [year, worksheet] of worksheets) {
    for (let month = 1; month <= 12; month += 1) {
      const usageColumn = month * 2
      const usageColumnName = XLSX.utils.encode_col(usageColumn)
      const values = sortedReadings
        .filter(reading => reading.date.startsWith(`${year}-${String(month).padStart(2, '0')}-`))
        .map((reading) => {
          const date = new Date(`${reading.date}T00:00:00`)
          date.setDate(date.getDate() - 1)
          const previousDate = [
            date.getFullYear(),
            String(date.getMonth() + 1).padStart(2, '0'),
            String(date.getDate()).padStart(2, '0'),
          ].join('-')
          const previousReading = readingsByDate.get(previousDate)
          return previousReading ? reading.kwh - previousReading.kwh : null
        })
        .filter((value): value is number => value !== null)
      const summaryFormulas = [
        `IFERROR(AVERAGE(${usageColumnName}3:${usageColumnName}33),"")`,
        `IFERROR(MIN(${usageColumnName}3:${usageColumnName}33),"")`,
        `IFERROR(MAX(${usageColumnName}3:${usageColumnName}33),"")`,
        `SUM(${usageColumnName}3:${usageColumnName}33)`,
      ]
      const calculatedValues = values.length
        ? [
            values.reduce((total, value) => total + value, 0) / values.length,
            Math.min(...values),
            Math.max(...values),
            values.reduce((total, value) => total + value, 0),
          ]
        : ['', '', '', 0]

      summaryFormulas.forEach((formula, index) => {
        const address = XLSX.utils.encode_cell({ r: 33 + index, c: usageColumn })
        worksheet[address] = {
          t: typeof calculatedValues[index] === 'number' ? 'n' : 's',
          f: formula,
          v: calculatedValues[index],
          z: 'General',
          s: summaryStyle,
        }
      })
    }
  }

  workbook.Workbook = {
    ...workbook.Workbook,
    CalcPr: { calcMode: 'auto', fullCalcOnLoad: true },
  }
  XLSX.writeFile(workbook, '用電紀錄.xlsx', { cellStyles: true })
}
