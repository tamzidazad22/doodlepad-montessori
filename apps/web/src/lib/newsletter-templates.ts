import type { NewsletterSection } from '@/lib/newsletter'
import type { TargetAudienceKey } from '@/lib/external-audience'

export type CampaignTemplateId = 'open_house' | 'camp_launch' | 'donor_impact' | 'weather_alert'

export interface CampaignTemplate {
  id: CampaignTemplateId
  name: string
  category: string
  description: string
  defaultTitle: string
  suggestedAudiences: TargetAudienceKey[]
  sections: NewsletterSection[]
}

export const CAMPAIGN_TEMPLATES: ReadonlyArray<CampaignTemplate> = [
  {
    id: 'open_house',
    name: 'Open House & Tour Invitation',
    category: 'Admissions',
    description: 'Invite prospective families and community friends to visit campus and meet educators.',
    defaultTitle: 'You are invited: Campus Open House & Learning Tour',
    suggestedAudiences: ['prospective', 'community'],
    sections: [
      {
        id: 'intro-1',
        kind: 'text',
        heading: 'Experience our learning studio in person',
        body: 'Join us on campus to explore our classrooms, meet our lead educators, and see how hands-on microschool learning comes to life every day.',
      },
      {
        id: 'details-2',
        kind: 'text',
        heading: 'Event details',
        body: '- Date: Saturday, May 16\n- Time: 10:00 AM – 12:00 PM\n- Location: Main Campus Studio\n\nLight refreshments and student project showcases will be available.',
      },
      {
        id: 'cta-1',
        kind: 'cta',
        heading: 'Reserve your family spot',
        body: 'Space is limited so every visiting family receives personal time with our team.',
        button_text: 'RSVP for Open House',
        button_url: 'https://doodlepad.ai/enrol',
      },
    ],
  },
  {
    id: 'camp_launch',
    name: 'Camp & Program Enrollment Launch',
    category: 'Enrollment',
    description: 'Announce summer camp, seasonal workshops, or new cohort registration.',
    defaultTitle: 'Now Open: Summer Camp & Enrichment Registration',
    suggestedAudiences: ['enrolled', 'prospective', 'community'],
    sections: [
      {
        id: 'intro-1',
        kind: 'text',
        heading: 'Summer of curiosity, nature, and creation',
        body: 'Registration is officially open for our upcoming camp sessions. Small-group cohorts blend outdoor exploration, creative arts, and project-based discovery.',
      },
      {
        id: 'highlights-2',
        kind: 'text',
        heading: 'Session highlights',
        body: '- Weekly themed studios for ages 5–12\n- Small educator-to-student ratios\n- Early-bird family pricing available through the end of the month',
      },
      {
        id: 'cta-1',
        kind: 'cta',
        heading: 'Claim your seat',
        body: 'Spots fill quickly by age group. Complete your registration online in under five minutes.',
        button_text: 'Apply for Summer Camp',
        button_url: 'https://doodlepad.ai/enrol',
      },
    ],
  },
  {
    id: 'donor_impact',
    name: 'Foundation Impact Report & Donor Update',
    category: 'Philanthropy',
    description: 'Share measurable student outcomes and gratitude with DEKKO Foundation & sponsors.',
    defaultTitle: 'Quarterly Impact Report: Thank You for Investing in Our Learners',
    suggestedAudiences: ['grant_donor', 'community'],
    sections: [
      {
        id: 'intro-1',
        kind: 'text',
        heading: 'Your generosity in action',
        body: 'Because of partners like the DEKKO Foundation and our community donors, every student in our microschool has access to individualized learning tools, outdoor studio materials, and tuition assistance.',
      },
      {
        id: 'metrics-2',
        kind: 'text',
        heading: 'Milestones this quarter',
        body: '- 100% of learners completed multi-week capstone exhibitions\n- Expanded outdoor garden & STEM discovery lab\n- Tuition scholarships supported families across our community',
      },
      {
        id: 'cta-1',
        kind: 'cta',
        heading: 'Partner with us for next semester',
        body: 'Every contribution directly funds classroom materials and need-based family scholarships.',
        button_text: 'Support Our School',
        button_url: 'https://doodlepad.ai',
      },
    ],
  },
  {
    id: 'weather_alert',
    name: 'Urgent Weather & Campus Alert',
    category: 'Operations',
    description: 'Send immediate campus closure, delay, or schedule change notices.',
    defaultTitle: 'Important Campus Notice: Schedule Update',
    suggestedAudiences: ['enrolled', 'volunteer'],
    sections: [
      {
        id: 'alert-1',
        kind: 'text',
        heading: 'Campus schedule update',
        body: 'Due to local weather conditions, we are adjusting campus operations today to keep all families and staff safe. Please review the updated schedule below.',
      },
      {
        id: 'next-2',
        kind: 'text',
        heading: 'What families need to know',
        body: '- Morning drop-off & pick-up updates\n- Optional at-home learning activities posted in your parent portal\n- Reply to this email or message your lead educator with any questions',
      },
      {
        id: 'cta-1',
        kind: 'cta',
        heading: 'Check live updates',
        body: 'View the latest campus announcements anytime in your family portal.',
        button_text: 'Open Family Portal',
        button_url: 'https://doodlepad.ai/parents',
      },
    ],
  },
]
