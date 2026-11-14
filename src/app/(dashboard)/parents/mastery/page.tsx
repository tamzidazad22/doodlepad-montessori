import { getParentBase } from '@/lib/parent-portal-server'
import { loadMasteryForChildren, loadPortfolioForChildren } from '@/lib/parent-mastery-server'
import ParentMasteryClient from './ParentMasteryClient'

/** The family's transparent view of each child's 0–4 skill mastery and showcase growth portfolio. */
export default async function ParentMasteryPage({
  searchParams,
}: {
  searchParams?: Promise<{ view?: string }>
}) {
  const params = searchParams ? await searchParams : {}
  const base = await getParentBase()
  const [masteryByChild, portfolioByChild] = await Promise.all([
    loadMasteryForChildren(base),
    loadPortfolioForChildren(base),
  ])

  return (
    <ParentMasteryClient
      school={{ name: base.school.name, logoUrl: base.school.logoUrl }}
      children={base.children.map((c) => ({
        id: c.id,
        first_name: c.first_name,
        last_name: c.last_name,
        grade_level: c.grade_level,
        className: c.className,
        teachers: c.teachers,
      }))}
      masteryByChild={masteryByChild}
      portfolioByChild={portfolioByChild}
      initialView={params?.view === 'portfolio' ? 'portfolio' : 'mastery'}
    />
  )
}
