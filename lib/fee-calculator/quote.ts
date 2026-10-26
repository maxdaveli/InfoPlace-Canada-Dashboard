import type { AddOn, Category, Stream } from './pricing'

// The quote maths, kept apart from the screen so it can be checked on its own.
// It only reads the pricing data it is given; it never looks anything up.

// What the person has picked for one service.
export type QuoteInput = {
  tierIdx: number
  refusal: boolean
  childCount: number
  // How many of each add-on, by add-on id.
  extras: Record<string, number>
}

export type QuoteLine = {
  label: string
  detail: string
  amount: number
  // Whether a percentage discount applies to this line.
  discountable: boolean
}

export type Quote = {
  tierLabel: string
  lines: QuoteLine[]
  total: number
}

export const EMPTY_INPUT: QuoteInput = { tierIdx: 0, refusal: false, childCount: 1, extras: {} }

export function formatMoney(amount: number): string {
  return amount.toLocaleString('en-CA')
}

// "3 children", "1 service", or "×2" when the add-on has no unit.
export function quantityLabel(quantity: number, unit?: string): string {
  if (!unit) return `×${quantity}`
  return `${quantity} ${unit}${quantity > 1 ? 's' : ''}`
}

// Only some services have a different price after a previous refusal.
export function hasRefusalOption(stream: Stream): boolean {
  if (stream.noRefusal) return false
  return Boolean(stream.refusalSurcharge) || Boolean(stream.tiers?.some((t) => t.refusal != null))
}

// Two adults on one application: staff are reminded they are only one
// application if they are spouses or partners.
export function needsTwoAdultsReminder(stream: Stream, tierIdx: number): boolean {
  const label = stream.tiers?.[tierIdx]?.label ?? ''
  return /couple|spouse|two applicant|two principal|mum and dad/i.test(label)
}

export function buildQuote(category: Category, stream: Stream, input: QuoteInput): Quote {
  const refusal = input.refusal && hasRefusalOption(stream)
  const discountable = !category.noDiscount
  const lines: QuoteLine[] = []
  let tierLabel = ''
  let baseAmount = 0

  if (stream.childBase != null) {
    // Children only: first child, plus a fee for each additional one.
    const children = Math.max(1, input.childCount)
    baseAmount = stream.childBase + (children - 1) * (stream.childAddl ?? 0)
    if (refusal) baseAmount += stream.refusalSurcharge ?? 0
    tierLabel = `${children} ${children > 1 ? 'children' : 'child'}`
  } else if (stream.flat != null) {
    baseAmount = stream.flat
  } else if (stream.tiers?.length) {
    const tier = stream.tiers[Math.min(Math.max(input.tierIdx, 0), stream.tiers.length - 1)]
    baseAmount = refusal && tier.refusal != null ? tier.refusal : tier.base
    tierLabel = tier.label
  }

  lines.push({
    label: stream.name,
    detail: tierLabel + (refusal ? ' · previous refusal' : ''),
    amount: baseAmount,
    discountable,
  })

  for (const extra of stream.extras ?? []) {
    const quantity = input.extras[extra.id] ?? 0
    if (quantity > 0) lines.push(addOnLine(extra, quantity, discountable && Boolean(extra.discountable)))
  }

  return { tierLabel, lines, total: lines.reduce((sum, line) => sum + line.amount, 0) }
}

function addOnLine(addOn: AddOn, quantity: number, discountable: boolean): QuoteLine {
  return {
    label: addOn.label,
    detail: quantityLabel(quantity, addOn.unit),
    amount: addOn.fee * quantity,
    discountable,
  }
}
