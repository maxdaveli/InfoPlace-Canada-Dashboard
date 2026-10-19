'use client'

import { useEffect, useId, useState } from 'react'

// Which panels a person has folded away is a personal preference, kept in
// this browser only. Panels not yet touched use their own default.
const STORE_KEY = 'dashboard-panels'

// Other code asks a panel to open (e.g. "Open in full list" lands in All matters).
export const OPEN_PANEL_EVENT = 'panel:open'
// The Collapse all / Expand all buttons in the jump bar.
export const SET_ALL_PANELS_EVENT = 'panels:set-all'

function readStored(): Record<string, boolean> {
  try {
    return JSON.parse(localStorage.getItem(STORE_KEY) || '{}')
  } catch {
    return {}
  }
}

function writeStored(id: string, open: boolean) {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify({ ...readStored(), [id]: open }))
  } catch {
    // Storage blocked: the panel still works, it just won't be remembered.
  }
}

export function CollapsiblePanel({
  id,
  title,
  desc,
  defaultOpen = true,
  children,
}: {
  id: string
  title: React.ReactNode
  desc?: React.ReactNode
  defaultOpen?: boolean
  children: React.ReactNode
}) {
  const bodyId = useId()
  const [open, setOpen] = useState(defaultOpen)

  // Apply a remembered choice after the page loads, so the first paint
  // matches what the server rendered.
  useEffect(() => {
    const saved = readStored()[id]
    if (typeof saved === 'boolean') setOpen(saved)
  }, [id])

  useEffect(() => {
    // The jump bar only scrolls: a folded panel stays folded. Code can still
    // ask a panel to open (not saved, so the person's own choice returns on
    // the next visit), and Collapse all / Expand all set every panel.
    const onOpen = (e: Event) => {
      if ((e as CustomEvent<string>).detail === id) setOpen(true)
    }
    const onSetAll = (e: Event) => {
      const next = (e as CustomEvent<boolean>).detail
      setOpen(next)
      writeStored(id, next)
    }

    window.addEventListener(OPEN_PANEL_EVENT, onOpen)
    window.addEventListener(SET_ALL_PANELS_EVENT, onSetAll)
    return () => {
      window.removeEventListener(OPEN_PANEL_EVENT, onOpen)
      window.removeEventListener(SET_ALL_PANELS_EVENT, onSetAll)
    }
  }, [id])

  function toggle() {
    const next = !open
    setOpen(next)
    writeStored(id, next)
  }

  return (
    <section id={id}>
      <div className={`panel${open ? '' : ' is-collapsed'}`}>
        <h2>
          <button
            type="button"
            className="collapse-btn"
            aria-expanded={open}
            aria-controls={bodyId}
            onClick={toggle}
          >
            <span className="collapse-title">{title}</span>
            <span className="collapse-chev" aria-hidden />
          </button>
        </h2>
        {desc && <div className="desc">{desc}</div>}
        <div id={bodyId} hidden={!open}>
          {children}
        </div>
      </div>
    </section>
  )
}
