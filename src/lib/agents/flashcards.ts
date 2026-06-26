import { createServerSupabase } from '@/lib/supabase/server'
import { getGroqClient } from '@/lib/groq'
import type { AgentResult } from '@/lib/types'
import { z } from 'zod'

// Zod schema for flashcards
const flashcardSchema = z.object({
  flashcards: z.array(z.object({
    question: z.string(),
    answer: z.string(),
  })).min(1)
})

export async function runFlashcardAgent(userId: string, noteId: string): Promise<AgentResult> {
  const supabase = await createServerSupabase()
  console.log(`[Flashcard Agent] Triggered for user ${userId}, note ${noteId}`)

  try {
    // 1. Fetch the note text
    const { data: note, error: noteError } = await supabase
      .from('notes')
      .select('raw_text, title')
      .eq('id', noteId)
      .single()

    if (noteError || !note) {
      throw new Error('Note not found or could not be accessed')
    }

    const textChunk = note.raw_text.substring(0, 15000) // limit context window

    const systemPrompt = `You are a study assistant. Read the provided note text and generate exactly 5 high-quality flashcards to test the user's understanding of the material.
Output ONLY a valid JSON object matching this schema:
{
  "flashcards": [
    { "question": "...", "answer": "..." }
  ]
}`

    const groq = getGroqClient()
    const response = await groq.chat.completions.create({
      model: process.env.GROQ_MODEL || 'llama-3.1-8b-instant',
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: `Note Title: ${note.title}\n\nNote Text:\n${textChunk}` }
      ],
      temperature: 0.2,
      response_format: { type: 'json_object' }
    })

    const content = response.choices[0]?.message?.content
    if (!content) throw new Error('No output from LLM')

    const parsed = JSON.parse(content)
    const validated = flashcardSchema.parse(parsed)

    // Insert into Supabase
    const flashcardInserts = validated.flashcards.map(fc => ({
      user_id: userId,
      note_id: noteId,
      question: fc.question,
      answer: fc.answer
    }))

    const { error: insertError } = await supabase
      .from('flashcards')
      .insert(flashcardInserts)

    if (insertError) throw insertError

    await supabase.from('agent_logs').insert({
        user_id: userId,
        agent_name: 'Flashcard Agent',
        log_message: `Generated ${validated.flashcards.length} flashcards from "${note.title}".`,
    })

    return { success: true, message: `Successfully generated ${validated.flashcards.length} flashcards.` }

  } catch (error: any) {
    console.error('[Flashcard Agent] Error:', error)
    return { success: false, error: error.message || 'Unknown error during flashcard generation.' }
  }
}
