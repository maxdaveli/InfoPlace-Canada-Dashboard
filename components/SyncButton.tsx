'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'

type SyncResult = | { success: true; totalSynced: number }
                  | { error: string; details?: string; totalSynced?: number }

export function SyncButton() {
  const router = useRouter()
  const [syncing, setSyncing] = useState(false)
  const [message, setMessage] = useState<string | null>(null)

  async function handleSync() {
    setSyncing(true)
    setMessage(null)

    try {
      const res = await fetch('/api/sync/clio')
      const result: SyncResult = await res.json()

      if ('success' in result && result.success) {
        setMessage(`Synced ${result.totalSynced} matters`)
        router.refresh()
      } else {
        const error = 'error' in result ? result.error : 'unknown error'
        const details = 'details' in result && result.details ? ` — ${result.details.slice(0, 200)}` : ''
        setMessage(`Sync failed: ${error}${details}`)
      }
    } catch {
      setMessage('Sync failed: could not reach the server')
    } finally {
      setSyncing(false)
    }
  }


  return (
    <div className="flex items-center gap-3">
      <button
        onClick={handleSync}
        className="rounded-md bg-gray-900 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-50"
        disabled={syncing}
      >
        {syncing ? 'Syncing…' : 'Sync from Clio'}
      </button>
      {message && <span className="text-sm text-gray-500">{message}</span>}
    </div>
  )
}
