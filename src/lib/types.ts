// ============================================================
// StudentOS — Shared Type Definitions
// ============================================================

// ---- Agent System Types ----

/** A single study task within a generated plan */
export interface StudyTask {
  subject_name: string
  task_description: string
  duration_hours: number
  completed?: boolean
  time_remaining_seconds?: number
}

/** A stored study plan row from the `study_plans` table */
export interface StudyPlan {
  id: string
  user_id: string
  week_start: string
  plan_json: StudyTask[]
  created_at: string
}

/** A pending agent action row from the `agent_actions` table */
export interface AgentAction {
  id: string
  user_id: string
  agent_name: string
  action_type: string
  status: 'pending' | 'approved' | 'rejected'
  user_approved: boolean
  created_at?: string
}

/** Standard result returned by any agent */
export interface AgentResult {
  success: boolean
  error?: string
  message?: string
  plan?: StudyTask[]
}

/** Valid events the orchestrator can handle */
export type OrchestratorEvent = 'generate_plan' | 'daily_cron' | 'note_uploaded'

// ---- Database Row Types ----

export interface UserProfile {
  id: string
  name: string
  onboarding_complete: boolean
}

export interface Subject {
  id: string
  user_id: string
  name: string
  priority: string
  exam_date: string | null
}

export interface MemoryEntry {
  key: string
  value_text: string
}

export interface Flashcard {
  id: string
  note_id: string
  user_id: string
  question: string
  answer: string
  created_at: string
}

export interface Note {
  id: string
  user_id: string
  subject_id: string
  title: string
  raw_text: string
  created_at: string
}

// ---- API Types ----

/** Body sent to POST /api/agents/trigger */
export interface AgentTriggerRequest {
  event: OrchestratorEvent
  payload?: Record<string, unknown>
}

// ---- Agent Config ----

export const AGENT_CONFIG = {
  /** Default LLM model for Groq */
  model: process.env.GROQ_MODEL || 'llama-3.1-8b-instant',
  /** LLM temperature for deterministic outputs */
  temperature: 0.2,
  /** Maximum study hours per day */
  maxStudyHours: 4.5,
} as const
