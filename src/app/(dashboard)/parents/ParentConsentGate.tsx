'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import ParentPolicyConsentModal from '@/components/parents/ParentPolicyConsentModal'

type Props = {
  needsConsent: boolean
  schoolName: string
  children: React.ReactNode
}

export default function ParentConsentGate({ needsConsent, schoolName, children }: Props) {
  const router = useRouter()
  const [consented, setConsented] = useState(false)

  const handleConsented = () => {
    setConsented(true)
    router.refresh()
  }

  return (
    <>
      {needsConsent && !consented && (
        <ParentPolicyConsentModal schoolName={schoolName} onConsented={handleConsented} />
      )}
      {children}
    </>
  )
}
