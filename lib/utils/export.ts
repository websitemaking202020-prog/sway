// Export helpers: build spreadsheet-ready text from Sway records.
//
// Two flavours of the same table:
//   - CSV  (comma-delimited) for downloading and opening as a file
//   - TSV  (tab-delimited) for pasting straight into an Excel/Sheets cell
//
// Numbers are written raw (period decimal, no currency symbol or thousands
// separator) so spreadsheets treat them as numbers instead of text.

export type Row = (string | number | null | undefined)[]

export type Sheet = {
  /** Used for the downloaded filename and the sheet heading. */
  name: string
  headers: string[]
  rows: Row[]
}

/**
 * Neutralise values a spreadsheet would execute as a formula.
 * A cell beginning with = + - @ (or a control char) is treated as a formula by
 * Excel and Sheets, which turns pasted data into a code-execution vector.
 * Prefixing with an apostrophe forces it to stay text. Real numbers are left
 * alone so they still calculate.
 */
function neutralizeFormula(value: string): string {
  if (value === '') return value
  // A plain number is safe and should stay numeric.
  if (/^-?\d+(\.\d+)?$/.test(value)) return value
  if (/^[=+\-@\t\r]/.test(value)) return `'${value}`
  return value
}

function cellToText(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return ''
  if (typeof value === 'number') {
    return Number.isFinite(value) ? String(value) : ''
  }
  return neutralizeFormula(value)
}

/** Wrap in quotes when the value contains the delimiter, a quote, or a newline. */
function escapeCsvCell(value: string | number | null | undefined): string {
  const text = cellToText(value)
  if (/[",\r\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`
  }
  return text
}

/** Tab-delimited cells can't contain tabs or newlines; collapse them to spaces. */
function escapeTsvCell(value: string | number | null | undefined): string {
  return cellToText(value).replace(/[\t\r\n]+/g, ' ')
}

/** Comma-separated text, CRLF line endings for maximum Excel compatibility. */
export function toCsv(sheet: Sheet): string {
  return [sheet.headers, ...sheet.rows]
    .map((row) => row.map(escapeCsvCell).join(','))
    .join('\r\n')
}

/** Tab-separated text — what Excel and Google Sheets expect from the clipboard. */
export function toTsv(sheet: Sheet): string {
  return [sheet.headers, ...sheet.rows]
    .map((row) => row.map(escapeTsvCell).join('\t'))
    .join('\r\n')
}

/**
 * Trigger a .csv download in the browser.
 * The UTF-8 BOM makes Excel read accented names and "Rp" correctly instead of
 * mangling them as Latin-1.
 */
export function downloadCsv(sheet: Sheet, filename: string) {
  const blob = new Blob(['﻿' + toCsv(sheet)], {
    type: 'text/csv;charset=utf-8;',
  })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename.endsWith('.csv') ? filename : `${filename}.csv`
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

/**
 * Copy the sheet to the clipboard as tab-separated text.
 * Falls back to a hidden textarea + execCommand on browsers that block the
 * async Clipboard API (older iOS Safari, non-secure contexts).
 */
export async function copyTsv(sheet: Sheet): Promise<boolean> {
  const text = toTsv(sheet)

  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {
    // Fall through to the legacy path below.
  }

  try {
    const textarea = document.createElement('textarea')
    textarea.value = text
    textarea.setAttribute('readonly', '')
    textarea.style.position = 'fixed'
    textarea.style.opacity = '0'
    document.body.appendChild(textarea)
    textarea.select()
    const ok = document.execCommand('copy')
    document.body.removeChild(textarea)
    return ok
  } catch {
    return false
  }
}
