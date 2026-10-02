'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'

type SyncResult =
  | { success: true; limitationsDatesFound: number }
  | { error: string; details?: string }

export function LimitationsSyncButton() {
  const router = useRouter()
  const [syncing, setSyncing] = useState(false)
  const [message, setMessage] = useState<string | null>(null)

  async function handleSync() {
    setSyncing(true)
    setMessage('This takes a couple of minutes — Clio has no faster way to fetch this…')

    try {
      const res = await fetch('/api/sync/limitations')
      const result: SyncResult = await res.json()

      if ('success' in result && result.success) {
        setMessage(`Found ${result.limitationsDatesFound} limitations dates`)
        router.refresh()
      } else {
        setMessage(`Failed: ${'error' in result ? result.error : 'unknown error'}`)
      }
    } catch {
      setMessage('Failed: could not reach the server')
    } finally {
      setSyncing(false)
    }
  }

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
      <button
        onClick={handleSync}
        disabled={syncing}
        style={{
          border: '1px solid var(--border)',
          borderRadius: 8,
          padding: '6px 12px',
          background: 'var(--surface-raised)',
          color: 'var(--ink)',
          fontSize: '0.83rem',
          fontWeight: 600,
          cursor: syncing ? 'default' : 'pointer',
          opacity: syncing ? 0.6 : 1,
        }}
      >
        {syncing ? 'Refreshing…' : 'Refresh Limitations Dates'}
      </button>
      {message && <span style={{ fontSize: '0.8rem', color: 'var(--ink-2)' }}>{message}</span>}
    </div>
  )
}
