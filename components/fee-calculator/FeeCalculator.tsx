'use client'

import { useState } from 'react'
import { CATEGORIES, type AddOn } from '@/lib/fee-calculator/pricing'
import { downloadQuotePdf } from '@/lib/fee-calculator/pdf'
import {
  buildQuote,
  DISCOUNT_OPTIONS,
  EMPTY_INPUT,
  EXPEDITE_OPTIONS,
  formatMoney,
  hasRefusalOption,
  needsTwoAdultsReminder,
  quantityLabel,
  type QuoteInput,
} from '@/lib/fee-calculator/quote'
import { LiveQuote } from './LiveQuote'
import { Stepper } from './Stepper'

const PREPARED_BY = [
  'Florence Akpan, RCIC, CPA, CMA',
  'Hailey Nguyen',
  'Omaima Junaid',
  'Asha Ali',
]
const OTHER = '__other'

function todayISO(): string {
  const now = new Date()
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10)
}

// One add-on with its price and a counter.
function AddOnRow({
  item,
  value,
  onChange,
}: {
  item: AddOn
  value: number
  onChange: (n: number) => void
}) {
  return (
    <div className="fc-addon">
      <div className="fc-addon-text">
        {item.label}
        <span className="fc-addon-price">
          {item.startingAt && 'starting at '}
          {formatMoney(item.fee)} CAD{item.unit && ` per ${item.unit}`}
          {item.noDiscountNote && (
            <>
              {' '}
              &middot; <span className="fc-warn">no discount</span>
            </>
          )}
        </span>
      </div>
      <Stepper
        value={value}
        label={`${item.label} (${quantityLabel(1, item.unit)})`}
        onChange={onChange}
      />
    </div>
  )
}

