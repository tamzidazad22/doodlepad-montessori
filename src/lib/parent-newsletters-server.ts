import 'server-only'
import type { ParentBase } from '@/lib/parent-portal-server'
import { isMissingSchema } from '@/lib/newsletter-server'
import { isNewsletterId } from '@/lib/newsletter-access'
import type { NewsletterSection } from '@/lib/newsletter'
import { filterParentNewsletters, parentClassFilter } from '@/lib/parent-newsletters'

// What a parent may read (NL-2): SENT newsletters that are school-wide or for a class one of their
// linked, admitted children is in. Scoped by the ParentBase (schoolIds and classes come from the
// signed-in family, never from a request). A missing table (migration not applied) gives an empty list.

export type ParentNewsletterSummary = {
  id: string
  school_id: string
  class_id: string | null
  status: string
  title: string
  date_from: string
  date_to: string
  sent_at: string | null
}
export type ParentNewsletter = ParentNewsletterSummary & { sections: NewsletterSection[] }

const LIST_COLUMNS = 'id,school_id,class_id,status,title,date_from,date_to,sent_at'
const DETAIL_COLUMNS = `${LIST_COLUMNS},sections`
const LIMIT = 50

export async function loadParentNewsletters(base: ParentBase): Promise<ParentNewsletterSummary[]> {
  if (!base.schoolIds.length) return []
  const classIds = base.classes.map((c) => c.id)
  const { data, error } = await base.admin
    .from('newsletters')
    .select(LIST_COLUMNS)
    .in('school_id', base.schoolIds)
    .eq('status', 'sent')
    .or(parentClassFilter(classIds))
    .order('sent_at', { ascending: false })
    .limit(LIMIT)
  if (error) {
    if (!isMissingSchema(error)) console.error('Parent newsletters could not be loaded:', error.message)
    return []
  }
  return filterParentNewsletters((data ?? []) as ParentNewsletterSummary[], { schoolIds: base.schoolIds, classIds })
}

export async function loadParentNewsletter(base: ParentBase, id: string): Promise<ParentNewsletter | null> {
  if (!isNewsletterId(id) || !base.schoolIds.length) return null
  const classIds = base.classes.map((c) => c.id)
  const { data, error } = await base.admin
    .from('newsletters')
    .select(DETAIL_COLUMNS)
    .in('school_id', base.schoolIds)
    .eq('id', id)
    .eq('status', 'sent')
    .or(parentClassFilter(classIds))
    .maybeSingle()
  if (error || !data) return null
  const [row] = filterParentNewsletters([data as unknown as ParentNewsletter], { schoolIds: base.schoolIds, classIds })
  return row ?? null
}
