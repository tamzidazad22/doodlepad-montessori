import { NextRequest, NextResponse } from 'next/server'
import { streamText, createUIMessageStream, createUIMessageStreamResponse } from 'ai'
import { createClient } from '@/lib/supabase/server'
import { getUserRole } from '@/lib/auth/roles'
import { loadCopilotContext } from '@/lib/copilot/context'
import { getCopilotModel, createProductionDeps, buildAgentCall, collectAgentResult } from '@/lib/copilot/agent'
import { createDefaultRegistry } from '@/lib/copilot/registry/default-registry'
import { runOfflineCopilot } from '@/lib/copilot/offline-fallback'
import { prepareCopilotRequest } from '@/lib/copilot/prepare-request'
import { streamCopilotMessage } from '@/lib/copilot/stream-copilot'
import { cleanConversationalText } from '@/lib/copilot/tools'

// Node runtime (AI SDK + service-role Supabase client); the agent loop can make several model calls.
export const runtime = 'nodejs'
export const maxDuration = 60

const registry = createDefaultRegistry()

export async function POST(req: NextRequest) {
  try {
    const prepared = await prepareCopilotRequest(req, {
      getUser: async () => {
        const supabase = await createClient()
        const {
          data: { user },
        } = await supabase.auth.getUser()
        return user
      },
      getUserRole: getUserRole as never,
      loadContext: loadCopilotContext as never,
    })
    if (!prepared.ok) return NextResponse.json(prepared.body, { status: prepared.status })

    return await streamCopilotMessage(
      {
        ctx: prepared.ctx,
        message: prepared.message,
        history: prepared.history,
        lastActionCard: prepared.lastActionCard,
        signal: req.signal,
      },
      {
        getModel: getCopilotModel,
        streamText,
        createUIMessageStream: createUIMessageStream as never,
        createUIMessageStreamResponse: createUIMessageStreamResponse as never,
        buildAgentCall,
        collectAgentResult,
        agentDeps: createProductionDeps(),
        registry,
        runOffline: runOfflineCopilot,
        cleanConversationalText,
      },
    )
  } catch (error) {
    // Class name only: never log messages, keys or personal data.
    console.error('Copilot stream API error:', error instanceof Error ? error.name : typeof error)
    return NextResponse.json({ error: 'The copilot encountered an error. Please try again.' }, { status: 500 })
  }
}
