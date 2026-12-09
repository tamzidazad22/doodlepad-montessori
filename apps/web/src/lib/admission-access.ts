// Postgres "undefined column" and PostgREST "column not in schema cache": the admission
// migration has not been applied yet. Pages that every family uses keep working until it is.
export const isMissingColumn = (error: { code?: string } | null | undefined) =>
  ['42703', 'PGRST204'].includes(error?.code ?? '')

/** A child is admitted unless the row says otherwise (rows from before the migration have no status). */
export const isAdmitted = (row: { admission_status?: unknown }) =>
  row.admission_status == null || row.admission_status === 'admitted'
