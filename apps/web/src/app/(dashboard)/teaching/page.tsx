import { redirect } from 'next/navigation'

// The planning overview only linked to Activities and Schedule, which now have their own tabs.
export default function TeachingPage() {
  redirect('/activities')
}
