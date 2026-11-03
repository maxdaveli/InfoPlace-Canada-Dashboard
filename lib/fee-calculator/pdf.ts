import { formatMoney, type Quote, type QuoteLine } from './quote'

// The client-facing quote as a PDF. Built in the browser from the same Quote
// the screen shows, so the two can never disagree. jsPDF is loaded only when
// someone downloads, so it doesn't weigh down the calculator page itself.

export type QuotePdfDetails = {
  clientName: string
  fileRef: string
  preparedBy: string
  // YYYY-MM-DD, as the date input gives it.
  date: string
  categoryName: string
  categoryNote: string
  serviceName: string
  // What the fee covers, already filtered to the items staff left ticked.
  included: string[]
  clientNote: string
  quote: Quote
}

const RED: [number, number, number] = [155, 11, 11]
const INK: [number, number, number] = [36, 29, 28]
const MUTED: [number, number, number] = [110, 98, 90]
const RULE: [number, number, number] = [228, 211, 206]
const GOOD: [number, number, number] = [31, 157, 85]

const MARGIN = 48
const CONTACT = 'infoplacecanada.ca  |  (519) 900-0199  |  ask@InfoPlaceCanada.ca'
const DISCLAIMER =
  'This is a quote, not an invoice. Figures are shown as starting at and may change with your circumstances. All amounts are in Canadian dollars (CAD).'

// The built-in PDF fonts only cover basic Western characters, so swap the
// few typographic ones the pricing text uses for plain equivalents.
function clean(text: string): string {
  return text
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—−]/g, '-')
    .replace(/·/g, '|')
}

function money(amount: number): string {
  return `$${formatMoney(amount)}`
}

function longDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number)
  if (!y || !m || !d) return iso
  return new Date(y, m - 1, d).toLocaleDateString('en-CA', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  })
}

// The logo as a data URL plus its shape, so it can be placed without stretching.
async function loadLogo(): Promise<{ data: string; width: number; height: number } | null> {
  try {
    const blob = await (await fetch('/infoplace-logo.png')).blob()
    const data = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(String(reader.result))
      reader.onerror = () => reject(reader.error)
      reader.readAsDataURL(blob)
    })
    const size = await new Promise<{ width: number; height: number }>((resolve, reject) => {
      const img = new Image()
      img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight })
      img.onerror = () => reject(new Error('logo'))
      img.src = data
    })
    return { data, ...size }
  } catch {
    // A quote without the logo is better than no quote.
    return null
  }
}

export function quoteFileName(details: Pick<QuotePdfDetails, 'clientName' | 'date'>): string {
  const who = details.clientName.trim().replace(/[^\w]+/g, '-').replace(/^-|-$/g, '')
  return `InfoPlace-quote-${who || 'client'}-${details.date}.pdf`
}

