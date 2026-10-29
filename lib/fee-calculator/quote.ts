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
  // How many of each complexity known at intake, and each charge that only
  // applies if it comes up later, by add-on id.
  intake: Record<string, number>
  post: Record<string, number>
  // Expedited processing fee: 0 (none), 750 (10 business days) or 1000 (5).
  expedite: number
  discount: Discount
  // Consultation fee already paid, deducted when discount is 'consult'.
  consultAmount: number
}

// One discount per client; they never stack.
export type Discount = 'none' | 'family' | 'referral' | 'consult'

export const EXPEDITE_OPTIONS = [
  { fee: 0, label: 'None', desc: 'standard timeline' },
  { fee: 750, label: '10 business days', desc: '' },
  { fee: 1000, label: '5 business days', desc: '' },
]

export const DISCOUNT_OPTIONS: { value: Discount; label: string; desc: string }[] = [
  { value: 'none', label: 'No discount', desc: '' },
  { value: 'family', label: '15% — immediate family', desc: 'Client, spouse and their children only.' },
  { value: 'referral', label: '10% — referral / other', desc: 'Referrals and anyone outside immediate family.' },
  { value: 'consult', label: 'Consultation deduction', desc: 'Deduct a consultation fee already paid.' },
]

export type QuoteLine = {
  label: string
  detail: string
  amount: number
  // Whether a percentage discount applies to this line.
  discountable: boolean
}

export type Quote = {
  tierLabel: string
  // The service itself and its add-ons.
  lines: QuoteLine[]
  // Complexities known at intake.
  intakeLines: QuoteLine[]
  // The one discount taken off, if any (a positive amount).
  discount: { label: string; amount: number } | null
  expedite: number
  // The quote to commence: service + complexities - discount + expedite.
  total: number
  // Charges that only apply if the situation arises later; not in the total.
  conditional: QuoteLine[]
}

export const EMPTY_INPUT: QuoteInput = {
  tierIdx: 0,
  refusal: false,
  childCount: 1,
  extras: {},
  intake: {},
  post: {},
  expedite: 0,
  discount: 'none',
  consultAmount: 0,
}

export function formatMoney(amount: number): string {
  return amount.toLocaleString('en-CA')
}

// "3 children", "1 service", or "×2" when the add-on has no unit.
export function quantityLabel(quantity: number, unit?: string): string {
  if (!unit) return `×${quantity}`
  return `${quantity} ${unit}${quantity > 1 ? 's' : ''}`
}

// The same for a line on the quote, where a single charge with no unit needs no label.
function lineQuantity(quantity: number, unit?: string): string {
  return !unit && quantity === 1 ? '' : quantityLabel(quantity, unit)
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

  const intakeLines: QuoteLine[] = []
  for (const item of category.intake) {
    const quantity = input.intake[item.id] ?? 0
    if (quantity > 0) intakeLines.push(addOnLine(item, quantity, discountable && Boolean(item.discountable)))
  }

  // Only the discountable part is reduced by a discount.
  const all = [...lines, ...intakeLines]
  const discountableSum = all.filter((l) => l.discountable).reduce((sum, l) => sum + l.amount, 0)
  const fixedSum = all.filter((l) => !l.discountable).reduce((sum, l) => sum + l.amount, 0)

  let discount: Quote['discount'] = null
  if (discountable) {
    if (input.discount === 'family') {
      discount = { label: 'Family discount (15%)', amount: Math.round(discountableSum * 0.15) }
    } else if (input.discount === 'referral') {
      discount = { label: 'Referral discount (10%)', amount: Math.round(discountableSum * 0.1) }
    } else if (input.discount === 'consult') {
      const paid = Math.max(0, input.consultAmount || 0)
      discount = { label: 'Consultation deduction', amount: Math.min(paid, discountableSum) }
    }
    if (discount && discount.amount <= 0) discount = null
  }

  const expedite = Math.max(0, input.expedite || 0)
  const total = discountableSum - (discount?.amount ?? 0) + fixedSum + expedite

  const conditional: QuoteLine[] = []
  for (const item of category.post) {
    const quantity = input.post[item.id] ?? 0
    if (quantity > 0) conditional.push(addOnLine(item, quantity, false))
  }

  return { tierLabel, lines, intakeLines, discount, expedite, total, conditional }
}

function addOnLine(addOn: AddOn, quantity: number, discountable: boolean): QuoteLine {
  const detail = lineQuantity(quantity, addOn.unit)
  return {
    label: addOn.label,
    detail: (addOn.startingAt ? 'starting at' + (detail ? ' · ' : '') : '') + detail,
    amount: addOn.fee * quantity,
    discountable,
  }
}
