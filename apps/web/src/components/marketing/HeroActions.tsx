"use client"

import { useState } from 'react'
import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import { BookDemoModal } from './BookDemoModal'
import styles from './marketing.module.css'

export function HeroActions({ signedIn }: { signedIn: boolean }) {
  const [demoOpen, setDemoOpen] = useState(false)
  return (
    <>
      <div className={styles.actions}>
        {signedIn ? (
          <Link href="/dashboard" className={styles.primaryButton}>
            Open dashboard<ArrowRight size={16} aria-hidden="true" />
          </Link>
        ) : (
          <button
            type="button"
            onClick={() => setDemoOpen(true)}
            className={styles.primaryButton}
            style={{ cursor: 'pointer', border: 'none' }}
          >
            Book a demo<ArrowRight size={16} aria-hidden="true" />
          </button>
        )}
      </div>
      <BookDemoModal isOpen={demoOpen} onClose={() => setDemoOpen(false)} />
    </>
  )
}
