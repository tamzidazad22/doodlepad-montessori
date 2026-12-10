import type { MontessoriArea } from '@/lib/montessori'

export interface AmiCurriculumItem {
  id: string
  area: MontessoriArea
  sub_area: string
  level: 'primary' | 'lower_elementary'
  activity_name: string
  sequence_order: number
  age_range: '3-6' | '6-9'
  description: string
  materials: string[]
  direct_aim: string
  indirect_aim?: string
  prerequisites?: string[]
}

type AlbumEntry = Omit<
  AmiCurriculumItem,
  'area' | 'sub_area' | 'level' | 'sequence_order' | 'age_range'
>

function album(
  level: AmiCurriculumItem['level'],
  area: MontessoriArea,
  subArea: string,
  sequenceStart: number,
  entries: AlbumEntry[],
): AmiCurriculumItem[] {
  return entries.map((entry, index) => ({
    ...entry,
    area,
    sub_area: subArea,
    level,
    sequence_order: sequenceStart + index,
    age_range: level === 'primary' ? '3-6' : '6-9',
  }))
}

const primaryPracticalLife = [
  ...album('primary', 'practical_life', 'Care of Person', 1, [
    { id: 'primary-pl-person-dressing-frames', activity_name: 'Dressing Frames', description: 'A sequenced presentation of buttoning, snapping, zipping, buckling, and bow-tying frames.', materials: ['Dressing frames', 'Presentation mat'], direct_aim: 'Develop independence with common clothing fasteners.', indirect_aim: 'Refine pincer grip, bilateral coordination, and orderly work.' },
    { id: 'primary-pl-person-handwashing', activity_name: 'Handwashing', description: 'The child follows the complete handwashing cycle from preparing the basin through restoring the work.', materials: ['Washstand or basin', 'Pitcher', 'Soap', 'Nail brush', 'Towel', 'Apron'], direct_aim: 'Learn an independent and thorough handwashing routine.', indirect_aim: 'Build sequencing, concentration, coordination, and care of self.', prerequisites: ['Dry pouring', 'Carrying a tray'] },
    { id: 'primary-pl-person-coat-flip', activity_name: 'Coat Flip', description: 'The child places a coat on the floor, enters the sleeves, and flips it overhead to dress independently.', materials: ['Child-sized coat', 'Floor space or mat'], direct_aim: 'Put on a coat without adult assistance.', indirect_aim: 'Develop body awareness, bilateral coordination, and confidence.' },
  ]),
  ...album('primary', 'practical_life', 'Care of Environment', 10, [
    { id: 'primary-pl-environment-sweeping', activity_name: 'Sweeping', description: 'The child gathers scattered material into a marked area and transfers it with a dustpan.', materials: ['Child-sized broom', 'Dustpan and brush', 'Floor marker', 'Practice material'], direct_aim: 'Sweep a floor area and collect debris independently.', indirect_aim: 'Develop gross-motor coordination, order, and environmental responsibility.' },
    { id: 'primary-pl-environment-table-washing', activity_name: 'Table Washing', description: 'A complete circular scrubbing, rinsing, drying, and restoration sequence for a work table.', materials: ['Table-washing set', 'Basin', 'Pitcher', 'Soap', 'Scrub brush', 'Sponge', 'Drying cloth', 'Apron'], direct_aim: 'Clean a table using an ordered sequence.', indirect_aim: 'Strengthen coordination, crossing the midline, concentration, and care of environment.', prerequisites: ['Handwashing', 'Liquid pouring'] },
    { id: 'primary-pl-environment-plant-care', activity_name: 'Plant Care', description: 'The child assesses, waters, mists, dusts, and trims classroom plants as needed.', materials: ['Living plant', 'Small watering can', 'Mister', 'Leaf cloth', 'Scissors', 'Waste bowl'], direct_aim: 'Meet the observable care needs of a living plant.', indirect_aim: 'Cultivate observation, responsibility, and respect for life.', prerequisites: ['Liquid pouring'] },
    { id: 'primary-pl-environment-flower-arranging', activity_name: 'Flower Arranging', description: 'The child measures stems, trims flowers, fills a vase, and places the arrangement in the environment.', materials: ['Flowers', 'Vases', 'Funnel', 'Pitcher', 'Scissors', 'Stem bowl', 'Doily'], direct_aim: 'Arrange flowers attractively and independently.', indirect_aim: 'Refine aesthetic judgment, measurement, coordination, and care of environment.', prerequisites: ['Liquid pouring', 'Plant Care'] },
  ]),
  ...album('primary', 'practical_life', 'Grace & Courtesy', 20, [
    { id: 'primary-pl-grace-greeting', activity_name: 'Greeting', description: 'A role-play presentation for greeting another person with eye contact, an appropriate voice, and courteous words.', materials: ['Open floor space', 'Two participants'], direct_aim: 'Greet children and adults respectfully.', indirect_aim: 'Build social confidence, awareness, and community belonging.' },
    { id: 'primary-pl-grace-walking-around-mats', activity_name: 'Walking Around Mats', description: 'The child practices noticing floor work and moving carefully around its boundary.', materials: ['Several floor mats', 'Open walking path'], direct_aim: 'Move through the classroom without disturbing another child\'s work.', indirect_aim: 'Develop spatial awareness, impulse control, and respect for others.' },
    { id: 'primary-pl-grace-silence-game', activity_name: 'Silence Game', description: 'The group prepares the body for stillness, listens attentively, and responds softly when called.', materials: ['Quiet prepared environment', 'Optional sound signal'], direct_aim: 'Experience voluntary silence and attentive listening.', indirect_aim: 'Strengthen self-regulation, auditory awareness, and group cohesion.', prerequisites: ['Walking on the Line'] },
  ]),
  ...album('primary', 'practical_life', 'Control of Movement', 30, [
    { id: 'primary-pl-movement-pouring', activity_name: 'Pouring', description: 'The child transfers dry material and then water between matched pitchers without spilling.', materials: ['Two small pitchers', 'Tray', 'Dry grains', 'Water', 'Sponge'], direct_aim: 'Pour accurately from one vessel to another.', indirect_aim: 'Prepare the wrist and hand for writing while developing concentration and independence.' },
    { id: 'primary-pl-movement-spooning', activity_name: 'Spooning', description: 'The child transfers material from one bowl to another with a spoon, moving left to right.', materials: ['Two bowls', 'Spoon', 'Transfer material', 'Tray'], direct_aim: 'Transfer small objects accurately with a spoon.', indirect_aim: 'Refine hand control, visual tracking, and left-to-right sequencing.' },
    { id: 'primary-pl-movement-walking-line', activity_name: 'Walking on the Line', description: 'The child walks heel-to-toe along an ellipse, later adding carried objects or rhythmic music.', materials: ['Elliptical floor line', 'Optional bell or flag', 'Optional music'], direct_aim: 'Coordinate balanced and controlled walking.', indirect_aim: 'Develop equilibrium, posture, concentration, and voluntary movement.' },
  ]),
]

