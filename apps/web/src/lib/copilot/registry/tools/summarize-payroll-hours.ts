import { z } from 'zod'
import { defineTool } from '../define-tool'
import type { ToolContext } from '@/lib/copilot/context'
import { getStaffWeeklyHours } from '@/lib/copilot/staff-hours'
import { buildPayrollSummaryCard } from '@/lib/copilot/tools'

export const summarizePayrollHoursTool = defineTool({
  name: 'summarize_payroll_hours',
  description:
    "Summarize this week's staff teaching hours and estimated gross pay for the school. Use when the operator asks about payroll, staff hours, or a Gusto/ADP/Wave export.",
  input: z.object({}),
  roles: ['operator'],
  risk: 'read',
  kind: 'read',
  async run(_input, ctx: ToolContext) {
    const { weekLabel, staff } = await getStaffWeeklyHours(ctx.admin, ctx.schoolId)
    const card = buildPayrollSummaryCard({ weekLabel, staff }, ctx.school)
    const payload = (card.payload || {}) as {
      totalHours?: number
      totalGross?: number
      currency?: string
      staff?: Array<{ name: string; hours: number; gross: number }>
    }
    return {
      weekLabel,
      totalHours: payload.totalHours ?? 0,
      totalGross: payload.totalGross ?? 0,
      currency: payload.currency,
      staff: payload.staff || [],
      card,
    }
  },
  modelOutput: (r) =>
    `${r.card.summary} Staff hours: ${r.staff.map((s) => `${s.name} ${s.hours}h`).join(', ') || 'none'}. The payroll card is shown to the user automatically.`,
})
