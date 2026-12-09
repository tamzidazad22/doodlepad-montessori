import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { getUserRole } from '@/lib/auth/roles'
import { loadExecutionContext } from '@/lib/copilot/context'
import { createDefaultRegistry } from '@/lib/copilot/registry/default-registry'

const registry = createDefaultRegistry()

/**
 * Confirms a stored copilot action. The tool's `run` re-validates the stored
 * payload and every id against the database, scoped to the school resolved
 * here from the authenticated user. Nothing in the payload (school id, role,
 * user) is trusted for scoping.
 */
export async function POST(req: NextRequest) {
  try {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const role = getUserRole(user)
    if (role !== 'operator' && role !== 'teacher_guide') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const body = await req.json().catch(() => ({}))
    const actionId = String(body.actionId || body.type || body.id || '')
    const payload = body.payload || {}

    const ctx = await loadExecutionContext(user, role)
    if (!ctx) {
      return NextResponse.json({ error: 'No active school found.' }, { status: 404 })
    }

    const tool = registry.get(actionId)
    // Only write tools are confirmable; read tools run inside the agent loop.
    // `summarize_payroll_hours` is a read tool, but its card's Confirm button
    // has always just routed the operator to the staff export.
    const confirmable = tool && (tool.kind === 'write' || actionId === 'summarize_payroll_hours')
    if (!tool || !confirmable) {
      return NextResponse.json({ error: `Unknown action: ${actionId}` }, { status: 400 })
    }
    if (!tool.roles.includes(role)) {
      return NextResponse.json(
        {
          error: tool.roles.includes('operator') && !tool.roles.includes('teacher_guide')
            ? 'That action is available to school operators.'
            : 'You do not have access to that action.',
        },
        { status: 403 },
      )
    }

    if (actionId === 'summarize_payroll_hours') {
      return NextResponse.json({
        ok: true,
        message: 'Opening the staff payroll export.',
        href: '/staff',
        label: 'Open Payroll Export →',
      })
    }

    const result = await tool.run(payload, ctx)
    if (!result || result.ok !== true) {
      return NextResponse.json(
        { error: (result && result.error) || 'Action failed. Please try again.' },
        { status: (result && result.status) || 400 },
      )
    }
    return NextResponse.json(result)
  } catch (error) {
    console.error('Copilot execute error:', error)
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : 'Action execution failed. Please try again.',
      },
      { status: 500 },
    )
  }
}
