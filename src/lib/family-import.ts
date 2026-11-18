import { cleanEmail } from '@/lib/families'

export interface ParsedChildRow {
  first_name: string
  last_name: string
  grade_level?: string
  date_of_birth?: string
  medical_notes?: string
}

export interface GroupedFamilyImport {
  parent_name: string
  parent_email: string
  parent_phone?: string
  children: ParsedChildRow[]
}

export interface FamilyImportPreviewRow {
  parent_name: string
  parent_email: string
  parent_phone: string
  child_name: string
  grade_level: string
  date_of_birth: string
  status: 'valid' | 'invalid'
  error?: string
}

export interface ParseCsvResult {
  families: GroupedFamilyImport[]
  previewRows: FamilyImportPreviewRow[]
  errors: string[]
  totalRows: number
}

/** Parses standard CSV with support for quoted values and escaped quotes (""). */
export function parseCsvRows(csvText: string): string[][] {
  const rows: string[][] = []
  let currentRow: string[] = []
  let currentField = ''
  let inQuotes = false

  const text = csvText.replace(/\r\n/g, '\n').replace(/\r/g, '\n')

  for (let i = 0; i < text.length; i++) {
    const char = text[i]
    const nextChar = text[i + 1]

    if (inQuotes) {
      if (char === '"') {
        if (nextChar === '"') {
          currentField += '"'
          i++ // skip escaped quote
        } else {
          inQuotes = false
        }
      } else {
        currentField += char
      }
    } else {
      if (char === '"') {
        inQuotes = true
      } else if (char === ',') {
        currentRow.push(currentField.trim())
        currentField = ''
      } else if (char === '\n') {
        currentRow.push(currentField.trim())
        if (currentRow.some((f) => f.length > 0)) {
          rows.push(currentRow)
        }
        currentRow = []
        currentField = ''
      } else {
        currentField += char
      }
    }
  }

  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField.trim())
    if (currentRow.some((f) => f.length > 0)) {
      rows.push(currentRow)
    }
  }

  return rows
}

function normalizeHeader(h: string): string {
  return h.toLowerCase().replace(/[\s_-]+/g, '')
}

/** Matches header indices against common column synonyms. */
function mapHeaderIndices(headers: string[]): Record<string, number> {
  const norm = headers.map(normalizeHeader)
  const map: Record<string, number> = {}

  norm.forEach((h, index) => {
    if (['parentname', 'parent', 'guardianname', 'guardian', 'father', 'mother', 'primaryparent'].includes(h)) {
      if (map.parent_name === undefined) map.parent_name = index
    } else if (['parentemail', 'email', 'guardianemail', 'contactemail'].includes(h)) {
      if (map.parent_email === undefined) map.parent_email = index
    } else if (['parentphone', 'phone', 'guardianphone', 'cellphone', 'mobile'].includes(h)) {
      if (map.parent_phone === undefined) map.parent_phone = index
    } else if (['childfirstname', 'studentfirstname', 'firstname', 'childfirst', 'studentfirst'].includes(h)) {
      if (map.child_first_name === undefined) map.child_first_name = index
    } else if (['childlastname', 'studentlastname', 'lastname', 'childlast', 'studentlast'].includes(h)) {
      if (map.child_last_name === undefined) map.child_last_name = index
    } else if (['childname', 'studentname', 'learnername', 'student'].includes(h)) {
      if (map.full_child_name === undefined) map.full_child_name = index
    } else if (['grade', 'gradelevel', 'classgrade', 'level'].includes(h)) {
      if (map.grade_level === undefined) map.grade_level = index
    } else if (['dateofbirth', 'dob', 'birthdate', 'birthday'].includes(h)) {
      if (map.date_of_birth === undefined) map.date_of_birth = index
    } else if (['medicalnotes', 'medical', 'allergies', 'notes'].includes(h)) {
      if (map.medical_notes === undefined) map.medical_notes = index
    }
  })

  return map
}

/**
 * Parses raw CSV into grouped families and preview rows.
 * Multiple rows with the same parent email are automatically merged as siblings.
 */
