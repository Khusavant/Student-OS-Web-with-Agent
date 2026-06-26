// ============================================================
// API Route — POST /api/agents/chat
// Conversational AI agent with memory, learning, and smart cleanup
// ============================================================
import { NextResponse } from 'next/server'
import { createServerSupabase } from '@/lib/supabase/server'
import { getGroqClient } from '@/lib/groq'

const MODEL = process.env.GROQ_MODEL || 'llama-3.1-8b-instant'

// Keywords that signal the user wants the agent to remember something
const REMEMBER_PATTERNS = [
  /remember\s+(this|that)/i,
  /don'?t forget/i,
  /keep\s+(this|that)\s+in\s+mind/i,
  /note\s+(this|that)\s+down/i,
  /save\s+(this|that)/i,
  /store\s+(this|that)/i,
]

// Keywords that signal a correction (for learning from mistakes)
const CORRECTION_PATTERNS = [
  /no,?\s+(that'?s|it'?s)\s+(wrong|incorrect|not right)/i,
  /actually,?\s+(it'?s|the answer is)/i,
  /you'?re\s+wrong/i,
  /that'?s\s+not\s+(correct|right|accurate)/i,
  /correct(ion)?:/i,
  /fix\s+this/i,
]

/**
 * Detect if the user wants the agent to remember something.
 * Returns the extracted memory content, or null.
 */
function detectRememberIntent(message: string): string | null {
  for (const pattern of REMEMBER_PATTERNS) {
    if (pattern.test(message)) {
      // Extract what to remember — everything after the trigger phrase
      const cleaned = message
        .replace(/^(hey|ok|please|can you|could you)\s*/i, '')
        .replace(REMEMBER_PATTERNS.find(p => p.test(message))!, '')
        .replace(/^[\s:,.\-—]+/, '')
        .trim()
      return cleaned || message
    }
  }
  return null
}

/**
 * Detect if the user is correcting the agent (learning signal).
 */
function detectCorrectionIntent(message: string): boolean {
  return CORRECTION_PATTERNS.some(p => p.test(message))
}

/**
 * Retrieve relevant memories for context injection.
 */
async function getMemoryContext(
  supabase: ReturnType<typeof import('@supabase/ssr').createServerClient>,
  userId: string
): Promise<string> {
  const { data: memories } = await supabase
    .from('memory_store')
    .select('key, value_text')
    .eq('user_id', userId)
    .in('key', ['user_memory', 'correction', 'study_style_preference', 'reminder'])
    .order('id', { ascending: false })
    .limit(20)

  if (!memories || memories.length === 0) return ''

  const grouped: Record<string, string[]> = {}
  for (const m of memories) {
    if (!grouped[m.key]) grouped[m.key] = []
    grouped[m.key].push(m.value_text)
  }

  let context = '\n--- AGENT MEMORY (use this context to personalize responses) ---\n'

  if (grouped.user_memory) {
    context += '\nThings the user asked me to remember:\n'
    context += grouped.user_memory.map(m => `• ${m}`).join('\n')
  }

  if (grouped.correction) {
    context += '\n\nPast corrections (LEARN from these — do NOT repeat these mistakes):\n'
    context += grouped.correction.map(m => `• ${m}`).join('\n')
  }

  if (grouped.study_style_preference) {
    context += `\n\nUser's study style: ${grouped.study_style_preference[0]}`
  }

  if (grouped.reminder) {
    context += '\n\nActive reminders:\n'
    context += grouped.reminder.slice(0, 5).map(m => `• ${m}`).join('\n')
  }

  context += '\n--- END MEMORY ---\n'
  return context
}

/**
 * Fetch recent chat history for conversational context.
 */
async function getChatHistory(
  supabase: ReturnType<typeof import('@supabase/ssr').createServerClient>,
  userId: string,
  limit: number = 10
): Promise<{ role: string; content: string }[]> {
  const { data: messages } = await supabase
    .from('chat_messages')
    .select('role, content')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(limit)

  if (!messages) return []
  return messages.reverse()
}

/**
 * Smart cleanup: Use LLM to identify and remove unimportant chat messages
 * when the chat history exceeds a threshold. Keeps messages marked as
 * important, corrections, and memory-related messages.
 */
async function smartCleanup(
  supabase: ReturnType<typeof import('@supabase/ssr').createServerClient>,
  userId: string
): Promise<void> {
  // Count total messages
  const { count } = await supabase
    .from('chat_messages')
    .select('*', { count: 'exact', head: true })
    .eq('user_id', userId)

  // Only cleanup if we have more than 50 messages
  if (!count || count <= 50) return

  // Fetch oldest messages (candidates for deletion)
  const { data: candidates } = await supabase
    .from('chat_messages')
    .select('id, role, content, is_important')
    .eq('user_id', userId)
    .eq('is_important', false)
    .order('created_at', { ascending: true })
    .limit(20)

  if (!candidates || candidates.length === 0) return

  // Use LLM to classify which messages are safe to delete
  const groq = getGroqClient()
  const messageList = candidates.map((m, i) => `[${i}] ${m.role}: ${m.content.substring(0, 100)}`).join('\n')

  const response = await groq.chat.completions.create({
    model: MODEL,
    messages: [
      {
        role: 'system',
        content: `You are a memory management system. Given a list of chat messages, identify which ones are SAFE TO DELETE (generic greetings, small talk, acknowledgements, repeated questions) and which should be KEPT (contains useful information, study-related content, preferences, corrections, or anything the user might refer back to).

Return ONLY a JSON array of indices that are safe to delete. Example: [0, 2, 5]
If none should be deleted, return an empty array: []`
      },
      { role: 'user', content: `Messages:\n${messageList}` }
    ],
    temperature: 0.1,
    response_format: { type: 'json_object' }
  })

  try {
    const content = response.choices[0]?.message?.content || '{"delete":[]}'
    const parsed = JSON.parse(content)
    const indicesToDelete: number[] = parsed.delete || parsed.indices || parsed || []

    if (Array.isArray(indicesToDelete) && indicesToDelete.length > 0) {
      const idsToDelete = indicesToDelete
        .filter(i => i >= 0 && i < candidates.length)
        .map(i => candidates[i].id)

      if (idsToDelete.length > 0) {
        await supabase
          .from('chat_messages')
          .delete()
          .in('id', idsToDelete)

        console.log(`[Smart Cleanup] Deleted ${idsToDelete.length} unimportant messages for user ${userId}`)
      }
    }
  } catch (e) {
    console.error('[Smart Cleanup] Failed to parse LLM response:', e)
  }
}

// ---- Main Handler ----

export async function POST(req: Request) {
  try {
    const supabase = await createServerSupabase()
    const { data: { user }, error: authError } = await supabase.auth.getUser()

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { message } = await req.json()
    if (!message || typeof message !== 'string') {
      return NextResponse.json({ error: 'Missing or invalid message' }, { status: 400 })
    }

    const userId = user.id
    let isImportant = false
    let memoryStored: string | null = null

    // 1. Check for "remember this" intent
    const memoryContent = detectRememberIntent(message)
    if (memoryContent) {
      isImportant = true
      await supabase.from('memory_store').insert({
        user_id: userId,
        key: 'user_memory',
        value_text: memoryContent,
      })
      memoryStored = memoryContent
    }

    // 2. Check for correction intent (learning from mistakes)
    const isCorrection = detectCorrectionIntent(message)
    if (isCorrection) {
      isImportant = true
      await supabase.from('memory_store').insert({
        user_id: userId,
        key: 'correction',
        value_text: message,
      })
    }

    // 3. Save user message to chat history
    await supabase.from('chat_messages').insert({
      user_id: userId,
      role: 'user',
      content: message,
      is_important: isImportant,
    })

    // 4. Build context: memories + chat history
    const [memoryContext, chatHistory] = await Promise.all([
      getMemoryContext(supabase, userId),
      getChatHistory(supabase, userId, 10),
    ])

    // 5. Fetch user profile for personalization
    const { data: profile } = await supabase
      .from('users')
      .select('name')
      .eq('id', userId)
      .single()

    const studentName = profile?.name || 'Student'

    // 6. Build system prompt
    const systemPrompt = `You are StudentOS Agent — a brilliant, friendly, and proactive AI academic mentor for ${studentName}. You are inspired by Google's Gemini agent architecture.

PERSONALITY:
- Warm, encouraging, but concise
- Proactive: suggest study techniques, remind about exams, offer to generate plans
- When corrected, acknowledge the mistake gracefully and learn from it
- Use emojis sparingly for warmth (🎯, 📚, ✅, 💡)

CAPABILITIES:
- Study planning and scheduling advice
- Subject-specific tutoring and explanations
- Flashcard-based revision strategies
- Exam preparation tips
- Motivational support and study habit coaching
- Memory: you can remember things the user asks you to remember

MEMORY INSTRUCTIONS:
- If the user says "remember this" or similar, confirm what you've stored
- Reference past memories naturally when relevant
- If the user corrects you, acknowledge the correction and explain you've learned from it
- Never repeat a mistake you've been corrected on before
${memoryContext}

RESPONSE RULES:
- Keep responses concise (2-4 sentences for simple questions, more for complex explanations)
- Use markdown formatting for structured responses
- If asked about something outside your scope, redirect to academic topics`

    // 7. Call LLM
    const groq = getGroqClient()
    const messages: { role: 'system' | 'user' | 'assistant'; content: string }[] = [
      { role: 'system', content: systemPrompt },
      ...chatHistory.map(m => ({
        role: m.role as 'user' | 'assistant',
        content: m.content,
      })),
      { role: 'user', content: message },
    ]

    const response = await groq.chat.completions.create({
      model: MODEL,
      messages,
      temperature: 0.4,
      max_tokens: 1024,
    })

    const reply = response.choices[0]?.message?.content || "I'm having trouble generating a response right now."

    // 8. Save assistant reply to chat history
    await supabase.from('chat_messages').insert({
      user_id: userId,
      role: 'assistant',
      content: reply,
      is_important: false,
    })

    // 9. Log agent activity
    await supabase.from('agent_logs').insert({
      user_id: userId,
      agent_name: 'Chat Agent',
      log_message: `Processed message: "${message.substring(0, 80)}..."${memoryStored ? ` | Stored memory: "${memoryStored.substring(0, 50)}"` : ''}${isCorrection ? ' | Learned from correction' : ''}`,
    })

    // 10. Trigger smart cleanup in background (don't await)
    smartCleanup(supabase, userId).catch(e =>
      console.error('[Smart Cleanup] Background error:', e)
    )

    return NextResponse.json({
      success: true,
      reply,
      memoryStored: memoryStored ? true : false,
      correctionLearned: isCorrection,
    })

  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Unknown error'
    console.error('Chat Agent Error:', error)
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
