// ============================================================
// Planner Agent — Generates daily study plans via Groq LLM
// ============================================================
import { z } from 'zod'
import { getGroqClient } from '@/lib/groq'
import { createServerSupabase } from '@/lib/supabase/server'
import { AGENT_CONFIG } from '@/lib/types'
import type { AgentResult, StudyTask } from '@/lib/types'

const createPlanSchema = (maxHours: number) => z.object({
  plan: z.array(z.object({
    subject_name: z.string().min(1),
    task_description: z.string().min(1),
    duration_hours: z.number().positive().max(maxHours),
  })).min(1).max(25),
})

// ---- Agent Entry Point ----
export async function runPlannerAgent(userId: string, targetHours: number = AGENT_CONFIG.maxStudyHours): Promise<AgentResult> {
  const supabase = await createServerSupabase()

  try {
    // 1. Fetch User Data (graceful fallback)
    const { data: user } = await supabase
      .from('users')
      .select('name')
      .eq('id', userId)
      .maybeSingle()

    const { data: subjects, error: subjectsError } = await supabase
      .from('subjects')
      .select('*')
      .eq('user_id', userId)

    if (subjectsError) {
      throw new Error('Database Error (Subjects): ' + subjectsError.message)
    }

    const { data: memory } = await supabase
      .from('memory_store')
      .select('key, value_text')
      .eq('user_id', userId)

    const studyStyle = memory?.find(m => m.key === 'study_style_preference')?.value_text || 'Standard'
    const reminders = memory?.filter(m => m.key === 'reminder').map(m => m.value_text) || []

    if (!subjects || subjects.length === 0) {
      return {
        success: false,
        error: 'No active subjects found. Please add subjects in the Onboarding screen first.',
      }
    }

    // 2. Format Context for LLM
    const today = new Date().toISOString().split('T')[0]
    const studentName = user?.name || 'Student'

    let context = `User Name: ${studentName}\n`
    context += `Study Style: ${studyStyle}\n\n`
    
    if (reminders.length > 0) {
      context += `USER REMINDERS (HIGH PRIORITY - MUST FOLLOW):\n`
      reminders.forEach((r, idx) => {
        context += `${idx + 1}. ${r}\n`
      })
      context += `\n`
    }

    context += `Active Subjects:\n`

    subjects.forEach((s: { name: string; priority: string; exam_date: string | null }) => {
      context += `- ${s.name} (Priority: ${s.priority})`
      if (s.exam_date) context += ` - Exam Date: ${s.exam_date}`
      context += `\n`
    })

    // 3. Call Groq LLM with proper system/user role separation
    //    This mitigates prompt injection via user-controlled data fields.
    const groq = getGroqClient()

    const systemPrompt = `You are an elite, empathetic academic mentor designing a master daily schedule for your student (${today}).
Allocate up to ${targetHours} hours across their highest priority subjects and upcoming exams.

CRITICAL INSTRUCTION: Design this schedule exactly as an expert mentor would. 
1. Use the Pomodoro or flow-state philosophy: interleave intense study blocks with proper breaks.
2. Mix short micro-breaks (e.g. 0.1h or 0.2h) to stretch/hydrate, and long recovery breaks (e.g. 0.5h or 1.0h) for meals or mental resets.
3. Write the "task_description" exactly like a supportive mentor speaking to their student (e.g., "Alright, let's dive into Calculus! Focus on practice problems from chapter 4. You've got this!").
4. When assigning a break, set "subject_name" strictly to "Break", and make the "task_description" a relaxing mentor tip (e.g., "Step away from the screen, grab some water, and rest your eyes.").

Respond ONLY with a valid JSON object. Do not include markdown formatting like \`\`\`json.
Schema:
{
  "plan": [
    {
      "subject_name": "string (e.g. 'Physics' or 'Break')",
      "task_description": "string (Mentor's encouraging instructions or break activity)",
      "duration_hours": 1.5
    }
  ]
}`

    const completion = await groq.chat.completions.create({
      model: AGENT_CONFIG.model,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: `<student_context>\n${context}\n</student_context>` },
      ],
      temperature: AGENT_CONFIG.temperature,
      response_format: { type: 'json_object' },
    })

    // 4. Parse and VALIDATE LLM output with Zod
    const content = completion.choices[0]?.message?.content
    let planData: StudyTask[]

    try {
      const parsed = JSON.parse(content || '{}')
      // Handle both direct array and wrapped object from LLM
      const normalized = Array.isArray(parsed)
        ? { plan: parsed }
        : { plan: parsed.plan || parsed.tasks || [] }

      const validated = createPlanSchema(targetHours).safeParse(normalized)

      if (!validated.success) {
        console.error('LLM output failed validation:', validated.error.format())
        throw new Error('LLM returned an invalid plan structure')
      }

      planData = validated.data.plan
    } catch (parseError) {
      if (parseError instanceof SyntaxError) {
        console.error('Failed to parse LLM JSON output:', content)
        throw new Error('Invalid LLM response format — not valid JSON')
      }
      throw parseError // Re-throw validation errors
    }

    // 5. Upsert to Database (prevents duplicate plans for the same day)
    //    Requires UNIQUE constraint on (user_id, week_start)
    const { error: upsertError } = await supabase.from('study_plans').upsert(
      {
        user_id: userId,
        week_start: today,
        plan_json: planData,
      },
      { onConflict: 'user_id,week_start' }
    )

    if (upsertError) throw upsertError

    // 6. Log the Action
    await supabase.from('agent_logs').insert({
      user_id: userId,
      agent_name: 'Planner Agent',
      log_message: `Successfully generated a new study plan for ${today} containing ${planData.length} tasks.`,
    })

    return { success: true, plan: planData }

  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Unknown planner error'
    console.error('Planner Agent Error:', error)

    // Wrap the logging call so it can't mask the real error
    try {
      const supabase = await createServerSupabase()
      await supabase.from('agent_logs').insert({
        user_id: userId,
        agent_name: 'Planner Agent',
        log_message: `Failed to generate plan: ${message}`,
      })
    } catch (logError) {
      console.error('Failed to write agent error log:', logError)
    }

    return { success: false, error: message }
  }
}
