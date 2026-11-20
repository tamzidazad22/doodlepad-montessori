import { redirect } from 'next/navigation'

/** Backwards-compatibility redirect for existing teacher bookmarks to unified learner profile route. */
export default async function TeacherLearnerPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  redirect(`/learners/${id}`)
}