const primarySensorial = [
  ...album('primary', 'sensorial', 'Visual Dimensions', 1, [
    { id: 'primary-sensorial-pink-tower', activity_name: 'Pink Tower', description: 'Ten cubes are graded from largest to smallest and rebuilt with visual precision.', materials: ['Ten pink cubes', 'Floor mat'], direct_aim: 'Discriminate three-dimensional size.', indirect_aim: 'Prepare for base-ten relationships, geometry, coordination, and ordered thinking.' },
    { id: 'primary-sensorial-brown-stairs', activity_name: 'Brown Stairs', description: 'Ten prisms are graded by thickness while length remains constant.', materials: ['Ten brown prisms', 'Floor mat'], direct_aim: 'Discriminate differences in two-dimensional thickness.', indirect_aim: 'Prepare for geometry, comparison, and mathematical series.', prerequisites: ['Pink Tower'] },
    { id: 'primary-sensorial-red-rods', activity_name: 'Red Rods', description: 'Ten rods are carried and graded by length from one decimeter to one meter.', materials: ['Ten red rods', 'Floor mat'], direct_aim: 'Discriminate one-dimensional length.', indirect_aim: 'Prepare for number rods, measurement, and serial order.', prerequisites: ['Pink Tower'] },
    { id: 'primary-sensorial-cylinder-blocks', activity_name: 'Cylinder Blocks', description: 'Knobbed cylinders are removed, mixed, and replaced by dimension across four blocks.', materials: ['Four knobbed cylinder blocks', 'Table or mat'], direct_aim: 'Visually discriminate diameter, height, and their combinations.', indirect_aim: 'Refine pincer grip, visual memory, and preparation for writing.' },
    { id: 'primary-sensorial-knobless-cylinders', activity_name: 'Knobless Cylinders', description: 'Colored cylinder sets are graded and compared in increasingly complex relationships.', materials: ['Four boxes of knobless cylinders', 'Work mat'], direct_aim: 'Discriminate and compare dimensional variation.', indirect_aim: 'Develop logical comparison, patterning, and fine visual discrimination.', prerequisites: ['Cylinder Blocks'] },
  ]),
  ...album('primary', 'sensorial', 'Visual Color', 10, [
    { id: 'primary-sensorial-color-box-1', activity_name: 'Color Box 1', description: 'Pairs of red, yellow, and blue tablets are matched.', materials: ['Color Box 1 tablets', 'Work mat'], direct_aim: 'Match the three primary colors.', indirect_aim: 'Develop chromatic awareness, vocabulary, and visual memory.' },
    { id: 'primary-sensorial-color-box-2', activity_name: 'Color Box 2', description: 'Eleven pairs of color tablets are matched and named.', materials: ['Color Box 2 tablets', 'Work mat'], direct_aim: 'Match and identify a broad range of colors.', indirect_aim: 'Expand color vocabulary and visual discrimination.', prerequisites: ['Color Box 1'] },
    { id: 'primary-sensorial-color-box-3', activity_name: 'Color Box 3', description: 'Nine color families are graded from darkest to lightest.', materials: ['Color Box 3 tablets', 'Work mat'], direct_aim: 'Grade subtle variations in color value.', indirect_aim: 'Refine visual judgment, order, and aesthetic sensitivity.', prerequisites: ['Color Box 2'] },
  ]),
  ...album('primary', 'sensorial', 'Visual Form', 20, [
    { id: 'primary-sensorial-geometric-cabinet', activity_name: 'Geometric Cabinet', description: 'Plane figures are traced, matched, and classified through the presentation tray and cabinet drawers.', materials: ['Geometric cabinet', 'Presentation tray', 'Three-series cards'], direct_aim: 'Discriminate and name common plane figures.', indirect_aim: 'Prepare for handwriting, geometry, classification, and visual memory.' },
    { id: 'primary-sensorial-geometric-solids', activity_name: 'Geometric Solids', description: 'Three-dimensional forms are explored, named, matched, and sorted by movement properties.', materials: ['Geometric solids', 'Bases', 'Basket or cloth'], direct_aim: 'Recognize and name common three-dimensional forms.', indirect_aim: 'Prepare for geometry and connect solid form to the environment.', prerequisites: ['Geometric Cabinet'] },
    { id: 'primary-sensorial-constructive-triangles', activity_name: 'Constructive Triangles', description: 'Colored triangles are combined to construct quadrilaterals, polygons, and larger triangles.', materials: ['Constructive triangle boxes', 'Work mat'], direct_aim: 'Explore how plane figures can be composed from triangles.', indirect_aim: 'Prepare for equivalence, geometry, and constructive imagination.', prerequisites: ['Geometric Cabinet'] },
    { id: 'primary-sensorial-binomial-cube', activity_name: 'Binomial Cube', description: 'Eight color-coded prisms are assembled into a cube using the lid pattern as control of error.', materials: ['Binomial cube and box'], direct_aim: 'Construct a three-dimensional color and dimension pattern.', indirect_aim: 'Provide sensorial preparation for the algebraic binomial.', prerequisites: ['Pink Tower', 'Brown Stairs'] },
    { id: 'primary-sensorial-trinomial-cube', activity_name: 'Trinomial Cube', description: 'Twenty-seven color-coded pieces are analyzed and assembled into a cube.', materials: ['Trinomial cube and hinged box'], direct_aim: 'Construct a complex three-dimensional pattern by color and dimension.', indirect_aim: 'Provide sensorial preparation for the algebraic trinomial.', prerequisites: ['Binomial Cube'] },
  ]),
  ...album('primary', 'sensorial', 'Tactile', 30, [
    { id: 'primary-sensorial-rough-smooth', activity_name: 'Rough & Smooth Boards', description: 'The fingertips trace contrasting and graded rough and smooth surfaces.', materials: ['Rough and smooth boards', 'Finger-sensitizing bowl and towel'], direct_aim: 'Discriminate contrasting tactile qualities.', indirect_aim: 'Refine lightness of touch and prepare the hand for sandpaper letters.' },
    { id: 'primary-sensorial-touch-tablets', activity_name: 'Touch Tablets', description: 'Pairs of tablets are matched and graded by texture, first visually and then blindfolded.', materials: ['Touch tablets', 'Blindfold', 'Work mat'], direct_aim: 'Match and grade degrees of roughness by touch.', indirect_aim: 'Develop tactile memory, concentration, and descriptive language.', prerequisites: ['Rough & Smooth Boards'] },
    { id: 'primary-sensorial-fabrics', activity_name: 'Fabrics', description: 'Fabric swatches are paired and identified through touch.', materials: ['Paired fabric swatches', 'Basket', 'Blindfold'], direct_aim: 'Discriminate textile qualities through touch.', indirect_aim: 'Refine stereognostic sense, vocabulary, and appreciation of materials.', prerequisites: ['Touch Tablets'] },
  ]),
]

