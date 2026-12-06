import { redirect } from 'next/navigation'

export default async function MontessoriPage({
  searchParams,
}: {
  searchParams?: Promise<{ student?: string; area?: string }>
}) {
  const params = searchParams ? await searchParams : {}
  const query = new URLSearchParams()
  query.set('tab', 'montessori')
  if (params?.student) query.set('student', params.student)
  if (params?.area) query.set('area', params.area)
  redirect(`/curriculum?${query.toString()}`)
}
