"use client"

import { useEffect, useState, useRef, useCallback } from 'react'
import { supabase } from '@/lib/supabase'
import { useRouter } from 'next/navigation'
import {
  BrainCircuit, CalendarCheck, Clock, ShieldAlert, Sparkles, LogOut,
  BookOpen, Plus, UploadCloud, CheckCircle, Brain, RefreshCw, X,
  Pencil, Trash2, Play, Pause, Send, Mic, MicOff, MessageSquare,
  LayoutDashboard, FileText, Activity, ChevronRight, Volume2, Bot
} from 'lucide-react'
import type { StudyTask, AgentAction, Subject, Flashcard, StudyPlan, MemoryEntry } from '@/lib/types'

// ---- Chat Types ----
interface ChatMessage {
  id?: string
  role: 'user' | 'assistant'
  content: string
  memoryStored?: boolean
  correctionLearned?: boolean
  timestamp?: Date
}

export default function Dashboard() {
  const router = useRouter()
  const [loading, setLoading] = useState(true)
  const [userName, setUserName] = useState<string>('')
  const [userId, setUserId] = useState<string>('')

  // Data State
  const [subjects, setSubjects] = useState<Subject[]>([])
  const [upcomingExamsCount, setUpcomingExamsCount] = useState(0)
  const [pendingActions, setPendingActions] = useState<AgentAction[]>([])
  const [todayPlan, setTodayPlan] = useState<StudyPlan | null>(null)
  const [dailyTarget, setDailyTarget] = useState(4.5)

  useEffect(() => {
    const saved = localStorage.getItem('dailyTarget')
    if (saved) setDailyTarget(Number(saved))
  }, [])

  // Subject Modal State
  const [showSubjectModal, setShowSubjectModal] = useState(false)
  const [newSubName, setNewSubName] = useState('')
  const [newSubPriority, setNewSubPriority] = useState('medium')
  const [newSubDate, setNewSubDate] = useState('')
  const [showExamsModal, setShowExamsModal] = useState(false)

  // Reminders State
  const [reminders, setReminders] = useState<MemoryEntry[]>([])
  const [newReminder, setNewReminder] = useState('')

  // Timer State
  const [activeTaskIndex, setActiveTaskIndex] = useState<number | null>(null)
  const [timerRunning, setTimerRunning] = useState(false)
  const [taskTimesRemaining, setTaskTimesRemaining] = useState<{[index: number]: number}>({})

  // Uploader State
  const [isUploading, setIsUploading] = useState(false)
  const [uploadSubject, setUploadSubject] = useState('')
  const [uploadSuccess, setUploadSuccess] = useState('')
  const [summary, setSummary] = useState('')
  const fileInputRef = useRef<HTMLInputElement>(null)

  // Flashcards State
  const [flashcards, setFlashcards] = useState<Flashcard[]>([])
  const [currentCardIndex, setCurrentCardIndex] = useState(0)
  const [showAnswer, setShowAnswer] = useState(false)

  // Chat State
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([])
  const [chatInput, setChatInput] = useState('')
  const [chatLoading, setChatLoading] = useState(false)
  const [isListening, setIsListening] = useState(false)
  const [showChat, setShowChat] = useState(false)
  const chatEndRef = useRef<HTMLDivElement>(null)
  const recognitionRef = useRef<any>(null)

  // Agent Logs State
  const [agentLogs, setAgentLogs] = useState<any[]>([])
  const [showLogs, setShowLogs] = useState(false)

  // Sidebar state
  const [activeNav, setActiveNav] = useState('dashboard')

  // ---- Load Dashboard Data ----
  const loadDashboard = useCallback(async () => {
    const { data: { user } } = await supabase.auth.getUser()

    if (!user) {
      router.push('/auth/login')
      return
    }
    setUserId(user.id)

    const { data: profile } = await supabase.from('users').select('name, onboarding_complete').eq('id', user.id).single()

    if (!profile || !profile.onboarding_complete) {
      router.push('/onboarding')
      return
    }

    setUserName(profile?.name || 'Student')

    // Fetch Subjects
    const { data: subData } = await supabase.from('subjects').select('*').eq('user_id', user.id)
    setSubjects(subData || [])

    const today = new Date().toISOString().split('T')[0]
    setUpcomingExamsCount(subData?.filter(s => s.exam_date && s.exam_date >= today).length || 0)

    // Fetch Actions
    const { data: actions } = await supabase.from('agent_actions').select('*').eq('user_id', user.id).eq('status', 'pending')
    setPendingActions((actions as AgentAction[]) || [])

    // Fetch Plan
    const { data: plan } = await supabase.from('study_plans').select('*').eq('user_id', user.id).gte('week_start', today).order('created_at', { ascending: false }).limit(1).single()
    setTodayPlan(plan || null)

    // Fetch Flashcards
    const { data: cards } = await supabase.from('flashcards').select('*').eq('user_id', user.id)
    setFlashcards(cards || [])

    // Fetch Reminders
    const { data: mems } = await supabase.from('memory_store').select('*').eq('user_id', user.id).eq('key', 'reminder').order('id', { ascending: false })
    setReminders(mems || [])

    // Fetch Chat History
    const { data: chatData } = await supabase.from('chat_messages').select('*').eq('user_id', user.id).order('created_at', { ascending: true }).limit(50)
    if (chatData) {
      setChatMessages(chatData.map(m => ({ id: m.id, role: m.role, content: m.content })))
    }

    // Fetch Agent Logs
    const { data: logs } = await supabase.from('agent_logs').select('*').eq('user_id', user.id).order('created_at', { ascending: false }).limit(20)
    setAgentLogs(logs || [])

    setLoading(false)
  }, [router])

  useEffect(() => {
    loadDashboard()
  }, [loadDashboard])

  // ---- Actions ----
  const approveAction = async (actionId: string) => {
    await supabase.from('agent_actions').update({ status: 'approved', user_approved: true }).eq('id', actionId)
    setPendingActions(prev => prev.filter(a => a.id !== actionId))
  }

  const rejectAction = async (actionId: string) => {
    await supabase.from('agent_actions').update({ status: 'rejected', user_approved: false }).eq('id', actionId)
    setPendingActions(prev => prev.filter(a => a.id !== actionId))
  }

  const handleLogout = async () => {
    await supabase.auth.signOut()
    document.cookie = 'sb-access-token=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;'
    router.push('/auth/login')
  }

  const generatePlan = async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/agents/trigger', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ event: 'generate_plan', payload: { maxStudyHours: dailyTarget } })
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Failed to generate plan')
      if (data.plan) {
        const today = new Date().toISOString().split('T')[0]
        const { data: planRow } = await supabase.from('study_plans').select('*').eq('user_id', userId).gte('week_start', today).order('created_at', { ascending: false }).limit(1).single()
        if (planRow) {
          setTodayPlan(planRow)
        } else {
          setTodayPlan({ id: 'temp', user_id: userId, week_start: new Date().toISOString(), created_at: new Date().toISOString(), plan_json: data.plan })
        }
      }
    } catch (err: any) {
      alert('Agent failed: ' + err.message)
    } finally {
      setLoading(false)
    }
  }

  const handleAddSubject = async () => {
    if (!newSubName) return
    const { data } = await supabase.from('subjects').insert({
      user_id: userId,
      name: newSubName,
      priority: newSubPriority,
      exam_date: newSubDate || null
    }).select().single()

    if (data) setSubjects([...subjects, data])
    setShowSubjectModal(false)
    setNewSubName('')
    setNewSubDate('')
  }

  const handleDeleteSubject = async (subjectId: string) => {
    if (!confirm('Delete this subject? This cannot be undone.')) return
    await supabase.from('subjects').delete().eq('id', subjectId)
    setSubjects(prev => prev.filter(s => s.id !== subjectId))
  }

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!fileInputRef.current?.files?.[0] || !uploadSubject) return
    setIsUploading(true)
    setUploadSuccess('')
    setSummary('')

    const file = fileInputRef.current.files[0]
    const formData = new FormData()
    formData.append('file', file)
    formData.append('subject_id', uploadSubject)

    try {
      const upRes = await fetch('/api/upload-note', { method: 'POST', body: formData })
      const upData = await upRes.json()
      if (!upRes.ok) throw new Error(upData.error)

      setUploadSuccess(`✅ Note uploaded — ${upData.chunks_processed} chunks indexed`)

      const sumRes = await fetch('/api/agents/summarize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ noteId: upData.note_id })
      })
      const sumData = await sumRes.json()
      if (sumRes.ok) setSummary(sumData.summary)

      setTimeout(loadDashboard, 5000)
    } catch (err: any) {
      alert(err.message)
    } finally {
      setIsUploading(false)
    }
  }

  const toggleTaskCompletion = async (taskIndex: number) => {
    if (!todayPlan) return
    const updatedPlanJson = [...todayPlan.plan_json]
    updatedPlanJson[taskIndex].completed = !updatedPlanJson[taskIndex].completed

    if (activeTaskIndex === taskIndex) {
      setTimerRunning(false)
      setActiveTaskIndex(null)
      updatedPlanJson[taskIndex].time_remaining_seconds = taskTimesRemaining[taskIndex]
    } else if (taskTimesRemaining[taskIndex] !== undefined) {
      updatedPlanJson[taskIndex].time_remaining_seconds = taskTimesRemaining[taskIndex]
    }

    setTodayPlan({ ...todayPlan, plan_json: updatedPlanJson })
    await supabase.from('study_plans').update({ plan_json: updatedPlanJson }).eq('id', todayPlan.id)
  }

  const editTaskDuration = async (taskIndex: number) => {
    if (!todayPlan) return
    const newHours = prompt('Enter new duration in hours:', todayPlan.plan_json[taskIndex].duration_hours.toString())
    if (!newHours || isNaN(Number(newHours))) return
    const updatedPlanJson = [...todayPlan.plan_json]
    updatedPlanJson[taskIndex].duration_hours = Number(newHours)
    setTodayPlan({ ...todayPlan, plan_json: updatedPlanJson })
    await supabase.from('study_plans').update({ plan_json: updatedPlanJson }).eq('id', todayPlan.id)
  }

  const removeTask = async (taskIndex: number) => {
    if (!todayPlan) return
    if (!confirm('Remove this task?')) return
    const updatedPlanJson = todayPlan.plan_json.filter((_, i) => i !== taskIndex)
    setTodayPlan({ ...todayPlan, plan_json: updatedPlanJson })
    await supabase.from('study_plans').update({ plan_json: updatedPlanJson }).eq('id', todayPlan.id)
  }

  const totalPlannedHours = todayPlan?.plan_json?.reduce((sum, task) => sum + (task.duration_hours || 0), 0) || 0
  const studiedHours = todayPlan?.plan_json?.filter(t => t.completed).reduce((sum, task) => sum + (task.duration_hours || 0), 0) || 0
  const completionPercent = totalPlannedHours > 0 ? Math.round((studiedHours / totalPlannedHours) * 100) : 0

  const handleEditDailyTarget = () => {
    const t = prompt('Set your target study hours for today:', dailyTarget.toString())
    if (t && !isNaN(Number(t)) && Number(t) > 0) {
      setDailyTarget(Number(t))
      localStorage.setItem('dailyTarget', t)
    }
  }

  const handleAddReminder = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newReminder.trim() || !userId) return
    const { data } = await supabase.from('memory_store').insert({ user_id: userId, key: 'reminder', value_text: newReminder.trim() }).select().single()
    if (data) setReminders([data, ...reminders])
    setNewReminder('')
  }

  const handleDeleteReminder = async (id: string) => {
    await supabase.from('memory_store').delete().eq('id', id)
    setReminders(prev => prev.filter(r => (r as any).id !== id))
  }

  // ---- Timer Logic ----
  useEffect(() => {
    let interval: NodeJS.Timeout
    if (timerRunning && activeTaskIndex !== null) {
      interval = setInterval(() => {
        setTaskTimesRemaining(prev => {
          const current = prev[activeTaskIndex]
          if (current <= 1) {
            setTimerRunning(false)
            return { ...prev, [activeTaskIndex]: 0 }
          }
          return { ...prev, [activeTaskIndex]: current - 1 }
        })
      }, 1000)
    }
    return () => clearInterval(interval)
  }, [timerRunning, activeTaskIndex])

  const handleToggleTimer = async (index: number, durationHours: number) => {
    if (activeTaskIndex === index) {
      setTimerRunning(!timerRunning)
      if (todayPlan) {
        const updatedPlanJson = [...todayPlan.plan_json]
        updatedPlanJson[index].time_remaining_seconds = taskTimesRemaining[index]
        setTodayPlan({ ...todayPlan, plan_json: updatedPlanJson })
        await supabase.from('study_plans').update({ plan_json: updatedPlanJson }).eq('id', todayPlan.id)
      }
    } else {
      if (activeTaskIndex !== null && todayPlan) {
        const updatedPlanJson = [...todayPlan.plan_json]
        updatedPlanJson[activeTaskIndex].time_remaining_seconds = taskTimesRemaining[activeTaskIndex]
        setTodayPlan({ ...todayPlan, plan_json: updatedPlanJson })
        await supabase.from('study_plans').update({ plan_json: updatedPlanJson }).eq('id', todayPlan.id)
      }
      setActiveTaskIndex(index)
      setTimerRunning(true)
      if (taskTimesRemaining[index] === undefined) {
        const initialTime = todayPlan?.plan_json[index]?.time_remaining_seconds !== undefined ? todayPlan.plan_json[index].time_remaining_seconds : Math.floor(durationHours * 3600)
        setTaskTimesRemaining(prev => ({...prev, [index]: initialTime}))
      }
    }
  }

  const formatTime = (totalSeconds: number) => {
    const h = Math.floor(totalSeconds / 3600)
    const m = Math.floor((totalSeconds % 3600) / 60)
    const s = totalSeconds % 60
    if (h > 0) return `${h}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`
  }

  // ---- Chat Logic ----
  const sendChatMessage = async (text?: string) => {
    const msg = text || chatInput.trim()
    if (!msg) return
    setChatInput('')

    const userMsg: ChatMessage = { role: 'user', content: msg, timestamp: new Date() }
    setChatMessages(prev => [...prev, userMsg])
    setChatLoading(true)

    try {
      const res = await fetch('/api/agents/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: msg })
      })
      const data = await res.json()

      if (!res.ok) throw new Error(data.error)

      const assistantMsg: ChatMessage = {
        role: 'assistant',
        content: data.reply,
        memoryStored: data.memoryStored,
        correctionLearned: data.correctionLearned,
        timestamp: new Date()
      }
      setChatMessages(prev => [...prev, assistantMsg])
    } catch (err: any) {
      setChatMessages(prev => [...prev, { role: 'assistant', content: `⚠️ Error: ${err.message}`, timestamp: new Date() }])
    } finally {
      setChatLoading(false)
    }
  }

  // Auto-scroll chat
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [chatMessages])

  // ---- Voice Input (Web Speech API) ----
  const toggleVoiceInput = () => {
    if (!('webkitSpeechRecognition' in window) && !('SpeechRecognition' in window)) {
      alert('Voice input is not supported in this browser. Try Chrome.')
      return
    }

    if (isListening) {
      recognitionRef.current?.stop()
      setIsListening(false)
      return
    }

    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
    const recognition = new SpeechRecognition()
    recognition.continuous = false
    recognition.interimResults = false
    recognition.lang = 'en-US'

    recognition.onstart = () => setIsListening(true)
    recognition.onresult = (event: any) => {
      const transcript = event.results[0][0].transcript
      setChatInput(transcript)
      // Auto-send voice messages
      setTimeout(() => sendChatMessage(transcript), 100)
    }
    recognition.onerror = () => setIsListening(false)
    recognition.onend = () => setIsListening(false)

    recognitionRef.current = recognition
    recognition.start()
  }

  // ---- Loading Screen ----
  if (loading && !todayPlan) {
    return (
      <div className="min-h-screen bg-[#0a0612] flex justify-center items-center">
        <div className="flex flex-col items-center gap-4">
          <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-violet-500"></div>
          <p className="text-violet-300 text-sm animate-pulse">Loading StudentOS...</p>
        </div>
      </div>
    )
  }

  // ---- Render ----
  return (
    <div className="min-h-screen bg-[#0a0612] text-slate-300 flex font-sans selection:bg-violet-500/30">

      {/* ═══════ SIDEBAR ═══════ */}
      <aside className="glass-sidebar w-64 min-h-screen flex flex-col py-6 px-4 shrink-0 sticky top-0 h-screen overflow-y-auto">
        {/* Logo */}
        <div className="flex items-center gap-3 px-2 mb-8">
          <div className="bg-gradient-to-br from-violet-500 to-purple-600 p-2 rounded-xl shadow-lg shadow-violet-500/20">
            <BrainCircuit className="w-5 h-5 text-white" />
          </div>
          <span className="font-bold text-white text-lg tracking-tight">StudentOS</span>
        </div>

        {/* Nav Links */}
        <nav className="flex-1 space-y-1">
          {[
            { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
            { id: 'subjects', label: 'My Subjects', icon: BookOpen },
            { id: 'notes', label: 'Notes & PDFs', icon: FileText },
            { id: 'logs', label: 'Agent Logs', icon: Activity },
          ].map(item => (
            <button
              key={item.id}
              onClick={() => { setActiveNav(item.id); if (item.id === 'logs') setShowLogs(true) }}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all ${
                activeNav === item.id
                  ? 'bg-violet-500/15 text-violet-300 border border-violet-500/20'
                  : 'text-slate-400 hover:text-white hover:bg-white/5'
              }`}
            >
              <item.icon className="w-4 h-4" />
              {item.label}
            </button>
          ))}
        </nav>

        {/* Subject List in Sidebar */}
        <div className="mt-4 pt-4 border-t border-white/5">
          <div className="flex items-center justify-between px-2 mb-2">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Subjects</span>
            <button onClick={() => setShowSubjectModal(true)} className="text-violet-400 hover:text-violet-300 transition-colors">
              <Plus className="w-4 h-4" />
            </button>
          </div>
          <div className="space-y-1">
            {subjects.map(s => (
              <div key={s.id} className="flex items-center justify-between px-3 py-2 rounded-lg text-sm text-slate-400 hover:bg-white/5 group transition-all">
                <div className="flex items-center gap-2">
                  <div className={`w-2 h-2 rounded-full ${s.priority === 'high' ? 'bg-red-400' : s.priority === 'medium' ? 'bg-amber-400' : 'bg-emerald-400'}`} />
                  <span className="truncate">{s.name}</span>
                </div>
                <button onClick={() => handleDeleteSubject(s.id)} className="opacity-0 group-hover:opacity-100 text-slate-600 hover:text-red-400 transition-all">
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            ))}
            {subjects.length === 0 && <p className="text-xs text-slate-600 px-3">No subjects yet</p>}
          </div>
        </div>

        {/* Sign Out */}
        <button onClick={handleLogout} className="mt-6 flex items-center gap-2 px-3 py-2.5 text-sm text-slate-500 hover:text-white hover:bg-white/5 rounded-xl transition-all">
          <LogOut className="w-4 h-4" />
          Sign Out
        </button>
      </aside>

      {/* ═══════ MAIN CONTENT ═══════ */}
      <main className="flex-1 p-6 lg:p-8 overflow-y-auto">

        {/* ── Header ── */}
        <section className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
          <div>
            <h1 className="text-2xl font-bold text-white tracking-tight">Welcome back, {userName} 👋</h1>
            <p className="text-sm text-slate-400 mt-1">Ready for a productive session.</p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <div className="glass-card flex items-center gap-4 px-4 py-2 text-sm">
              <div className="flex items-center gap-2 text-slate-300">
                <BookOpen className="w-4 h-4 text-violet-400" />
                <span className="font-medium text-white">{subjects.length}</span> Active
              </div>
              <div className="w-px h-4 bg-white/10" />
              <div className="flex items-center gap-2 text-slate-300 cursor-pointer hover:text-white transition-colors" onClick={handleEditDailyTarget}>
                <Clock className="w-4 h-4 text-violet-400" />
                <span className="font-medium text-white">{studiedHours.toFixed(1)} <span className="text-slate-500 font-normal">/ {totalPlannedHours.toFixed(1)}h</span></span>
              </div>
              <div className="w-px h-4 bg-white/10" />
              <div className="flex items-center gap-2 text-slate-300 cursor-pointer hover:text-white transition-colors" onClick={() => setShowExamsModal(true)}>
                <CalendarCheck className="w-4 h-4 text-violet-400" />
                <span className="font-medium text-white">{upcomingExamsCount}</span> Exams
              </div>
            </div>
            <button onClick={generatePlan} className="bg-gradient-to-r from-violet-600 to-purple-600 hover:from-violet-500 hover:to-purple-500 text-white px-5 py-2 rounded-xl text-sm font-medium transition-all shadow-lg shadow-violet-500/20 flex items-center gap-2">
              <Sparkles className="w-3.5 h-3.5" /> New Plan
            </button>
          </div>
        </section>

        {/* ── Stat Cards Row ── */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
          <div className="stat-card glass-card p-5 cursor-pointer" onClick={() => setShowSubjectModal(true)}>
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <div className="bg-violet-500/10 p-2 rounded-lg"><BookOpen className="w-4 h-4 text-violet-400" /></div>
                <span className="text-sm font-medium text-slate-300">Subjects</span>
              </div>
              <span className="text-xs px-2 py-0.5 bg-violet-500/10 text-violet-400 rounded-full font-medium flex items-center gap-1 cursor-pointer hover:bg-violet-500/20 transition-colors">
                <Plus className="w-3 h-3" /> Create
              </span>
            </div>
            <p className="text-3xl font-bold text-white">{subjects.length}</p>
          </div>
          <div className="stat-card glass-card p-5">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <div className="bg-purple-500/10 p-2 rounded-lg"><Sparkles className="w-4 h-4 text-purple-400" /></div>
                <span className="text-sm font-medium text-slate-300">Today&apos;s Progress</span>
              </div>
              <span className="text-xs text-slate-500 font-medium">{completionPercent}%</span>
            </div>
            <div className="w-full bg-white/5 rounded-full h-2 mb-2">
              <div className="bg-gradient-to-r from-violet-500 to-purple-500 h-2 rounded-full transition-all duration-500" style={{ width: `${completionPercent}%` }} />
            </div>
            <p className="text-sm text-slate-400">{studiedHours.toFixed(1)}h of {totalPlannedHours.toFixed(1)}h studied</p>
          </div>
          <div className="stat-card glass-card p-5">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <div className="bg-amber-500/10 p-2 rounded-lg"><ShieldAlert className="w-4 h-4 text-amber-400" /></div>
                <span className="text-sm font-medium text-slate-300">Pending</span>
              </div>
            </div>
            <p className="text-3xl font-bold text-white">{pendingActions.length}</p>
            <p className="text-sm text-slate-500 mt-1">Agent actions awaiting approval</p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* ═══════ LEFT COLUMN: Study Plan + Chat ═══════ */}
          <div className="lg:col-span-2 space-y-6">

            {/* Today's Focus */}
            <div className="glass-card overflow-hidden">
              <div className="border-b border-white/5 p-4 flex justify-between items-center">
                <h2 className="text-sm font-semibold text-white flex items-center gap-2">
                  <div className="w-2 h-2 rounded-full bg-violet-500 animate-pulse" /> Today&apos;s Focus
                </h2>
                {todayPlan && (
                  <span className="text-xs text-slate-500">{todayPlan.plan_json?.filter(t => t.completed).length || 0}/{todayPlan.plan_json?.length || 0} done</span>
                )}
              </div>
              <div className="p-5">
                {todayPlan && todayPlan.plan_json?.length > 0 ? (
                  <div className="space-y-3">
                    {todayPlan.plan_json.map((task: StudyTask, i: number) => {
                      const timeRemaining = taskTimesRemaining[i] !== undefined ? taskTimesRemaining[i] : (task.time_remaining_seconds !== undefined ? task.time_remaining_seconds : Math.floor(task.duration_hours * 3600))
                      const isThisTimerRunning = activeTaskIndex === i && timerRunning

                      return (
                        <div key={i} className={`p-4 rounded-xl border transition-all duration-300 ${
                          task.completed
                            ? 'bg-emerald-500/5 border-emerald-500/20 opacity-70'
                            : isThisTimerRunning
                              ? 'bg-violet-500/5 border-violet-500/30 shadow-lg shadow-violet-500/5'
                              : 'bg-white/[0.02] border-white/5 hover:border-white/10'
                        }`}>
                          <div className="flex justify-between items-start mb-1.5">
                            <h4 className={`text-sm font-semibold flex items-center gap-2 ${task.completed ? 'text-slate-400 line-through' : 'text-white'}`}>
                              <span className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0 ${task.completed ? 'bg-emerald-500 text-white' : 'border border-white/20 text-slate-500'}`}>
                                {task.completed ? <CheckCircle className="w-3 h-3" /> : i + 1}
                              </span>
                              {task.subject_name}
                              {isThisTimerRunning && !task.completed && <span className="flex h-1.5 w-1.5 relative"><span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-violet-400 opacity-75"></span><span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-violet-500"></span></span>}
                            </h4>
                            <span className={`text-xs font-medium ${task.completed ? 'text-slate-500' : 'text-slate-400'}`}>{task.duration_hours}h</span>
                          </div>
                          <p className={`text-xs mb-3 leading-relaxed pl-7 ${task.completed ? 'text-slate-500 line-through' : 'text-slate-400'}`}>{task.task_description}</p>

                          <div className="flex items-center gap-2 pl-7">
                            {!task.completed && (
                              <button onClick={() => handleToggleTimer(i, task.duration_hours)} className={`px-2.5 py-1.5 rounded-lg border transition-colors flex items-center gap-1.5 font-mono text-[10px] font-semibold ${isThisTimerRunning ? 'bg-violet-500/10 text-violet-300 border-violet-500/20' : 'bg-white/5 text-slate-300 border-white/10 hover:bg-white/10'}`}>
                                {isThisTimerRunning ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />} {formatTime(timeRemaining)}
                              </button>
                            )}
                            <button onClick={() => toggleTaskCompletion(i)} className={`flex-1 py-1.5 rounded-lg text-[10px] font-semibold border transition-colors flex items-center justify-center gap-1 ${task.completed ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400' : 'bg-white/5 border-white/10 text-slate-300 hover:text-white hover:bg-white/10'}`}>
                              {task.completed ? '✓ Completed' : 'Mark Done'}
                            </button>
                            <button onClick={() => editTaskDuration(i)} className="p-1.5 rounded-lg border border-white/10 text-slate-500 hover:text-white hover:bg-white/5 transition-colors"><Pencil className="w-3 h-3" /></button>
                            <button onClick={() => removeTask(i)} className="p-1.5 rounded-lg border border-white/10 text-slate-500 hover:text-red-400 hover:bg-white/5 transition-colors"><Trash2 className="w-3 h-3" /></button>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                ) : (
                  <div className="text-center py-8">
                    <Sparkles className="w-8 h-8 text-slate-600 mx-auto mb-3" />
                    <p className="text-slate-500 text-sm">No plan generated for today.</p>
                    <button onClick={generatePlan} className="mt-3 text-xs text-violet-400 hover:text-violet-300 transition-colors">Click &quot;New Plan&quot; to get started →</button>
                  </div>
                )}
              </div>
            </div>

            {/* ═══════ AGENT CHAT SECTION ═══════ */}
            <div className="glass-card overflow-hidden">
              <div className="border-b border-white/5 p-4 flex items-center justify-between cursor-pointer" onClick={() => setShowChat(!showChat)}>
                <div className="flex items-center gap-2">
                  <div className="bg-gradient-to-br from-violet-500 to-purple-500 p-1.5 rounded-lg"><Bot className="w-4 h-4 text-white" /></div>
                  <h2 className="text-sm font-semibold text-white">Agent Chat</h2>
                  <span className="text-[10px] px-2 py-0.5 bg-emerald-500/10 text-emerald-400 rounded-full font-medium">AI + Voice</span>
                </div>
                <ChevronRight className={`w-4 h-4 text-slate-500 transition-transform ${showChat ? 'rotate-90' : ''}`} />
              </div>

              {showChat && (
                <div className="flex flex-col h-[400px]">
                  {/* Messages */}
                  <div className="flex-1 overflow-y-auto p-4 space-y-3 custom-scrollbar">
                    {chatMessages.length === 0 && (
                      <div className="text-center py-8">
                        <Bot className="w-10 h-10 text-violet-500/30 mx-auto mb-3" />
                        <p className="text-slate-500 text-sm">Start chatting with your AI mentor!</p>
                        <p className="text-slate-600 text-xs mt-1">Try: &quot;Remember that my exam is on July 15th&quot;</p>
                      </div>
                    )}
                    {chatMessages.map((msg, i) => (
                      <div key={i} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                        <div className={`max-w-[80%] px-4 py-2.5 rounded-2xl text-sm leading-relaxed ${
                          msg.role === 'user'
                            ? 'bg-violet-600/20 text-violet-100 border border-violet-500/20 rounded-br-md'
                            : 'bg-white/[0.04] text-slate-300 border border-white/5 rounded-bl-md'
                        }`}>
                          <p className="whitespace-pre-wrap">{msg.content}</p>
                          {msg.memoryStored && (
                            <p className="text-[10px] text-emerald-400 mt-1 flex items-center gap-1"><Brain className="w-3 h-3" /> Stored in memory</p>
                          )}
                          {msg.correctionLearned && (
                            <p className="text-[10px] text-amber-400 mt-1 flex items-center gap-1"><Sparkles className="w-3 h-3" /> Learned from correction</p>
                          )}
                        </div>
                      </div>
                    ))}
                    {chatLoading && (
                      <div className="flex justify-start">
                        <div className="bg-white/[0.04] border border-white/5 px-4 py-3 rounded-2xl rounded-bl-md">
                          <div className="flex gap-1">
                            <span className="w-2 h-2 bg-violet-400 rounded-full animate-bounce" style={{ animationDelay: '0ms' }}></span>
                            <span className="w-2 h-2 bg-violet-400 rounded-full animate-bounce" style={{ animationDelay: '150ms' }}></span>
                            <span className="w-2 h-2 bg-violet-400 rounded-full animate-bounce" style={{ animationDelay: '300ms' }}></span>
                          </div>
                        </div>
                      </div>
                    )}
                    <div ref={chatEndRef} />
                  </div>

                  {/* Chat Input */}
                  <div className="p-3 border-t border-white/5">
                    <form onSubmit={(e) => { e.preventDefault(); sendChatMessage() }} className="flex gap-2">
                      <input
                        type="text"
                        value={chatInput}
                        onChange={e => setChatInput(e.target.value)}
                        placeholder="Ask your AI mentor anything..."
                        className="flex-1 bg-white/[0.03] border border-white/10 rounded-xl px-4 py-2.5 text-sm text-white placeholder:text-slate-500 outline-none focus:border-violet-500/50 focus:ring-1 focus:ring-violet-500/20 transition-all"
                      />
                      <button
                        type="button"
                        onClick={toggleVoiceInput}
                        className={`p-2.5 rounded-xl border transition-all ${isListening ? 'bg-red-500/20 border-red-500/30 text-red-400 animate-pulse' : 'bg-white/5 border-white/10 text-slate-400 hover:text-white hover:bg-white/10'}`}
                        title={isListening ? 'Stop listening' : 'Voice input'}
                      >
                        {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                      </button>
                      <button
                        type="submit"
                        disabled={chatLoading || !chatInput.trim()}
                        className="p-2.5 bg-gradient-to-r from-violet-600 to-purple-600 hover:from-violet-500 hover:to-purple-500 disabled:opacity-40 text-white rounded-xl transition-all shadow-lg shadow-violet-500/10"
                      >
                        <Send className="w-4 h-4" />
                      </button>
                    </form>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* ═══════ RIGHT COLUMN ═══════ */}
          <div className="space-y-6">

            {/* Note Uploader */}
            <div className="glass-card overflow-hidden">
              <div className="border-b border-white/5 p-4 flex items-center gap-2">
                <div className="bg-emerald-500/10 p-1.5 rounded-lg"><UploadCloud className="w-4 h-4 text-emerald-400" /></div>
                <h2 className="text-sm font-semibold text-white">Upload Note</h2>
              </div>
              <div className="p-4">
                <form onSubmit={handleUpload} className="space-y-3">
                  <select required value={uploadSubject} onChange={e => setUploadSubject(e.target.value)} className="w-full bg-white/[0.03] border border-white/10 rounded-xl px-3 py-2 text-sm text-white outline-none focus:border-violet-500/50 transition-all">
                    <option value="" disabled>Select Subject...</option>
                    {subjects.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </select>
                  <input required type="file" accept="application/pdf" ref={fileInputRef} className="w-full bg-white/[0.03] border border-white/10 text-slate-400 rounded-xl text-xs file:mr-3 file:py-1.5 file:px-3 file:border-0 file:text-xs file:font-medium file:bg-violet-600 file:text-white hover:file:bg-violet-500 file:rounded-lg transition-all"/>
                  <button disabled={isUploading} type="submit" className="w-full bg-gradient-to-r from-violet-600 to-purple-600 hover:from-violet-500 hover:to-purple-500 disabled:opacity-50 text-white py-2 rounded-xl text-sm font-medium flex items-center justify-center gap-2 transition-all">
                    {isUploading ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <UploadCloud className="w-3.5 h-3.5" />}
                    {isUploading ? 'Scanning PDF...' : 'Upload & Scan'}
                  </button>
                  {uploadSuccess && <p className="text-emerald-400 text-xs flex items-center gap-1 mt-1"><CheckCircle className="w-3 h-3"/>{uploadSuccess}</p>}
                </form>

                {summary && (
                  <div className="mt-4 p-3 bg-white/[0.02] border border-white/5 rounded-xl">
                    <h3 className="font-semibold text-white text-xs mb-1.5 flex items-center gap-1.5"><Sparkles className="w-3 h-3 text-violet-400"/>AI Summary</h3>
                    <div className="text-slate-400 text-xs whitespace-pre-wrap leading-relaxed">{summary}</div>
                  </div>
                )}
              </div>
            </div>

            {/* Agent Reminders */}
            <div className="glass-card overflow-hidden">
              <div className="border-b border-white/5 p-4 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="bg-pink-500/10 p-1.5 rounded-lg"><BrainCircuit className="w-4 h-4 text-pink-400" /></div>
                  <h2 className="text-sm font-semibold text-white">Reminders</h2>
                </div>
                <span className="text-[10px] px-2 py-0.5 bg-pink-500/10 text-pink-400 rounded-full font-medium">Memory</span>
              </div>
              <div className="p-4 flex flex-col gap-3">
                <form onSubmit={handleAddReminder} className="flex gap-2">
                  <input type="text" placeholder="Tell the agent..." value={newReminder} onChange={e => setNewReminder(e.target.value)} className="flex-1 bg-white/[0.03] border border-white/10 rounded-xl px-3 py-2 text-sm text-white outline-none focus:border-pink-500/50 transition-all" />
                  <button type="submit" disabled={!newReminder.trim()} className="bg-pink-600 hover:bg-pink-500 disabled:opacity-40 text-white px-3 rounded-xl text-sm font-medium transition-all">Save</button>
                </form>
                {reminders.length > 0 ? (
                  <div className="space-y-2">
                    {reminders.map((r: any) => (
                      <div key={r.id} className="p-2.5 border border-white/5 bg-white/[0.02] rounded-xl flex items-start justify-between gap-2 group hover:border-pink-500/20 transition-all">
                        <p className="text-xs text-slate-300 leading-relaxed flex-1">{r.value_text}</p>
                        <button onClick={() => handleDeleteReminder(r.id)} className="text-slate-600 opacity-0 group-hover:opacity-100 hover:text-red-400 transition-all shrink-0"><Trash2 className="w-3.5 h-3.5" /></button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-slate-500 text-center text-xs">No active reminders.</p>
                )}
              </div>
            </div>

            {/* Permissions */}
            {pendingActions.length > 0 && (
              <div className="glass-card overflow-hidden">
                <div className="border-b border-white/5 p-4 flex items-center gap-2">
                  <div className="bg-amber-500/10 p-1.5 rounded-lg"><ShieldAlert className="w-4 h-4 text-amber-400" /></div>
                  <h2 className="text-sm font-semibold text-white">Agent Permissions</h2>
                </div>
                <div className="p-4 space-y-3">
                  {pendingActions.map(action => (
                    <div key={action.id} className="p-3 border border-white/5 bg-white/[0.02] rounded-xl">
                      <span className="text-[10px] font-semibold text-violet-400 uppercase">{action.agent_name}</span>
                      <p className="text-xs text-white font-medium my-1.5">{action.action_type}</p>
                      <div className="flex gap-2">
                        <button onClick={() => approveAction(action.id)} className="flex-1 bg-emerald-500/10 text-emerald-400 text-xs font-bold py-1.5 rounded-lg hover:bg-emerald-500/20 transition-colors">Approve</button>
                        <button onClick={() => rejectAction(action.id)} className="flex-1 bg-white/5 text-slate-300 text-xs font-bold py-1.5 rounded-lg hover:bg-white/10 transition-colors">Reject</button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Flashcard Quiz */}
            <div className="glass-card overflow-hidden">
              <div className="border-b border-white/5 p-4 flex items-center gap-2">
                <div className="bg-purple-500/10 p-1.5 rounded-lg"><Brain className="w-4 h-4 text-purple-400" /></div>
                <h2 className="text-sm font-semibold text-white">Quiz Mode</h2>
              </div>
              <div className="p-4">
                {flashcards.length > 0 ? (
                  <div className="flex flex-col items-center">
                    <div className="w-full aspect-[4/3] perspective-1000 cursor-pointer" onClick={() => setShowAnswer(!showAnswer)}>
                      <div className={`relative w-full h-full transition-transform duration-500 transform-style-preserve-3d ${showAnswer ? 'rotate-y-180' : ''}`}>
                        <div className="absolute w-full h-full bg-white/[0.04] rounded-xl p-5 flex items-center justify-center text-center backface-hidden border border-white/10">
                          <p className="text-sm font-medium text-white">{flashcards[currentCardIndex].question}</p>
                          <span className="absolute bottom-3 text-[10px] text-slate-500 uppercase font-semibold tracking-wider">Tap to flip</span>
                        </div>
                        <div className="absolute w-full h-full bg-violet-900/20 rounded-xl p-5 flex items-center justify-center text-center backface-hidden border border-violet-500/30 rotate-y-180 overflow-y-auto">
                          <p className="text-sm text-white font-medium">{flashcards[currentCardIndex].answer}</p>
                        </div>
                      </div>
                    </div>
                    <div className="flex justify-between w-full mt-4">
                      <button onClick={() => { setCurrentCardIndex(Math.max(0, currentCardIndex - 1)); setShowAnswer(false) }} disabled={currentCardIndex === 0} className="px-3 py-1.5 bg-white/5 disabled:opacity-30 rounded-lg text-xs font-medium border border-white/10 hover:bg-white/10 transition-colors">Prev</button>
                      <span className="text-slate-500 text-xs mt-1.5">{currentCardIndex + 1} / {flashcards.length}</span>
                      <button onClick={() => { setCurrentCardIndex(Math.min(flashcards.length - 1, currentCardIndex + 1)); setShowAnswer(false) }} disabled={currentCardIndex === flashcards.length - 1} className="px-3 py-1.5 bg-white/5 disabled:opacity-30 rounded-lg text-xs font-medium border border-white/10 hover:bg-white/10 transition-colors">Next</button>
                    </div>
                  </div>
                ) : (
                  <p className="text-slate-500 text-center text-xs py-6">Upload a note to generate flashcards.</p>
                )}
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* ═══════ MODALS ═══════ */}

      {/* Add Subject Modal */}
      {showSubjectModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="glass-card w-full max-w-md overflow-hidden shadow-2xl shadow-violet-500/10">
            <div className="p-6 border-b border-white/5 flex justify-between items-center">
              <h3 className="text-lg font-bold text-white">Add New Subject</h3>
              <button onClick={() => setShowSubjectModal(false)} className="text-slate-400 hover:text-white"><X className="w-5 h-5"/></button>
            </div>
            <div className="p-6 space-y-4">
              <div>
                <label className="block text-sm text-slate-400 mb-1.5">Subject Name</label>
                <input type="text" value={newSubName} onChange={e => setNewSubName(e.target.value)} className="w-full bg-white/[0.03] border border-white/10 rounded-xl px-4 py-2.5 text-white outline-none focus:border-violet-500/50 transition-all" placeholder="e.g. Physics" />
              </div>
              <div>
                <label className="block text-sm text-slate-400 mb-1.5">Priority</label>
                <select value={newSubPriority} onChange={e => setNewSubPriority(e.target.value)} className="w-full bg-white/[0.03] border border-white/10 rounded-xl px-4 py-2.5 text-white outline-none focus:border-violet-500/50 transition-all">
                  <option value="high">High</option>
                  <option value="medium">Medium</option>
                  <option value="low">Low</option>
                </select>
              </div>
              <div>
                <label className="block text-sm text-slate-400 mb-1.5">Exam Date (Optional)</label>
                <input type="date" value={newSubDate} onChange={e => setNewSubDate(e.target.value)} className="w-full bg-white/[0.03] border border-white/10 rounded-xl px-4 py-2.5 text-white outline-none focus:border-violet-500/50 transition-all" />
              </div>
              <button onClick={handleAddSubject} disabled={!newSubName} className="w-full bg-gradient-to-r from-violet-600 to-purple-600 disabled:opacity-40 hover:from-violet-500 hover:to-purple-500 text-white py-2.5 rounded-xl font-medium transition-all shadow-lg shadow-violet-500/10">Save Subject</button>
            </div>
          </div>
        </div>
      )}

      {/* Exams Modal */}
      {showExamsModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="glass-card w-full max-w-md overflow-hidden shadow-2xl shadow-violet-500/10">
            <div className="p-6 border-b border-white/5 flex justify-between items-center bg-amber-500/5">
              <h3 className="text-lg font-bold text-white flex items-center gap-2"><CalendarCheck className="w-5 h-5 text-amber-400"/>Upcoming Exams</h3>
              <button onClick={() => setShowExamsModal(false)} className="text-slate-400 hover:text-white"><X className="w-5 h-5"/></button>
            </div>
            <div className="p-6 space-y-3 max-h-[60vh] overflow-y-auto custom-scrollbar">
              {subjects.filter(s => s.exam_date).sort((a, b) => new Date(a.exam_date!).getTime() - new Date(b.exam_date!).getTime()).length > 0 ? (
                subjects.filter(s => s.exam_date).map(s => {
                  const daysLeft = Math.ceil((new Date(s.exam_date!).getTime() - new Date().getTime()) / (1000 * 3600 * 24))
                  return (
                    <div key={s.id} className="p-4 border border-white/5 rounded-xl bg-white/[0.02] flex justify-between items-center">
                      <div>
                        <h4 className="font-semibold text-white text-sm">{s.name}</h4>
                        <p className="text-xs text-slate-400">{new Date(s.exam_date!).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</p>
                      </div>
                      <div className="text-right">
                        <span className={`text-2xl font-bold ${daysLeft <= 7 ? 'text-red-400' : daysLeft <= 30 ? 'text-amber-400' : 'text-emerald-400'}`}>{daysLeft}</span>
                        <p className="text-[10px] text-slate-500 uppercase font-semibold tracking-wider">Days</p>
                      </div>
                    </div>
                  )
                })
              ) : (
                <p className="text-center text-slate-500 text-sm">No upcoming exams.</p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Agent Logs Modal */}
      {showLogs && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="glass-card w-full max-w-2xl overflow-hidden shadow-2xl shadow-violet-500/10">
            <div className="p-6 border-b border-white/5 flex justify-between items-center">
              <h3 className="text-lg font-bold text-white flex items-center gap-2"><Activity className="w-5 h-5 text-violet-400"/>Agent Activity Log</h3>
              <button onClick={() => { setShowLogs(false); setActiveNav('dashboard') }} className="text-slate-400 hover:text-white"><X className="w-5 h-5"/></button>
            </div>
            <div className="p-6 max-h-[60vh] overflow-y-auto custom-scrollbar space-y-2">
              {agentLogs.length > 0 ? agentLogs.map((log: any, i: number) => (
                <div key={i} className="p-3 border border-white/5 bg-white/[0.02] rounded-xl">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[10px] font-bold text-violet-400 uppercase">{log.agent_name}</span>
                    <span className="text-[10px] text-slate-500">{new Date(log.created_at).toLocaleString()}</span>
                  </div>
                  <p className="text-xs text-slate-300">{log.log_message}</p>
                </div>
              )) : (
                <p className="text-slate-500 text-center text-sm py-8">No agent activity recorded yet.</p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
