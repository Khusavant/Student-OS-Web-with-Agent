// ============================================================
// API Route — POST /api/agents/trigger
// ============================================================
import { NextResponse } from 'next/server'
import { orchestrate } from '@/lib/agents/orchestrator'
import { createServerSupabase } from '@/lib/supabase/server'
import type { AgentTriggerRequest, OrchestratorEvent } from '@/lib/types'

const VALID_EVENTS: OrchestratorEvent[] = ['generate_plan', 'daily_cron', 'note_uploaded']

export async function POST(req: Request) {
  try {
    // 1. Authenticate — derive user from server-side session, NEVER from client body
    const supabase = await createServerSupabase()
    const { data: { user }, error: authError } = await supabase.auth.getUser()

    if (authError || !user) {
      return NextResponse.json(
        { error: 'Unauthorized. Please log in again.' },
        { status: 401 }
      )
    }

    // 2. Parse and validate request body
    const body: AgentTriggerRequest = await req.json()
    const { event, payload } = body

    if (!event) {
      return NextResponse.json(
        { error: 'Missing "event" field in request body.' },
        { status: 400 }
      )
    }

    if (!VALID_EVENTS.includes(event)) {
      return NextResponse.json(
        { error: `Invalid event "${event}". Valid events: ${VALID_EVENTS.join(', ')}` },
        { status: 400 }
      )
    }

    // 3. Fire Orchestrator with the VERIFIED user.id
    const result = await orchestrate(user.id, event, payload)

    if (!result?.success) {
      return NextResponse.json(
        { error: result?.error || 'Agent failure.' },
        { status: 500 }
      )
    }

    return NextResponse.json(result)

  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Unknown server error'
    console.error('API Trigger Error:', error)
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
