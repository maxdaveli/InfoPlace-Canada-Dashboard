// Based on the mockup's design (Onboarding -> ... -> Submitted, plus On
// Hold / Reconsideration as side stages), but using the REAL stage names
// confirmed directly against this firm's Clio account, not the mockup's
// simplified placeholder list.

export const PIPELINE_STAGE_ORDER = [
  'ONBOARDING',
  'DOCUMENT GATHERING',
  'DOCUMENT REVIEW',
  'DOCUMENT FINALIZATION',
  'SUBMITTED',
  'BIOMETRIC REQUEST',
  'MEDICAL REQUEST',
  'ADR-LETTER',
  'PASSPORT REQUEST',
  'PASSPORT STAMP CONFIRMED',
  'GCMS NOTE REQUEST',
  'READY TO BE CLOSED',
]

// Stages tracked separately in "Needs Attention," not in the main funnel.
export const ATTENTION_STAGES = ['ON HOLD', 'RECONSIDERATION']

// Stages counted toward the "Submitted / awaiting decision" KPI — matters
// that have left internal document prep and are now waiting on IRCC or a
// post-submission step.
export const SUBMITTED_WAITING_STAGES = [
  'SUBMITTED',
  'BIOMETRIC REQUEST',
  'MEDICAL REQUEST',
  'ADR-LETTER',
  'PASSPORT REQUEST',
  'GCMS NOTE REQUEST',
]

// 6-shade ordinal ramp, lightest (earliest stage) to darkest (latest) —
// same ramp as the mockup.
export const ORDINAL_RAMP = [
  '#86b6ef',
  '#6da7ec',
  '#5598e7',
  '#2a78d6',
  '#256abf',
  '#1c5cab',
  '#184f95',
]

export function ordinalColor(index: number, total: number): string {
  if (total <= 1) return ORDINAL_RAMP[ORDINAL_RAMP.length - 1]
  const rampIndex = Math.round((index / (total - 1)) * (ORDINAL_RAMP.length - 1))
  return ORDINAL_RAMP[rampIndex]
}
