/** Reusable message templates: starters built into the app, saved ones, and placeholder filling. */

export const TEMPLATE_KINDS = ['announcement', 'message'] as const
export type TemplateKind = (typeof TEMPLATE_KINDS)[number]

export const TEMPLATE_NAME_MAX = 80
export const TEMPLATE_TITLE_MAX = 120
/** Announcement text limit (matches announcements). */
export const ANNOUNCEMENT_TEMPLATE_BODY_MAX = 2000
/** Conversation message limit (matches messaging). */
export const MESSAGE_TEMPLATE_BODY_MAX = 5000

export type TemplateAudience = 'all' | 'parents' | 'students'

export type MessageTemplate = {
  id: string
  kind: TemplateKind
  name: string
  title: string | null
  body: string
  audience: TemplateAudience | null
}

export type StarterTemplate = MessageTemplate & { starter: true }

export const bodyMaxFor = (kind: TemplateKind) =>
  kind === 'announcement' ? ANNOUNCEMENT_TEMPLATE_BODY_MAX : MESSAGE_TEMPLATE_BODY_MAX

const starter = (t: Omit<StarterTemplate, 'starter'>): StarterTemplate => ({ ...t, starter: true })

/**
 * Starters every school gets. Ready to send out-of-the-box without requiring variable substitutions.
 * Custom saved templates can still use {{first_name}}, {{school_name}}, etc.
 */
export const STARTER_TEMPLATES: StarterTemplate[] = [
  starter({
    id: 'starter-welcome-family',
    kind: 'announcement',
    name: 'Welcome a new family',
    title: 'Welcoming a new family to our community',
    audience: 'parents',
    body: `We are excited to welcome a new family to our school community!

Please join us in saying hello and helping them feel right at home at drop-off and pick-up.

Thank you for making our school such a warm and supportive community!`,
  }),
  starter({
    id: 'starter-new-staff',
    kind: 'announcement',
    name: 'Introducing new staff',
    title: 'Welcoming a new team member',
    audience: 'parents',
    body: `We are delighted to introduce a wonderful new educator joining our team.

Please stop by to say hello and give them a warm welcome when you see them around campus!

Thank you,
The School Office`,
  }),
  starter({
    id: 'starter-conferences',
    kind: 'announcement',
    name: 'Parent-educator conferences',
    title: 'Upcoming Parent-Educator Conferences',
    audience: 'parents',
    body: `It is time for our upcoming parent-educator conferences. Each conference is a dedicated time to talk about your child's growth, celebrate accomplishments, and partner together on upcoming goals.

Please check your messages or connect with us at pick-up to schedule your conference time. We look forward to meeting with you!`,
  }),
  starter({
    id: 'starter-no-school',
    kind: 'announcement',
    name: 'No school / schedule change',
    title: 'Upcoming Schedule Change / School Closed',
    audience: 'all',
    body: `Please note an upcoming reminder about our school calendar: there will be no classes on our scheduled upcoming break.

Regular school hours will resume immediately following the break. Please check our school calendar or reach out if you have any questions. Have a wonderful break!`,
  }),
  starter({
    id: 'starter-onboard-family',
    kind: 'message',
    name: 'Onboard a new family',
    title: null,
    audience: null,
    body: `Hi,

Welcome to our school community! We are thrilled to have your family with us and are here to help you get everything settled.

Please take a few moments to review and complete the introductory forms available in your parent portal under Forms (such as Emergency Contacts, Field Trip Waivers, and Media Releases).

If you have any questions or if there is anything special we should know about your child's routines or needs, please feel free to reply directly here.

Warmly,
The School Office`,
  }),
  starter({
    id: 'starter-conference-scheduling',
    kind: 'message',
    name: 'Conference scheduling',
    title: null,
    audience: null,
    body: `Hi,

It is almost time for our parent-educator conferences. This is a wonderful opportunity to discuss your child's progress, celebrate their growth, and plan our next steps together.

Please let us know what days or times work best for your schedule over the coming week, and we will be happy to confirm a time that suits you.

Thank you,
The School Office`,
  }),
]

export const startersFor = (kind: TemplateKind) => STARTER_TEMPLATES.filter((t) => t.kind === kind)