export function parseFamilyRosterCsv(csvText: string): ParseCsvResult {
  const rawRows = parseCsvRows(csvText)
  if (rawRows.length === 0) {
    return { families: [], previewRows: [], errors: ['The CSV file is empty.'], totalRows: 0 }
  }

  const headers = rawRows[0]
  const colMap = mapHeaderIndices(headers)

  if (colMap.parent_email === undefined) {
    return {
      families: [],
      previewRows: [],
      errors: ['Missing required column: "Parent Email" (or "Email").'],
      totalRows: 0,
    }
  }

  const dataRows = rawRows.slice(1)
  const familyMap = new Map<string, GroupedFamilyImport>()
  const previewRows: FamilyImportPreviewRow[] = []
  const errors: string[] = []

  dataRows.forEach((row, rowIndex) => {
    const lineNum = rowIndex + 2
    const getVal = (col?: number) => (col !== undefined && row[col] ? row[col].trim() : '')

    const rawEmail = getVal(colMap.parent_email)
    const email = cleanEmail(rawEmail)
    const parentName = getVal(colMap.parent_name) || (email ? email.split('@')[0] : 'Parent')
    const parentPhone = getVal(colMap.parent_phone)

    let childFirst = getVal(colMap.child_first_name)
    let childLast = getVal(colMap.child_last_name)

    if (!childFirst && colMap.full_child_name !== undefined) {
      const fullName = getVal(colMap.full_child_name)
      if (fullName) {
        const parts = fullName.split(/\s+/)
        childFirst = parts[0] || ''
        childLast = parts.slice(1).join(' ') || ''
      }
    }

    // Default child last name to parent last name if missing
    if (!childLast && parentName) {
      const parentParts = parentName.split(/\s+/)
      childLast = parentParts.length > 1 ? parentParts[parentParts.length - 1] : ''
    }

    const gradeLevel = getVal(colMap.grade_level)
    const dob = getVal(colMap.date_of_birth)
    const medical = getVal(colMap.medical_notes)

    // Validation
    let rowError: string | undefined
    if (!email || !email.includes('@')) {
      rowError = `Line ${lineNum}: Invalid or missing parent email (${rawEmail || 'empty'}).`
    } else if (!childFirst) {
      rowError = `Line ${lineNum}: Missing child/student first name.`
    }

    if (rowError) {
      errors.push(rowError)
      previewRows.push({
        parent_name: parentName,
        parent_email: rawEmail,
        parent_phone: parentPhone,
        child_name: childFirst ? `${childFirst} ${childLast}`.trim() : 'Unknown',
        grade_level: gradeLevel,
        date_of_birth: dob,
        status: 'invalid',
        error: rowError,
      })
      return
    }

    previewRows.push({
      parent_name: parentName,
      parent_email: email,
      parent_phone: parentPhone,
      child_name: `${childFirst} ${childLast}`.trim(),
      grade_level: gradeLevel,
      date_of_birth: dob,
      status: 'valid',
    })

    const childObj: ParsedChildRow = {
      first_name: childFirst,
      last_name: childLast,
      grade_level: gradeLevel || undefined,
      date_of_birth: dob || undefined,
      medical_notes: medical || undefined,
    }

    const existing = familyMap.get(email)
    if (existing) {
      // Sibling under same family
      existing.children.push(childObj)
      if (!existing.parent_phone && parentPhone) {
        existing.parent_phone = parentPhone
      }
    } else {
      familyMap.set(email, {
        parent_name: parentName,
        parent_email: email,
        parent_phone: parentPhone || undefined,
        children: [childObj],
      })
    }
  })

  return {
    families: Array.from(familyMap.values()),
    previewRows,
    errors,
    totalRows: dataRows.length,
  }
}

/** Generates a sample CSV template for operators to download and populate. */
export function generateSampleFamilyRosterCsv(includeExamples = true): string {
  const headers = [
    'Parent Name',
    'Parent Email',
    'Parent Phone',
    'Student First Name',
    'Student Last Name',
    'Grade Level',
    'Date of Birth',
    'Medical Notes',
  ]

  const sampleRows = [
    ['Elena Vance', 'elena.vance@example.com', '555-0123', 'Leo', 'Vance', 'Grade 1', '2018-04-12', 'Peanut allergy'],
    ['Elena Vance', 'elena.vance@example.com', '555-0123', 'Maya', 'Vance', 'Kindergarten', '2020-09-05', 'None'],
    ['Marcus Brody', 'marcus.brody@example.com', '555-0189', 'Theo', 'Brody', 'Grade 2', '2017-11-20', 'Asthma inhaler'],
    ['Amara Chen', 'amara.chen@example.com', '555-0245', 'Kai', 'Chen', 'Grade 3', '2016-02-14', 'None'],
  ]

  if (!includeExamples) return headers.join(',') + '\r\n'

  return [headers.join(','), ...sampleRows.map((r) => r.map((f) => `"${f}"`).join(','))].join('\r\n')
}
