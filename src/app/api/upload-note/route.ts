import { NextResponse } from 'next/server'
import { pipeline } from '@xenova/transformers'
import { createServerSupabase } from '@/lib/supabase/server'
import { orchestrate } from '@/lib/agents/orchestrator'

// Helper to chunk text
function chunkText(text: string, chunkSize: number = 400) {
    const words = text.split(/\s+/)
    const chunks = []
    for (let i = 0; i < words.length; i += chunkSize) {
        chunks.push(words.slice(i, i + chunkSize).join(' '))
    }
    return chunks
}

export async function POST(req: Request) {
    try {
        const supabase = await createServerSupabase()
        const { data: { user }, error: authError } = await supabase.auth.getUser()
        
        if (authError || !user) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
        }
        
        const userId = user.id
        const formData = await req.formData()
        const file = formData.get('file') as File
        const subjectId = formData.get('subject_id') as string
        
        if (!file || !subjectId) {
            return NextResponse.json({ error: 'Missing file or subject_id' }, { status: 400 })
        }

        const buffer = Buffer.from(await file.arrayBuffer())

        // Polyfill DOMMatrix for pdf.js inside pdf-parse
        if (typeof global !== 'undefined' && typeof global.DOMMatrix === 'undefined') {
            global.DOMMatrix = class DOMMatrix {} as any;
        }

        // Senior DEV Turbopack Bypass: Use pure Node.js require
        const { createRequire } = require('module')
        const nodeRequire = createRequire(process.cwd() + '/package.json')
        const pdfParseModule = nodeRequire('pdf-parse')
        
        // Use the new v2.4.5 API format
        const PDFParse = pdfParseModule.PDFParse || pdfParseModule.default?.PDFParse;
        if (!PDFParse) throw new Error("Could not find PDFParse class in pdf-parse module");

        const parser = new PDFParse({ data: buffer })
        const parsed = await parser.getText()
        const rawText = parsed.text

        // 1. Save note to DB
        const { data: note, error: noteError } = await supabase
            .from('notes')
            .insert({
                user_id: userId,
                subject_id: subjectId,
                title: file.name,
                raw_text: rawText,
            })
            .select()
            .single()
            
        if (noteError) throw noteError

        // 2. Chunk Text
        const chunks = chunkText(rawText)

        // 3. Generate Embeddings using local Transformers.js model
        const extractor = await pipeline('feature-extraction', 'Xenova/all-MiniLM-L6-v2', {
            quantized: false
        })

        const embeddingsPromises = chunks.map(async (chunk) => {
            const output = await extractor(chunk, { pooling: 'mean', normalize: true })
            return {
                note_id: note.id,
                chunk_text: chunk,
                embedding: Array.from(output.data) // 384-dimensional vector
            }
        })

        const noteChunksData = await Promise.all(embeddingsPromises)

        // 4. Insert chunks into Supabase pgvector
        const { error: chunkError } = await supabase
            .from('note_chunks')
            .insert(noteChunksData)

        if (chunkError) throw chunkError

        // 5. Trigger Orchestrator for Flashcard Generation (Background)
        // We don't await this to keep the upload response fast
        orchestrate(userId, 'note_uploaded', { note_id: note.id }).catch(err => {
            console.error('Failed to trigger orchestrator for flashcards:', err)
        })

        return NextResponse.json({ success: true, note_id: note.id, chunks_processed: chunks.length })
    } catch (error: any) {
        console.error("PDF Upload Error:", error)
        return NextResponse.json({ error: error.message }, { status: 500 })
    }
}
