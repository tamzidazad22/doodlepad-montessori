import { redirect } from 'next/navigation'

// The microschool curriculum planner was removed. Its Montessori albums tab now lives at
// /montessori, so old links and navigation entries land there.
export default async function CurriculumPage({
  searchParams,
}: {
  searchParams?: Promise<{ student?: string; area?: string }>
}) {
  const params = searchParams ? await searchParams : {}
  const query = new URLSearchParams()
  if (params?.student) query.set('student', params.student)
  if (params?.area) query.set('area', params.area)
  const qs = query.toString()
  redirect(qs ? `/montessori?${qs}` : '/montessori')
}
