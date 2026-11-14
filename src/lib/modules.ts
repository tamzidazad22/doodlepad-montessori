export type ModuleKey =
  | 'scheduling'
  | 'billing'
  | 'forms'
  | 'attendance'

export type ModuleVisibility = Record<ModuleKey, boolean>

export const DEFAULT_MODULE_VISIBILITY: ModuleVisibility = {
  scheduling: true,
  billing: true,
  forms: true,
  attendance: true,
}

export const MODULE_SETTINGS: Array<{ key: ModuleKey; label: string; description: string }> = [
  { key: 'billing', label: 'Billing', description: 'Invoices, balances, and payment history for families.' },
  { key: 'forms', label: 'Forms', description: 'Enrollment forms, waivers, and acknowledgements.' },
  { key: 'scheduling', label: 'Scheduling', description: 'Weekly class routines and calendar views.' },
  { key: 'attendance', label: 'Attendance', description: 'Timestamped arrival, departure, and staff time clock.' },
]

export function normalizeModuleVisibility(value: unknown): ModuleVisibility {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return DEFAULT_MODULE_VISIBILITY

  const raw = value as Record<string, unknown>
  return Object.fromEntries(
    Object.entries(DEFAULT_MODULE_VISIBILITY).map(([key, defaultValue]) => [
      key,
      typeof raw[key] === 'boolean' ? raw[key] : defaultValue,
    ])
  ) as ModuleVisibility
}
