// IRCC deadlines (the "IRCC Deadline" date field on a matter in Clio): shown
// on the Needs attention list and on ADR / PFL matters.

export function formatDate(date: string): string {
  return new Date(date).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  })
}

export function daysUntil(date: string): number {
  return Math.ceil((new Date(date).getTime() - Date.now()) / (1000 * 60 * 60 * 24))
}

export function relativeLabel(days: number): string {
  if (days < 0) return `${-days}d overdue`
  if (days === 0) return 'today'
  return `in ${days}d`
}

// Up to 7 days out (or already past): red. 8-21 days: yellow. More than
// 21 days: green.
export function deadlineChipClass(days: number): 'critical' | 'warning' | 'good' {
  if (days <= 7) return 'critical'
  if (days <= 21) return 'warning'
  return 'good'
}
