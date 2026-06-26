import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

export async function POST(req: Request) {
    try {
        const token = req.headers.get('Authorization')?.split(' ')[1]
        const supabase = createClient(supabaseUrl || '', supabaseKey || '', {
            global: { headers: { Authorization: `Bearer ${token}` } }
        })

        const { userId, email, name, studyStyle, subjects } = await req.json()

        if (!userId || !email) {
            return NextResponse.json({ error: "Missing user ID or email" }, { status: 400 })
        }

        // 1. Update User Profile
        const { error: userError } = await supabase
            .from('users')
            .upsert({
                id: userId,
                email: email,
                name: name,
                onboarding_complete: true
            })
        
        if (userError) {
            return NextResponse.json({ error: "Users Table Error: " + JSON.stringify(userError) }, { status: 500 })
        }

        // 2. Save Study Style
        const { error: memoryError } = await supabase
            .from('memory_store')
            .insert({
                user_id: userId,
                key: 'study_style_preference',
                value_text: `User prefers ${studyStyle} learning style.`
            })

        if (memoryError) {
            return NextResponse.json({ error: "Memory Store Error: " + JSON.stringify(memoryError) }, { status: 500 })
        }

        // 3. Insert Subjects
        const validSubjects = subjects.filter((s: any) => s.name.trim() !== '')
        if (validSubjects.length > 0) {
            const { error: subjectsError } = await supabase
                .from('subjects')
                .insert(
                    validSubjects.map((s: any) => ({
                        user_id: userId,
                        name: s.name,
                        exam_date: s.exam_date || null,
                        priority: s.priority
                    }))
                )

            if (subjectsError) {
                return NextResponse.json({ error: "Subjects Table Error: " + JSON.stringify(subjectsError) }, { status: 500 })
            }
        }

        return NextResponse.json({ success: true })

    } catch (e: any) {
        return NextResponse.json({ error: "Server Error: " + e.message }, { status: 500 })
    }
}
