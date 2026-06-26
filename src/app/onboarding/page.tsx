"use client"

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabase'
import { BookOpen, Calendar, Plus, Trash2, ArrowRight } from 'lucide-react'

type Subject = {
  name: string
  exam_date: string
  priority: 'low' | 'medium' | 'high'
}

const STUDY_STYLES = [
  { id: 'visual', label: 'Visual', icon: '👁️', description: 'Learn best with diagrams, charts, color-coding, and visual summaries' },
  { id: 'auditory', label: 'Auditory', icon: '🎧', description: 'Prefer lectures, discussions, podcasts, and reading material aloud' },
  { id: 'kinesthetic', label: 'Kinesthetic', icon: '✋', description: 'Hands-on practice, experiments, writing, and active problem-solving' },
]

export default function Onboarding() {
  const router = useRouter()
  const [step, setStep] = useState(1)
  const [loading, setLoading] = useState(false)
  const [userId, setUserId] = useState<string | null>(null)
  const [email, setEmail] = useState<string | null>(null)
  
  // Step 1 Data
  const [name, setName] = useState('')
  const [studyStyle, setStudyStyle] = useState('visual')

  // Step 2 Data
  const [subjects, setSubjects] = useState<Subject[]>([
    { name: '', exam_date: '', priority: 'medium' }
  ])

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      if (data.user) {
        setUserId(data.user.id)
        setEmail(data.user.email || null)
      } else {
        router.push('/auth/login')
      }
    })
  }, [router])

  const addSubject = () => {
    setSubjects([...subjects, { name: '', exam_date: '', priority: 'medium' }])
  }

  const removeSubject = (index: number) => {
    setSubjects(subjects.filter((_, i) => i !== index))
  }

  const handleSubjectChange = (index: number, field: keyof Subject, value: string) => {
    const newSubjects = [...subjects]
    newSubjects[index] = { ...newSubjects[index], [field]: value }
    setSubjects(newSubjects)
  }

  const handleComplete = async () => {
    if (!userId) return
    setLoading(true)

    try {
      const { data: sessionData } = await supabase.auth.getSession()
      const token = sessionData.session?.access_token

      const res = await fetch('/api/onboarding', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ userId, email, name, studyStyle, subjects })
      })

      if (!res.ok) {
        const errorData = await res.json()
        throw new Error(errorData.error || "Server responded with an error")
      }

      router.push('/dashboard')
    } catch (error: any) {
      const errorString = JSON.stringify(error, Object.getOwnPropertyNames(error))
      console.error("Onboarding failed:", errorString)
      alert(`Failed to save onboarding data. Error Details: ${errorString}`)
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-slate-950 flex justify-center items-center p-4">
      <div className="w-full max-w-2xl bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl overflow-hidden">
        
        {/* Progress Bar */}
        <div className="flex bg-slate-800 h-2 w-full">
          <div className={`bg-violet-600 h-full transition-all duration-500 ease-in-out ${step === 1 ? 'w-1/2' : 'w-full'}`} />
        </div>

        <div className="p-8">
          {step === 1 ? (
            <div className="space-y-6 fade-in">
              <div>
                <h1 className="text-3xl font-bold text-white mb-2">Welcome to StudentOS!</h1>
                <p className="text-slate-400">Let&apos;s set up your autonomous academic environment.</p>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-300 mb-2">What&apos;s your name?</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-4 py-3 text-white focus:outline-none focus:ring-2 focus:ring-violet-500"
                  placeholder="e.g. Alex"
                  required
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-300 mb-2">Primary Study Style</label>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {STUDY_STYLES.map((style) => (
                    <button
                      key={style.id}
                      onClick={() => setStudyStyle(style.id)}
                      className={`flex flex-col items-start text-left rounded-xl py-4 px-5 border transition-all ${
                        studyStyle === style.id
                          ? 'border-violet-500 bg-violet-500/10'
                          : 'border-slate-800 bg-slate-950 hover:border-slate-700'
                      }`}
                    >
                      <span className="text-2xl mb-2">{style.icon}</span>
                      <span className="font-bold text-white text-sm">{style.label}</span>
                      <span className="text-xs text-slate-400 mt-1 leading-relaxed">{style.description}</span>
                    </button>
                  ))}
                </div>
              </div>

              <button
                onClick={() => { if(name) setStep(2) }}
                disabled={!name}
                className="w-full mt-6 bg-violet-600 hover:bg-violet-700 disabled:opacity-50 text-white font-medium rounded-lg px-4 py-3 transition-colors flex items-center justify-center gap-2"
              >
                Next Step
                <ArrowRight className="w-5 h-5" />
              </button>
            </div>
          ) : (
            <div className="space-y-6 fade-in">
              <div>
                <h1 className="text-3xl font-bold text-white mb-2">Your Subjects</h1>
                <p className="text-slate-400">Add the courses you are taking this semester.</p>
              </div>

              <div className="space-y-4 max-h-[50vh] overflow-y-auto pr-2 custom-scrollbar">
                {subjects.map((subject, index) => (
                  <div key={index} className="bg-slate-950 p-4 rounded-xl border border-slate-800 flex flex-col md:flex-row gap-4 items-end">
                    <div className="w-full md:w-2/5">
                      <label className="block text-xs font-medium text-slate-500 mb-1">Subject Name</label>
                      <div className="relative">
                        <BookOpen className="w-4 h-4 text-slate-500 absolute left-3 top-3" />
                        <input
                          type="text"
                          value={subject.name}
                          onChange={(e) => handleSubjectChange(index, 'name', e.target.value)}
                          className="w-full bg-slate-900 border border-slate-800 rounded-lg pl-9 pr-3 py-2.5 text-white text-sm focus:outline-none focus:border-violet-500"
                          placeholder="e.g. Organic Chemistry"
                        />
                      </div>
                    </div>

                    <div className="w-full md:w-2/5">
                      <label className="block text-xs font-medium text-slate-500 mb-1">Exam Date (Optional)</label>
                      <div className="relative">
                        <Calendar className="w-4 h-4 text-slate-500 absolute left-3 top-3" />
                        <input
                          type="date"
                          value={subject.exam_date}
                          onChange={(e) => handleSubjectChange(index, 'exam_date', e.target.value)}
                          className="w-full bg-slate-900 border border-slate-800 rounded-lg pl-9 pr-3 py-2.5 text-white text-sm focus:outline-none focus:border-violet-500"
                        />
                      </div>
                    </div>

                    <div className="w-full md:w-[15%]">
                      <label className="block text-xs font-medium text-slate-500 mb-1">Priority</label>
                      <select
                        value={subject.priority}
                        onChange={(e) => handleSubjectChange(index, 'priority', e.target.value)}
                        className="w-full bg-slate-900 border border-slate-800 rounded-lg px-3 py-2.5 text-white text-sm focus:outline-none focus:border-violet-500"
                      >
                        <option value="low">Low</option>
                        <option value="medium">Med</option>
                        <option value="high">High</option>
                      </select>
                    </div>

                    {subjects.length > 1 && (
                      <button
                        onClick={() => removeSubject(index)}
                        className="p-2.5 mb-[1px] text-slate-500 hover:text-red-400 hover:bg-red-400/10 rounded-lg transition-colors"
                      >
                        <Trash2 className="w-5 h-5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>

              <button
                onClick={addSubject}
                className="w-full py-3 border border-dashed border-slate-700 hover:border-violet-500 hover:bg-violet-500/5 text-slate-400 hover:text-violet-400 rounded-xl transition-all flex items-center justify-center gap-2 font-medium"
              >
                <Plus className="w-5 h-5" />
                Add Another Subject
              </button>

              <div className="flex gap-3 mt-8">
                <button
                  onClick={() => setStep(1)}
                  className="px-6 py-3 bg-slate-800 hover:bg-slate-700 text-white font-medium rounded-lg transition-colors"
                >
                  Back
                </button>
                <button
                  onClick={handleComplete}
                  disabled={loading}
                  className="flex-1 bg-violet-600 hover:bg-violet-700 text-white font-medium rounded-lg px-4 py-3 transition-colors flex items-center justify-center gap-2"
                >
                  {loading ? 'Initializing Agent...' : 'Complete Setup & Launch Dashboard'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
