import GuideSignupClient from './GuideSignupClient'

export default async function GuideSignupPage({ searchParams }: { searchParams: Promise<{ invite?: string }> }) {
  const params = await searchParams
  return <GuideSignupClient inviteId={params.invite || null} />
}