export async function downloadQuotePdf(details: QuotePdfDetails): Promise<void> {
  const [{ jsPDF }, logo] = await Promise.all([import('jspdf'), loadLogo()])
  const doc = new jsPDF({ unit: 'pt', format: 'letter' })
  const pageW = doc.internal.pageSize.getWidth()
  const pageH = doc.internal.pageSize.getHeight()
  const contentW = pageW - MARGIN * 2
  const bottom = pageH - 70
  let y = MARGIN

  const color = (c: [number, number, number]) => doc.setTextColor(c[0], c[1], c[2])
  const text = (
    value: string,
    x: number,
    at: number,
    opts: { size?: number; bold?: boolean; color?: [number, number, number]; align?: 'left' | 'right' } = {}
  ) => {
    doc.setFont('helvetica', opts.bold ? 'bold' : 'normal')
    doc.setFontSize(opts.size ?? 10)
    color(opts.color ?? INK)
    doc.text(clean(value), x, at, { align: opts.align ?? 'left' })
  }
  const wrap = (value: string, width: number, size: number, bold = false): string[] => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal')
    doc.setFontSize(size)
    return doc.splitTextToSize(clean(value), width) as string[]
  }
  const rule = (at: number, c = RULE) => {
    doc.setDrawColor(c[0], c[1], c[2])
    doc.setLineWidth(0.6)
    doc.line(MARGIN, at, pageW - MARGIN, at)
  }
  // Start a new page if the next block of height h wouldn't fit.
  const ensure = (h: number) => {
    if (y + h > bottom) {
      doc.addPage()
      y = MARGIN
    }
  }
  const heading = (label: string) => {
    // Room for the heading and the first line under it, so a heading is never left alone.
    ensure(64)
    y += 10
    text(label.toUpperCase(), MARGIN, y, { size: 8.5, bold: true, color: RED })
    y += 6
    rule(y, RED)
    y += 16
  }

  // Header: logo on the left, quote details on the right.
  if (logo) {
    const h = 44
    doc.addImage(logo.data, 'PNG', MARGIN, y, (h * logo.width) / logo.height, h)
  } else {
    text('InfoPlace Canada', MARGIN, y + 24, { size: 16, bold: true, color: RED })
  }
  text('Fee Quote', pageW - MARGIN, y + 14, { size: 20, bold: true, align: 'right' })
  text(longDate(details.date), pageW - MARGIN, y + 30, { size: 9.5, color: MUTED, align: 'right' })
  if (details.fileRef.trim()) {
    text(`File no. ${details.fileRef.trim()}`, pageW - MARGIN, y + 43, {
      size: 9.5,
      color: MUTED,
      align: 'right',
    })
  }
  y += 62
  rule(y)
  y += 22

  // Who it is for and who prepared it.
  text('PREPARED FOR', MARGIN, y, { size: 8, bold: true, color: MUTED })
  text('PREPARED BY', MARGIN + contentW / 2, y, { size: 8, bold: true, color: MUTED })
  y += 15
  text(details.clientName.trim() || '-', MARGIN, y, { size: 12, bold: true })
  text(details.preparedBy.trim() || '-', MARGIN + contentW / 2, y, { size: 12, bold: true })
  y += 26

  // The service.
  text(details.categoryName, MARGIN, y, { size: 8.5, bold: true, color: MUTED })
  y += 16
  for (const row of wrap(details.serviceName, contentW, 14, true)) {
    text(row, MARGIN, y, { size: 14, bold: true })
    y += 17
  }
  if (details.quote.tierLabel) {
    text(details.quote.tierLabel, MARGIN, y, { size: 10, color: MUTED })
    y += 14
  }
  if (details.categoryNote) {
    for (const row of wrap(details.categoryNote, contentW, 9)) {
      text(row, MARGIN, y, { size: 9, color: MUTED })
      y += 12
    }
  }
  y += 4

  // Fees.
  const amountX = pageW - MARGIN
  const labelW = contentW - 90
  const feeRow = (line: QuoteLine, sign = '') => {
    const labelRows = wrap(line.label, labelW, 10)
    const detailRows = line.detail ? wrap(line.detail, labelW, 8.5) : []
    ensure(labelRows.length * 13 + detailRows.length * 11 + 12)
    const top = y
    for (const row of labelRows) {
      text(row, MARGIN, y, { size: 10 })
      y += 13
    }
    for (const row of detailRows) {
      text(row, MARGIN, y, { size: 8.5, color: MUTED })
      y += 11
    }
    text(`${sign}${money(line.amount)}`, amountX, top, { size: 10, bold: true, align: 'right' })
    y += 4
    rule(y)
    y += 12
  }

  heading('Your fees')
  const { quote } = details
  quote.lines.forEach((line) => feeRow(line))
  if (quote.intakeLines.length > 0) {
    ensure(30)
    text('Complexity', MARGIN, y, { size: 8.5, bold: true, color: MUTED })
    y += 14
    quote.intakeLines.forEach((line) => feeRow(line))
  }
  if (quote.discount) {
    const row = wrap(quote.discount.label, labelW, 10, true)
    ensure(row.length * 13 + 12)
    const top = y
    for (const part of row) {
      text(part, MARGIN, y, { size: 10, bold: true, color: GOOD })
      y += 13
    }
    text(`- ${money(quote.discount.amount)}`, amountX, top, {
      size: 10,
      bold: true,
      color: GOOD,
      align: 'right',
    })
    y += 4
    rule(y)
    y += 12
  }
  if (quote.expedite > 0) {
    feeRow({ label: 'Expedited processing', detail: '', amount: quote.expedite, discountable: false })
  }

  // The total, set apart from the lines above.
  ensure(60)
  y += 4
  doc.setFillColor(251, 238, 235)
  doc.roundedRect(MARGIN, y, contentW, 44, 6, 6, 'F')
  text('QUOTE TO COMMENCE (STARTING AT)', MARGIN + 14, y + 19, { size: 8.5, bold: true, color: RED })
  text('Canadian dollars', MARGIN + 14, y + 33, { size: 8.5, color: MUTED })
  text(`${money(quote.total)} CAD`, amountX - 14, y + 29, { size: 18, bold: true, align: 'right' })
  y += 64

  if (quote.conditional.length > 0) {
    heading('If it arises later')
    const intro = wrap(
      'These are not part of the total above. They apply only if the situation comes up after your file has started.',
      contentW,
      9
    )
    for (const row of intro) {
      ensure(14)
      text(row, MARGIN, y, { size: 9, color: MUTED })
      y += 12
    }
    y += 4
    quote.conditional.forEach((line) => feeRow(line))
  }

  if (details.included.length > 0) {
    heading("What's included")
    for (const item of details.included) {
      const rows = wrap(item, contentW - 18, 10)
      ensure(rows.length * 13 + 6)
      doc.setFillColor(RED[0], RED[1], RED[2])
      doc.circle(MARGIN + 4, y - 3.2, 2, 'F')
      for (const row of rows) {
        text(row, MARGIN + 18, y, { size: 10 })
        y += 13
      }
      y += 5
    }
  }

  if (details.clientNote.trim()) {
    heading('A note for you')
    for (const paragraph of details.clientNote.trim().split(/\r?\n/)) {
      if (!paragraph.trim()) {
        y += 6
        continue
      }
      for (const row of wrap(paragraph, contentW, 10)) {
        ensure(14)
        text(row, MARGIN, y, { size: 10 })
        y += 13.5
      }
    }
  }

  // Footer on every page.
  const pages = doc.getNumberOfPages()
  for (let page = 1; page <= pages; page++) {
    doc.setPage(page)
    const footerY = pageH - 50
    rule(footerY)
    const note = wrap(DISCLAIMER, contentW, 8)
    note.forEach((row, i) => text(row, MARGIN, footerY + 13 + i * 10, { size: 8, color: MUTED }))
    const contactY = footerY + 13 + note.length * 10 + 4
    text(CONTACT, MARGIN, contactY, { size: 8, bold: true, color: RED })
    text(`Page ${page} of ${pages}`, pageW - MARGIN, contactY, {
      size: 8,
      color: MUTED,
      align: 'right',
    })
  }

  doc.save(quoteFileName(details))
}
