import { formatMoney, type Quote, type QuoteLine } from '@/lib/fee-calculator/quote'

function Line({ line }: { line: QuoteLine }) {
  return (
    <div className="fc-line">
      <div className="fc-line-text">
        {line.label}
        {line.detail && <small>{line.detail}</small>}
      </div>
      <div className="fc-line-amount">{formatMoney(line.amount)}</div>
    </div>
  )
}

// The quote as it builds, on the right of the calculator.
export function LiveQuote({ serviceName, quote }: { serviceName?: string; quote: Quote | null }) {
  return (
    <div className="fc-quote-panel">
      <div className="fc-quote-head">
        <div className="fc-kicker">Live quote</div>
        <div className="fc-quote-service">{serviceName ?? 'Select a service to begin'}</div>
      </div>

      {quote ? (
        <>
          <div className="fc-quote-body">
            {quote.lines.map((line, i) => (
              <Line key={i} line={line} />
            ))}
            {quote.intakeLines.length > 0 && (
              <>
                <div className="fc-sect">Complexity</div>
                {quote.intakeLines.map((line, i) => (
                  <Line key={i} line={line} />
                ))}
              </>
            )}
            {quote.discount && (
              <div className="fc-line fc-line-disc">
                <div className="fc-line-text">{quote.discount.label}</div>
                <div className="fc-line-amount">&minus; {formatMoney(quote.discount.amount)}</div>
              </div>
            )}
            {quote.expedite > 0 && (
              <div className="fc-line">
                <div className="fc-line-text">Expedited processing</div>
                <div className="fc-line-amount">{formatMoney(quote.expedite)}</div>
              </div>
            )}
          </div>
          <div className="fc-total">
            <div>
              <div className="fc-total-kicker">Starting at</div>
              <div className="fc-total-label">Quote to commence</div>
            </div>
            <div>
              <span className="fc-total-amount">${formatMoney(quote.total)}</span>
              <span className="fc-total-cad">CAD</span>
            </div>
          </div>
          {quote.conditional.length > 0 && (
            <div className="fc-cond">
              <div className="fc-sect">If it arises later (not in total)</div>
              {quote.conditional.map((line, i) => (
                <Line key={i} line={line} />
              ))}
            </div>
          )}
        </>
      ) : (
        <div className="fc-empty">
          Choose a category and service on the left and the quote will build here automatically.
        </div>
      )}
    </div>
  )
}
