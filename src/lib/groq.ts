// ============================================================
// Groq — LLM Client (Lazy Singleton, Fail-Fast)
// ============================================================
import Groq from 'groq-sdk'

let _groq: Groq | null = null

/**
 * Returns a Groq client instance. Throws immediately if GROQ_API_KEY
 * is not set — no silent placeholder keys that fail at request time.
 */
export function getGroqClient(): Groq {
  if (!_groq) {
    const apiKey = process.env.GROQ_API_KEY
    if (!apiKey) {
      throw new Error(
        'GROQ_API_KEY is not set in environment variables. ' +
        'Add it to your .env.local file.'
      )
    }
    _groq = new Groq({ apiKey })
  }
  return _groq
}
