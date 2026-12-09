export type StarterActivityPreset = {
  id: string
  title: string
  subject: string
  ageGroup: string
  learningFocus: string
  unitTitle: string
  instructions: string
  goals: string[]
  materials: string
}

export const ACTIVITY_SUBJECTS = [
  'Community & Literacy',
  'Mathematics',
  'Practical Life',
  'Science & Botany',
  'Creative Arts',
  'Humanities & Social Studies',
  'Physical & Movement',
  'Inquiry & Discovery',
] as const

export const ACTIVITY_AGE_GROUPS = [
  'Primary (Ages 3–6)',
  'Lower Elementary (Ages 6–9)',
  'Upper Elementary (Ages 9–12)',
  'Middle Years (Ages 11–14)',
  'Multi-Age (All Cohorts)',
] as const

export const STARTER_ACTIVITY_PRESETS: StarterActivityPreset[] = [
  {
    id: 'morning-circle',
    title: 'Morning Circle & Storytelling',
    subject: 'Community & Literacy',
    ageGroup: 'Multi-Age (All Cohorts)',
    learningFocus: 'Connection, Oral Expression & Mindful Reflection',
    unitTitle: 'Unit 1: Community, Literacy & Daily Rhythm',
    instructions:
      'Gather learners in a circle for a greeting song and breathing chime. Pass the talking piece for morning check-ins and reflection. Read aloud a rich story or fable, facilitating open comprehension dialogue, vocabulary exploration, and student storytelling.',
    goals: [
      'Cultivate attentive listening, respectful turn-taking, and group empathy',
      'Expand expressive vocabulary and narrative confidence through dialogue',
      'Build shared community agreements and emotional self-awareness',
    ],
    materials: 'Gathering circle rug, mindfulness chime, wooden talking piece, picture book / fable collection, emotions wheel',
  },
  {
    id: 'hands-on-math',
    title: 'Hands-on Math & Logic',
    subject: 'Mathematics',
    ageGroup: 'Lower Elementary (Ages 6–9)',
    learningFocus: 'Concrete Manipulatives, Spatial Patterns & Problem Solving',
    unitTitle: 'Unit 2: Hands-on Mathematics & Logic',
    instructions:
      'Present a tangible mathematical challenge or sequence puzzle. Students work with concrete manipulatives (base-ten blocks, Montessori bead bars, pattern blocks) to model problems physically before recording expressions in their math journals and discussing strategies with a peer.',
    goals: [
      'Bridge tactile, concrete representations to abstract mathematical concepts',
      'Discover geometric patterns, spatial reasoning, and number relationships',
      'Articulate problem-solving logic clearly to peers and facilitators',
    ],
    materials: 'Base-ten blocks / golden bead bars, wooden pattern blocks, grid math journals, ruler, challenge cards',
  },
  {
    id: 'practical-life',
    title: 'Practical Life & Sensorial',
    subject: 'Practical Life',
    ageGroup: 'Primary (Ages 3–6)',
    learningFocus: 'Fine Motor Coordination, Autonomy & Tactile Discrimination',
    unitTitle: 'Unit 3: Practical Life, Sensorial & Independence',
    instructions:
      'Introduce a three-step practical life station (e.g. wet pouring with funnel, dry bean sorting with tweezers, or mystery sensory touch bag). Learners carry their materials on a tray with two hands, work with focused concentration at their own pace, and independently restore the station when complete.',
    goals: [
      'Refine pincer grasp, bilateral hand coordination, and fine motor precision',
      'Strengthen deep focus and intrinsic self-regulation through repeated work cycles',
      'Foster environmental care, autonomy, and respectful classroom order',
    ],
    materials: 'Child-sized wooden trays, small glass/ceramic pitchers, tweezers, sorting bowls, dry beans/marbles, tactile mystery bags',
  },
  {
    id: 'outdoor-nature',
    title: 'Outdoor Exploration & Nature',
    subject: 'Science & Botany',
    ageGroup: 'Multi-Age (All Cohorts)',
    learningFocus: 'Scientific Observation, Field Journaling & Ecology',
    unitTitle: 'Unit 4: Nature Study, Botany & Scientific Inquiry',
    instructions:
      'Equip learners with field journals and hand lenses for outdoor exploration. Facilitate a 10-minute quiet sit-spot to observe wildlife, weather, and soil. Each learner selects one specimen (leaf, seed, twig, or invertebrate) to sketch with accurate labels and write two inquiry questions.',
    goals: [
      'Develop keen observational skills using multiple senses in natural environments',
      'Record scientific field data with detailed labeled sketches and questions',
      'Deepen appreciation for local biodiversity, seasonal cycles, and ecological stewardship',
    ],
    materials: 'Field sketch journals, 5x/10x magnifying hand lenses, colored sketching pencils, local flora/fauna pocket guides, outdoor sit mats',
  },
]

