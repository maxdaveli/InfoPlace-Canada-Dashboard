// IRCC has asked for a document or a response by a deadline: an ADR
// (Additional Document Request) or a PFL (Procedural Fairness Letter). The
// team keeps both under one Clio stage, though the stage has been spelled
// several ways ("ADR", "ADR- LETTER"), so normalizeStage folds them together.
export const ADR_STAGE = 'ADR / PFL'

// The stage between Document Finalization and Submitted (added in Clio in
// November 2026). Still before submission, so it counts as not yet submitted.
export const APPLICATION_SHARED_STAGE = 'APPLICATION SHARED'

// Clio stage names come in inconsistent casing and spacing (e.g. "Onboarding"
// vs "ONBOARDING"), so every stage is stored upper-cased and trimmed, and any
// ADR / PFL spelling becomes ADR_STAGE.
export function normalizeStage(name: string | null | undefined): string | null {
  const stage = name?.trim().replace(/\s+/g, ' ').toUpperCase()
  if (!stage) return null
  return /^(ADR|PFL)\b/.test(stage) ? ADR_STAGE : stage
}

// Based on the mockup's design (Onboarding -> ... -> Submitted, plus On
// Hold / Reconsideration as side stages), but using the REAL stage names
// confirmed directly against this firm's Clio account, not the mockup's
// simplified placeholder list.
export const PIPELINE_STAGE_ORDER = [
  'ONBOARDING',
  'DOCUMENT GATHERING',
  'DOCUMENT REVIEW',
  'DOCUMENT FINALIZATION',
  APPLICATION_SHARED_STAGE,
  'SUBMITTED',
  'BIOMETRIC REQUEST',
  'MEDICAL REQUEST',
  ADR_STAGE,
  'PASSPORT REQUEST',
  'PASSPORT STAMP CONFIRMED',
  'GCMS NOTE REQUEST',
  'READY TO BE CLOSED',
]

// Stages tracked separately in "Needs Attention," not in the main funnel.
export const ATTENTION_STAGES = ['ON HOLD', 'RECONSIDERATION']

// Stages that come before Submitted in the funnel — used to scope the
// "Not Yet Submitted" aging check to matters that genuinely haven't gone
// out yet, rather than everything regardless of stage.
export const PRE_SUBMISSION_STAGES = PIPELINE_STAGE_ORDER.slice(
  0,
  PIPELINE_STAGE_ORDER.indexOf('SUBMITTED')
)

// Stages counted toward the "Submitted / awaiting decision" KPI — matters
// that have left internal document prep and are now waiting on IRCC or a
// post-submission step.
export const SUBMITTED_WAITING_STAGES = [
  'SUBMITTED',
  'BIOMETRIC REQUEST',
  'MEDICAL REQUEST',
  ADR_STAGE,
  'PASSPORT REQUEST',
  'GCMS NOTE REQUEST',
]

// Expected IRCC processing time by case type, in days (firm-provided
// estimates: study/work/visitor 2mo, PR 6mo, PNP 6mo, spousal sponsorship
// 1yr, citizenship 6mo, LMIA 4mo). A submitted matter whose practice area isn't
// listed here has no defined SLA, so it's never flagged as overdue.
export const SUBMISSION_SLA_DAYS: Record<string, number> = {
  'Study Permit Application': 60,
  'Work Permit Application': 60,
  'Visiting Visa Application': 60,
  'Permanent Residence Application': 180,
  'Provincial Nomination Application': 180,
  'Sponsorship Application - PR': 365,
  Citizenship: 180,
  'LMIA Application': 120,
}

// 7-shade ordinal ramp, lightest (earliest stage) to darkest (latest),
// built around the InfoPlace brand red (#9B0B0B).
//
export const ORDINAL_RAMP = [
  '#e8a99f',
  '#dc8475',
  '#cc5d4d',
  '#b83226',
  '#9b0b0b',
  '#7f0909',
  '#5f0606',
]

export function ordinalColor(index: number, total: number): string {
  if (total <= 1) return ORDINAL_RAMP[ORDINAL_RAMP.length - 1]
  const rampIndex = Math.round((index / (total - 1)) * (ORDINAL_RAMP.length - 1))
  return ORDINAL_RAMP[rampIndex]
}

// Validated 8-hue categorical palette (dataviz skill, references/palette.md) —
// run through scripts/validate_palette.js before use. Fixed order, never
// cycled or reassigned dynamically: a 9th category folds into "Other"
// rather than generating a new hue.
const CATEGORICAL_PALETTE = [
  '#2a78d6', // blue
  '#eb6834', // orange
  '#1baf7a', // aqua
  '#eda100', // yellow
  '#e87ba4', // magenta
  '#008300', // green
  '#4a3aa7', // violet
  '#e34948', // red
]

// The 8 stages that actually carry volume for this firm get the 8 safe
// categorical hues; anything outside this list (rare/zero-volume stages)
// folds into "Other" rather than stretching the palette past what's
// validated as distinguishable.
const CATEGORICAL_STAGE_ORDER = [
  'ONBOARDING',
  'DOCUMENT GATHERING',
  'DOCUMENT REVIEW',
  'DOCUMENT FINALIZATION',
  'SUBMITTED',
  'BIOMETRIC REQUEST',
  'PASSPORT REQUEST',
  'GCMS NOTE REQUEST',
]

// On Hold / Reconsideration are exception states, not another pipeline
// stage — status colors (reserved, never reused for a generic series)
// fit better than a categorical hue here.
const STATUS_COLORS: Record<string, string> = {
  'ON HOLD': '#fab219', // warning
  RECONSIDERATION: '#ec835a', // serious
  [ADR_STAGE]: '#c8291b', // critical: IRCC is waiting on a response by a deadline
}

// One color per known stage, shared everywhere a stage breakdown is shown
// (Pipeline, per-person stacked bars) so the same stage always looks the
// same color across the whole dashboard.
export const STAGE_COLORS: { stage: string; color: string }[] = [
  ...CATEGORICAL_STAGE_ORDER.map((stage, i) => ({ stage, color: CATEGORICAL_PALETTE[i] })),
  ...ATTENTION_STAGES.map((stage) => ({ stage, color: STATUS_COLORS[stage] })),
  { stage: ADR_STAGE, color: STATUS_COLORS[ADR_STAGE] },
  // A ninth stage, past the validated 8-hue palette: a brown, clear of every
  // hue above and of the grey used for "Other".
  { stage: APPLICATION_SHARED_STAGE, color: '#8c5a3c' },
]

const OTHER_COLOR = '#c3c2b7'

// Breaks a list of matters down into stage segments (non-zero only), using
// the shared color mapping above, plus an "Other" bucket for any real
// stage we haven't explicitly categorized.
export function stageSegments(matters: { matter_stage: string | null }[]) {
  const known = new Set(STAGE_COLORS.map((s) => s.stage))
  const segments = STAGE_COLORS.map(({ stage, color }) => ({
    stage,
    count: matters.filter((m) => m.matter_stage === stage).length,
    color,
  })).filter((s) => s.count > 0)

  const otherCount = matters.filter((m) => m.matter_stage && !known.has(m.matter_stage)).length
  if (otherCount > 0) segments.push({ stage: 'Other', count: otherCount, color: OTHER_COLOR })

  return segments
}
