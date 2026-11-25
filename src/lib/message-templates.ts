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
 * Starters every school gets. Placeholders look like {{first_name}}; ones we cannot fill in stay
 * visible so the sender edits them before sending.
 */
export const STARTER_TEMPLATES: StarterTemplate[] = [
  starter({
    id: 'starter-welcome-family',
    kind: 'announcement',
    name: 'Welcome a new family',
    title: 'Please welcome the {{family_name}} family',
    audience: 'parents',
    body: `We are so happy to welcome the {{family_name}} family to {{school_name}}!

{{child_name}} will be joining us soon, and we cannot wait for everyone to meet them. If you see the {{family_name}} family at drop-off or pick-up, please say hello and help them feel at home.

Welcome to our community.`,
  }),
  starter({
    id: 'starter-new-staff',
    kind: 'announcement',
    name: 'Introducing new staff',
    title: 'Meet {{staff_name}}, joining our team',
    audience: 'parents',
    body: `We are delighted to introduce {{staff_name}}, who is joining {{school_name}} as {{role}}.

A little about them: {{short_bio}}

{{staff_name}} starts on {{start_date}}. Please stop by and say hello, and help us give them a warm welcome.`,
  }),
  starter({
    id: 'starter-conferences',
    kind: 'announcement',
    name: 'Parent-educator conferences',
    title: 'Parent-educator conferences on {{date}}',
    audience: 'parents',
    body: `It is time for our parent-educator conferences. Each one is a chance to talk about how your child is growing, celebrate their progress, and plan the next steps together.

Conferences take place on {{date}}, and each one lasts about {{minutes}} minutes. Please reply to this message or speak with us at pick-up to choose a time that works for you.

We look forward to talking with you.`,
  }),
  starter({
    id: 'starter-no-school',
    kind: 'announcement',
    name: 'No school / schedule change',
    title: 'No school on {{date}}',
    audience: 'all',
    body: `A quick note about our schedule: {{school_name}} will not be in session on {{date}}.

{{reason}}

Regular days will start again on {{return_date}}. Thank you, and please reach out if you have any questions.`,
  }),
  starter({
    id: 'starter-onboard-family',
    kind: 'message',
    name: 'Onboard a new family',
    title: null,
    audience: null,
    body: `Hi {{first_name}},

Welcome to {{school_name}}! We are so glad to have your family with us, and I would like to help you get everything ready.

Here are a few forms we need from you before the first day. You can find each one in your parent portal, under Forms:
- Medical and Emergency Information, so we know how to reach you and care for your child
- Field Trip Waiver, so your child can join our outings
- Media Release, which tells us whether we may share photos of your child
- State Voucher Authorization, if your family uses a state voucher

You can fill them in on your phone or computer, and they save as you go. If something is unclear, just reply here and I will walk you through it.

Is there anything about your child, their routines or their needs that you would like me to know before they start?

Warmly,
{{sender_name}}`,
  }),
  starter({
    id: 'starter-conference-scheduling',
    kind: 'message',
    name: 'Conference scheduling',
    title: null,
    audience: null,
    body: `Hi {{first_name}},

It is almost time for our parent-educator conferences. This is a relaxed chance to talk about how {{child_name}} is doing and what comes next.

I have these times open on {{date}}:
- {{time_option_1}}
- {{time_option_2}}
- {{time_option_3}}

Each conversation takes about {{minutes}} minutes. Please reply with the time that suits you best, or let me know if none of them work and we will find another.

Thank you,
{{sender_name}}`,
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
