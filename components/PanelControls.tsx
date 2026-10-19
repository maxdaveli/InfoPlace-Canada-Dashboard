'use client'

import { SET_ALL_PANELS_EVENT } from '@/components/CollapsiblePanel'

function setAll(open: boolean) {
  window.dispatchEvent(new CustomEvent<boolean>(SET_ALL_PANELS_EVENT, { detail: open }))
}

export function PanelControls() {
  return (
    <div className="panel-controls">
      <button type="button" onClick={() => setAll(false)}>
        Collapse all
      </button>
      <button type="button" onClick={() => setAll(true)}>
        Expand all
      </button>
    </div>
  )
}
