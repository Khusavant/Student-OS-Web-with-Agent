// ============================================================
// Supabase — Backward-compatible re-export
// ============================================================
// IMPORTANT: This file now re-exports the browser client for use in
// 'use client' components. For server-side code (route handlers,
// middleware, server components), import from '@/lib/supabase/server' instead.

import { createBrowserSupabase } from './supabase/client'

export const supabase = createBrowserSupabase()
