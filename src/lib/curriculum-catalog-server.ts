import 'server-only'
import { Pool } from 'pg'
import { createHash } from 'node:crypto'
import { shareKey, subjectSlug, makeCatalogBundle, type CatalogSubject } from './curriculum-catalog'
let pool: Pool | undefined
function database() {
  if (!process.env.CURRICULUM_DATABASE_URL) throw new Error('Curriculum connection unavailable.')
  return (pool ??= new Pool({
    connectionString: process.env.CURRICULUM_DATABASE_URL,
    ssl: { rejectUnauthorized: false },
    max: 1,
    connectionTimeoutMillis: 8000,
    idleTimeoutMillis: 10000,
    application_name: 'microschool-curriculum-reader',
    options: '-c default_transaction_read_only=on -c statement_timeout=8000',
  }))
}
export async function catalogJurisdictions() {
  return (
    await database().query(
      "SELECT code,name,country FROM curriculum_jurisdictions WHERE verification_status='complete' ORDER BY country,name",
    )
  ).rows
}
async function gradeRows(jurisdiction: string, grade: string) {
  return (
    await database().query(
      `SELECT g.id,g.grade,g.learning_blocks,s.name,s.subject_id,s.jurisdiction_code,s.standards_url,j.name jurisdiction_name,j.curriculum_home_url
    FROM curriculum_grade_entries g JOIN curriculum_subjects s ON s.id=g.subject_db_id JOIN curriculum_jurisdictions j ON j.code=s.jurisdiction_code
    WHERE j.code=$1 AND g.grade=$2 AND j.verification_status='complete' AND NOT s.is_failed AND jsonb_array_length(g.learning_blocks)>0 ORDER BY s.name`,
      [jurisdiction, grade],
    )
  ).rows
}
async function lessonsFor(row: Record<string, unknown>) {
  const blocks = row.learning_blocks as { title: string }[]
  const candidates = (
    await database().query(
      `SELECT id,curriculum_grade_entry_id,block_index,block_title,intro_headline,intro_body,sections,real_world,questions,further_learning
    FROM block_content WHERE status IN ('ready','text_ready') AND grade=$1
    AND (curriculum_grade_entry_id=$2 OR ((CASE WHEN jurisdiction_code LIKE 'GB-%' THEN jurisdiction_code ELSE split_part(jurisdiction_code,'-',1) END)=$3 AND subject_id=ANY($4::text[]) AND block_title=ANY($5::text[])))
    ORDER BY (curriculum_grade_entry_id=$2) DESC,created_at DESC,id DESC`,
      [
        row.grade,
        row.id,
        shareKey(String(row.jurisdiction_code)),
        [row.subject_id, subjectSlug(String(row.name))],
        blocks.map((b) => b.title),
      ],
    )
  ).rows
  return blocks.map((b, i) =>
    candidates.find(
      (c) =>
        c.block_title === b.title &&
        (c.curriculum_grade_entry_id !== row.id || c.block_index === i || c.block_index === null),
    ),
  )
}
export async function catalogSubjects(
  jurisdiction: string,
  grade: string,
): Promise<CatalogSubject[]> {
  const rows = await gradeRows(jurisdiction, grade)
  // One small level at a time; the pool bounds database load.
  return Promise.all(
    rows.map(async (row) => ({
      id: row.id,
      name: row.name,
      grade: row.grade,
      blocks: row.learning_blocks,
      ready: (await lessonsFor(row)).filter(Boolean).length,
    })),
  )
}
export async function catalogBundles(
  jurisdiction: string,
  grade: string,
  selections: { id: number; indices: number[]; name?: string }[],
) {
  const rows = await gradeRows(jurisdiction, grade)
  const result = []
  for (const selection of selections) {
    const row = rows.find((row) => row.id === selection.id)
    if (!row) throw new Error('Choose subjects from the selected jurisdiction and level.')
    const blocks = row.learning_blocks as { title: string; description: string }[]
    if (
      !selection.indices.length ||
      selection.indices.length > 60 ||
      new Set(selection.indices).size !== selection.indices.length ||
      selection.indices.some((i) => !Number.isSafeInteger(i) || i < 0 || i >= blocks.length)
    )
      throw new Error('Choose valid topics once each.')
    const indices = [...selection.indices].sort((a, b) => a - b)
    const lessons = await lessonsFor(row)
    const bundle = makeCatalogBundle(
      { ...row, learning_blocks: indices.map((i) => blocks[i]) },
      indices.map((i) => lessons[i]),
    )
    if (selection.name !== undefined) {
      const name = selection.name.trim().replace(/\s+/g, ' ')
      if (!name || name.length > 100) throw new Error('Enter a subject name under 100 characters.')
      bundle.name = name
      bundle.plan.source_type = 'blended'
      bundle.plan.title = `${name} · ${row.jurisdiction_name} · ${row.grade === 'K' ? 'Kindergarten' : `Grade ${row.grade}`}`
      if (bundle.plan.title.length > 160) throw new Error('Use a shorter subject name.')
    }
    bundle.key = `atlas:${row.id}:${createHash('sha256')
      .update(JSON.stringify({ indices, name: bundle.name }))
      .digest('hex')}`
    bundle.provenance.block_indices = indices
    bundle.provenance.ready_lessons = indices.filter((i) => lessons[i]).length
    result.push(bundle)
  }
  return result
}
