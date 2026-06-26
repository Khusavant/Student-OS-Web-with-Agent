import { NextResponse } from 'next/server'
import { createServerSupabase } from '@/lib/supabase/server'
import { getGroqClient } from '@/lib/groq'

export async function POST(req: Request) {
  try {
    const supabase = await createServerSupabase()
    const { data: { user }, error: authError } = await supabase.auth.getUser()
    
    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { noteId } = await req.json()
    if (!noteId) return NextResponse.json({ error: 'Missing noteId' }, { status: 400 })

    const { data: note } = await supabase.from('notes').select('raw_text, title').eq('id', noteId).single()
    if (!note) return NextResponse.json({ error: 'Note not found' }, { status: 404 })

    const groq = getGroqClient()
    const textChunk = note.raw_text.substring(0, 15000)

    const response = await groq.chat.completions.create({
      model: process.env.GROQ_MODEL || 'llama-3.1-8b-instant',
      messages: [
        { role: 'system', content: 'You are a study assistant. Generate a concise, bulleted summary of the core concepts in the provided text. Limit to 5-7 key points.' },
        { role: 'user', content: `Title: ${note.title}\n\nText:\n${textChunk}` }
      ],
      temperature: 0.3
    })

    const summary = response.choices[0]?.message?.content || 'No summary generated.'

    return NextResponse.json({ success: true, summary })
  } catch (error: any) {
    console.error("Summarize Error:", error)
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}
