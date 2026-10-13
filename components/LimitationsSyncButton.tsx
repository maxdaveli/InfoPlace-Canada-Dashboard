'use client'

import { useLimitationsSync } from '@/components/LimitationsSyncProvider'

export function LimitationsSyncButton() {
  const { status, message, start } = useLimitationsSync()
  const syncing = status === 'running'

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
      <button
        onClick={start}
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
