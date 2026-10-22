'use client'

import { useLimitationsSync } from '@/components/LimitationsSyncProvider'

export function LimitationsSyncButton() {
  const { status, message, start } = useLimitationsSync()
  const syncing = status === 'running'

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
      <button onClick={start} disabled={syncing} className="cp-btn">
        {syncing ? 'Refreshing…' : 'Refresh Limitations Dates'}
      </button>
      {message && <span className="status-msg">{message}</span>}
    </div>
  )
}
