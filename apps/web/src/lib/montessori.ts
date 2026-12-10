export type MontessoriArea = 'practical_life' | 'sensorial' | 'language' | 'mathematics' | 'cultural'
export type MontessoriStatus = 'planned' | 'presented' | 'practicing' | 'mastered'
export type MontessoriEngagement = 'emerging' | 'moderate' | 'deep'
export type MontessoriInterestLevel = 'high_interest' | 'engaged' | 'neutral' | 'distracted'

export interface MontessoriLessonRecord {
  id: string
  school_id: string
  student_id: string
  area: MontessoriArea
  sub_area: string
  activity_name: string
  status: MontessoriStatus
  presented_at: string | null
  mastered_at: string | null
  repetition_count: number
  engagement_level: MontessoriEngagement
  observation_notes: string
  created_at: string
  updated_at: string
}

export interface MontessoriChildPlan {
  id: string
  school_id: string
  student_id: string
  focus_area: MontessoriArea
  notes: string
  created_at: string
  updated_at: string
}

export interface MontessoriCatalogItem {
  area: MontessoriArea
  sub_area: string
  activity_name: string
  description?: string
  age_range?: string
}

export interface MontessoriStudentSummary {
  student_id: string
  first_name: string
  last_name: string
  birth_date?: string | null
  classroom_name?: string | null
  focus_area: MontessoriArea
  notes?: string
  total_lessons: number
  mastered_count: number
  practicing_count: number
  presented_count: number
  planned_count: number
}

export const MONTESSORI_AREAS: { key: MontessoriArea; label: string; description: string; subAreas: string[] }[] = [
  {
    key: 'practical_life',
    label: 'Practical Life',
    description: 'Care of self, environment, grace & courtesy, and coordination of physical movement.',
    subAreas: ['Care of Self', 'Care of Environment', 'Grace & Courtesy', 'Control of Movement'],
  },
  {
    key: 'sensorial',
    label: 'Sensorial',
    description: 'Refinement of perception, dimensions, tactile discrimination, forms, and colors.',
    subAreas: ['Visual Dimensions', 'Visual Color', 'Visual Form', 'Tactile', 'Auditory', 'Stereognostic'],
  },
  {
    key: 'language',
    label: 'Language',
    description: 'Oral phonetics, sandpaper tactile tracing, movable alphabet word building, and reading.',
    subAreas: ['Oral Language', 'Writing Preparation', 'Word Building', 'Reading'],
  },
  {
    key: 'mathematics',
    label: 'Mathematics',
    description: 'Concrete counting rods, decimal system beads, teen/ten boards, and arithmetic operations.',
    subAreas: ['Numbers 1-10', 'Decimal System', 'Linear Counting', 'Operations'],
  },
  {
    key: 'cultural',
    label: 'Cultural',
    description: 'Cosmic education, world continent geography, botany, zoology, and physical science.',
    subAreas: ['Geography', 'Botany & Zoology', 'Physical Science', 'Creative Arts'],
  },
]

export const MONTESSORI_STATUS_CONFIG: Record<
  MontessoriStatus,
  { label: string; step: number; colorClass: string; bgClass: string; borderClass: string; textClass: string }
> = {
  planned: {
    label: 'Planned',
    step: 1,
    colorClass: 'text-slate-600 bg-slate-100 border-slate-200',
    bgClass: 'bg-slate-50',
    borderClass: 'border-slate-200',
    textClass: 'text-slate-700',
  },
  presented: {
    label: 'Presented',
    step: 2,
    colorClass: 'text-amber-800 bg-amber-50 border-amber-200',
    bgClass: 'bg-amber-50/40',
    borderClass: 'border-amber-200',
    textClass: 'text-amber-800',
  },
  practicing: {
    label: 'Practicing',
    step: 3,
    colorClass: 'text-sky-800 bg-sky-50 border-sky-200',
    bgClass: 'bg-sky-50/40',
    borderClass: 'border-sky-200',
    textClass: 'text-sky-800',
  },
  mastered: {
    label: 'Mastered',
    step: 4,
    colorClass: 'text-emerald-800 bg-emerald-50 border-emerald-200',
    bgClass: 'bg-emerald-50/40',
    borderClass: 'border-emerald-200',
    textClass: 'text-emerald-800',
  },
}