const primaryLanguage = [
  ...album('primary', 'language', 'Oral Development', 1, [
    { id: 'primary-language-oral-development', activity_name: 'Oral Development', description: 'Conversation, classified language, stories, poems, and sound games build precise spoken language.', materials: ['Classified objects or cards', 'Story and poetry selections', 'Sound game objects'], direct_aim: 'Enrich spoken vocabulary, expression, and phonemic awareness.', indirect_aim: 'Prepare for encoding, reading comprehension, and confident communication.' },
  ]),
  ...album('primary', 'language', 'Writing Preparation', 10, [
    { id: 'primary-language-sandpaper-letters', activity_name: 'Sandpaper Letters', description: 'The child traces letter forms while hearing and repeating their phonetic sounds.', materials: ['Sandpaper letters', 'Presentation mat'], direct_aim: 'Associate phonetic sounds with muscular and visual letter forms.', indirect_aim: 'Prepare for spontaneous writing and reading.', prerequisites: ['Oral Development', 'Rough & Smooth Boards'] },
  ]),
  ...album('primary', 'language', 'Moveable Alphabet', 20, [
    { id: 'primary-language-moveable-alphabet-cvc', activity_name: 'Moveable Alphabet: 3-Letter CVC Words', description: 'The child analyzes spoken consonant-vowel-consonant words and builds them with letters.', materials: ['Large moveable alphabet', 'Phonetic objects or pictures', 'Work mat'], direct_aim: 'Encode simple phonetic words before handwriting is fluent.', indirect_aim: 'Strengthen sound analysis, spelling, and written expression.', prerequisites: ['Sandpaper Letters'] },
    { id: 'primary-language-moveable-alphabet-word-building', activity_name: 'Moveable Alphabet: Word Building', description: 'The child builds longer phonetic words, phrases, and original sentences from spoken language.', materials: ['Large moveable alphabet', 'Object or picture prompts', 'Work mat'], direct_aim: 'Express increasingly complex language through movable-letter composition.', indirect_aim: 'Develop spelling patterns, syntax, and creative writing confidence.', prerequisites: ['Moveable Alphabet: 3-Letter CVC Words'] },
  ]),
  ...album('primary', 'language', 'Phonetic Reading', 30, [
    { id: 'primary-language-object-boxes', activity_name: 'Object Boxes / Phonetic Reading', description: 'The child decodes phonetic labels and matches them to miniature objects or pictures.', materials: ['Phonetic object boxes', 'Printed labels', 'Picture cards'], direct_aim: 'Blend sounds to read phonetic words with meaning.', indirect_aim: 'Build reading confidence, vocabulary, and comprehension.', prerequisites: ['Moveable Alphabet: 3-Letter CVC Words'] },
  ]),
  ...album('primary', 'language', 'Phonograms', 40, [
    { id: 'primary-language-phonogram-cards', activity_name: 'Phonogram Cards', description: 'Common multi-letter sounds are isolated, named, built, and read in words.', materials: ['Phonogram cards or folders', 'Moveable alphabet', 'Word lists', 'Reading booklets'], direct_aim: 'Recognize and decode common phonograms.', indirect_aim: 'Extend fluent reading and conventional spelling.', prerequisites: ['Object Boxes / Phonetic Reading'] },
  ]),
  ...album('primary', 'language', 'Function of Words', 50, [
    { id: 'primary-language-function-words', activity_name: 'Function of Words: Grammar Symbols Introduction', description: 'Short commands and reading experiences introduce the noun, article, adjective, and verb with concrete symbols.', materials: ['Grammar symbols', 'Miniature environment', 'Command cards', 'Labels'], direct_aim: 'Experience how different kinds of words function in a phrase or sentence.', indirect_aim: 'Prepare for grammar analysis, sentence construction, and expressive reading.', prerequisites: ['Phonogram Cards'] },
  ]),
]

