import type { SupabaseClient } from '@supabase/supabase-js'
import { BLOCKS, matchesPerson, type BlockDef, type MeasureDef } from '@/lib/targets/definitions'

// Reads the Staff Targets tables and counts the auto actuals from the
// synced matters table, then joins them into one row per measure: target,
// actual, and how the actual stands against the target.
//
// The matters table's submission_date is the date currently typed on the
// matter in Clio, so auto counts use the current value. (The Monthly
// Submissions tool counts from the submission history instead, so the two
// can differ slightly for a matter whose date was corrected.)

export type TargetRow = {
  measure: string
  label: string
  unit?: string
  lowerIsBetter?: boolean
  shownOnly?: boolean
  source: MeasureDef['source']
  target: number | null
  actual: number | null
  status: string
}

export type BlockView = {
  group: string
  person: string
  label: string
  rows: TargetRow[]
}

type MatterRow = {
  responsible_attorney: string | null
  responsible_staff: string | null
  submission_date: string | null
}

// Clio date custom fields arrive as YYYY-MM-DD or MM/DD/YYYY. Normalise to
// YYYY-MM-DD so months can be compared as text.
function toISODate(value: string | null): string | null {
  if (!value) return null
  const text = value.trim()
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(text)
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`
  const us = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(text)
  if (us) {
    return `${us[3]}-${us[1].padStart(2, '0')}-${us[2].padStart(2, '0')}`
  }
  return null
}

function monthKey(month: string): string {
  return `${month}-01`
}

async function readTargets(
  admin: SupabaseClient,
  month: string,
): Promise<Map<string, number | null>> {
  const { data, error } = await admin
    .from('staff_targets')
    .select('person, measure, target')
    .eq('month', monthKey(month))
  if (error) throw error
  const map = new Map<string, number | null>()
  for (const row of data ?? []) {
    map.set(`${row.person}|${row.measure}`, row.target === null ? null : Number(row.target))
  }
  return map
}

async function readManualActuals(
  admin: SupabaseClient,
  month: string,
): Promise<Map<string, number | null>> {
  const { data, error } = await admin
    .from('staff_manual_actuals')
    .select('person, measure, value')
    .eq('month', monthKey(month))
  if (error) throw error
  const map = new Map<string, number | null>()
  for (const row of data ?? []) {
    map.set(`${row.person}|${row.measure}`, row.value === null ? null : Number(row.value))
  }
  return map
}

async function readMatterRows(admin: SupabaseClient): Promise<MatterRow[]> {
  const { data, error } = await admin
    .from('matters')
    .select('responsible_attorney, responsible_staff, submission_date')
  if (error) throw error
  return (data ?? []) as MatterRow[]
}

function countAuto(
  matters: MatterRow[],
  block: BlockDef,
  measure: MeasureDef,
  month: string,
): number {
  const field = measure.source === 'auto-supported' ? 'responsible_staff' : 'responsible_attorney'
  return matters.filter((m) => {
    if (!matchesPerson(m[field], block.aliases)) return false
    const date = toISODate(m.submission_date)
    return date !== null && date.slice(0, 7) === month
  }).length
}

function statusFor(measure: MeasureDef, target: number | null, actual: number | null): string {
  if (measure.shownOnly) return 'Shown only'
  if (target === null) return 'No target set'
  if (actual === null) return 'Awaiting actual'
  if (measure.lowerIsBetter) return actual <= target ? 'On target' : 'Behind'
  if (target === 0) return actual >= target ? 'On target' : 'Behind'
  const ratio = actual / target
  if (ratio >= 1) return 'On target'
  if (ratio >= 0.9) return 'Close'
  return 'Behind'
}

export async function buildBlocks(
  admin: SupabaseClient,
  month: string,
  only?: BlockDef[],
): Promise<BlockView[]> {
  const [targets, manualActuals, matters] = await Promise.all([
    readTargets(admin, month),
    readManualActuals(admin, month),
    readMatterRows(admin),
  ])

  const blocks = only ?? BLOCKS
  return blocks.map((block) => ({
    group: block.group,
    person: block.person,
    label: block.label,
    rows: block.measures.map((measure) => {
      const key = `${block.person}|${measure.key}`
      const target = targets.has(key) ? (targets.get(key) ?? null) : null
      const actual =
        measure.source === 'manual'
          ? (manualActuals.get(key) ?? null)
          : countAuto(matters, block, measure, month)
      return {
        measure: measure.key,
        label: measure.label,
        unit: measure.unit,
        lowerIsBetter: measure.lowerIsBetter,
        shownOnly: measure.shownOnly,
        source: measure.source,
        target,
        actual,
        status: statusFor(measure, target, actual),
      }
    }),
  }))
}

// The blocks a staff member may see: only their own. Admins see all blocks
// (handled by the page, which does not pass `only` for them).
export function blocksForStaff(clioName: string | undefined): BlockDef[] {
  if (!clioName) return []
  return BLOCKS.filter((block) => matchesPerson(clioName, block.aliases))
}
