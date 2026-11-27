import { receivablesAging } from '../money/aging'
import {
  active,
  balance,
  mutate,
  shopDay,
  summarizeStock,
  uid,
  type Change,
  type Data,
  type Database,
  type Line,
  type Row,
} from '../../lib/db'
import { checkBank, invoiceDue } from '../../lib/db/banks'
export const methods = [
  'Cash',
  'Bank',
  'JazzCash',
  'Easypaisa',
  'Cheque',
  'Credit',
]
export const availableMethods = (rows: Row[]) => {
  const enabled = active(rows, 'settings').find(
    (row) => row.data.ref === 'shop',
  )?.data.paymentMethods
  return enabled
    ? methods.filter((method) => method === 'Cash' || enabled.includes(method))
    : methods
}
export const cashOf = (method: string, amount: number) =>
  method === 'Cash' ? amount : 0
export interface Session {
  db: Database
  actor: string
  cloud: boolean
  owner: boolean
  permissions?: string[]
}
export const permitted = (session: Session, capability: string) =>
  session.permissions ? session.permissions.includes(capability) : session.owner
export const commit = <T>(s: Session, work: Parameters<typeof mutate<T>>[2]) =>
  mutate(s.db, s.actor, work, s.cloud)
export const ledger = (
  party: string,
  amount: number,
  ref: string,
  date: string,
  note: string,
): Change => ({ kind: 'ledger', data: { party, amount, ref, date, note } })
export const movement = (
  product: string,
  qty: number,
  value: number,
  ref: string,
  date: string,
  reason: string,
): Change => ({
  kind: 'movement',
  data: { product, qty, value, ref, date, reason },
})
export function calculate(
  lines: Line[],
  delivery: number,
  labour: number,
  other: number,
  discount: number,
  round: boolean,
) {
  const subtotal = lines.reduce((sum, item) => sum + item.total, 0),
    charges = delivery + labour + other
  const net = Math.max(0, subtotal + charges - discount),
    total = round ? Math.round(net / 100) * 100 : net
  return {
    subtotal,
    charges,
    discount,
    total,
    rounding: total - net,
    delivery,
    labour,
    other,
  }
}
export const validCustomerPhone = (phone = '') =>
  /^[+\d ()-]+$/.test(phone.trim()) &&
  /^\d{7,15}$/.test(phone.replace(/\D/g, ''))
export const hasUdharDetails = (customer?: Data) =>
  !!customer?.name?.trim() && validCustomerPhone(customer.phone)

