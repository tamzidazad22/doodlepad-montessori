import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'

const file = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url))
const r = loadTypescript(file('src/lib/staff-hours-report.ts'))
const clock = loadTypescript(file('src/lib/attendance-timeclock.ts'))
const TZ = 'America/Indiana/Indianapolis' // UTC-5 in November

const entry = (name, inIso, outIso, extra = {}) => ({
  staff_member_id: name, name, role: 'Teacher', clock_in_at: inIso, clock_out_at: outIso, ...extra,
})
const build = (entries, from = '2026-11-10', to = '2026-11-23') =>
  r.buildStaffHoursReport({ entries, timeZone: TZ, from, to })

test('a shift starting 7pm local lands on its local date, not the UTC date', () => {
  // 2026-11-11 00:30Z is Nov 10 7:30pm in Indianapolis
  const entries = [entry('Ana', '2026-11-11T00:30:00Z', '2026-11-11T02:30:00Z')]
  assert.equal(build(entries, '2026-11-10', '2026-11-10').people[0].hours, 2)
  assert.equal(build(entries, '2026-11-11', '2026-11-11').people.length, 0)
})

test('query window covers every local-date shift', () => {
  const w = r.utcQueryWindow('2026-11-10', '2026-11-23')
  assert.ok(w.fromIso <= '2026-11-10T00:00:00.000Z' && w.toIso > '2026-11-24T05:00:00.000Z')
})

test('multi-entry day counts one day, sums hours, averages shifts', () => {
  const rep = build([
    entry('Ana', '2026-11-10T13:00:00Z', '2026-11-10T17:00:00Z'),
    entry('Ana', '2026-11-10T18:00:00Z', '2026-11-10T20:00:00Z'),
    entry('Ana', '2026-11-11T13:00:00Z', '2026-11-11T19:00:00Z'),
  ])
  const p = rep.people[0]
  assert.equal(p.days, 2)
  assert.equal(p.entries, 3)
  assert.equal(p.hours, 12)
  assert.equal(p.avgShiftHours, 4)
  assert.equal(rep.totalHours, 12)
  assert.equal(rep.exceptions.length, 0)
})

test('open shift is flagged and contributes zero hours', () => {
  const rep = build([
    entry('Ana', '2026-11-10T13:00:00Z', '2026-11-10T17:00:00Z'),
    entry('Ana', '2026-11-12T13:00:00Z', null),
  ])
  assert.equal(rep.people[0].hours, 4)
  assert.equal(rep.people[0].openShifts, 1)
  assert.equal(rep.people[0].days, 2)
  assert.deepEqual(rep.exceptions.map((e) => [e.kind, e.date]), [['open_shift', '2026-11-12']])
})

test('edited entries are flagged but still counted', () => {
  const rep = build([entry('Ana', '2026-11-10T13:00:00Z', '2026-11-10T17:00:00Z', { edited_at: '2026-11-11T10:00:00Z' })])
  assert.equal(rep.people[0].hours, 4)
  assert.equal(rep.exceptions[0].kind, 'edited')
})

test('shifts over 12 hours are flagged; overlaps and reversed times too', () => {
  const rep = build([
    entry('Ana', '2026-11-10T10:00:00Z', '2026-11-10T23:30:00Z'),
    entry('Bo', '2026-11-10T13:00:00Z', '2026-11-10T17:00:00Z'),
    entry('Bo', '2026-11-10T16:00:00Z', '2026-11-10T18:00:00Z'),
    entry('Cy', '2026-11-10T13:00:00Z', '2026-11-10T12:00:00Z'),
  ])
  const kinds = rep.exceptions.map((e) => `${e.name}:${e.kind}`).sort()
  assert.deepEqual(kinds, ['Ana:long_shift', 'Bo:overlap', 'Cy:invalid_times'])
  assert.equal(rep.people.find((p) => p.name === 'Cy').hours, 0)
})

test('empty range yields empty report and header-only summary CSV plus total', () => {
  const rep = build([], '2026-11-01', '2026-11-02')
  assert.deepEqual(rep.people, [])
  assert.equal(rep.totalHours, 0)
  const lines = r.staffHoursSummaryCsv(rep).split('\r\n')
  assert.equal(lines.length, 2)
  assert.match(lines[0], /^Staff Name,Role,Days Worked,Total Hours/)
})

