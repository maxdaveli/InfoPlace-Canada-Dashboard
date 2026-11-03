'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'

type ClosedSyncResult =
  | { success: true; done: boolean; nextToken?: string; synced: number; newSubmissionDates: number }
  | { error: string; details?: string }

type ActiveSyncResult =
  | { success: true; totalSynced: number }
  | { error: string; details?: string }

// Syncs ALL matters for the monthly numbers: open and pending first, then every
// closed one, to pick up submission dates added after a matter was closed. The
// server does a minute's worth of closed matters per call, so this keeps asking
// until it says it has reached the end.
export function SyncAllMattersButton() {
  const router = useRouter()
  const [syncing, setSyncing] = useState(false)
  const [message, setMessage] = useState<string | null>(null)

  async function handleSync() {
    setSyncing(true)
    setMessage(null)

    let token: string | undefined
    let synced = 0
    let newDates = 0

    try {
      // Open and pending matters first (the same sync as the main button), so
      // the monthly numbers are drawn from every matter, not just closed ones.
      setMessage('Syncing open and pending matters…')
      const activeRes = await fetch('/api/sync/clio')
      const active: ActiveSyncResult = await activeRes.json()
      if (!('success' in active)) {
        const details = active.details ? ` — ${active.details.slice(0, 200)}` : ''
        setMessage(`Sync failed: ${active.error}${details}`)
        return
      }

      while (true) {
        const res = await fetch(
          `/api/sync/clio/closed${token ? `?page_token=${encodeURIComponent(token)}` : ''}`
        )
        const result: ClosedSyncResult = await res.json()

        if (!('success' in result)) {
          const details = result.details ? ` — ${result.details.slice(0, 200)}` : ''
          setMessage(`Closed-matter sync failed: ${result.error}${details}`)
          return
        }

        synced += result.synced
        newDates += result.newSubmissionDates
        if (result.done) break

        token = result.nextToken
        setMessage(`Synced ${active.totalSynced} open matters. Checked ${synced} closed so far…`)
      }

      setMessage(
        `Synced ${active.totalSynced} open and ${synced} closed matters. ${newDates} new or changed submission date${newDates === 1 ? '' : 's'} on closed matters.`
      )
      router.refresh()
    } catch {
      setMessage('Closed-matter sync failed: could not reach the server')
    } finally {
      setSyncing(false)
    }
  }

  return (
    <div className="flex items-center gap-3">
      <button onClick={handleSync} className="cp-btn" disabled={syncing}>
        {syncing ? 'Syncing all matters…' : 'Sync all matters'}
      </button>
      {message && <span className="status-msg">{message}</span>}
    </div>
  )
}
