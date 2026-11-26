import { active, balance, type Row } from './index'

export function banks(rows: Row[]) {
  return active(rows, 'settings')
    .filter((row) => row.data.ref === 'bank')
    .sort((a, b) => (a.data.name || '').localeCompare(b.data.name || ''))
}

export function checkBank(
  rows: Row[],
  id: string | undefined,
  required = false,
) {
  if (!id && !required) return
  if (!banks(rows).some((bank) => bank.id === id))
    throw Error('Choose a bank account in Settings or select an existing bank.')
}

export function invoiceDue(rows: Row[], sale: Row) {
  const bounced = new Set(
    active(rows, 'cheque_event')
      .filter((row) => row.data.status === 'Bounced')
      .map((row) => row.data.ref),
  )
  const collected = active(rows, 'payment')
    .filter(
      (row) =>
        (row.data.ref === sale.id || row.data.invoice === sale.id) &&
        !bounced.has(row.id),
    )
    .reduce((total, row) => total + (row.data.amount || 0), 0)
  const credited = active(rows, 'return')
    .filter((row) => row.data.ref === sale.id)
    .reduce(
      (total, row) => total + (row.data.total || 0) - (row.data.paid || 0),
      0,
    )
  return Math.max(0, (sale.data.total || 0) - collected - credited)
}

export function collectibleInvoices(rows: Row[], customer?: string) {
  if (!customer || balance(rows, customer) <= 0) return []
  return active(rows, 'sale')
    .filter(
      (row) =>
        row.data.customer === customer &&
        row.data.status !== 'Voided' &&
        row.data.creditBank &&
        invoiceDue(rows, row) > 0,
    )
    .sort(
      (a, b) =>
        (a.data.date || '').localeCompare(b.data.date || '') ||
        a.created_at.localeCompare(b.created_at),
    )
}

export function bankEntries(rows: Row[], account: string) {
  const entries: {
    id: string
    date?: string
    label: string
    amount: number
  }[] = []
  const references = new Map(rows.map((row) => [row.id, row.data.code]))
  for (const row of rows) {
    if (row.deleted_at) continue
    const {
      bank,
      invoice,
      ref,
      method,
      value = 1,
      amount = 0,
      code,
      date,
      splits,
    } = row.data
    if (bank === account && method === 'Bank' && row.kind === 'payment')
      entries.push({
        id: row.id,
        date,
        label:
          [code || references.get(ref || ''), references.get(invoice || '')]
            .filter(Boolean)
            .join(' / ') || 'Bank payment',
        amount: amount * value,
      })
    if (bank === account && method === 'Bank' && row.kind === 'expense')
      entries.push({
        id: row.id,
        date,
        label: row.data.name || 'Expense',
        amount: -amount,
      })
    if (row.kind === 'return' || row.kind === 'purchase_return') {
      const refunded = (splits || [])
        .filter((split) => split.bank === account && split.method === 'Bank')
        .reduce((sum, split) => sum + split.amount, 0)
      if (refunded)
        entries.push({
          id: row.id,
          date,
          label: code || 'Refund',
          amount: refunded * (row.kind === 'return' ? -1 : 1),
        })
    }
  }
  return entries.sort((a, b) => (b.date || '').localeCompare(a.date || ''))
}
