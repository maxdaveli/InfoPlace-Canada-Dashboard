type Row = {
  staff: string
  mattersSubmitted: number
  applicantsSubmitted: number
}

export function TeamPerformanceTable({ rows }: { rows: Row[] }) {
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Responsible Attorney</th>
            <th>Matters Submitted</th>
            <th>Applications Submitted</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.staff}>
              <td className="client">{r.staff}</td>
              <td className="num">{r.mattersSubmitted}</td>
              <td className="num">{r.applicantsSubmitted}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