const primaryMathematics = [
  ...album('primary', 'mathematics', 'Numbers 1-10', 1, [
    { id: 'primary-math-number-rods', activity_name: 'Number Rods', description: 'The child counts and names segmented rods representing quantities one through ten.', materials: ['Number rods', 'Floor mat'], direct_aim: 'Associate number names with quantities one through ten.', indirect_aim: 'Prepare for measurement, counting, and the decimal sequence.', prerequisites: ['Red Rods'] },
    { id: 'primary-math-sandpaper-numerals', activity_name: 'Sandpaper Numerals', description: 'Numeral symbols are traced and named through a three-period lesson.', materials: ['Sandpaper numerals', 'Presentation mat'], direct_aim: 'Associate spoken number names with written symbols zero through nine.', indirect_aim: 'Prepare the hand for writing numerals.' },
    { id: 'primary-math-spindle-boxes', activity_name: 'Spindle Boxes', description: 'Loose spindles are counted into labeled compartments, including an empty compartment for zero.', materials: ['Spindle boxes', 'Forty-five spindles', 'Container'], direct_aim: 'Associate symbols with loose quantities and experience zero.', indirect_aim: 'Reinforce one-to-one correspondence and cardinality.', prerequisites: ['Number Rods', 'Sandpaper Numerals'] },
    { id: 'primary-math-cards-counters', activity_name: 'Cards & Counters', description: 'Numeral cards are ordered and exact quantities are arranged in paired rows beneath them.', materials: ['Numeral cards 1-10', 'Fifty-five counters', 'Work mat'], direct_aim: 'Consolidate symbol-quantity association and identify odd and even numbers.', indirect_aim: 'Prepare for divisibility and number patterns.', prerequisites: ['Spindle Boxes'] },
  ]),
  ...album('primary', 'mathematics', 'Decimal System', 10, [
    { id: 'primary-math-golden-unit', activity_name: 'Golden Beads: Unit', description: 'A single golden bead is named and explored as one unit.', materials: ['Golden unit beads', 'Presentation tray'], direct_aim: 'Experience the unit as the base quantity of the decimal system.', indirect_aim: 'Prepare for place value and arithmetic.' },
    { id: 'primary-math-golden-ten', activity_name: 'Golden Beads: 10', description: 'Ten units are counted and compared with one ten-bar.', materials: ['Golden unit beads', 'Golden ten-bars', 'Presentation tray'], direct_aim: 'Experience ten units as one ten.', indirect_aim: 'Prepare for exchange and place value.', prerequisites: ['Golden Beads: Unit'] },
    { id: 'primary-math-golden-hundred', activity_name: 'Golden Beads: 100', description: 'Ten ten-bars are counted and compared with one hundred-square.', materials: ['Golden ten-bars', 'Golden hundred-squares', 'Presentation tray'], direct_aim: 'Experience ten tens as one hundred.', indirect_aim: 'Prepare for decimal hierarchy and exchange.', prerequisites: ['Golden Beads: 10'] },
    { id: 'primary-math-golden-thousand', activity_name: 'Golden Beads: 1000', description: 'Ten hundred-squares are compared with one thousand-cube.', materials: ['Golden hundred-squares', 'Golden thousand-cube', 'Presentation tray'], direct_aim: 'Experience ten hundreds as one thousand.', indirect_aim: 'Complete the concrete decimal hierarchy.', prerequisites: ['Golden Beads: 100'] },
    { id: 'primary-math-large-number-cards', activity_name: 'Large Number Cards', description: 'Color-coded cards are named, ordered, and overlaid to form numbers through 9,999.', materials: ['Large number cards 1-9000', 'Floor mat'], direct_aim: 'Recognize place-value symbols and compose large numbers.', indirect_aim: 'Prepare for reading, writing, and operating with decimal quantities.', prerequisites: ['Golden Beads: 1000'] },
    { id: 'primary-math-golden-addition', activity_name: 'Golden Beads: Addition', description: 'Multiple quantities are combined, exchanged where needed, and matched to a result card.', materials: ['Golden bead bank', 'Large number cards', 'Operation symbols', 'Trays'], direct_aim: 'Experience addition as putting quantities together.', indirect_aim: 'Understand carrying through concrete exchange.', prerequisites: ['Large Number Cards'] },
    { id: 'primary-math-golden-subtraction', activity_name: 'Golden Beads: Subtraction', description: 'A quantity is taken from a larger quantity, exchanging categories as needed.', materials: ['Golden bead bank', 'Large number cards', 'Operation symbols', 'Tray'], direct_aim: 'Experience subtraction as taking away.', indirect_aim: 'Understand borrowing through concrete exchange.', prerequisites: ['Golden Beads: Addition'] },
    { id: 'primary-math-golden-multiplication', activity_name: 'Golden Beads: Multiplication', description: 'Equal quantities are brought repeatedly and combined into a product.', materials: ['Golden bead bank', 'Large number cards', 'Multiplier cards', 'Trays'], direct_aim: 'Experience multiplication as repeated addition.', indirect_aim: 'Prepare for abstraction of multiplication facts.', prerequisites: ['Golden Beads: Addition'] },
    { id: 'primary-math-golden-division', activity_name: 'Golden Beads: Division', description: 'A large quantity is shared equally among skittles, exchanging categories when required.', materials: ['Golden bead bank', 'Large number cards', 'Division skittles', 'Trays'], direct_aim: 'Experience division as equal sharing.', indirect_aim: 'Prepare for place-value division and remainders.', prerequisites: ['Golden Beads: Subtraction', 'Golden Beads: Multiplication'] },
  ]),
  ...album('primary', 'mathematics', 'Linear Counting', 30, [
    { id: 'primary-math-teens-board', activity_name: 'Teens Board', description: 'Ten-bars and unit beads are paired with symbols to construct eleven through nineteen.', materials: ['Teens board', 'Numeral cards 1-9', 'Golden ten-bars', 'Colored bead stair'], direct_aim: 'Understand the quantities and symbols eleven through nineteen.', indirect_aim: 'Consolidate place value and the naming pattern of teen numbers.', prerequisites: ['Golden Beads: 10'] },
    { id: 'primary-math-tens-board', activity_name: 'Tens Board', description: 'Ten-bars and units are counted with cards to form the decades from ten through ninety-nine.', materials: ['Tens board', 'Numeral cards 1-9', 'Golden ten-bars', 'Colored bead stair'], direct_aim: 'Build and name quantities ten through ninety-nine.', indirect_aim: 'Strengthen place value and skip-counting patterns.', prerequisites: ['Teens Board'] },
    { id: 'primary-math-hundred-board', activity_name: 'Hundred Board', description: 'Number tiles are sequenced on a grid from one through one hundred.', materials: ['Hundred board', 'Number tiles', 'Control chart'], direct_aim: 'Sequence and recognize numerals one through one hundred.', indirect_aim: 'Reveal decimal patterns and prepare for skip counting.', prerequisites: ['Tens Board'] },
    { id: 'primary-math-short-bead-chains', activity_name: 'Short Bead Chains', description: 'Square chains are counted, labeled, folded, and compared with squares.', materials: ['Short bead chains', 'Arrow labels', 'Bead squares', 'Work mat'], direct_aim: 'Count multiples and experience the square of a number.', indirect_aim: 'Prepare for multiplication, squaring, and numerical patterns.', prerequisites: ['Hundred Board'] },
    { id: 'primary-math-long-bead-chains', activity_name: 'Long Bead Chains', description: 'Cube chains are laid out and skip-counted, then folded and compared with squares and cubes.', materials: ['Long bead chains', 'Arrow labels', 'Bead squares and cubes', 'Floor mat'], direct_aim: 'Count multiples and experience the cube of a number.', indirect_aim: 'Prepare for multiplication, cubing, and abstraction.', prerequisites: ['Short Bead Chains'] },
  ]),
  ...album('primary', 'mathematics', 'Stamp Game', 40, [
    { id: 'primary-math-stamp-addition', activity_name: 'Stamp Game: Addition', description: 'Place-value stamps represent addends that are combined and exchanged.', materials: ['Stamp game', 'Operation paper', 'Pencil'], direct_aim: 'Add multi-digit numbers with a more abstract place-value material.', indirect_aim: 'Bridge golden bead addition to written algorithms.', prerequisites: ['Golden Beads: Addition'] },
    { id: 'primary-math-stamp-subtraction', activity_name: 'Stamp Game: Subtraction', description: 'A subtrahend is removed from place-value stamps with exchanging as required.', materials: ['Stamp game', 'Operation paper', 'Pencil'], direct_aim: 'Subtract multi-digit numbers with place-value stamps.', indirect_aim: 'Bridge concrete subtraction to the written algorithm.', prerequisites: ['Stamp Game: Addition', 'Golden Beads: Subtraction'] },
    { id: 'primary-math-stamp-multiplication', activity_name: 'Stamp Game: Multiplication', description: 'A multiplicand is laid out in equal groups and combined into a product.', materials: ['Stamp game', 'Skittles or group markers', 'Operation paper', 'Pencil'], direct_aim: 'Multiply with a place-value material.', indirect_aim: 'Bridge repeated addition to abstract multiplication.', prerequisites: ['Stamp Game: Addition', 'Golden Beads: Multiplication'] },
    { id: 'primary-math-stamp-division', activity_name: 'Stamp Game: Division', description: 'Place-value stamps are shared equally among skittles, recording quotient and remainder.', materials: ['Stamp game', 'Division skittles', 'Operation paper', 'Pencil'], direct_aim: 'Divide multi-digit quantities with a place-value material.', indirect_aim: 'Bridge equal sharing to the written division algorithm.', prerequisites: ['Stamp Game: Subtraction', 'Golden Beads: Division'] },
  ]),
  ...album('primary', 'mathematics', 'Dot Game', 50, [
    { id: 'primary-math-dot-game', activity_name: 'Dot Game', description: 'Dots representing addends are grouped and exchanged across place-value columns before the sum is recorded.', materials: ['Dot game paper or board', 'Colored pencils'], direct_aim: 'Add large quantities through recorded place-value exchanges.', indirect_aim: 'Prepare for fully abstract addition and carrying.', prerequisites: ['Stamp Game: Addition'] },
  ]),
]

