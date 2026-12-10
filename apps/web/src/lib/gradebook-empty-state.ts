// Plain-language messages for a gradebook class that has no skills, and for the result of
// "Sync skills from class goals". Pure and dependency-free so it can be unit tested.

export type SyncCounts = {
  /** Skills created by this sync. */
  created?: number | null
  /** Goals that already exist as active skills. */
  alreadyPresent?: number | null
  /** Goals that match an archived skill (not recreated). */
  archivedSkipped?: number | null
  /** Distinct goals found in the class's plans. */
  goalsFound?: number | null
  /** Whether the class has any curriculum plan assigned. */
  hasPlans?: boolean | null
  /** Which sync source produced this result. */
  source?: 'curriculum_topics' | 'weekly_themes' | 'goals' | 'montessori_albums' | null
}

export type EmptyStateInput = {
  hasPlans?: boolean | null
  goalCount?: number | null
  skillCount?: number | null
  sync?: SyncCounts | null
}

export type EmptyStateMessage = {
  title: string
  body: string
  action?: { label: string; href: string }
}

export type SyncMessage = { tone: 'success' | 'info'; text: string }

const count = (n: number | null | undefined): number | undefined =>
  typeof n === 'number' && Number.isFinite(n) && n >= 0 ? Math.floor(n) : undefined

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

const NO_PLAN_BODY = 'This class has no curriculum plan yet. Assign one in Curriculum, then sync its goals here, or add a skill yourself.'
const NO_GOALS_BODY = "The plans assigned to this class don't have learning goals yet. Add goals to an activity, or add a skill yourself."
const GENERIC_BODY = "Sync skills from this class's lesson goals, or add one yourself."

const montessoriAlbumsUpToDate = (found: number, archivedNote: string): SyncMessage => ({
  tone: 'info',
  text: `Montessori albums already up to date. ${found === 1 ? 'The 1 album work is' : `All ${found} album works are`} already skills.${archivedNote ? ` ${archivedNote}` : ''}`,
})

/** Title and body for a class grid that has no skills. Unknown inputs fall back to the generic message. */
export function gradebookEmptyState(input: EmptyStateInput): EmptyStateMessage {
  const title = 'No skills to score yet'
  const sync = input.sync
  const hasPlans = sync?.hasPlans ?? input.hasPlans
  const goals = count(sync?.goalsFound) ?? count(input.goalCount)
  if (hasPlans === false) {
    return { title, body: NO_PLAN_BODY, action: { label: 'Open Curriculum', href: '/curriculum' } }
  }
  if (hasPlans === true && goals === 0) return { title, body: NO_GOALS_BODY }
  return { title, body: GENERIC_BODY }
}

/** The status line shown after a sync. Returns the explanation for the no-goals cases too. */
export function syncResultMessage(result: SyncCounts | null | undefined): SyncMessage {
  const created = count(result?.created) ?? 0
  const present = count(result?.alreadyPresent) ?? 0
  const archived = count(result?.archivedSkipped) ?? 0
  const found = count(result?.goalsFound) ?? created + present + archived
  const archivedNote = archived > 0 ? `${plural(archived, 'archived skill was', 'archived skills were')} left as ${archived === 1 ? 'it is' : 'they are'}.` : ''
  const src = result?.source

  if (created > 0) {
    const label =
      src === 'curriculum_topics' ? 'curriculum topics' :
      src === 'weekly_themes' ? 'weekly themes' :
      src === 'montessori_albums' ? 'Montessori albums' :
      'class goals'
    const text = `Added ${plural(created, 'skill', 'skills')} from ${label}.`
    return { tone: 'success', text: archivedNote ? `${text} ${archivedNote}` : text }
  }
  if (found === 0) {
    if (src === 'weekly_themes') return { tone: 'info', text: 'No weekly themes or focus skills were found for this school, so no skills were added.' }
    if (src === 'montessori_albums') return montessoriAlbumsUpToDate(found, archivedNote)
    if (result?.hasPlans === false) return { tone: 'info', text: NO_PLAN_BODY }
    if (result?.hasPlans === true) return { tone: 'info', text: NO_GOALS_BODY }
    return { tone: 'info', text: 'No goals were found for this class, so no skills were added.' }
  }
  if (present === 0 && archived > 0) {
    return {
      tone: 'info',
      text: `Nothing new to add. ${found === 1 ? 'The 1 goal from this class matches' : `All ${found} goals from this class match`} skills you archived, so ${found === 1 ? 'it was' : 'they were'} left as ${found === 1 ? 'it is' : 'they are'}.`,
    }
  }
  if (src === 'curriculum_topics') {
    return { tone: 'info', text: `Curriculum topics already up to date. ${found === 1 ? 'The 1 topic is' : `All ${found} topics are`} already skills.${archivedNote ? ` ${archivedNote}` : ''}` }
  }
  if (src === 'weekly_themes') {
    return { tone: 'info', text: `Weekly themes already up to date. ${found === 1 ? 'The 1 theme is' : `All ${found} themes are`} already skills.${archivedNote ? ` ${archivedNote}` : ''}` }
  }
  if (src === 'montessori_albums') return montessoriAlbumsUpToDate(found, archivedNote)
  const all = found === 1 ? 'The 1 goal from this class is already a skill.' : `All ${found} goals from this class are skills.`
  return { tone: 'info', text: `Already up to date. ${all}${archivedNote ? ` ${archivedNote}` : ''}` }
}
