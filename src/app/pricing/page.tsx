import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowRight, Check, ChevronDown } from 'lucide-react'
import { PublicFooter, PublicHeader } from '@/components/marketing/PublicChrome'
import styles from '@/components/marketing/marketing.module.css'

export const metadata: Metadata = {
  title: 'Pricing · Doodlepad Microschools',
  description: 'The complete microschool platform from $99/month for up to 50 students, or $199/month for 51–200. Explore the $49/month founding pilot.',
}

const plans = [
  { name: 'Microschool', enrollment: 'Up to 50 students', monthly: '99', annual: '990', description: 'For a small school with big possibilities.', standard: true },
  { name: 'Growing Microschool', enrollment: '51–200 students', monthly: '199', annual: '1,990', description: 'More students. The same simple way to run things.', standard: false },
]

const features = [
  'Billing and offline payment tracking',
  'Family messaging and announcements',
  'Classes and curriculum',
  'Lesson and activity planning',
  'Scheduling and attendance',
  'Student progress',
  'Operator, guide, student and parent portals',
]

const faqs = [
  { question: 'What counts as an active student?', answer: 'A student currently enrolled and marked active in your school counts toward your plan. Archived or removed students do not count. A school with exactly 50 active students belongs on the $99/month Microschool plan.' },
  { question: 'Are staff and parent accounts included?', answer: 'Yes. Both regular plans include operator, guide, student and parent accounts, with no separate per-account charge for staff or parents. The founding pilot includes up to 3 operators and 5 teachers, plus parent accounts for your enrolled students.' },
  { question: 'Are payment-processing fees included?', answer: 'No. Your subscription covers the Doodlepad Microschools platform. Payment-processing fees for online payments are separate and are charged by the payment provider. Offline payment tracking is included in every plan.' },
  { question: 'What happens when enrollment exceeds 50?', answer: 'When you reach 51 active students, move to Growing Microschool at $199/month or $1,990/year. It covers 51–200 students and includes the same complete platform. There is no need to negotiate a custom price for schools with up to 200 students.' },
  { question: 'Can I cancel?', answer: 'Yes. Cancel before your next renewal to stop future charges. Your access continues through the end of your paid month or year. Payments for the current billing period are not refunded on a prorated basis.' },
  { question: 'What happens after the six-month pilot?', answer: 'The $49/month founding rate lasts for six months. Before it ends, we will confirm your regular plan and billing choice with you: Microschool at $99/month or $990/year for up to 50 active students, or Growing Microschool at $199/month or $1,990/year for 51–200. You can choose to continue or cancel.' },
]

export default function PricingPage() {
  return (
    <main className={styles.publicPage}>
      <PublicHeader pricing />
      <section className={styles.pricingHero} aria-labelledby="pricing-title">
        <p className={styles.eyebrow}><span /> SIMPLE BY DESIGN</p>
        <h1 id="pricing-title">A small-school price.<br /><span>The whole platform.</span></h1>
        <p>Choose by enrollment, not by feature.<br className={styles.desktopBreak} /> Everything your school needs is included in both plans.</p>
        <div className={styles.billingNote}><span>Monthly or annual</span><span className={styles.savings}>2 months free when billed annually</span></div>
      </section>

      <section className={styles.planSection} aria-label="Regular subscription plans">
        <div className={styles.planGrid}>
          {plans.map((plan) => (
            <article key={plan.name} className={`${styles.planCard} ${plan.standard ? styles.standardPlan : ''}`}>
              <div className={styles.planHeading}><h2>{plan.name}</h2>{plan.standard && <span className={styles.standardBadge}>Standard plan</span>}</div>
              <p className={styles.planDescription}>{plan.description}</p>
              <p className={styles.enrollment}>{plan.enrollment}</p>
              <p className={styles.price}><strong>${plan.monthly}</strong><span>/month</span></p>
              <p className={styles.annualPrice}>or <strong>${plan.annual}/year</strong><span>2 months free</span></p>
              <Link href="/signup" className={plan.standard ? styles.primaryButton : styles.secondaryButton}>Set up your school<ArrowRight size={16} aria-hidden="true" /><span className={styles.srOnly}> with {plan.name}</span></Link>
              <ul className={styles.planHighlights}><li><Check size={15} aria-hidden="true" /> Complete core platform</li><li><Check size={15} aria-hidden="true" /> Staff and parent accounts included</li><li><Check size={15} aria-hidden="true" /> No per-module fees</li></ul>
            </article>
          ))}
        </div>
        <p className={styles.processingNote}>Payment-processing fees are separate from your subscription.</p>
      </section>

      <section className={styles.pilotCallout} aria-labelledby="pilot-title">
        <div><p className={styles.eyebrow}>LET’S BUILD YOUR SCHOOL DAY TOGETHER</p><h2 id="pilot-title">Join the founding pilot.</h2><p>Hands-on setup and a check-in every two weeks. Help shape Doodlepad around the way your school works.</p><p className={styles.pilotCapacity}>Up to 50 students · 3 operators · 5 teachers</p></div>
        <div className={styles.pilotPrice}><p><strong>$49</strong><span>/month</span></p><span>Flat rate for six months</span><Link href="/pilot" className={styles.lightButton}>Start your pilot<ArrowRight size={16} aria-hidden="true" /></Link></div>
      </section>

      <section className={styles.comparison} aria-labelledby="included-title">
        <div className={styles.sectionIntro}><p className={styles.eyebrow}>EVERY FEATURE. EVERY REGULAR PLAN.</p><h2 id="included-title">Your whole school, included.</h2><p>One connected platform, without picking modules.</p></div>
        <table className={styles.comparisonTable}>
          <caption className={styles.srOnly}>Core features included in both regular subscription plans</caption>
          <thead><tr><th scope="col">The everyday essentials</th><th scope="col">Microschool</th><th scope="col">Growing<br />Microschool</th></tr></thead>
          <tbody>{features.map((feature) => <tr key={feature}><th scope="row">{feature}</th><td><Check size={18} aria-hidden="true" /><span className={styles.srOnly}>Included</span></td><td><Check size={18} aria-hidden="true" /><span className={styles.srOnly}>Included</span></td></tr>)}</tbody>
        </table>
      </section>

      <section className={styles.faqSection} aria-labelledby="faq-title">
        <div><p className={styles.eyebrow}>A FEW GOOD QUESTIONS</p><h2 id="faq-title">The details,<br />made simple.</h2><p>No hidden modules.<br />No sales call to discover your price.</p></div>
        <div className={styles.faqList}>{faqs.map(({ question, answer }) => <details key={question}><summary>{question}<ChevronDown size={17} aria-hidden="true" /></summary><p>{answer}</p></details>)}</div>
      </section>
      <PublicFooter />
    </main>
  )
}
