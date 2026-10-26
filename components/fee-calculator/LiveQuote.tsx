import { formatMoney, type Quote } from '@/lib/fee-calculator/quote'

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
              <div key={i} className="fc-line">
                <div className="fc-line-text">
                  {line.label}
                  {line.detail && <small>{line.detail}</small>}
                </div>
                <div className="fc-line-amount">{formatMoney(line.amount)}</div>
              </div>
            ))}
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
        </>
      ) : (
        <div className="fc-empty">
          Choose a category and service on the left and the quote will build here automatically.
        </div>
      )}
    </div>
  )
}