const primaryCultural = [
  ...album('primary', 'cultural', 'Globe', 1, [
    { id: 'primary-cultural-sandpaper-globe', activity_name: 'Sandpaper Globe', description: 'The child explores the globe by touch and distinguishes rough land from smooth water.', materials: ['Sandpaper globe'], direct_aim: 'Distinguish land and water on a spherical model of Earth.', indirect_aim: 'Prepare for physical geography and map work.' },
    { id: 'primary-cultural-colored-continents-globe', activity_name: 'Colored Continents Globe', description: 'The continents are identified by color and compared on a globe.', materials: ['Colored continents globe'], direct_aim: 'Recognize the continents and oceans on a globe.', indirect_aim: 'Prepare to transfer spherical geography to flat maps.', prerequisites: ['Sandpaper Globe'] },
  ]),
  ...album('primary', 'cultural', 'Puzzle Maps', 10, [
    { id: 'primary-cultural-world-puzzle-map', activity_name: 'Puzzle Map: World', description: 'The hemispheres, continents, and oceans are assembled and named on a flat map.', materials: ['World puzzle map', 'Control map', 'Labels'], direct_aim: 'Locate and name the continents and major oceans.', indirect_aim: 'Develop spatial relationships, geography vocabulary, and map skills.', prerequisites: ['Colored Continents Globe'] },
    { id: 'primary-cultural-continent-puzzle-maps', activity_name: 'Puzzle Maps: Continents', description: 'Individual continent maps are assembled to identify countries or political regions.', materials: ['Continent puzzle maps', 'Control maps', 'Labels'], direct_aim: 'Locate major political divisions within each continent.', indirect_aim: 'Build global awareness, visual memory, and research interest.', prerequisites: ['Puzzle Map: World'] },
    { id: 'primary-cultural-usa-puzzle-map', activity_name: 'Puzzle Map: USA', description: 'The states are assembled, located, and named using the United States puzzle map.', materials: ['USA puzzle map', 'Control map', 'State labels'], direct_aim: 'Locate and name the states of the United States.', indirect_aim: 'Develop political geography vocabulary and map fluency.', prerequisites: ['Puzzle Maps: Continents'] },
  ]),
  ...album('primary', 'cultural', 'Land & Water Forms', 20, [
    { id: 'primary-cultural-island-lake', activity_name: 'Land & Water Forms: Island / Lake', description: 'Contrasting models and cards show land surrounded by water and water surrounded by land.', materials: ['Island and lake trays', 'Water pitcher', 'Sponge', 'Three-part cards'], direct_aim: 'Identify and define island and lake.', indirect_aim: 'Prepare for recognizing geographic forms on maps and in nature.' },
    { id: 'primary-cultural-peninsula-gulf', activity_name: 'Land & Water Forms: Peninsula / Gulf', description: 'Contrasting models and cards show land almost surrounded by water and water almost surrounded by land.', materials: ['Peninsula and gulf trays', 'Water pitcher', 'Sponge', 'Three-part cards'], direct_aim: 'Identify and define peninsula and gulf.', indirect_aim: 'Develop geographic vocabulary and visual comparison.', prerequisites: ['Land & Water Forms: Island / Lake'] },
  ]),
  ...album('primary', 'cultural', 'Botany', 30, [
    { id: 'primary-cultural-botany-cabinet', activity_name: 'Botany Cabinet', description: 'Leaf-shape insets are traced, matched, graded, and named.', materials: ['Botany cabinet', 'Presentation tray', 'Paper and colored pencils'], direct_aim: 'Discriminate and name common leaf shapes.', indirect_aim: 'Prepare for botanical observation, classification, and handwriting.' },
    { id: 'primary-cultural-botany-cards', activity_name: 'Botany Cards', description: 'Three-part cards identify the external parts of plants, roots, leaves, and flowers.', materials: ['Botany three-part cards', 'Real plant specimens', 'Labels'], direct_aim: 'Identify and name the principal parts of plants.', indirect_aim: 'Build scientific vocabulary and prepare for classification.', prerequisites: ['Botany Cabinet'] },
  ]),
  ...album('primary', 'cultural', 'Zoology', 40, [
    { id: 'primary-cultural-zoology-animal-parts', activity_name: 'Zoology Parts of Animals Cards', description: 'Three-part cards isolate and name the external parts of representative animals.', materials: ['Zoology three-part cards', 'Animal models or specimens', 'Labels'], direct_aim: 'Identify and name the external parts of animals.', indirect_aim: 'Prepare for animal classification, comparison, and research.' },
  ]),
  ...album('primary', 'cultural', 'Physical Science', 50, [
    { id: 'primary-cultural-living-nonliving', activity_name: 'Living vs Non-Living', description: 'Objects and pictures are sorted by observable characteristics of living things.', materials: ['Living and non-living objects or cards', 'Category labels', 'Work mat'], direct_aim: 'Distinguish living things from non-living things.', indirect_aim: 'Develop observation, classification, and scientific reasoning.' },
  ]),
]

