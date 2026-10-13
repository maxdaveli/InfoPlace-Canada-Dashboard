'use client'

import { createContext, useCallback, useContext, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'

type Status = 'idle' | 'running' | 'done' | 'error'

type LimitationsSync = {
  status: Status
  message: string | null
  start: () => void
}

const LimitationsSyncContext = createContext<LimitationsSync | null>(null)

// Lives in the root layout, which stays mounted while you move between the
// Immigration and School Admission dashboards. That's what lets the (slow)
// limitations refresh keep going — and keep showing its progress — when you
// switch tabs, instead of being tied to a button that disappears with the
// page. It still stops if the browser tab itself is closed or reloaded.
export function LimitationsSyncProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter()
  const [status, setStatus] = useState<Status>('idle')
  const [message, setMessage] = useState<string | null>(null)
  const running = useRef(false)

  const start = useCallback(async () => {
    if (running.current) return
    running.current = true
    setStatus('running')
    setMessage('This takes a couple of minutes. You can keep working or switch dashboards.')

    try {
      const res = await fetch('/api/sync/limitations')
      const text = await res.text()
      let result: { success?: boolean; limitationsDatesFound?: number; error?: string; details?: string } = {}
      try {
        result = JSON.parse(text)
      } catch {
        // Not JSON — usually the host cutting off a long request.
      }

      if (res.ok && result.success) {
        setStatus('done')
        setMessage(`Found ${result.limitationsDatesFound} limitations dates`)
        router.refresh()
      } else {
        const reason = result.error
          ? `${result.error}${result.details ? ` — ${result.details.slice(0, 200)}` : ''}`
          : `the server stopped responding (status ${res.status})`
        setStatus('error')
        setMessage(`Failed: ${reason}`)
      }
    } catch {
      setStatus('error')
      setMessage('Failed: could not reach the server')
    } finally {
      running.current = false
    }
  }, [router])

  return (
    <LimitationsSyncContext.Provider value={{ status, message, start }}>
      {children}
    </LimitationsSyncContext.Provider>
  )
}

export function useLimitationsSync(): LimitationsSync {
  const ctx = useContext(LimitationsSyncContext)
  if (!ctx) throw new Error('useLimitationsSync must be used inside LimitationsSyncProvider')
  return ctx
}
