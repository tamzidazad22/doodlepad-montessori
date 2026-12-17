import { redirect } from 'next/navigation'

export const metadata = {
  title: 'Drop-In & Guest Passes | Doodlepad',
}

export default function ProgramsDropinPage() {
  redirect('/programs/applications?tab=dropin')
}