const elementaryGreatLessons = album('lower_elementary', 'cultural', 'Five Great Lessons', 1, [
  { id: 'elementary-great-lesson-universe', activity_name: 'Story of the Universe', description: 'A vivid impressionistic story introduces the formation of the universe, stars, Earth, and the laws of matter.', materials: ['Great Lesson charts', 'Experiments and demonstrations', 'Timeline or sequence cards'], direct_aim: 'Awaken curiosity about the origin and order of the universe.', indirect_aim: 'Provide a cosmic framework for astronomy, chemistry, physics, and geography.' },
  { id: 'elementary-great-lesson-life', activity_name: 'Coming of Life', description: 'The Timeline of Life supports the story of life developing from early organisms to diverse plants and animals.', materials: ['Timeline of Life', 'Fossil or replica specimens', 'Animal and plant charts'], direct_aim: 'Trace the development and interdependence of life on Earth.', indirect_aim: 'Open studies in biology, geology, ecology, and evolution.', prerequisites: ['Story of the Universe'] },
  { id: 'elementary-great-lesson-humans', activity_name: 'Coming of Humans', description: 'The story highlights human gifts of imagination, reasoning, love, and the hand across prehistory.', materials: ['Human timeline', 'Hominin charts or replicas', 'Fundamental needs charts'], direct_aim: 'Understand key human characteristics and early human development.', indirect_aim: 'Inspire anthropology, history, invention, and gratitude for human contribution.', prerequisites: ['Coming of Life'] },
  { id: 'elementary-great-lesson-writing', activity_name: 'Story of Writing', description: 'The story follows human communication from signs and pictures to alphabets and modern writing.', materials: ['History of writing timeline', 'Writing samples', 'Story charts'], direct_aim: 'Understand writing as a human response to the need to communicate across time and distance.', indirect_aim: 'Motivate language study, research, and respect for cultural innovation.', prerequisites: ['Coming of Humans'] },
  { id: 'elementary-great-lesson-numbers', activity_name: 'Story of Numbers', description: 'The story traces counting and numeral systems from ancient peoples to the decimal system.', materials: ['History of numbers timeline', 'Ancient numeral cards', 'Abacus or bead material'], direct_aim: 'Understand number systems as evolving human inventions.', indirect_aim: 'Motivate mathematical exploration and appreciation of place value.', prerequisites: ['Coming of Humans'] },
])

const elementaryMathematics = [
  ...album('lower_elementary', 'mathematics', 'Operations', 1, [
    { id: 'elementary-math-stamp-game-advanced', activity_name: 'Stamp Game Advanced', description: 'The stamp game supports increasingly abstract multi-digit operations, including complex exchanges and multi-digit divisors.', materials: ['Stamp game', 'Division skittles', 'Squared paper', 'Pencil'], direct_aim: 'Consolidate all four operations with place-value understanding.', indirect_aim: 'Prepare for standard written algorithms and mental estimation.', prerequisites: ['Stamp Game: Addition', 'Stamp Game: Subtraction', 'Stamp Game: Multiplication', 'Stamp Game: Division'] },
  ]),
  ...album('lower_elementary', 'mathematics', 'Bead Frame', 10, [
    { id: 'elementary-math-small-bead-frame', activity_name: 'Small Bead Frame', description: 'Color-coded beads on four place-value wires record quantities and operations through thousands.', materials: ['Small bead frame', 'Bead-frame paper', 'Pencil'], direct_aim: 'Perform place-value operations through thousands on an abstracting material.', indirect_aim: 'Prepare for carrying, borrowing, and written algorithms.', prerequisites: ['Stamp Game Advanced'] },
    { id: 'elementary-math-large-bead-frame', activity_name: 'Large Bead Frame', description: 'Seven place-value wires extend bead-frame operations through millions.', materials: ['Large bead frame', 'Bead-frame paper', 'Pencil'], direct_aim: 'Perform and record operations with quantities through millions.', indirect_aim: 'Develop fluency with large-number place value and abstraction.', prerequisites: ['Small Bead Frame'] },
  ]),
  ...album('lower_elementary', 'mathematics', 'Multiplication', 20, [
    { id: 'elementary-math-checkerboard', activity_name: 'Checkerboard Multiplication', description: 'Colored bead bars placed on a hierarchical checkerboard make partial products and place value visible.', materials: ['Multiplication checkerboard', 'Colored bead bars', 'Number tiles', 'Squared paper'], direct_aim: 'Multiply multi-digit numbers with visible partial products.', indirect_aim: 'Prepare for the abstract multiplication algorithm.', prerequisites: ['Large Bead Frame'] },
  ]),
  ...album('lower_elementary', 'mathematics', 'Division', 30, [
    { id: 'elementary-math-test-tube-division', activity_name: 'Test Tube Division / Racks and Tubes', description: 'Beads are distributed by place value among division boards to solve long division with multi-digit divisors.', materials: ['Racks and tubes material', 'Division boards', 'Beads', 'Quotient boards', 'Squared paper'], direct_aim: 'Perform long division concretely with one- and multi-digit divisors.', indirect_aim: 'Prepare for the abstract long-division algorithm and estimation.', prerequisites: ['Checkerboard Multiplication'] },
  ]),
  ...album('lower_elementary', 'mathematics', 'Fractions', 40, [
    { id: 'elementary-math-fraction-insets', activity_name: 'Fraction Insets', description: 'Metal circles divided into equal parts are named, compared, ordered, and used to find equivalence.', materials: ['Fraction insets', 'Labels', 'Fraction paper', 'Colored pencils'], direct_aim: 'Understand fractional parts, notation, equivalence, and comparison.', indirect_aim: 'Prepare for fraction operations and proportional reasoning.' },
    { id: 'elementary-math-fraction-operations', activity_name: 'Operations with Fractions', description: 'Fraction insets and written notation support addition, subtraction, multiplication, and division of fractions.', materials: ['Fraction insets', 'Fraction operation cards', 'Paper', 'Pencil'], direct_aim: 'Perform the four operations with fractions and explain their meaning.', indirect_aim: 'Develop abstraction, common-denominator reasoning, and proportional thought.', prerequisites: ['Fraction Insets'] },
  ]),
]

