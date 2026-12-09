import { z } from 'zod'
import { defineTool } from '../define-tool'
import type { ToolContext } from '@/lib/copilot/context'
import { buildQueryResponse } from '@/lib/copilot/tools'

export const queryStateTool = defineTool({
  name: 'query_state',
  description:
    'Look up the current state of the school: overview, invoices, setup readiness, or how to test a student sign-in. Teachers only get their assigned classes.',
  input: z.object({
    topic: z
      .enum(['overview', 'invoices', 'readiness', 'student_testing'])
      .describe('Which area of the school to report on.'),
  }),
  roles: ['operator', 'teacher_guide'],
  risk: 'read',
  kind: 'read',
  run(input, ctx: ToolContext) {
    if (ctx.role === 'teacher_guide') {
      // Teacher context deliberately withholds invoices, families and plans.
      const classes = ctx.school.activeClasses.map((c) => ({ id: c.id, name: c.name }))
      return {
        topic: input.topic,
        scope: 'teacher' as 'teacher' | 'operator',
        classes,
        message: classes.length
          ? `You are assigned to ${classes.length} class${classes.length === 1 ? '' : 'es'}: ${classes.map((c) => c.name).join(', ')}. School-wide finance, family and planning data is available to school operators.`
          : 'You have no assigned classes yet. School-wide finance, family and planning data is available to school operators.',
        card: undefined as ReturnType<typeof buildQueryResponse>['actionCard'],
      }
    }
    const q = buildQueryResponse(input.topic, ctx.school)
    return {
      topic: input.topic,
      scope: 'operator' as 'teacher' | 'operator',
      classes: undefined as Array<{ id: string; name: string }> | undefined,
      message: q.message,
      card: q.actionCard,
    }
  },
  modelOutput: (r) => ({ topic: r.topic, message: r.message }),
})
