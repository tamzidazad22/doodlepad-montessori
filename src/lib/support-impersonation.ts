export const SUPPORT_IMPERSONATION_COOKIE = 'doodlepad_support_impersonation'

export interface SupportImpersonation {
  schoolId: string
  schoolName: string
  adminId: string
  adminEmail: string
  impersonatedAt: string
}

export interface ImpersonationAuditEvent {
  id: string
  action: 'start' | 'stop'
  adminId: string
  adminEmail: string
  schoolId: string
  schoolName: string
  timestamp: string
}

// In-memory audit event log for query and verification
const auditLogs: ImpersonationAuditEvent[] = []

export function logImpersonationAudit(
  event: Omit<ImpersonationAuditEvent, 'id'>,
): ImpersonationAuditEvent {
  const fullEvent: ImpersonationAuditEvent = {
    ...event,
    id: `audit-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
  }

  auditLogs.unshift(fullEvent)
  // Cap at 1000 events
  if (auditLogs.length > 1000) {
    auditLogs.pop()
  }

  console.info(
    `[SUPPORT IMPERSONATION AUDIT] Admin ${event.adminEmail} (${event.adminId}) ${
      event.action === 'start' ? 'STARTED' : 'STOPPED'
    } viewing school ${event.schoolName} (${event.schoolId}) at ${event.timestamp}`,
  )

  return fullEvent
}

export function getImpersonationAuditLogs(): ImpersonationAuditEvent[] {
  return [...auditLogs]
}

export function clearImpersonationAuditLogs(): void {
  auditLogs.length = 0
}

export function parseImpersonationCookie(cookieValue?: string | null): SupportImpersonation | null {
  if (!cookieValue) return null
  try {
    const parsed = JSON.parse(cookieValue)
    if (parsed && typeof parsed.schoolId === 'string' && typeof parsed.schoolName === 'string') {
      return {
        schoolId: parsed.schoolId,
        schoolName: parsed.schoolName,
        adminId: String(parsed.adminId || ''),
        adminEmail: String(parsed.adminEmail || ''),
        impersonatedAt: String(parsed.impersonatedAt || new Date().toISOString()),
      }
    }
    return null
  } catch {
    return null
  }
}

export function createImpersonationCookieValue(data: SupportImpersonation): string {
  return JSON.stringify({
    schoolId: data.schoolId,
    schoolName: data.schoolName,
    adminId: data.adminId,
    adminEmail: data.adminEmail,
    impersonatedAt: data.impersonatedAt,
  })
}

/**
 * Server-only helper to read the current impersonation context from request cookies.
 */
export async function getSupportImpersonation(): Promise<SupportImpersonation | null> {
  try {
    const { cookies } = await import('next/headers')
    const cookieStore = await cookies()
    const raw = cookieStore.get(SUPPORT_IMPERSONATION_COOKIE)?.value
    return parseImpersonationCookie(raw)
  } catch {
    return null
  }
}
