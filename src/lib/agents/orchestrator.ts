// ============================================================
// Orchestrator — Routes trigger events to specialized agents
// ============================================================
import { runPlannerAgent } from './planner'
import { runFlashcardAgent } from './flashcards'
import { createServerSupabase } from '@/lib/supabase/server'
import type { AgentResult, OrchestratorEvent } from '@/lib/types'

export async function orchestrate(
  userId: string,
  triggerEvent: OrchestratorEvent | string,
  payload: Record<string, unknown> = {}
): Promise<AgentResult> {
  console.log(`[Orchestrator] Received trigger '${triggerEvent}' for user ${userId}`)

  try {
    switch (triggerEvent) {
      case 'generate_plan': {
        console.log(`[Orchestrator] Routing to Planner Agent...`)
        const maxStudyHours = payload.maxStudyHours ? Number(payload.maxStudyHours) : undefined
        return await runPlannerAgent(userId, maxStudyHours)
      }

      case 'daily_cron': {
        console.log(`[Orchestrator] Running daily autonomous tasks...`)

        // 1. Run Planner
        const planResult = await runPlannerAgent(userId)

        // 2. Generate Flashcards (stubbed — future agent)
        // const flashcardResult = await runFlashcardAgent(userId)

        // 3. Propagate sub-agent success/failure correctly
        return {
          success: planResult.success,
          plan: planResult.plan,
          error: planResult.error,
        }
      }

      case 'note_uploaded': {
        console.log(`[Orchestrator] Note uploaded. Extracting flashcards...`)
        const noteId = payload.note_id as string
        if (!noteId) return { success: false, error: 'Missing note_id payload' }
        return await runFlashcardAgent(userId, noteId)
      }

      default: {
        console.warn(`[Orchestrator] Unknown trigger: ${triggerEvent}`)
        return { success: false, error: 'Unknown trigger event.' }
      }
    }
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Unknown orchestrator error'
    console.error('[Orchestrator] Critical Error:', error)

    // Attempt to log critical failure — wrapped to avoid masking
    try {
      const supabase = await createServerSupabase()
      await supabase.from('agent_logs').insert({
        user_id: userId,
        agent_name: 'Orchestrator',
        log_message: `CRITICAL FAILURE on trigger ${triggerEvent}: ${message}`,
      })
    } catch (logError) {
      console.error('Could not write to agent_logs:', logError)
    }

    return { success: false, error: message }
  }
}
