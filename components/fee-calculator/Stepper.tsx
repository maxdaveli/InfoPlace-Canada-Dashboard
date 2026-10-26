// A number with – and + buttons, for "how many of these".
export function Stepper({
  value,
  min = 0,
  label,
  onChange,
}: {
  value: number
  min?: number
  label: string
  onChange: (value: number) => void
}) {
  const set = (next: number) => onChange(Math.max(min, Math.floor(next) || min))
  return (
    <div className="fc-stepper">
      <button type="button" aria-label={`One fewer: ${label}`} onClick={() => set(value - 1)}>
        &ndash;
      </button>
      <input
        type="number"
        min={min}
        value={value}
        aria-label={label}
        onChange={(e) => set(Number(e.target.value))}
      />
      <button type="button" aria-label={`One more: ${label}`} onClick={() => set(value + 1)}>
        +
      </button>
    </div>
  )
}
