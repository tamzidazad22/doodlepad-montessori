import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { getUserRole } from '@/lib/auth/roles'
import { loadCopilotContext } from '@/lib/copilot/context'
import { runAgent, getCopilotModel, createProductionDeps } from '@/lib/copilot/agent'
import { createDefaultRegistry } from '@/lib/copilot/registry/default-registry'
import { runOfflineCopilot } from '@/lib/copilot/offline-fallback'
import { handleCopilotMessage } from '@/lib/copilot/handle-copilot'
import { cleanConversationalText, type ActionCard } from '@/lib/copilot/tools'

// Node runtime (AI SDK + service-role Supabase client); the agent loop can make several model calls.
export const runtime = 'nodejs'
export const maxDuration = 60

const registry = createDefaultRegistry()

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
    const userMessage: string = (body.message || body.prompt || '').trim()
    const history = Array.isArray(body.history)
      ? body.history
      : Array.isArray(body.messages)
      ? body.messages
      : []
    const lastActionCard: ActionCard | undefined = body.lastActionCard || undefined

    if (!userMessage) {
      return NextResponse.json({ error: 'Please enter a message or command.' }, { status: 400 })
    }

    const loaded = await loadCopilotContext(user, role)
    if (!loaded.ok) {
      return NextResponse.json(
        {
          reply: 'No active school was found. Please set up your school in Settings first.',
        },
        { status: 200 },
      )
    }

    const response = await handleCopilotMessage(
      { ctx: loaded.ctx, message: userMessage, history, lastActionCard },
      {
        getModel: getCopilotModel,
        runAgent,
        agentDeps: createProductionDeps(),
        registry,
        runOffline: runOfflineCopilot,
        cleanConversationalText,
      },
    )

    return NextResponse.json(response)
  } catch (error) {
    console.error('Copilot API error:', error)
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : 'The copilot encountered an error. Please try again.',
      },
      { status: 500 },
    )
  }
}