export function FeeCalculator() {
  // Who the quote is for. These go on the client PDF.
  const [clientName, setClientName] = useState('')
  const [fileRef, setFileRef] = useState('')
  const [preparedBy, setPreparedBy] = useState('')
  const [preparedByOther, setPreparedByOther] = useState('')
  const [quoteDate, setQuoteDate] = useState(todayISO)

  // The service being priced.
  const [categoryKey, setCategoryKey] = useState('')
  const [streamId, setStreamId] = useState('')
  const [input, setInput] = useState<QuoteInput>(EMPTY_INPUT)

  // What goes on the client's copy: everything the service includes is ticked
  // unless staff untick it, so only the unticked ones are remembered.
  const [unticked, setUnticked] = useState<string[]>([])
  const [clientNote, setClientNote] = useState('')
  const [pdfState, setPdfState] = useState<'idle' | 'working' | 'failed'>('idle')

  const category = categoryKey ? CATEGORIES[categoryKey] : null
  const stream = category?.streams.find((s) => s.id === streamId) ?? null
  const quote = category && stream ? buildQuote(category, stream, input) : null

  // Cards that don't apply to a category are left out, so number the rest in order.
  const hasIntake = Boolean(category?.intake.length)
  const hasPost = Boolean(category?.post.length)
  const stepPost = hasIntake ? 4 : 3
  const stepExpedite = stepPost + (hasPost ? 1 : 0)
  const stepDiscount = stepExpedite + 1
  const stepClient = stepDiscount + (category?.noDiscount ? 0 : 1)

  const update = (patch: Partial<QuoteInput>) => setInput((prev) => ({ ...prev, ...patch }))

  // Picking a different category or service starts the price choices again.
  function pickCategory(key: string) {
    setCategoryKey(key)
    setStreamId('')
    setInput(EMPTY_INPUT)
    setUnticked([])
  }
  function pickStream(id: string) {
    setStreamId(id)
    // Complexities, expedite and discount belong to the whole quote, so they stay.
    setInput((prev) => ({ ...prev, tierIdx: 0, childCount: 1, extras: {} }))
    setUnticked([])
  }

  function toggleIncluded(item: string) {
    setUnticked((prev) => (prev.includes(item) ? prev.filter((i) => i !== item) : [...prev, item]))
  }

  async function downloadPdf() {
    if (!category || !stream || !quote) return
    setPdfState('working')
    try {
      await downloadQuotePdf({
        clientName,
        fileRef,
        preparedBy: preparedBy === OTHER ? preparedByOther : preparedBy,
        date: quoteDate,
        categoryName: category.name,
        categoryNote: category.catNote,
        serviceName: stream.name,
        included: stream.incl.filter((item) => !unticked.includes(item)),
        clientNote,
        quote,
      })
      setPdfState('idle')
    } catch {
      setPdfState('failed')
    }
  }

  return (
    <div className="fc-grid">
      <div className="fc-inputs">
        <section className="fc-card">
          <h2>
            <span className="fc-step">1</span>Client &amp; file details
          </h2>
          <div className="fc-row2">
            <label className="fc-field">
              <span className="fc-label">Client name</span>
              <input
                type="text"
                value={clientName}
                placeholder="e.g. J. Applicant"
                onChange={(e) => setClientName(e.target.value)}
              />
            </label>
            <label className="fc-field">
              <span className="fc-label">File / reference no. (optional)</span>
              <input
                type="text"
                value={fileRef}
                placeholder="e.g. IPC-2026-0142"
                onChange={(e) => setFileRef(e.target.value)}
              />
            </label>
          </div>
          <div className="fc-row2">
            <label className="fc-field">
              <span className="fc-label">Prepared by</span>
              <select value={preparedBy} onChange={(e) => setPreparedBy(e.target.value)}>
                <option value="">Select&hellip;</option>
                {PREPARED_BY.map((name) => (
                  <option key={name}>{name}</option>
                ))}
                <option value={OTHER}>Other&hellip;</option>
              </select>
            </label>
            <label className="fc-field">
              <span className="fc-label">Date</span>
              <input type="date" value={quoteDate} onChange={(e) => setQuoteDate(e.target.value)} />
            </label>
          </div>
          {preparedBy === OTHER && (
            <label className="fc-field">
              <span className="fc-label">Prepared by (name)</span>
              <input
                type="text"
                value={preparedByOther}
                placeholder="Full name"
                onChange={(e) => setPreparedByOther(e.target.value)}
              />
            </label>
          )}
        </section>

        <section className="fc-card">
          <h2>
            <span className="fc-step">2</span>Service
          </h2>

          <label className="fc-field">
            <span className="fc-label">Service category</span>
            <select value={categoryKey} onChange={(e) => pickCategory(e.target.value)}>
              <option value="">Select a category&hellip;</option>
              {Object.entries(CATEGORIES).map(([key, c]) => (
                <option key={key} value={key}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          {category?.catNote && <div className="fc-note fc-note-info">{category.catNote}</div>}

          {category && (
            <label className="fc-field">
              <span className="fc-label">Service / stream</span>
              <select value={streamId} onChange={(e) => pickStream(e.target.value)}>
                <option value="">Select&hellip;</option>
                {category.streams.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          {stream?.note && <div className="fc-note fc-note-info">{stream.note}</div>}

          {stream?.tiers && (
            <label className="fc-field">
              <span className="fc-label">{stream.tierLab ?? 'Applicants / family size'}</span>
              <select
                value={input.tierIdx}
                onChange={(e) => update({ tierIdx: Number(e.target.value) })}
              >
                {stream.tiers.map((tier, i) => (
                  <option key={tier.label} value={i}>
                    {tier.label} &mdash; {formatMoney(tier.base)} CAD
                  </option>
                ))}
              </select>
            </label>
          )}

          {stream?.childBase != null && (
            <div className="fc-field">
              <span className="fc-label">Number of children</span>
              <div className="fc-addon">
                <div className="fc-addon-text">
                  Children in this application
                  <span className="fc-addon-price">
                    {formatMoney(stream.childAddl ?? 0)} CAD per additional child
                  </span>
                </div>
                <Stepper
                  value={input.childCount}
                  min={1}
                  label="Children in this application"
                  onChange={(childCount) => update({ childCount })}
                />
              </div>
            </div>
          )}

          {stream && hasRefusalOption(stream) && (
            <fieldset className="fc-field fc-fieldset">
              <legend className="fc-label">
                {stream.refusalLab ?? 'Previous refusal of this application type?'}
              </legend>
              <div className="fc-radios">
                <label className={input.refusal ? '' : 'fc-on'}>
                  <input
                    type="radio"
                    name="refusal"
                    checked={!input.refusal}
                    onChange={() => update({ refusal: false })}
                  />
                  <span>
                    <b>No</b> &mdash; standard pricing
                  </span>
                </label>
                <label className={input.refusal ? 'fc-on' : ''}>
                  <input
                    type="radio"
                    name="refusal"
                    checked={input.refusal}
                    onChange={() => update({ refusal: true })}
                  />
                  <span>
                    <b>Yes</b> &mdash; previously refused
                    <span className="fc-radio-desc">
                      Applies the refusal-column pricing for this service.
                    </span>
                  </span>
                </label>
              </div>
            </fieldset>
          )}

          {stream?.extras && (
            <>
              <div className="fc-subhead">Add-ons</div>
              {stream.extras.map((extra) => (
                <AddOnRow
                  key={extra.id}
                  item={extra}
                  value={input.extras[extra.id] ?? 0}
                  onChange={(n) => update({ extras: { ...input.extras, [extra.id]: n } })}
                />
              ))}
            </>
          )}

          {stream && needsTwoAdultsReminder(stream, input.tierIdx) && (
            <div className="fc-note">
              <span>
                <b>Reminder:</b> if the two adults are not spouses or partners, quote as two separate
                principal applicants even if filed together.
              </span>
            </div>
          )}
        </section>

        {stream && category && category.intake.length > 0 && (
          <section className="fc-card">
            <h2>
              <span className="fc-step">3</span>Complexity
            </h2>
            <div className="fc-note fc-note-info">
              Extra charges for complications known at intake. Leave at 0 if none apply.
            </div>
            {category.intake.map((item) => (
              <AddOnRow
                key={item.id}
                item={item}
                value={input.intake[item.id] ?? 0}
                onChange={(n) => update({ intake: { ...input.intake, [item.id]: n } })}
              />
            ))}
          </section>
        )}

        {stream && category && category.post.length > 0 && (
          <section className="fc-card">
            <h2>
              <span className="fc-step">{stepPost}</span>If it arises later
            </h2>
            <div className="fc-note fc-note-info">
              Charged only if the situation comes up after the file starts. Shown on the quote
              separately and not added to the total.
            </div>
            {category.post.map((item) => (
              <AddOnRow
                key={item.id}
                item={item}
                value={input.post[item.id] ?? 0}
                onChange={(n) => update({ post: { ...input.post, [item.id]: n } })}
              />
            ))}
          </section>
        )}

        {stream && (
          <section className="fc-card">
            <h2>
              <span className="fc-step">{stepExpedite}</span>Expedited processing
            </h2>
            <div className="fc-radios">
              {EXPEDITE_OPTIONS.map((option) => (
                <label key={option.fee} className={input.expedite === option.fee ? 'fc-on' : ''}>
                  <input
                    type="radio"
                    name="expedite"
                    checked={input.expedite === option.fee}
                    onChange={() => update({ expedite: option.fee })}
                  />
                  <span>
                    <b>{option.label}</b>
                    {option.fee > 0 ? ` · +${formatMoney(option.fee)} CAD` : ' — standard timeline'}
                  </span>
                </label>
              ))}
            </div>
          </section>
        )}

        {stream && category && !category.noDiscount && (
          <section className="fc-card">
            <h2>
              <span className="fc-step">{stepDiscount}</span>Discount
            </h2>
            <div className="fc-radios">
              {DISCOUNT_OPTIONS.map((option) => (
                <label
                  key={option.value}
                  className={input.discount === option.value ? 'fc-on' : ''}
                >
                  <input
                    type="radio"
                    name="discount"
                    checked={input.discount === option.value}
                    onChange={() => update({ discount: option.value })}
                  />
                  <span>
                    <b>{option.label}</b>
                    {option.desc && <span className="fc-radio-desc">{option.desc}</span>}
                  </span>
                </label>
              ))}
            </div>
            {input.discount === 'consult' && (
              <label className="fc-field fc-consult">
                <span className="fc-label">Consultation amount to deduct (CAD)</span>
                <input
                  type="number"
                  min={0}
                  step={25}
                  value={input.consultAmount || ''}
                  placeholder="0"
                  onChange={(e) => update({ consultAmount: Number(e.target.value) || 0 })}
                />
              </label>
            )}
            <div className="fc-note">
              One discount per client. A percentage discount can&rsquo;t be combined with a
              consultation deduction. Discounts only reduce fees marked as discountable.
            </div>
          </section>
        )}

        {stream && (
          <section className="fc-card">
            <h2>
              <span className="fc-step">{stepClient}</span>For the client&rsquo;s copy
            </h2>
            <div className="fc-subhead">What&rsquo;s included</div>
            <div className="fc-note fc-note-info">
              Printed on the PDF. Untick anything that doesn&rsquo;t apply to this client.
            </div>
            <div className="fc-checks">
              {stream.incl.map((item) => (
                <label key={item}>
                  <input
                    type="checkbox"
                    checked={!unticked.includes(item)}
                    onChange={() => toggleIncluded(item)}
                  />
                  <span>{item}</span>
                </label>
              ))}
            </div>
            <label className="fc-field fc-clientnote">
              <span className="fc-label">Note to the client (optional)</span>
              <textarea
                value={clientNote}
                rows={4}
                maxLength={1500}
                placeholder="e.g. This quote is valid for 30 days. We'll book your document review once the retainer is received."
                onChange={(e) => setClientNote(e.target.value)}
              />
            </label>
          </section>
        )}
      </div>

      <aside className="fc-quote">
        <LiveQuote serviceName={stream?.name} quote={quote} />
        <button
          type="button"
          className="fc-pdf-btn"
          disabled={!quote || pdfState === 'working'}
          onClick={downloadPdf}
        >
          {pdfState === 'working' ? 'Making the PDF…' : 'Download client quote (PDF)'}
        </button>
        {pdfState === 'failed' && (
          <div className="fc-pdf-error" role="alert">
            The PDF couldn&rsquo;t be made. Try again.
          </div>
        )}
        <div className="fc-contact">
          <b>infoplacecanada.ca</b> &nbsp;|&nbsp; (519) 900-0199 &nbsp;|&nbsp; ask@InfoPlaceCanada.ca
        </div>
      </aside>
    </div>
  )
}