const elementaryLanguage = [
  ...album('lower_elementary', 'language', 'Advanced Word Study', 1, [
    { id: 'elementary-language-prefixes', activity_name: 'Prefixes', description: 'Word families are transformed and classified by adding meaningful elements before base words.', materials: ['Prefix cards', 'Word cards', 'Dictionary', 'Word-study notebook'], direct_aim: 'Understand how prefixes modify word meaning.', indirect_aim: 'Expand vocabulary, spelling knowledge, and word analysis.' },
    { id: 'elementary-language-suffixes', activity_name: 'Suffixes', description: 'Words are transformed and classified by adding suffixes that affect meaning or grammatical role.', materials: ['Suffix cards', 'Word cards', 'Dictionary', 'Word-study notebook'], direct_aim: 'Understand how suffixes modify meaning and word class.', indirect_aim: 'Improve vocabulary, spelling, grammar, and editing.', prerequisites: ['Prefixes'] },
    { id: 'elementary-language-compound-words', activity_name: 'Compound Words', description: 'Base words are combined, classified, and investigated as closed, open, or hyphenated compounds.', materials: ['Word cards', 'Classification labels', 'Dictionary', 'Notebook'], direct_aim: 'Recognize and construct compound words.', indirect_aim: 'Develop vocabulary flexibility and morphological awareness.' },
  ]),
  ...album('lower_elementary', 'language', 'Sentence Analysis', 10, [
    { id: 'elementary-language-grammar-chart-symbols', activity_name: 'Grammar Chart and Symbols', description: 'Advanced grammar boxes, charts, and symbols classify the parts of speech in authentic sentences.', materials: ['Grammar boxes', 'Grammar symbols', 'Grammar charts', 'Sentence cards'], direct_aim: 'Identify how parts of speech function together in sentences.', indirect_aim: 'Improve syntax, style, editing, and language awareness.', prerequisites: ['Function of Words: Grammar Symbols Introduction'] },
    { id: 'elementary-language-subject-predicate', activity_name: 'Subject and Predicate', description: 'Sentence strips are divided around the verb to reveal who or what acts and what is asserted.', materials: ['Sentence analysis material', 'Sentence strips', 'Black and red arrows', 'Scissors'], direct_aim: 'Identify the complete subject and predicate of a sentence.', indirect_aim: 'Develop logical reading, sentence construction, and punctuation.', prerequisites: ['Grammar Chart and Symbols'] },
    { id: 'elementary-language-direct-object', activity_name: 'Direct Object', description: 'Questions asked after the verb reveal the noun or pronoun receiving the action.', materials: ['Sentence analysis material', 'Sentence strips', 'Analysis arrows'], direct_aim: 'Identify the direct object and its relationship to a transitive verb.', indirect_aim: 'Deepen syntactic reasoning and precise writing.', prerequisites: ['Subject and Predicate'] },
  ]),
  ...album('lower_elementary', 'language', 'Composition', 20, [
    { id: 'elementary-language-research-writing', activity_name: 'Research Writing', description: 'The child develops a question, gathers notes from multiple sources, organizes findings, and cites sources.', materials: ['Reference books or vetted sources', 'Note cards', 'Research planner', 'Writing tools'], direct_aim: 'Plan and produce an accurate, organized research report.', indirect_aim: 'Build information literacy, independence, synthesis, and attribution.' },
    { id: 'elementary-language-expository-writing', activity_name: 'Expository Writing', description: 'The child explains a topic with a clear focus, logical structure, evidence, transitions, and revision.', materials: ['Writing notebook', 'Graphic organizers', 'Editing checklist', 'Reference sources'], direct_aim: 'Write clear informational text for a defined audience and purpose.', indirect_aim: 'Strengthen reasoning, organization, revision, and academic voice.', prerequisites: ['Research Writing'] },
  ]),
]

