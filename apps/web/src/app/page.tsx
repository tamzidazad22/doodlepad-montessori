import Link from 'next/link'
import { ArrowRight, CalendarDays, CreditCard, LineChart, MessageSquare, ShieldCheck } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { PublicFooter, PublicHeader } from '@/components/marketing/PublicChrome'
import { HeroPreview } from '@/components/marketing/HeroPreview'
import { HeroActions } from '@/components/marketing/HeroActions'
import { OperationsShowcase } from '@/components/marketing/OperationsShowcase'
import { ToolConsolidationCalculator } from '@/components/marketing/ToolConsolidationCalculator'
import styles from '@/components/marketing/marketing.module.css'

const essentials = [
  { label: 'Billing', icon: CreditCard, copy: 'Invoices, tuition, and family payments in one place.' },
  { label: 'Communication', icon: MessageSquare, copy: 'Announcements and direct messages that keep families connected.' },
  { label: 'Progress', icon: LineChart, copy: 'Milestones, reflections, and growth you can share.' },
  { label: 'Scheduling', icon: CalendarDays, copy: 'Studio blocks, daily sessions, and roll call in sync.' },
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
            <HeroActions signedIn={!!user} />
          </div>
          <HeroPreview />
        </div>
      </section>

      <section id="essentials" className={styles.essentials} aria-labelledby="essentials-title">
        <div className={styles.sectionIntro}><p className={styles.eyebrow}>ALL-IN-ONE</p><h2 id="essentials-title">The essentials, working together.</h2><p>Everything behind a great school day.</p></div>
        <div className={styles.essentialsGrid}>
          {essentials.map(({ label, icon: Icon, copy }, i) => (
            <article key={label} className={styles.essential}>
              <div className={styles.essentialTop}><Icon size={22} strokeWidth={1.5} aria-hidden="true" /><span>0{i + 1}</span></div>
              <h3>{label}</h3><p>{copy}</p>
            </article>
          ))}
        </div>
        <div className={styles.rolesNote}><span className={styles.roleDots}><i /><i /><i /><i /></span><p>One clear view for operators, guides, students, and parents.</p></div>
      </section>

      <ToolConsolidationCalculator />

      <OperationsShowcase />

      <section className={styles.pricingTeaser} aria-labelledby="pricing-teaser-title">
        <div><p className={styles.eyebrow}>CUSTOM QUOTE</p><h2 id="pricing-teaser-title">Pricing built for your school.</h2><p>Transparent, custom pricing for your learner count and educator ratio — all features, portals, and onboarding included.</p></div>
        <div className={styles.teaserActions}><Link href="/pilot" className={styles.primaryButton}>Request a quote<ArrowRight size={16} aria-hidden="true" /></Link><Link href="/#essentials" className={styles.textButton}>Explore the essentials<ArrowRight size={15} aria-hidden="true" /></Link></div>
      </section>
      <section className="bg-[#F8FAFC] border-t border-[#E2E8F0] py-14 px-5 sm:px-6" aria-labelledby="platform-purpose-title">
        <div className="mx-auto max-w-4xl">
          <div className="flex items-center gap-3 mb-4">
            <ShieldCheck className="h-5 w-5 text-[#0E9E72]" aria-hidden="true" />
            <span className="text-xs font-bold uppercase tracking-widest text-[#0E9E72]">GOOGLE CALENDAR SYNC</span>
          </div>
          <h2 id="platform-purpose-title" className="text-2xl font-extrabold text-[#0F172A] sm:text-3xl">
            How Doodlepad connects with Google Calendar
          </h2>
          <div className="mt-6 grid gap-6 sm:grid-cols-2">
            <div className="rounded-[13px] border border-[#E2E8F0] bg-white p-6">
              <h3 className="text-base font-bold text-[#0F172A] mb-2">Application Purpose</h3>
              <p className="text-sm leading-7 text-[#475569]">
                Doodlepad is an all-in-one operating platform for microschools, learning pods, and small academies to manage schedules, attendance, billing, and progress.
              </p>
            </div>
            <div className="rounded-[13px] border border-[#E2E8F0] bg-white p-6">
              <h3 className="text-base font-bold text-[#0F172A] mb-2">Google Calendar Integration</h3>
              <p className="text-sm leading-7 text-[#475569]">
                Educators sync class schedules, studio blocks, and availability in real time. Calendar data is strictly private — never shared, sold, or used to train AI models. <a href="/privacy#google" className="text-[#0E9E72] font-medium hover:underline">View our full Google data policy →</a>
              </p>
            </div>
          </div>
          <p className="mt-6 text-xs text-[#64748B] leading-6">
            Doodlepad Microschools operates in strict compliance with the{' '}
            <a href="https://developers.google.com/terms" target="_blank" rel="noopener noreferrer" className="text-[#0E9E72] hover:underline">Google APIs Terms of Service</a>
            {' '}and does not use Google APIs for AI NCII (AI-generated Non-Consensual Intimate Imagery) or harmful content.
            See our <a href="/privacy" className="text-[#0E9E72] hover:underline">Privacy Policy</a> and <a href="/terms" className="text-[#0E9E72] hover:underline">Terms of Service</a> for full details.
          </p>
        </div>
      </section>
      <PublicFooter />
    </main>
  )
}