const PLACEHOLDER = /\{\{\s*([a-z][a-z0-9_]*)\s*\}\}/gi

/**
 * Fills in the placeholders we know. Values that are missing or empty are left as {{name}} so they
 * stay visible and editable. Names match case-insensitively; values are inserted as plain text.
 */
export function fillPlaceholders(text: string, values: Record<string, string | null | undefined>): string {
  const known: Record<string, string> = {}
  for (const [key, value] of Object.entries(values)) {
    const v = typeof value === 'string' ? value.trim() : ''
    if (v) known[key.toLowerCase()] = v
  }
  return text.replace(PLACEHOLDER, (whole, name: string) => known[name.toLowerCase()] ?? whole)
}

/** Placeholder names still left in a piece of text (for a "fill these in" reminder). */
export function unfilledPlaceholders(...texts: (string | null | undefined)[]): string[] {
  const found = new Set<string>()
  for (const text of texts) {
    for (const match of (text ?? '').matchAll(PLACEHOLDER)) found.add(match[1].toLowerCase())
  }
  return [...found]
}

/** "Mary Jones" -> "Mary". Empty when there is no usable name. */
export const firstNameOf = (name: string | null | undefined) => (name ?? '').trim().split(/\s+/)[0] ?? ''

export type TemplateInput = {
  kind: TemplateKind
  name: string
  title: string | null
  body: string
  audience: TemplateAudience | null
}

type Parsed = { ok: true; value: Partial<TemplateInput> } | { ok: false; error: string }

/**
 * Checks a template request and keeps only the fields we allow, so a request cannot set the
 * school, owner or dates. With `partial`, fields that were not sent are left out, and the kind
 * (passed in from the saved row) cannot be changed.
 */
export function parseTemplate(
  raw: unknown,
  { partial = false, kind: existingKind }: { partial?: boolean; kind?: TemplateKind } = {},
): Parsed {
  if (!raw || typeof raw !== 'object') return { ok: false, error: 'Send the template details.' }
  const input = raw as Record<string, unknown>
  const value: Partial<TemplateInput> = {}

  let kind = existingKind
  if (!partial) {
    if (!TEMPLATE_KINDS.includes(input.kind as TemplateKind)) return { ok: false, error: 'Choose announcement or message.' }
    kind = input.kind as TemplateKind
    value.kind = kind
  } else if ('kind' in input && input.kind !== existingKind) {
    return { ok: false, error: 'A template cannot change between announcement and message.' }
  }

  if (!partial || 'name' in input) {
    const name = typeof input.name === 'string' ? input.name.trim() : ''
    if (!name) return { ok: false, error: 'Give the template a name.' }
    if (name.length > TEMPLATE_NAME_MAX) return { ok: false, error: `Keep the name under ${TEMPLATE_NAME_MAX} characters.` }
    value.name = name
  }
  if (!partial || 'body' in input) {
    const body = typeof input.body === 'string' ? input.body.trim() : ''
    const max = bodyMaxFor(kind ?? 'announcement')
    if (!body) return { ok: false, error: 'Write the message text.' }
    if (body.length > max) return { ok: false, error: `Keep the message under ${max} characters.` }
    value.body = body
  }
  if (!partial || 'title' in input) {
    if (kind === 'announcement') {
      const title = typeof input.title === 'string' ? input.title.trim() : ''
      if (title.length > TEMPLATE_TITLE_MAX) return { ok: false, error: `Keep the title under ${TEMPLATE_TITLE_MAX} characters.` }
      value.title = title || null
    } else {
      value.title = null
    }
  }
  if (!partial || 'audience' in input) {
    const audience = input.audience ?? null
    if (kind === 'message' || audience === null || audience === '') value.audience = null
    else if (['all', 'parents', 'students'].includes(audience as string)) value.audience = audience as TemplateAudience
    else return { ok: false, error: 'Choose who this is for.' }
  }
  return { ok: true, value }
}

/** True when the database error means the table has not been created yet. */
export const isMissingTable = (error: { code?: string } | null | undefined) =>
  error?.code === '42P01' || error?.code === 'PGRST205'
