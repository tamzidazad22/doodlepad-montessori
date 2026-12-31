import type { ModuleKey } from '@/lib/modules'

// Suggested prompts shown when the Copilot conversation is empty. Pure data so the
// panel and the tests share one source of truth. Copy rules: plain language, no emoji,
// no markdown. A prompt with a bracketed placeholder is a template the user edits.

export type SuggestionGroupId = 'ask' | 'setup' | 'reports'

export type SuggestedPrompt = {
  id: string
  prompt: string
  // True when the prompt contains a bracketed placeholder the user must fill in.
  needsInput: boolean
  // Hide the suggestion when this module is switched off for the school.
  module?: ModuleKey
}

export type SuggestionGroup = {
  id: SuggestionGroupId
  label: string
  prompts: SuggestedPrompt[]
}

export type SuggestionRole = 'operator' | 'teacher_guide'

export const MAX_SUGGESTION_LENGTH = 70

const PLACEHOLDER = /\[[^\]]+\]/

export function hasPlaceholder(text: string): boolean {
  return PLACEHOLDER.test(text)
}

// Range of the first bracketed placeholder, so the panel can select it for typing over.
export function firstPlaceholderRange(text: string): [number, number] | null {
  const match = PLACEHOLDER.exec(text)
  return match ? [match.index, match.index + match[0].length] : null
}

function p(id: string, prompt: string, module?: ModuleKey): SuggestedPrompt {
  return { id, prompt, needsInput: hasPlaceholder(prompt), ...(module ? { module } : {}) }
}

export const OPERATOR_SUGGESTIONS: SuggestionGroup[] = [
  {
    id: 'ask',
    label: 'Ask',
    prompts: [
      p('op-tuition', 'How are we doing on tuition this month?', 'billing'),
      p('op-forms', 'Who is missing forms?'),
      p('op-brainstorm', 'Brainstorm a hands-on science session for ages 7 to 9'),
    ],
  },
  {
    id: 'setup',
    label: 'Set up',
    prompts: [
      p('op-create-class', 'Create a class called [class name]', 'scheduling'),
      p('op-add-child', 'Add a child named [child name] to an existing family'),
      p('op-form', 'Draft a field trip waiver form for families', 'forms'),
    ],
  },
  {
    id: 'reports',
    label: 'Reports',
    prompts: [
      p('op-progress', 'Give me a progress report for [child name]'),
      p('op-hours', 'Show staff hours this week'),
      p('op-unpaid', 'Which families have unpaid tuition?', 'billing'),
    ],
  },
]

export const TEACHER_SUGGESTIONS: SuggestionGroup[] = [
  {
    id: 'ask',
    label: 'Ask',
    prompts: [
      p('t-brainstorm', 'Brainstorm a hands-on science session for ages 7 to 9'),
      p('t-classes', 'Which classes am I teaching?'),
    ],
  },
  {
    id: 'reports',
    label: 'Reports',
    prompts: [
      p('t-progress', 'Give me a progress report for [child name]'),
    ],
  },
]

export function getSuggestedPrompts(role?: string): SuggestionGroup[] {
  return role === 'teacher_guide' ? TEACHER_SUGGESTIONS : OPERATOR_SUGGESTIONS
}