export function postDocument(
  s: Session,
  input: Data,
  kind: 'sale' | 'purchase' | 'quotation' | 'held',
  source?: string,
  allowCredit = false,
  demo = false,
) {
  if (kind === 'purchase' && !permitted(s, 'purchases'))
    throw Error('Owner access required.')
  return commit(s, async (rows, next) => {
    const id = uid(),
      date = input.date || shopDay(),
      code = await next(date),
      changes: Change[] = [],
      previous = source
        ? rows.find((r) => r.id === source && !r.deleted_at)
        : undefined
    if (
      source &&
      (!previous ||
        !['held', 'quotation'].includes(previous.kind) ||
        previous.data.status === 'Converted')
    )
      throw Error('This document is no longer available.')
    const available = summarizeStock(rows),
      settings = active(rows, 'settings').find(
        (r) => r.data.ref === 'shop',
      )?.data
    const products = new Map(active(rows, 'product').map((p) => [p.id, p]))
    const profile = rows.find((r) => r.id === input.customer)?.data.partyType
    const lines = (input.lines || []).map((line) => {
      const p = products.get(line.product),
        u = p?.data.units?.find((u) => u.unit === line.unit)
      if (!p || p.data.inactive || !u)
        throw Error('An item or unit is no longer available.')
      const rate =
        permitted(s, 'discounts') || kind === 'purchase'
          ? line.rate
          : profile === 'Contractor'
            ? u.wholesale || u.retail
            : profile === 'Builder/Company'
              ? u.special || u.wholesale || u.retail
              : u.retail
      const discount =
        permitted(s, 'discounts') || kind === 'purchase' ? line.discount : 0
      if (
        !Number.isFinite(line.qty) ||
        line.qty <= 0 ||
        !Number.isSafeInteger(rate) ||
        rate < 0 ||
        discount > Math.round(rate * line.qty) ||
        discount < 0
      )
        throw Error('Check item quantities, rates and discounts.')
      const qty = Math.round(line.qty * u.factor * 1e6) / 1e6
      if (qty <= 0) throw Error('Quantity is below the supported precision.')
      const existing = available.get(p.id) || { qty: 0, value: 0 }
      const cost =
        existing.qty > 0 ? Math.round((existing.value / existing.qty) * qty) : 0
      if (kind === 'sale' || kind === 'purchase') {
        const out = kind === 'sale',
          delta = out ? -qty : qty,
          value = out ? -cost : Math.round(rate * line.qty) - discount
        if (out && !settings?.negative && existing.qty + delta < -1e-7)
          throw Error((p.data.name || 'Item') + ' has insufficient stock.')
        available.set(p.id, {
          qty: existing.qty + delta,
          value: existing.value + value,
        })
        changes.push(movement(p.id, delta, value, id, date, kind))
      }
      return {
        ...line,
        name: p.data.name || '',
        sr: p.data.code,
        factor: u.factor,
        rate,
        discount,
        total: Math.round(rate * line.qty) - discount,
        cost,
      }
    })
    if (!lines.length) throw Error('Add at least one item.')
    const totals = calculate(
      lines,
      input.delivery || 0,
      input.labour || 0,
      input.other || 0,
      permitted(s, 'discounts') || kind === 'purchase'
        ? input.discount || 0
        : 0,
      !!settings?.nearest,
    )
    if (
      [
        totals.delivery,
        totals.labour,
        totals.other,
        totals.discount,
        totals.total,
      ].some((n) => !Number.isSafeInteger(n) || n < 0) ||
      totals.discount > totals.subtotal + totals.charges
    )
      throw Error('Check charges and the bill discount.')
    const transactional = kind === 'sale' || kind === 'purchase'
    const splits = transactional
      ? (input.splits || []).filter(
          (p) => p.amount > 0 && p.method !== 'Credit',
        )
      : []
    if (
      splits.some(
        (p) =>
          !availableMethods(rows).includes(p.method) ||
          !Number.isSafeInteger(p.amount),
      )
    )
      throw Error('Check payment amounts.')
    for (const payment of splits)
      if (payment.method === 'Bank') checkBank(rows, payment.bank, true)
    const paid = splits.reduce((a, p) => a + p.amount, 0)
    if (paid > totals.total)
      throw Error('Payments cannot exceed the bill total.')
    const party = kind === 'purchase' ? input.supplier : input.customer
    if (kind === 'purchase' && paid < totals.total && !party)
      throw Error('Choose a customer or supplier for the outstanding balance.')
    if (kind === 'purchase' && !party) throw Error('Choose a supplier.')
    if (!party && splits.some((p) => p.method === 'Cheque'))
      throw Error('Choose a customer for cheque payments.')
    const contact = party
      ? rows.find(
          (r) =>
            r.id === party &&
            !r.deleted_at &&
            !r.data.inactive &&
            r.kind === (kind === 'purchase' ? 'supplier' : 'customer'),
        )
      : undefined
    if (party && !contact) throw Error('Choose an active account.')
    if (
      kind === 'sale' &&
      paid < totals.total &&
      !hasUdharDetails(contact?.data)
    )
      throw Error(
        'Enter a customer name and valid phone number before saving an Udhar sale.',
      )
    const creditBank =
      kind === 'sale' && paid < totals.total ? input.creditBank : undefined
    if (creditBank) checkBank(rows, creditBank)
    const creditLimit = contact?.data.limit || 0
    const previousBalance = party ? balance(rows, party) : undefined
    if (
      kind === 'sale' &&
      party &&
      creditLimit &&
      (previousBalance || 0) + totals.total - paid > creditLimit &&
      !allowCredit
    )
      throw Error('CREDIT_LIMIT')
    changes.push({
      id,
      kind,
      data: {
        ...input,
        ...totals,
        lines,
        code,
        date,
        paid,
        splits,
        creditBank,
        previousBalance,
        nextBalance:
          transactional && previousBalance !== undefined
            ? previousBalance + totals.total - paid
            : undefined,
        status: kind === 'held' ? 'Held' : 'Completed',
      },
    })
    if (transactional) {
      if (party && totals.total)
        changes.push(ledger(party, totals.total, id, date, code))
      for (const payment of splits) {
        if (payment.method === 'Cheque' && (!input.cheque || !input.due))
          throw Error('Enter the cheque number and due date.')
        const paymentId = uid(),
          sign = kind === 'purchase' ? -1 : 1
        changes.push({
          id: paymentId,
          kind: 'payment',
          data: {
            ...payment,
            party,
            ref: id,
            date,
            cash: cashOf(payment.method, payment.amount) * sign,
            value: sign,
            cheque: input.cheque,
            due: input.due,
          },
        })
        if (party)
          changes.push(
            ledger(
              party,
              -payment.amount,
              paymentId,
              date,
              payment.method + ' payment',
            ),
          )
      }
    }
    if (previous)
      changes.push({
        id: previous.id,
        kind: previous.kind,
        data: { ...previous.data, status: 'Converted' },
      })
    return {
      changes: demo
        ? changes.map((change) => ({ ...change, demo: true }))
        : changes,
      result: id,
    }
  })
}
export function postPayment(s: Session, input: Data) {
  return commit(s, async (rows, next) => {
    const party = rows.find((r) => r.id === input.party && !r.deleted_at),
      amount = input.amount || 0,
      date = input.date || shopDay(),
      method = input.method || 'Cash'
    if (
      !party ||
      !['customer', 'supplier'].includes(party.kind) ||
      amount <= 0 ||
      !availableMethods(rows).includes(method) ||
      !Number.isSafeInteger(amount) ||
      method === 'Credit'
    )
      throw Error('Enter a valid party and payment.')
    if (party.kind === 'customer' && amount > balance(rows, party.id))
      throw Error('Payment cannot exceed the customer balance due.')
    if (!permitted(s, party.kind === 'customer' ? 'accounts' : 'purchases'))
      throw Error('Owner access required.')
    if (method === 'Cheque' && (!input.cheque || !input.due))
      throw Error('Enter the cheque number and due date.')
    const sale = input.invoice
      ? rows.find(
          (row) =>
            row.id === input.invoice &&
            row.kind === 'sale' &&
            !row.deleted_at &&
            row.data.customer === party.id &&
            row.data.status !== 'Voided',
        )
      : undefined
    if (input.invoice && !sale)
      throw Error('Choose an outstanding Udhar invoice for this customer.')
    if (
      sale &&
      amount > Math.min(invoiceDue(rows, sale), balance(rows, party.id))
    )
      throw Error('Payment cannot exceed the remaining Udhar balance.')
    if (sale && date < (sale.data.date || ''))
      throw Error('Payment date must be on or after the invoice date.')
    const bank = sale?.data.creditBank || input.bank
    if (
      sale?.data.creditBank &&
      (method !== 'Bank' || (input.bank && input.bank !== bank))
    )
      throw Error('Use the bank assigned to this invoice.')
    if (method === 'Bank') checkBank(rows, bank, true)
    const id = uid(),
      code = await next(date),
      sign = party.kind === 'supplier' ? -1 : 1
    return {
      changes: [
        {
          id,
          kind: 'payment',
          data: {
            ...input,
            code,
            date,
            amount,
            method,
            bank: method === 'Bank' ? bank : undefined,
            udharPurchases:
              party.kind === 'customer' && !sale
                ? receivablesAging(rows, '9999-12-31').find(
                    (account) => account.id === party.id,
                  )?.outstanding
                : undefined,
            invoiceBalanceAfter: sale
              ? invoiceDue(rows, sale) - amount
              : undefined,
            previousBalance: balance(rows, party.id),
            nextBalance: balance(rows, party.id) - amount,
            value: sign,
            cash: cashOf(method, amount) * sign,
          },
        },
        ledger(party.id, -amount, id, date, 'Payment ' + code),
      ],
      result: id,
    }
  })
}
export function chequeStatus(
  s: Session,
  id: string,
  status: 'Cleared' | 'Bounced',
) {
  if (!s.owner) throw Error('Owner access required.')
  return commit(s, (rows) => {
    const p = rows.find((row) => row.id === id && row.kind === 'payment')
    if (
      !p ||
      p.data.method !== 'Cheque' ||
      active(rows, 'cheque_event').some((row) => row.data.ref === id)
    )
      throw Error('This cheque is already resolved.')
    const date = shopDay(),
      event = uid()
    const changes: Change[] = [
      {
        id: event,
        kind: 'cheque_event',
        data: { ref: id, date, status, cheque: p.data.cheque },
      },
    ]
    if (
      status === 'Bounced' &&
      p.data.ref &&
      rows.some((r) => r.id === p.data.ref && r.data.status === 'Voided')
    )
      throw Error('This payment was reversed when its document was voided.')
    if (status === 'Bounced' && p.data.party)
      changes.push(
        ledger(p.data.party, p.data.amount || 0, event, date, 'Cheque bounced'),
      )
    return { changes, result: event }
  })
}
export function reverseDocument(
  s: Session,
  id: string,
  quantities: number[],
  reason: string,
  voided = false,
  refund = 0,
) {
  if (!permitted(s, 'reversals'))
    throw Error('Return and void permission is required.')
  return commit(s, async (rows, next) => {
    const original = rows.find(
      (r) =>
        r.id === id && !r.deleted_at && ['purchase', 'sale'].includes(r.kind),
    )
    if (!original || original.data.status === 'Voided' || !reason.trim())
      throw Error('A valid document and reason are required.')
    const buy = original.kind === 'purchase',
      kind = buy ? 'purchase_return' : 'return',
      date = shopDay(),
      ref = uid(),
      code = await next(date)
    const previous = active(rows, kind).filter((r) => r.data.ref === id)
    const remaining = (original.data.lines || []).map(
      (l, i) =>
        Math.round(
          (l.qty -
            previous.reduce((n, r) => n + (r.data.lines?.[i]?.qty || 0), 0)) *
            1e6,
        ) / 1e6,
    )
    const lines = (original.data.lines || []).map((line, i) => {
      const qty = voided ? remaining[i] : quantities[i] || 0
      if (qty < 0 || qty > remaining[i] || !Number.isFinite(qty))
        throw Error(
          'Return quantities exceed the remaining invoice quantities.',
        )
      const before = (line.qty - remaining[i]) / line.qty,
        after = (line.qty - remaining[i] + qty) / line.qty
      return {
        ...line,
        qty,
        total: Math.round(after * line.total) - Math.round(before * line.total),
        cost:
          Math.round(after * (line.cost || 0)) -
          Math.round(before * (line.cost || 0)),
      }
    })
    if (!lines.some((l) => l.qty > 0)) throw Error('Enter a return quantity.')
    const party = buy ? original.data.supplier : original.data.customer
    const already = previous.reduce((n, r) => n + (r.data.total || 0), 0)
    const full = lines.every((l, i) => l.qty === remaining[i])
    const total = full
      ? Math.max(0, (original.data.total || 0) - already)
      : Math.min(
          Math.max(0, (original.data.total || 0) - already),
          Math.round(
            (lines.reduce((n, l) => n + l.total, 0) *
              (original.data.total || 0)) /
              (original.data.subtotal || 1),
          ),
        )
    const linkedPayments = active(rows, 'payment').filter(
      (payment) => payment.data.invoice === id,
    )
    const refundable = Math.max(
      0,
      (original.data.paid || 0) +
        linkedPayments.reduce(
          (sum, payment) => sum + (payment.data.amount || 0),
          0,
        ) -
        previous.reduce((n, r) => n + (r.data.paid || 0), 0) -
        active(rows, 'payment')
          .filter(
            (p) =>
              p.data.ref === id &&
              active(rows, 'cheque_event').some(
                (e) => e.data.ref === p.id && e.data.status === 'Bounced',
              ),
          )
          .reduce((n, p) => n + (p.data.amount || 0), 0),
    )
    const paid = voided || !party ? Math.min(refundable, total) : refund
    if (
      !Number.isSafeInteger(paid) ||
      paid < 0 ||
      paid > Math.min(total, refundable)
    )
      throw Error('Refund exceeds the amount available.')
    const refunds: NonNullable<Data['splits']> = []
    if (paid > 0) {
      if (voided || !party) {
        let needed = paid
        const resolved = active(rows, 'cheque_event').filter(
          (r) => r.data.status === 'Bounced',
        )
        const deposits = new Map<
          string,
          { method: string; bank?: string; amount: number }
        >()
        const keyOf = (method?: string, bank?: string) =>
          (method || '') + '|' + (bank || '')
        for (const payment of active(rows, 'payment')) {
          const { ref, method, bank, amount = 0 } = payment.data
          if (
            (ref !== id && payment.data.invoice !== id) ||
            !method ||
            resolved.some((event) => event.data.ref === payment.id)
          )
            continue
          const key = keyOf(method, bank)
          deposits.set(key, {
            method,
            bank,
            amount: (deposits.get(key)?.amount || 0) + amount,
          })
        }
        for (const previousRefund of previous.flatMap(
          (row) => row.data.splits || [],
        )) {
          const deposit = deposits.get(
            keyOf(previousRefund.method, previousRefund.bank),
          )
          if (deposit) deposit.amount -= previousRefund.amount
        }
        for (const deposit of deposits.values()) {
          const amount = Math.min(needed, Math.max(0, deposit.amount))
          if (amount) refunds.push({ ...deposit, amount })
          needed -= amount
        }
        if (needed) refunds.push({ method: 'Cash', amount: needed })
      } else refunds.push({ method: 'Cash', amount: paid })
    }
    const cash =
      refunds
        .filter((p) => p.method === 'Cash')
        .reduce((n, p) => n + p.amount, 0) * (buy ? 1 : -1)
    const changes: Change[] = [
      {
        id: ref,
        kind,
        data: {
          code,
          date,
          ref: id,
          reason,
          lines,
          total,
          paid,
          splits: refunds,
          customer: original.data.customer,
          supplier: original.data.supplier,
          cash,
        },
      },
    ]
    const inventory = summarizeStock(rows)
    for (const line of lines.filter((l) => l.qty > 0)) {
      const qty = line.qty * line.factor
      const current = inventory.get(line.product) || { qty: 0, value: 0 }
      if (
        buy &&
        current.qty - qty < -1e-7 &&
        !active(rows, 'settings').find((r) => r.data.ref === 'shop')?.data
          .negative
      )
        throw Error('Insufficient stock for this purchase return.')
      inventory.set(line.product, {
        ...current,
        qty: current.qty + (buy ? -qty : qty),
      })
      changes.push(
        movement(
          line.product,
          qty * (buy ? -1 : 1),
          buy ? -line.total : line.cost || 0,
          ref,
          date,
          kind,
        ),
      )
    }
    if (party && total !== paid)
      changes.push(ledger(party, paid - total, ref, date, kind))
    if (voided)
      changes.push({
        id,
        kind: original.kind,
        data: { ...original.data, status: 'Voided', reason },
      })
    return { changes, result: ref }
  })
}
export function cashOpeningRecord(rows: Row[], date: string) {
  return active(rows, 'settings')
    .filter(
      (row) =>
        row.data.ref === 'cash-opening' &&
        row.data.date &&
        row.data.date <= date,
    )
    .sort(
      (a, b) =>
        b.data.date!.localeCompare(a.data.date!) ||
        b.updated_at.localeCompare(a.updated_at),
    )[0]
}

export function cashTotal(rows: Row[], through = shopDay(), from = '') {
  const opening = from ? undefined : cashOpeningRecord(rows, through)
  const start = from || opening?.data.date || ''
  const initial = opening?.data.amount || 0
  return rows
    .filter(
      (r) =>
        !r.deleted_at &&
        ['payment', 'expense', 'return', 'purchase_return'].includes(r.kind) &&
        (r.data.date || '') >= start &&
        (r.data.date || '') <= through,
    )
    .reduce((a, r) => a + (r.data.cash || 0), initial)
}
