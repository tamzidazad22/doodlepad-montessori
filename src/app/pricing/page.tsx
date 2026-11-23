import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowRight, Check, ChevronDown } from 'lucide-react'
import { PublicFooter, PublicHeader } from '@/components/marketing/PublicChrome'
import styles from '@/components/marketing/marketing.module.css'

export const metadata: Metadata = {
  title: 'Pricing · Doodlepad Microschools',
  description:
    'Transparent, quote-based pricing tailored to your microschool enrollment, pod structure, and operational needs. Request a custom quote.',
}

interface Plan {
  name: string
  enrollment: string
  description: string
  priceSuffix: string
  annualNote: string
  highlights: string[]
  standard: boolean
}

const plans: Plan[] = [
  {
    name: 'Microschool',
    enrollment: 'Up to 50 learners',
    description: 'For founding pods, homeschool co-ops, and single-site microschools.',
    priceSuffix: 'tailored to your cohorts',
    annualNote: 'Predictable annual or monthly billing agreements',
    highlights: [
      'Complete core platform',
      'Staff and parent accounts included',
      'Dedicated onboarding guidance',
    ],
    standard: true,
  },
  {
    name: 'Growing Microschool',
    enrollment: '51–200+ learners',
    description: 'For expanding learning communities, multi-pod networks, and established schools.',
    priceSuffix: 'tailored to multi-room growth',
    annualNote: 'Predictable annual or monthly billing agreements',
    highlights: [
      'Complete core platform',
      'Multi-operator & tiered staffing',
      'Custom data migration & integrations',
    ],
    standard: false,
  },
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
  {
    question: 'How is pricing determined?',
    answer:
      'Quotes are based on your active learner enrollment, educator and operator seats, and specific operational needs. You receive a single, predictable subscription with no hidden per-module fees.',
  },
  {
    question: 'Are staff and parent accounts included?',
    answer:
      'Yes. Every quote includes operator, guide, student, and parent accounts with no separate per-seat charges for families.',
  },
  {
    question: 'Are payment-processing fees included?',
    answer:
      'Your subscription covers the Doodlepad Microschools platform. Standard card and ACH payment-processing fees are handled by your connected Stripe account.',
  },
  {
    question: 'What happens as our school grows?',
    answer:
      'When your enrollment expands or you add new cohorts, we adjust your plan transparently at your next review with no surprise overage penalties.',
  },
  {
    question: 'Can I cancel?',
    answer:
      'Yes. Cancel before your next renewal to stop future charges. Your access continues through the end of your billing agreement.',
  },
  {
    question: 'How do we get started?',
    answer:
      'Submit a quote request through our founding pilot form. We will review your school structure, schedule a 20-minute walk-through, and provide a clear, customized proposal.',
  },
]

export default function PricingPage() {
  return (
    <main className={styles.publicPage}>
      <PublicHeader pricing />
      <section className={styles.pricingHero} aria-labelledby="pricing-title">
        <p className={styles.eyebrow}>
          <span /> CUSTOM QUOTE MODEL
        </p>
        <h1 id="pricing-title">
          Pricing tailored to your school.<br />
          <span>The whole platform included.</span>
        </h1>
        <p>
          No fixed tier traps or forced feature upgrades. We build transparent quotes around your active enrollment, educator model, and operational rhythm.
        </p>
        <div className={styles.billingNote}>
          <span>Tailored to your enrollment</span>
          <span className={styles.savings}>All portals & features included</span>
        </div>
      </section>

      <section className={styles.planSection} aria-label="Regular subscription plans">
        <div className={styles.planGrid}>
          {plans.map((plan) => (
            <article key={plan.name} className={`${styles.planCard} ${plan.standard ? styles.standardPlan : ''}`}>
              <div className={styles.planHeading}>
                <h2>{plan.name}</h2>
                {plan.standard && <span className={styles.standardBadge}>Standard plan</span>}
              </div>
              <p className={styles.planDescription}>{plan.description}</p>
              <p className={styles.enrollment}>{plan.enrollment}</p>
              <p className={styles.price}>
                <strong>Custom Quote</strong>
                <span>{plan.priceSuffix}</span>
              </p>
              <p className={styles.annualPrice}>{plan.annualNote}</p>
              <Link
                href="/pilot"
                className={plan.standard ? styles.primaryButton : styles.secondaryButton}
              >
                Request a quote<ArrowRight size={16} aria-hidden="true" />
                <span className={styles.srOnly}> about {plan.name}</span>
              </Link>
              <ul className={styles.planHighlights}>
                {plan.highlights.map((highlight) => (
                  <li key={highlight}>
                    <Check size={15} aria-hidden="true" /> {highlight}
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </div>
        <p className={styles.processingNote}>Payment-processing fees are separate from your subscription.</p>
      </section>

      <section className={styles.pilotCallout} aria-labelledby="pilot-title">
        <div>
          <p className={styles.eyebrow}>LET’S BUILD YOUR SCHOOL DAY TOGETHER</p>
          <h2 id="pilot-title">Join the founding pilot.</h2>
          <p>Hands-on setup, dedicated bi-weekly reviews, and custom-fit configuration.</p>
          <p className={styles.pilotCapacity}>Up to 50 students · 3 operators · 5 teachers</p>
        </div>
        <div className={styles.pilotPrice}>
          <p>
            <strong>Custom Pilot</strong>
            <span>Tailored founding rate</span>
          </p>
          <span>Transparent quote agreed upon before launch</span>
          <Link href="/pilot" className={styles.lightButton}>
            Apply for pilot<ArrowRight size={16} aria-hidden="true" />
          </Link>
        </div>
      </section>

      <section className={styles.comparison} aria-labelledby="included-title">
        <div className={styles.sectionIntro}>
          <p className={styles.eyebrow}>EVERY FEATURE. EVERY REGULAR PLAN.</p>
          <h2 id="included-title">Your whole school, included.</h2>
          <p>One connected platform, without picking modules.</p>
        </div>
        <table className={styles.comparisonTable}>
          <caption className={styles.srOnly}>Core features included in both regular subscription plans</caption>
          <thead>
            <tr>
              <th scope="col">The everyday essentials</th>
              <th scope="col">Microschool</th>
              <th scope="col">Growing<br />Microschool</th>
            </tr>
          </thead>
          <tbody>
            {features.map((feature) => (
              <tr key={feature}>
                <th scope="row">{feature}</th>
                <td>
                  <Check size={18} aria-hidden="true" />
                  <span className={styles.srOnly}>Included</span>
                </td>
                <td>
                  <Check size={18} aria-hidden="true" />
                  <span className={styles.srOnly}>Included</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className={styles.faqSection} aria-labelledby="faq-title">
        <div>
          <p className={styles.eyebrow}>A FEW GOOD QUESTIONS</p>
          <h2 id="faq-title">
            The details,<br />made simple.
          </h2>
          <p>
            No hidden modules.<br />Transparent custom quotes built for your school.
          </p>
        </div>
        <div className={styles.faqList}>
          {faqs.map(({ question, answer }) => (
            <details key={question}>
              <summary>
                {question}
                <ChevronDown size={17} aria-hidden="true" />
              </summary>
              <p>{answer}</p>
            </details>
          ))}
        </div>
      </section>
      <PublicFooter />
    </main>
  )
}
