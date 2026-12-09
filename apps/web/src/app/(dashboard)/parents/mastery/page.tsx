import { getParentBase } from '@/lib/parent-portal-server'
import { loadMasteryForChildren, loadPortfolioForChildren } from '@/lib/parent-mastery-server'
import { loadGradebookForChildren } from '@/lib/parent-gradebook-server'
import ParentMasteryClient from './ParentMasteryClient'

/** The family's transparent view of each child's 0–4 skill mastery and showcase growth portfolio. */
export default async function ParentMasteryPage({
  searchParams,
}: {
  searchParams?: Promise<{ view?: string; child?: string }>
}) {
  const params = searchParams ? await searchParams : {}
  const base = await getParentBase()
  const selectedChild = base.children.find((child) => child.id === params.child)
  const initialView = base.moduleVisibility.portfolios && params.view === 'portfolio' ? 'portfolio' : 'mastery'
  const [masteryByChild, portfolioByChild, gradebookByChild] = await Promise.all([
    loadMasteryForChildren(base),
    base.moduleVisibility.portfolios ? loadPortfolioForChildren(base) : {},
    loadGradebookForChildren(base),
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
      gradebookByChild={gradebookByChild}
      portfolioByChild={portfolioByChild}
      key={`${selectedChild?.id || ''}:${initialView}`}
      initialChildId={selectedChild?.id}
      showPortfolio={base.moduleVisibility.portfolios}
      initialView={initialView}
    />
  )
}
