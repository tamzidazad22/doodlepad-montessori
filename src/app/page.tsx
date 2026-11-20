import Link from 'next/link'
import { ArrowRight, CalendarDays, CreditCard, LineChart, MessageSquare } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { PublicFooter, PublicHeader } from '@/components/marketing/PublicChrome'
import { HeroPreview } from '@/components/marketing/HeroPreview'
import { OperationsShowcase } from '@/components/marketing/OperationsShowcase'
import { ToolConsolidationCalculator } from '@/components/marketing/ToolConsolidationCalculator'
import styles from '@/components/marketing/marketing.module.css'

const essentials = [
  { label: 'Billing', icon: CreditCard, copy: 'Keep invoices, payments and reminders together. Spend less time chasing what’s due.' },
  { label: 'Communication', icon: MessageSquare, copy: 'Share announcements and class updates in one place, so families stay in the loop.' },
  { label: 'Progress', icon: LineChart, copy: 'See each student’s growth and share meaningful progress with their parents.' },
  { label: 'Scheduling', icon: CalendarDays, copy: 'Give your school week a rhythm, with classes, sessions and attendance connected.' },
]

export default async function LandingPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  return (
    <main className={styles.publicPage}>
      <PublicHeader signedIn={!!user} />
      <section className={styles.hero} aria-labelledby="hero-title">
        <div className={styles.heroInner}>
          <div className={styles.heroCopy}>
            <p className={styles.eyebrow}><span /> BUILT FOR SMALL SCHOOLS</p>
            <h1 id="hero-title">Run your whole microschool<br /><span>from one simple place.</span></h1>
            <p className={styles.heroDescription}>Billing, family messages, progress, and scheduling — together, so a small team can run a real school without juggling separate tools.</p>
            <div className={styles.actions}>
              <Link href={user ? '/dashboard' : '/pilot'} className={styles.primaryButton}>{user ? 'Open dashboard' : 'Start your pilot'}<ArrowRight size={16} aria-hidden="true" /></Link>
              <Link href="/pricing" className={styles.textButton}>Explore pricing<ArrowRight size={15} aria-hidden="true" /></Link>
            </div>
          </div>
          <HeroPreview />
        </div>
      </section>

      <section id="essentials" className={styles.essentials} aria-labelledby="essentials-title">
        <div className={styles.sectionIntro}><p className={styles.eyebrow}>LESS JUGGLING. MORE CONNECTION.</p><h2 id="essentials-title">The everyday essentials.<br />Finally working together.</h2><p>A shared home for the work behind a great school day.</p></div>
        <div className={styles.essentialsGrid}>
          {essentials.map(({ label, icon: Icon, copy }, i) => (
            <article key={label} className={styles.essential}>
              <div className={styles.essentialTop}><Icon size={22} strokeWidth={1.5} aria-hidden="true" /><span>0{i + 1}</span></div>
              <h3>{label}</h3><p>{copy}</p>
            </article>
          ))}
        </div>
        <div className={styles.rolesNote}><span className={styles.roleDots}><i /><i /><i /><i /></span><p>One platform. A clear view for every operator, guide, student and parent.</p></div>
      </section>

      <ToolConsolidationCalculator />

      <OperationsShowcase />

      <section className={styles.pricingTeaser} aria-labelledby="pricing-teaser-title">
        <div><p className={styles.eyebrow}>ROOM FOR YOUR SCHOOL TO GROW</p><h2 id="pricing-teaser-title">Simple pricing for small schools.</h2><p>Start with a hands-on founding pilot, then choose one straightforward plan based on enrollment. Every plan includes the complete Doodlepad Microschools platform.</p></div>
        <div className={styles.teaserActions}><Link href="/pricing" className={styles.primaryButton}>View pricing<ArrowRight size={16} aria-hidden="true" /></Link><Link href="/pilot" className={styles.textButton}>Start your pilot<ArrowRight size={15} aria-hidden="true" /></Link></div>
      </section>
      <PublicFooter />
    </main>
  )
}