test('summary CSV escapes names and lists totals', () => {
  const rep = build([entry('Lee, "Jo"', '2026-11-10T13:00:00Z', '2026-11-10T17:30:00Z')])
  const lines = r.staffHoursSummaryCsv(rep).split('\r\n')
  assert.equal(lines[1], '"Lee, ""Jo""",Teacher,1,4.50,4.50,1,0')
  assert.ok(lines[2].startsWith('Total,,,4.50'))
})

test('detail CSV columns are unchanged', () => {
  const csv = clock.exportStaffTimeEntriesCsv([], TZ)
  assert.equal(csv, 'Date,Staff Name,Role,Clock In,Clock Out,Duration (Hours),Note,Edited')
})

test('Giving Gardens shaped fixture: 3 teachers, two weeks, one open, one edited', () => {
  const entries = []
  const names = ['Teacher A', 'Teacher B', 'Teacher C']
  for (const [i, n] of names.entries()) {
    for (let d = 10; d <= 20; d++) {
      const dow = new Date(Date.UTC(2026, 10, d)).getUTCDay()
      if (dow === 0 || dow === 6) continue
      const day = String(d).padStart(2, '0')
      entries.push(entry(n, `2026-11-${day}T13:${String(i * 5).padStart(2, '0')}:00Z`, `2026-11-${day}T20:${String(i * 5).padStart(2, '0')}:00Z`,
        n === 'Teacher B' && d === 12 ? { edited_at: '2026-11-13T15:00:00Z' } : {}))
    }
  }
  entries.push(entry('Teacher C', '2026-11-23T13:00:00Z', null))
  const rep = build(entries)
  assert.equal(rep.people.length, 3)
  assert.equal(rep.people[0].days, 9)
  assert.equal(rep.people[0].hours, 63)
  assert.equal(rep.totalHours, 189)
  assert.deepEqual(rep.exceptions.map((e) => e.kind).sort(), ['edited', 'open_shift'])
})

const pdf = loadTypescript(file('src/lib/staff-hours-pdf.ts'))
const printLib = loadTypescript(file('src/lib/staff-hours-print.ts'))

test('summary PDF is a well-formed single-page file with the report content', () => {
  const rep = build([
    entry('Ana (Lead)', '2026-11-10T13:00:00Z', '2026-11-10T17:00:00Z'),
    entry('Ana (Lead)', '2026-11-12T13:00:00Z', null),
  ])
  const bytes = pdf.buildStaffHoursPdf(rep, { schoolName: 'Giving Gardens of Indiana', generatedOn: 'Nov 25, 2026' })
  const text = Buffer.from(bytes).toString('latin1')
  assert.ok(text.startsWith('%PDF-1.4'))
  assert.ok(text.trimEnd().endsWith('%%EOF'))
  assert.ok(text.includes('(Staff hours)'))
  assert.ok(text.includes('(Giving Gardens of Indiana)'))
  assert.ok(text.includes('(Ana \\(Lead\\))'))
  assert.ok(text.includes('(4.00)'))
  assert.ok(text.includes('Needs attention'))
  assert.ok(text.includes('/Count 1'))
  const xref = Number(/startxref\n(\d+)/.exec(text)[1])
  assert.equal(text.slice(xref, xref + 4), 'xref')
})

test('PDF paginates long lists and names the file by period', () => {
  const people = Array.from({ length: 80 }, (_, i) => entry(`Person ${i}`, '2026-11-10T13:00:00Z', '2026-11-10T17:00:00Z'))
  const rep = build(people)
  assert.ok(pdf.layoutStaffHoursPdf(rep, { schoolName: 'S', generatedOn: 'd' }).length > 1)
  assert.equal(pdf.staffHoursPdfFilename(rep), 'staff-hours-summary-2026-11-10-to-2026-11-23.pdf')
  assert.equal(pdf.pdfSafe('a – b 中'), 'a - b ?')
})

test('print CSS prints a static, unclipped root and hides everything else', () => {
  const css = printLib.STAFF_HOURS_PRINT_CSS
  const id = printLib.STAFF_HOURS_PRINT_ROOT_ID
  assert.ok(css.includes('@media print'))
  assert.ok(css.includes(`body > *:not(#${id})`) && css.includes('display: none !important'))
  assert.match(css, /position: static !important/)
  assert.match(css, /transform: none !important/)
  assert.match(css, /overflow: visible !important/)
  assert.match(css, /max-height: none !important/)
  assert.ok(css.includes(`#${id} { display: none; }`))
})
