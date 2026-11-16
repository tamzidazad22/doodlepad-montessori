import { cleanEmail, EMAIL_PATTERN } from '@/lib/families'

function optionalText(value: unknown) {
  return typeof value === 'string' ? value.trim() : ''
}

export function validateCopilotEnrollment(params: Record<string, unknown>) {
  const firstName = optionalText(params.firstName)
  const lastName = optionalText(params.lastName)
  const parentEmail = cleanEmail(params.parentEmail)

  if (!firstName || !lastName || /^(?:student learner|new student)$/i.test(`${firstName} ${lastName}`)) {
    return { error: 'Enter the student’s first and last name.' } as const
  }

  const domain = parentEmail.split('@')[1] || ''
  if (
    !EMAIL_PATTERN.test(parentEmail) || parentEmail.length > 254 ||
    /(?:^|\.)example\.(?:com|net|org)$|(?:^|\.)(?:example|invalid|localhost|test)$/.test(domain)
  ) {
    return { error: 'Enter a valid parent or guardian email address.' } as const
  }

  return {
    details: {
      firstName,
      lastName,
      parentEmail,
      familyName: optionalText(params.familyName) || `${lastName} Family`,
      gradeLevel: optionalText(params.gradeLevel) || null,
    },
  } as const
}
