// Month helpers for the commission and bonus lists, so matters can be looked at
// (and checked off) one month at a time.

export type MonthChoice = 'all' | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12

const NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
]

// "2026-01-15" -> 1
export function monthOf(date: string): number {
  return Number(date.slice(5, 7))
}

// "2026-01-15" -> "January 2026"
export function monthLabel(date: string): string {
  return `${NAMES[monthOf(date) - 1]} ${date.slice(0, 4)}`
}

// The months that can be chosen: all twelve, or the three in one quarter.
export function monthsIn(quarter: 'all' | 1 | 2 | 3 | 4): { value: number; label: string }[] {
  const first = quarter === 'all' ? 1 : (quarter - 1) * 3 + 1
  const count = quarter === 'all' ? 12 : 3
  return Array.from({ length: count }, (_, i) => ({
    value: first + i,
    label: NAMES[first + i - 1],
  }))
}

// Splits rows into one group per month (oldest month first, each group by date).
export function groupByMonth<T>(
  rows: T[],
  dateOf: (row: T) => string
): { key: string; label: string; rows: T[] }[] {
  const groups = new Map<string, T[]>()
  for (const row of rows) {
    const key = dateOf(row).slice(0, 7)
    const list = groups.get(key)
    if (list) list.push(row)
    else groups.set(key, [row])
  }
  return [...groups.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([key, list]) => ({
      key,
      label: monthLabel(`${key}-01`),
      rows: list.sort((a, b) => dateOf(a).localeCompare(dateOf(b))),
    }))
}