const elementaryCultural = [
  ...album('lower_elementary', 'cultural', 'Cosmic Education', 10, [
    { id: 'elementary-cultural-cosmic-education', activity_name: 'Cosmic Education', description: 'Follow-up key lessons connect the universe, Earth, life, humans, and moral responsibility as an interdependent whole.', materials: ['Great Lesson charts', 'Key lesson experiments', 'Research resources', 'Student journals'], direct_aim: 'Perceive relationships among natural laws, living systems, and human contribution.', indirect_aim: 'Foster gratitude, stewardship, imagination, and self-directed study.', prerequisites: ['Story of the Universe', 'Coming of Life', 'Coming of Humans'] },
  ]),
  ...album('lower_elementary', 'cultural', 'History of Life', 20, [
    { id: 'elementary-cultural-timeline-life', activity_name: 'Timeline of Life', description: 'A long timeline situates geological eras and the emergence of major groups of life.', materials: ['Timeline of Life', 'Control chart', 'Fossil or organism cards', 'Labels'], direct_aim: 'Sequence major developments in the history of life.', indirect_aim: 'Support biological classification, deep-time reasoning, and research.', prerequisites: ['Coming of Life'] },
    { id: 'elementary-cultural-clock-eons', activity_name: 'Clock of Eons', description: 'Earth\'s history is compressed into a clock face to compare the relative duration of geological eras.', materials: ['Clock of Eons chart or model', 'Era labels', 'Timeline references'], direct_aim: 'Visualize proportional spans of geological time.', indirect_aim: 'Prepare for scale, ratio, geology, and evolutionary history.', prerequisites: ['Timeline of Life'] },
  ]),
  ...album('lower_elementary', 'cultural', 'Human Studies', 30, [
    { id: 'elementary-cultural-fundamental-needs', activity_name: 'Fundamental Needs of Humans', description: 'Material and spiritual needs are classified and compared across cultures and historical periods.', materials: ['Fundamental needs charts', 'Picture cards', 'History and geography resources'], direct_aim: 'Identify shared human needs and diverse ways communities meet them.', indirect_aim: 'Build empathy, historical reasoning, economics, and cultural understanding.', prerequisites: ['Coming of Humans'] },
  ]),
  ...album('lower_elementary', 'cultural', 'Plant & Animal Kingdoms', 40, [
    { id: 'elementary-cultural-plant-classification', activity_name: 'Plant Kingdom: Classification', description: 'Plants are compared and classified from broad groups toward increasingly specific relationships.', materials: ['Plant kingdom chart', 'Classification cards', 'Specimens', 'Reference books'], direct_aim: 'Classify major groups of plants using observable characteristics.', indirect_aim: 'Develop taxonomic reasoning, precise vocabulary, and research habits.' },
    { id: 'elementary-cultural-animal-classification', activity_name: 'Animal Kingdom: Classification', description: 'Animals are classified through branching questions based on body plans and observable characteristics.', materials: ['Animal kingdom chart', 'Classification cards', 'Specimens or models', 'Reference books'], direct_aim: 'Classify major animal groups using defining characteristics.', indirect_aim: 'Develop taxonomic reasoning, comparison, and research habits.' },
    { id: 'elementary-cultural-plant-needs', activity_name: 'Plant Kingdom: Needs', description: 'Controlled investigations explore plant requirements such as light, water, air, nutrients, and suitable temperature.', materials: ['Growing plants', 'Containers and soil', 'Measuring tools', 'Observation journal'], direct_aim: 'Investigate and explain the conditions plants need to live and grow.', indirect_aim: 'Develop experimental design, observation, measurement, and stewardship.' },
    { id: 'elementary-cultural-animal-needs', activity_name: 'Animal Kingdom: Needs', description: 'Comparative studies examine how animals obtain food, water, air, shelter, space, and conditions for reproduction.', materials: ['Animal research cards', 'Habitat images', 'Reference sources', 'Research journal'], direct_aim: 'Compare how animals meet common survival needs.', indirect_aim: 'Build ecological reasoning, empathy, and research skills.' },
    { id: 'elementary-cultural-plant-anatomy', activity_name: 'Plant Kingdom: Anatomy', description: 'Specimens, experiments, and charts reveal structures and functions of roots, stems, leaves, flowers, fruits, and seeds.', materials: ['Plant specimens', 'Botany charts', 'Dissection tools', 'Microscope or hand lens', 'Journal'], direct_aim: 'Relate major plant structures to their functions.', indirect_aim: 'Prepare for physiology, ecology, scientific drawing, and classification.', prerequisites: ['Plant Kingdom: Classification'] },
    { id: 'elementary-cultural-animal-anatomy', activity_name: 'Animal Kingdom: Anatomy', description: 'Representative organisms are compared through external and internal anatomy and functional adaptations.', materials: ['Animal anatomy charts', 'Models or specimens', 'Microscope or hand lens', 'Research journal'], direct_aim: 'Relate animal structures to function and adaptation.', indirect_aim: 'Prepare for physiology, evolution, ecology, and comparative research.', prerequisites: ['Animal Kingdom: Classification'] },
  ]),
  ...album('lower_elementary', 'cultural', 'Geography', 50, [
    { id: 'elementary-cultural-layers-earth', activity_name: 'Layers of the Earth', description: 'Models and cross-sections introduce the crust, mantle, outer core, and inner core and their properties.', materials: ['Earth layer model', 'Cross-section charts', 'Rock samples', 'Research cards'], direct_aim: 'Identify Earth\'s major internal layers and describe their properties.', indirect_aim: 'Prepare for plate tectonics, volcanoes, earthquakes, and geology.', prerequisites: ['Story of the Universe'] },
    { id: 'elementary-cultural-weather', activity_name: 'Weather', description: 'Students observe and record temperature, pressure, wind, clouds, and precipitation, then investigate weather systems.', materials: ['Thermometer', 'Barometer', 'Rain gauge', 'Wind vane', 'Cloud chart', 'Weather journal'], direct_aim: 'Measure weather conditions and explain basic weather patterns.', indirect_aim: 'Develop data literacy, forecasting, and understanding of atmosphere and climate.' },
    { id: 'elementary-cultural-solar-system', activity_name: 'Solar System', description: 'Scale models and research compare the Sun, planets, moons, and smaller bodies and their motions.', materials: ['Solar system charts or model', 'Planet cards', 'Scale-measurement materials', 'Research resources'], direct_aim: 'Describe the organization and motion of major solar-system bodies.', indirect_aim: 'Develop scale reasoning, astronomy vocabulary, and independent research.', prerequisites: ['Story of the Universe'] },
  ]),
]

export const AMI_SEED_CATALOG: AmiCurriculumItem[] = [
  ...primaryPracticalLife,
  ...primarySensorial,
  ...primaryLanguage,
  ...primaryMathematics,
  ...primaryCultural,
  ...elementaryGreatLessons,
  ...elementaryMathematics,
  ...elementaryLanguage,
  ...elementaryCultural,
]

export function getAmiSeedCatalog(
  level: 'primary' | 'lower_elementary' | 'all' = 'all',
): AmiCurriculumItem[] {
  return level === 'all' ? [...AMI_SEED_CATALOG] : AMI_SEED_CATALOG.filter((item) => item.level === level)
}
