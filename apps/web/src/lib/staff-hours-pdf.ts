/**
 * Dependency-free summary PDF for the Staff Hours report: text only, built-in
 * Helvetica, Letter size, same content as the print layout.
 */
import type { StaffHoursReport } from './staff-hours-report'
import { formatPeriodLabel } from './timesheet-view'

const PAGE_W = 612
const PAGE_H = 792
const MARGIN = 54
const LINE = 16
const COL_DAYS = 390
const COL_HOURS = 450

/** Keep to Latin-1 so each char is one byte; the font encoding is WinAnsi. */
export function pdfSafe(text: string): string {
  return text
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, '?')
}

export function pdfEscape(text: string): string {
  return pdfSafe(text)
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)')
}

export function staffHoursPdfFilename(report: Pick<StaffHoursReport, 'from' | 'to'>): string {
  return `staff-hours-summary-${report.from}-to-${report.to}.pdf`
}

function truncate(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max - 1)}...` : text
}

type Op = { text: string; x: number; y: number; size: number; bold?: boolean }

/** Lays out the report into pages of positioned text. Exported for tests. */
export function layoutStaffHoursPdf(
  report: StaffHoursReport,
  meta: { schoolName: string; generatedOn: string },
): Op[][] {
  const pages: Op[][] = [[]]
  let y = PAGE_H - MARGIN
  const put = (text: string, x: number, size = 11, bold = false) => {
    pages[pages.length - 1].push({ text, x, y, size, bold })
  }
  const advance = (by = LINE) => {
    y -= by
    if (y < MARGIN) {
      pages.push([])
      y = PAGE_H - MARGIN
    }
  }

  put(meta.schoolName || 'Staff hours', MARGIN, 11)
  advance(24)
  put('Staff hours', MARGIN, 20, true)
  advance(22)
  put(`${formatPeriodLabel(report.from, report.to)}  ·  Generated ${meta.generatedOn}`, MARGIN, 10)
  advance(28)

  if (report.people.length === 0) {
    put('No clock-ins in this period.', MARGIN, 11)
  } else {
    put('Name', MARGIN, 10, true)
    put('Days', COL_DAYS, 10, true)
    put('Hours', COL_HOURS, 10, true)
    advance()
    for (const p of report.people) {
      put(truncate(p.name, 50), MARGIN, 11)
      put(String(p.days), COL_DAYS, 11)
      put(p.hours.toFixed(2), COL_HOURS, 11)
      advance()
    }
    advance(4)
    put('Total', MARGIN, 11, true)
    put(report.totalHours.toFixed(2), COL_HOURS, 11, true)
    advance(LINE)
  }

  if (report.exceptions.length > 0) {
    advance(14)
    put('Needs attention', MARGIN, 12, true)
    advance(20)
    for (const ex of report.exceptions) {
      put(truncate(`${ex.name}  ·  ${formatPeriodLabel(ex.date, ex.date)}  ·  ${ex.message}`, 95), MARGIN, 10)
      advance(14)
    }
  }
  return pages
}

export function buildStaffHoursPdf(
  report: StaffHoursReport,
  meta: { schoolName: string; generatedOn: string },
): Uint8Array {
  const pages = layoutStaffHoursPdf(report, meta)
  // Object ids: 1 catalog, 2 pages, 3 font, 4 bold font, then (page, content) pairs.
  const objects: string[] = []
  const kids: number[] = []
  objects[1] = '<< /Type /Catalog /Pages 2 0 R >>'
  objects[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>'
  objects[4] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>'
  pages.forEach((ops, i) => {
    const pageId = 5 + i * 2
    const contentId = pageId + 1
    const stream = ops
      .map((o) => `BT /${o.bold ? 'F2' : 'F1'} ${o.size} Tf ${o.x} ${o.y} Td (${pdfEscape(o.text)}) Tj ET`)
      .join('\n')
    kids.push(pageId)
    objects[pageId] =
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] /Contents ${contentId} 0 R ` +
      `/Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> >>`
    objects[contentId] = `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`
  })
  objects[2] = `<< /Type /Pages /Kids [${kids.map((k) => `${k} 0 R`).join(' ')}] /Count ${kids.length} >>`

  let out = '%PDF-1.4\n'
  const offsets: number[] = []
  for (let id = 1; id < objects.length; id++) {
    offsets[id] = out.length
    out += `${id} 0 obj\n${objects[id]}\nendobj\n`
  }
  const xref = out.length
  out += `xref\n0 ${objects.length}\n0000000000 65535 f \n`
  for (let id = 1; id < objects.length; id++) out += `${String(offsets[id]).padStart(10, '0')} 00000 n \n`
  out += `trailer\n<< /Size ${objects.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`

  const bytes = new Uint8Array(out.length)
  for (let i = 0; i < out.length; i++) bytes[i] = out.charCodeAt(i) & 0xff
  return bytes
}