export type ActivityTags = {
  subject: string
  ageGroup: string
  learningFocus: string
}

/**
 * Extracts clean structured tags (Subject, Age group, Learning focus) and
 * the non-tag learning goals from an activity's data.
 */
export function extractActivityTags(
  activity: {
    title: string
    instructions?: string
    goals?: string[]
    unit_title?: string
  },
  planTitle?: string,
): { tags: ActivityTags; cleanGoals: string[] } {
  let subject = ''
  let ageGroup = ''
  let learningFocus = ''
  const cleanGoals: string[] = []

  const rawGoals = activity.goals || []
  for (const item of rawGoals) {
    if (typeof item !== 'string') continue
    const trimmed = item.trim()
    const lower = trimmed.toLowerCase()

    if (lower.startsWith('subject:') || lower.startsWith('subject -')) {
      subject = trimmed.replace(/^subject[:\-]\s*/i, '').trim()
    } else if (
      lower.startsWith('age group:') ||
      lower.startsWith('age:') ||
      lower.startsWith('ages:')
    ) {
      ageGroup = trimmed.replace(/^(age group|ages|age)[:\-]\s*/i, '').trim()
    } else if (
      lower.startsWith('learning focus:') ||
      lower.startsWith('focus:') ||
      lower.startsWith('pedagogical focus:')
    ) {
      learningFocus = trimmed.replace(/^(learning focus|pedagogical focus|focus)[:\-]\s*/i, '').trim()
    } else {
      cleanGoals.push(trimmed)
    }
  }

  // Fallbacks if not explicitly encoded
  const fullText = `${activity.title} ${activity.unit_title || ''} ${planTitle || ''} ${activity.instructions || ''}`.toLowerCase()

  if (!subject) {
    if (/math|number|logic|geometry|algebra|arithmetic/i.test(fullText)) {
      subject = 'Mathematics'
    } else if (/practical life|pouring|sensorial|tweezer|tray/i.test(fullText)) {
      subject = 'Practical Life'
    } else if (/nature|botany|outdoor|science|ecosystem|biology|plant|seed/i.test(fullText)) {
      subject = 'Science & Botany'
    } else if (/circle|story|literacy|reading|phonics|writing|author|book/i.test(fullText)) {
      subject = 'Community & Literacy'
    } else if (/art|draw|paint|music|clay|drama|singing/i.test(fullText)) {
      subject = 'Creative Arts'
    } else if (planTitle) {
      subject = planTitle
    } else {
      subject = 'Inquiry & Discovery'
    }
  }

  if (!ageGroup) {
    if (/primary|kindergarten|preschool|ages? 3|ages? 4|early childhood/i.test(fullText)) {
      ageGroup = 'Primary (Ages 3–6)'
    } else if (/lower elementary|grades? 1|grades? 2|grades? 3|ages? 6|ages? 7|ages? 8/i.test(fullText)) {
      ageGroup = 'Lower Elementary (Ages 6–9)'
    } else if (/upper elementary|grades? 4|grades? 5|grades? 6|ages? 9|ages? 10|ages? 11/i.test(fullText)) {
      ageGroup = 'Upper Elementary (Ages 9–12)'
    } else {
      ageGroup = 'Multi-Age (All Cohorts)'
    }
  }

  if (!learningFocus) {
    if (cleanGoals.length > 0) {
      learningFocus = cleanGoals[0]
    } else if (activity.unit_title) {
      learningFocus = activity.unit_title
    } else {
      learningFocus = 'Foundational Inquiry & Discovery'
    }
  }

  return {
    tags: { subject, ageGroup, learningFocus },
    cleanGoals,
  }
}