export const MONTESSORI_ENGAGEMENT_LEVELS: { key: MontessoriEngagement; label: string; hint: string }[] = [
  { key: 'emerging', label: 'Emerging', hint: 'Developing focus; needs occasional redirection' },
  { key: 'moderate', label: 'Moderate', hint: 'Constructive work cycle with steady focus' },
  { key: 'deep', label: 'Deep (Flow State)', hint: 'Spontaneous prolonged concentration and auto-repetition' },
]

export const MONTESSORI_INTEREST_LEVELS: {
  key: MontessoriInterestLevel
  label: string
  dbValue: MontessoriEngagement
  colorClass: string
}[] = [
  { key: 'high_interest', label: 'High Interest', dbValue: 'deep', colorClass: 'border-purple-300 bg-purple-50 text-purple-700' },
  { key: 'engaged', label: 'Engaged', dbValue: 'moderate', colorClass: 'border-emerald-300 bg-emerald-50 text-emerald-800' },
  { key: 'neutral', label: 'Neutral', dbValue: 'emerging', colorClass: 'border-slate-300 bg-slate-50 text-slate-700' },
  { key: 'distracted', label: 'Distracted', dbValue: 'emerging', colorClass: 'border-amber-300 bg-amber-50 text-amber-700' },
]

export const MONTESSORI_ALBUM_CATALOG: MontessoriCatalogItem[] = [
  // --- Practical Life ---
  { area: 'practical_life', sub_area: 'Care of Self', activity_name: 'Dressing Frames: Buttoning' },
  { area: 'practical_life', sub_area: 'Care of Self', activity_name: 'Dressing Frames: Snapping' },
  { area: 'practical_life', sub_area: 'Care of Self', activity_name: 'Dressing Frames: Zipping' },
  { area: 'practical_life', sub_area: 'Care of Self', activity_name: 'Dressing Frames: Bow Tying' },
  { area: 'practical_life', sub_area: 'Care of Self', activity_name: 'Hand Washing Ceremony' },
  { area: 'practical_life', sub_area: 'Care of Self', activity_name: 'Shoe Polishing' },
  { area: 'practical_life', sub_area: 'Care of Self', activity_name: 'Montessori Flip: Putting on Coat' },

  { area: 'practical_life', sub_area: 'Care of Environment', activity_name: 'Dusting with a Feather Duster' },
  { area: 'practical_life', sub_area: 'Care of Environment', activity_name: 'Sweeping with Broom & Dustpan' },
  { area: 'practical_life', sub_area: 'Care of Environment', activity_name: 'Table Washing Routine' },
  { area: 'practical_life', sub_area: 'Care of Environment', activity_name: 'Watering & Misting Indoor Plants' },
  { area: 'practical_life', sub_area: 'Care of Environment', activity_name: 'Flower Arranging' },
  { area: 'practical_life', sub_area: 'Care of Environment', activity_name: 'Window Squeegee Washing' },

  { area: 'practical_life', sub_area: 'Grace & Courtesy', activity_name: 'Greeting Guests & Handshakes' },
  { area: 'practical_life', sub_area: 'Grace & Courtesy', activity_name: 'Walking Carefully Around Work Mats' },
  { area: 'practical_life', sub_area: 'Grace & Courtesy', activity_name: 'Polite Interruption (Hand on Shoulder)' },
  { area: 'practical_life', sub_area: 'Grace & Courtesy', activity_name: 'Offering Refreshment or Work' },
  { area: 'practical_life', sub_area: 'Grace & Courtesy', activity_name: 'Sneezing & Coughing into Elbow' },

  { area: 'practical_life', sub_area: 'Control of Movement', activity_name: 'Carrying a Tray with Two Hands' },
  { area: 'practical_life', sub_area: 'Control of Movement', activity_name: 'Carrying & Tucking in a Chair' },
  { area: 'practical_life', sub_area: 'Control of Movement', activity_name: 'Walking on the Line' },
  { area: 'practical_life', sub_area: 'Control of Movement', activity_name: 'Silence Game' },
  { area: 'practical_life', sub_area: 'Control of Movement', activity_name: 'Dry Pouring: Grains to Dish' },
  { area: 'practical_life', sub_area: 'Control of Movement', activity_name: 'Liquid Pouring: Pitcher to Pitcher' },

  // --- Sensorial ---
  { area: 'sensorial', sub_area: 'Visual Dimensions', activity_name: 'Pink Tower (10 Cubes 1cm - 10cm)' },
  { area: 'sensorial', sub_area: 'Visual Dimensions', activity_name: 'Brown Stair (Broad Stair 10 Prisms)' },
  { area: 'sensorial', sub_area: 'Visual Dimensions', activity_name: 'Red Rods (Long Rods 10cm - 100cm)' },
  { area: 'sensorial', sub_area: 'Visual Dimensions', activity_name: 'Knobbed Cylinder Blocks (1 to 4)' },
  { area: 'sensorial', sub_area: 'Visual Dimensions', activity_name: 'Knobless Cylinders (Yellow, Green, Red, Blue)' },

  { area: 'sensorial', sub_area: 'Visual Color', activity_name: 'Color Box 1: Primary Colors' },
  { area: 'sensorial', sub_area: 'Visual Color', activity_name: 'Color Box 2: 11 Pairs' },
  { area: 'sensorial', sub_area: 'Visual Color', activity_name: 'Color Box 3: 63 Shaded Tablets' },

  { area: 'sensorial', sub_area: 'Visual Form', activity_name: 'Geometric Cabinet & Presentation Tray' },
  { area: 'sensorial', sub_area: 'Visual Form', activity_name: 'Geometric Solids (Sphere, Cube, Cone, etc.)' },
  { area: 'sensorial', sub_area: 'Visual Form', activity_name: 'Constructive Triangles: Rectangular Box' },
  { area: 'sensorial', sub_area: 'Visual Form', activity_name: 'Constructive Triangles: Triangular Box' },
  { area: 'sensorial', sub_area: 'Visual Form', activity_name: 'Binomial Cube' },
  { area: 'sensorial', sub_area: 'Visual Form', activity_name: 'Trinomial Cube' },

  { area: 'sensorial', sub_area: 'Tactile', activity_name: 'Rough & Smooth Boards' },
  { area: 'sensorial', sub_area: 'Tactile', activity_name: 'Touch Tablets (Graded Sandpaper)' },
  { area: 'sensorial', sub_area: 'Tactile', activity_name: 'Fabric Matching (Silk, Wool, Cotton, Linen)' },

  { area: 'sensorial', sub_area: 'Auditory', activity_name: 'Sound Cylinders: Red & Blue Pairing' },
  { area: 'sensorial', sub_area: 'Auditory', activity_name: 'Montessori Bells: Striking & Pairing' },
  { area: 'sensorial', sub_area: 'Auditory', activity_name: 'Montessori Bells: Grading the Scale' },

  { area: 'sensorial', sub_area: 'Stereognostic', activity_name: 'Mystery Bag (Object Stereognosis)' },
  { area: 'sensorial', sub_area: 'Stereognostic', activity_name: 'Baric Tablets (Weight Discrimination)' },
  { area: 'sensorial', sub_area: 'Stereognostic', activity_name: 'Thermic Bottles & Tablets (Temperature)' },
  { area: 'sensorial', sub_area: 'Stereognostic', activity_name: 'Smelling Bottles' },
  { area: 'sensorial', sub_area: 'Stereognostic', activity_name: 'Tasting Jars (Sweet, Sour, Salty, Bitter)' },

  // --- Language ---
  { area: 'language', sub_area: 'Oral Language', activity_name: 'Three-Period Vocabulary Lesson' },
  { area: 'language', sub_area: 'Oral Language', activity_name: 'Sound Game: I Spy Initial Sounds' },
  { area: 'language', sub_area: 'Oral Language', activity_name: 'Sound Game: Final & Medial Sounds' },
  { area: 'language', sub_area: 'Oral Language', activity_name: 'Classified Picture Nomenclature Cards' },
  { area: 'language', sub_area: 'Oral Language', activity_name: 'Story Sequencing Cards' },

  { area: 'language', sub_area: 'Writing Preparation', activity_name: 'Metal Insets: Tracing & Shading' },
  { area: 'language', sub_area: 'Writing Preparation', activity_name: 'Sandpaper Letters: Lowercase Phonics' },
  { area: 'language', sub_area: 'Writing Preparation', activity_name: 'Sand Tray Tracing' },
  { area: 'language', sub_area: 'Writing Preparation', activity_name: 'Chalkboard: Unlined to Double Lined' },

  { area: 'language', sub_area: 'Word Building', activity_name: 'Movable Alphabet: 3-Letter Phonetic CVC Words' },
  { area: 'language', sub_area: 'Word Building', activity_name: 'Movable Alphabet: Blends & Digraphs' },
  { area: 'language', sub_area: 'Word Building', activity_name: 'Phonetic Object Box' },
  { area: 'language', sub_area: 'Word Building', activity_name: 'Phonetic Word Slips & Reading Cards' },

  { area: 'language', sub_area: 'Reading', activity_name: 'Phonetic Booklets & Early Readers' },
  { area: 'language', sub_area: 'Reading', activity_name: 'Puzzle Words (Sight Words / Non-Phonetic)' },
  { area: 'language', sub_area: 'Reading', activity_name: 'Phonogram Folders (sh, ch, th, ee, oo, etc.)' },
  { area: 'language', sub_area: 'Reading', activity_name: 'Grammar Symbols: The Black Triangle (Noun)' },
  { area: 'language', sub_area: 'Reading', activity_name: 'Grammar Symbols: The Red Sphere (Verb Action)' },
  { area: 'language', sub_area: 'Reading', activity_name: 'Grammar Farm Environment' },

  // --- Mathematics ---
  { area: 'mathematics', sub_area: 'Numbers 1-10', activity_name: 'Number Rods (Quantity 1-10)' },
  { area: 'mathematics', sub_area: 'Numbers 1-10', activity_name: 'Sandpaper Numerals (Symbols 0-9)' },
  { area: 'mathematics', sub_area: 'Numbers 1-10', activity_name: 'Number Rods & Cards Combined' },
  { area: 'mathematics', sub_area: 'Numbers 1-10', activity_name: 'Spindle Boxes (Concept of Zero & Loose Quantity)' },
  { area: 'mathematics', sub_area: 'Numbers 1-10', activity_name: 'Cards and Counters (Odd & Even Concept)' },
  { area: 'mathematics', sub_area: 'Numbers 1-10', activity_name: 'Memory Game of Numbers' },

  { area: 'mathematics', sub_area: 'Decimal System', activity_name: 'Golden Beads: Introduction to Unit, Ten, Hundred, Thousand' },
  { area: 'mathematics', sub_area: 'Decimal System', activity_name: 'Large Number Cards (1 to 9000)' },
  { area: 'mathematics', sub_area: 'Decimal System', activity_name: 'Bird’s Eye View: Formation of Quantities & Cards' },
  { area: 'mathematics', sub_area: 'Decimal System', activity_name: 'Golden Bead Bank Game: Static Addition' },
  { area: 'mathematics', sub_area: 'Decimal System', activity_name: 'Golden Bead Bank Game: Dynamic Addition (Exchanging)' },
  { area: 'mathematics', sub_area: 'Decimal System', activity_name: 'Golden Bead Bank Game: Subtraction' },
  { area: 'mathematics', sub_area: 'Decimal System', activity_name: 'Golden Bead Bank Game: Multiplication' },
  { area: 'mathematics', sub_area: 'Decimal System', activity_name: 'Golden Bead Bank Game: Division' },
  { area: 'mathematics', sub_area: 'Decimal System', activity_name: 'Stamp Game: Addition & Subtraction' },

  { area: 'mathematics', sub_area: 'Linear Counting', activity_name: 'Teen Boards (Seguin Board A: 11-19)' },
  { area: 'mathematics', sub_area: 'Linear Counting', activity_name: 'Ten Boards (Seguin Board B: 10-99)' },
  { area: 'mathematics', sub_area: 'Linear Counting', activity_name: 'Short Bead Stair (1-9 Color Association)' },
  { area: 'mathematics', sub_area: 'Linear Counting', activity_name: 'Hundred Board' },
  { area: 'mathematics', sub_area: 'Linear Counting', activity_name: 'Thousand Chain: Skip Counting by 10s' },

  { area: 'mathematics', sub_area: 'Operations', activity_name: 'Addition Strip Board & Charts' },
  { area: 'mathematics', sub_area: 'Operations', activity_name: 'Subtraction Strip Board & Charts' },
  { area: 'mathematics', sub_area: 'Operations', activity_name: 'Multiplication Bead Board' },
  { area: 'mathematics', sub_area: 'Operations', activity_name: 'Unit Division Bead Board' },
  { area: 'mathematics', sub_area: 'Operations', activity_name: 'Dot Board / Dot Game for Addition' },

  // --- Cultural ---
  { area: 'cultural', sub_area: 'Geography', activity_name: 'Sandpaper Globe (Land and Water)' },
  { area: 'cultural', sub_area: 'Geography', activity_name: 'Colored Continents Globe' },
  { area: 'cultural', sub_area: 'Geography', activity_name: 'Puzzle Map of the World Hemispheres' },
  { area: 'cultural', sub_area: 'Geography', activity_name: 'Puzzle Map of North America' },
  { area: 'cultural', sub_area: 'Geography', activity_name: 'Land & Water Forms: Island & Lake' },
  { area: 'cultural', sub_area: 'Geography', activity_name: 'Land & Water Forms: Peninsula & Gulf' },
  { area: 'cultural', sub_area: 'Geography', activity_name: 'Continent Folders & Artifact Sharing' },

  { area: 'cultural', sub_area: 'Botany & Zoology', activity_name: 'Botany Cabinet: Leaf Shape Insets' },
  { area: 'cultural', sub_area: 'Botany & Zoology', activity_name: 'Parts of a Plant / Flower Nomenclature Cards' },
  { area: 'cultural', sub_area: 'Botany & Zoology', activity_name: 'Living vs Non-Living Sorting' },
  { area: 'cultural', sub_area: 'Botany & Zoology', activity_name: 'Animal Classification: 5 Classes of Vertebrates' },
  { area: 'cultural', sub_area: 'Botany & Zoology', activity_name: 'Parts of a Bird / Fish / Frog Zoology Puzzles' },

  { area: 'cultural', sub_area: 'Physical Science', activity_name: 'Sink or Float Experiment' },
  { area: 'cultural', sub_area: 'Physical Science', activity_name: 'Magnetic vs Non-Magnetic Exploration' },
  { area: 'cultural', sub_area: 'Physical Science', activity_name: 'Three States of Matter (Ice, Water, Steam)' },

  { area: 'cultural', sub_area: 'Creative Arts', activity_name: 'Color Mixing with Eye Droppers / Pipettes' },
  { area: 'cultural', sub_area: 'Creative Arts', activity_name: 'Clay Modeling & Pinch Pots' },
  { area: 'cultural', sub_area: 'Creative Arts', activity_name: 'Rhythm Sticks & Classical Music Listening' },
]

export function computeStudentProgress(records: MontessoriLessonRecord[]) {
  const total = records.length
  const mastered = records.filter((r) => r.status === 'mastered').length
  const practicing = records.filter((r) => r.status === 'practicing').length
  const presented = records.filter((r) => r.status === 'presented').length
  const planned = records.filter((r) => r.status === 'planned').length
  const percentage = total > 0 ? Math.round((mastered / total) * 100) : 0

  return { total, mastered, practicing, presented, planned, percentage }
}
