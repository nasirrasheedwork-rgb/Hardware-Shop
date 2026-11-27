import { active, shopDay, type Row } from '../../lib/db'

export const ageLabels = ['0–30 days', '31–60 days', '61–90 days', '91+ days']

export function receivablesAging(
  rows: Row[],
  asOf = shopDay(),
  purchaseDate = '',
) {
  const byId = new Map(
    rows.filter((row) => !row.deleted_at).map((row) => [row.id, row]),
  )
  const bounced = new Set(
    active(rows, 'cheque_event')
      .filter(
        (row) =>
          row.data.status === 'Bounced' &&
          row.data.date &&
          row.data.date <= asOf,
      )
      .map((row) => row.data.ref),
  )
  const accountEntries = new Map<string, Row[]>()
  for (const row of active(rows, 'ledger')) {
    const { party, date, ref } = row.data
    if (!party || !date || date > asOf) continue
    const source = ref ? byId.get(ref) : undefined
    if (
      bounced.has(ref) ||
      (source?.kind === 'cheque_event' && bounced.has(source.data.ref))
    )
      continue
    const entries = accountEntries.get(party) || []
    entries.push(row)
    accountEntries.set(party, entries)
  }
  return active(rows, 'customer')
    .map((customer) => {
      const outstanding: { date: string; amount: number; sale?: string }[] = []
      const bySale = new Map<string, (typeof outstanding)[number]>()
      let unapplied = 0
      let first = 0
      for (const row of (accountEntries.get(customer.id) || []).sort(
        (a, b) =>
          a.data.date!.localeCompare(b.data.date!) ||
          a.created_at.localeCompare(b.created_at),
      )) {
        const { amount = 0, date, ref } = row.data
        const source = ref ? byId.get(ref) : undefined
        if (amount > 0) {
          const applied = Math.min(amount, unapplied)
          unapplied -= applied
          if (amount > applied) {
            const entry = {
              date: date!,
              amount: amount - applied,
              sale: source?.kind === 'sale' ? source.id : undefined,
            }
            outstanding.push(entry)
            if (entry.sale) bySale.set(entry.sale, entry)
          }
        } else {
          let credit = -amount
          const invoiceId =
            source?.kind === 'payment'
              ? source.data.invoice || source.data.ref
              : source?.kind === 'return'
                ? source.data.ref
                : undefined
          const linked = invoiceId ? bySale.get(invoiceId) : undefined
          if (linked) {
            const applied = Math.min(credit, linked.amount)
            linked.amount -= applied
            credit -= applied
          }
          while (credit > 0 && first < outstanding.length) {
            const entry = outstanding[first]
            const applied = Math.min(entry.amount, credit)
            credit -= applied
            entry.amount -= applied
            if (entry.amount === 0) first++
          }
          unapplied += credit
        }
      }
      const totals = [0, 0, 0, 0]
      const purchaseDates = new Set<string>()
      for (const entry of outstanding.slice(first)) {
        if (
          !entry.amount ||
          (purchaseDate && (!entry.sale || entry.date !== purchaseDate))
        )
          continue
        const days = Math.round(
          (Date.parse(asOf) - Date.parse(entry.date)) / 86400000,
        )
        totals[days <= 30 ? 0 : days <= 60 ? 1 : days <= 90 ? 2 : 3] +=
          entry.amount
        if (entry.sale) purchaseDates.add(entry.date)
      }
      return {
        id: customer.id,
        name: customer.data.name || '',
        outstanding: outstanding.filter((entry) => entry.amount > 0),
        purchaseDates: Array.from(purchaseDates).sort().reverse(),
        totals,
        total: totals.reduce((sum, amount) => sum + amount, 0),
      }
    })
    .filter((entry) => entry.total > 0)
    .sort((a, b) => b.total - a.total)
}
