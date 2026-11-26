import { active, shopDay, type Row } from '../../lib/db'
export const ageLabels = ['0–30 days', '31–60 days', '61–90 days', '90+ days']
export function receivablesAging(rows: Row[], asOf = shopDay()) {
  const customers = active(rows, 'customer')
  const accountEntries = new Map<string, Row[]>()
  for (const row of active(rows, 'ledger')) {
    const { party, date } = row.data
    if (!party || !date || date > asOf) continue
    const entries = accountEntries.get(party) || []
    entries.push(row)
    accountEntries.set(party, entries)
  }
  const result = customers.map((p) => {
    const outstanding: { date: string; amount: number }[] = []
    let unapplied = 0,
      first = 0
    for (const row of (accountEntries.get(p.id) || []).sort(
      (a, b) =>
        (a.data.date || '').localeCompare(b.data.date || '') ||
        a.created_at.localeCompare(b.created_at),
    )) {
      const amount = row.data.amount || 0
      if (amount > 0) {
        const applied = Math.min(amount, unapplied)
        unapplied -= applied
        if (amount > applied)
          outstanding.push({ date: row.data.date!, amount: amount - applied })
      } else {
        let credit = -amount
        while (credit > 0 && first < outstanding.length) {
          const invoice = outstanding[first],
            applied = Math.min(invoice.amount, credit)
          credit -= applied
          invoice.amount -= applied
          if (invoice.amount === 0) first++
        }
        unapplied += credit
      }
    }
    const totals = [0, 0, 0, 0]
    for (const entry of outstanding.slice(first)) {
      const days = Math.round(
        (Date.parse(asOf) - Date.parse(entry.date)) / 86400000,
      )
      totals[days <= 30 ? 0 : days <= 60 ? 1 : days <= 90 ? 2 : 3] +=
        entry.amount
    }
    return {
      id: p.id,
      name: p.data.name || '',
      totals,
      total: totals.reduce((a, n) => a + n, 0),
    }
  })
  return result.filter((r) => r.total > 0).sort((a, b) => b.total - a.total)
}
