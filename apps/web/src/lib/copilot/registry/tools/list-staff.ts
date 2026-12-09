// Read tool: the school's staff, for choosing class guides. Operator only. Names, roles and
// status only: never emails, phones or pay details.
import { z } from 'zod'
import { defineTool } from '../define-tool'
import type { ToolContext } from '@/lib/copilot/context'
import { cleanName, matchesQuery } from '@/lib/copilot/lookup'

const MAX_STAFF = 50

export interface ListedStaff {
  id: string
  name: string
  role: string
  status: string
}
export interface ListStaffResult {
  message: string
  count: number
  truncated: boolean
  staff: ListedStaff[]
}

export const listStaffTool = defineTool<{ query?: string }, never, ListStaffResult, ToolContext>({
  name: 'list_staff',
  description:
    'List the school staff (guides and teachers) with their ids, roles and status. Use it to get a guide id before creating or changing a class. ' +
    'Optionally filter by name. Returns names only, never contact details.',
  input: z.object({
    query: z.string().max(80).optional().describe('Optional text to match against the staff member name.'),
  }),
  roles: ['operator'],
  risk: 'read',
  kind: 'read',
  async run(input, ctx): Promise<ListStaffResult> {
    const { data, error } = await ctx.admin
      .from('staff_members')
      .select('id,name,role,status')
      .eq('school_id', ctx.schoolId)
      .order('name')
      .limit(200)
    if (error) return { message: 'The staff list could not be loaded. Please try again.', count: 0, truncated: false, staff: [] }
    const query = (input.query ?? '').trim()
    const rows = ((data || []) as Array<Record<string, unknown>>)
      .map((s) => ({
        id: String(s.id),
        name: cleanName(s.name),
        role: cleanName(s.role),
        status: cleanName(s.status),
      }))
      .filter((s) => !query || matchesQuery(query, s.name))
    const staff = rows.slice(0, MAX_STAFF)
    const truncated = rows.length > staff.length
    return {
      message: rows.length
        ? `Found ${rows.length} staff member${rows.length === 1 ? '' : 's'}${truncated ? `; showing the first ${staff.length}` : ''}.`
        : query
          ? `No staff member matches "${cleanName(query)}".`
          : 'This school has no staff members yet.',
      count: rows.length,
      truncated,
      staff,
    }
  },
  modelOutput: (r) => r,
})
