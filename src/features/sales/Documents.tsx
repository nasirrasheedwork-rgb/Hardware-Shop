import { receivablesAging } from '../money/aging'
import { createPortal } from 'react-dom'
import type { ReactNode } from 'react'
import { WeekFilter } from '../reports/WeekFilter'
import { invoiceDue } from '../../lib/db/banks'
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { FileText, Plus, Printer, RotateCcw, Send } from 'lucide-react'
import { toast } from 'sonner'
import {
  active,
  dayLabel,
  matches,
  money,
  paisa,
  shopDay,
  weekdayLabel,
  type Row,
} from '../../lib/db'
import {
  Badge,
  Button,
  DateFilter,
  Field,
  GridTable,
  InvoiceRows,
  SidePanel,
  Page,
  Panel,
  Print,
  share,
} from '../../components/ui'
import { permitted, reverseDocument, type Session } from './transactions'
export const docLabels: Record<string, string> = {
  sale: 'Sale',
  quotation: 'Quotation',
  held: 'Held bill',
  purchase: 'Purchase',
  return: 'Sale return',
  purchase_return: 'Purchase return',
  payment: 'Payment receipt',
}
export function Documents({
  rows,
  session,
  quotes = false,
  preview,
}: {
  rows: Row[]
  session: Session
  quotes?: boolean
  preview?: { id: string; close: () => void; select: (id: string) => void }
}) {
  const [params, setParams] = useSearchParams(),
    nav = useNavigate(),
    [query, setQuery] = useState(''),
    [type, setType] = useState(quotes ? 'quotation' : params.get('type') || ''),
    [day, setDay] = useState(''),
    [from, setFrom] = useState(''),
    [to, setTo] = useState(''),
    [printing, setPrinting] = useState(''),
    [reversing, setReversing] = useState('')
  const shop = active(rows, 'settings').find((r) => r.data.ref === 'shop')
  const byId = useMemo(() => new Map(rows.map((row) => [row.id, row])), [rows])
  const docs = useMemo(
    () =>
      rows.filter(
        (row) =>
          !row.deleted_at &&
          docLabels[row.kind] &&
          (row.kind !== 'payment' || !row.data.ref),
      ),
    [rows],
  )
  const doc = docs.find(
    (row) => row.id === (preview?.id ?? params.get('document')),
  )
  const party = (row: Row) =>
    byId.get(row.data.customer || row.data.supplier || row.data.party || '')
  const today = shopDay()
  const found = (preview ? [] : docs)
    .filter(
      (r) =>
        (!type || r.kind === type) &&
        matches(
          query,
          r.data.code,
          r.data.bill,
          party(r)?.data.name || 'Walk-in',
          party(r)?.data.phone,
          ...(r.data.lines || []).flatMap((line) => [
            line.name,
            line.sr,
            byId.get(line.product)?.data.name,
            byId.get(line.product)?.data.code,
          ]),
          docLabels[r.kind],
        ) &&
        (!day || r.data.date === day) &&
        (!from || (r.data.date || '') >= from) &&
        (!to || (r.data.date || '') <= to),
    )
    .sort(
      (a, b) =>
        (b.data.date || '').localeCompare(a.data.date || '') ||
        b.created_at.localeCompare(a.created_at),
    )
  const print = (format: string) => {
    setPrinting(format)
    setTimeout(() => window.print(), 160)
  }
  useEffect(() => {
    if (!preview && doc && params.get('print')) {
      print(shop?.data.format || '80mm')
      setParams({ document: doc.id }, { replace: true })
    }
  }, [doc?.id])
  const close = () => {
    if (preview) preview.close()
    else setParams({})
    setReversing('')
    setPrinting('')
  }
  const runReverse = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!doc) return
    const f = new FormData(e.currentTarget)
    try {
      const id = await reverseDocument(
        session,
        doc.id,
        (doc.data.lines || []).map((_, i) => Number(f.get('qty' + i) || 0)),
        String(f.get('reason') || ''),
        reversing === 'void',
        paisa(f.get('refund')),
      )
      setReversing('')
      if (preview) preview.select(id)
      else setParams({ document: id })
      toast.success('Reversal saved.')
    } catch (e) {
      toast.error((e as Error).message)
    }
  }
  const Frame = preview ? SlipPanel : SidePanel
  const linkedSale =
    doc?.kind === 'payment' && doc.data.invoice
      ? byId.get(doc.data.invoice)
      : undefined
  const generalUdhar =
    doc?.kind === 'payment' &&
    !doc.data.invoice &&
    !doc.data.ref &&
    party(doc)?.kind === 'customer'
  const priorRows =
    doc?.kind === 'payment' && (generalUdhar || linkedSale)
      ? rows
          .filter((row) => row.created_at < doc.created_at)
          .map((row) =>
            row.deleted_at && row.deleted_at >= doc.created_at
              ? { ...row, deleted_at: null }
              : row,
          )
      : []
  const wholeUdharPurchases =
    generalUdhar && doc
      ? (doc.data.udharPurchases ??
        receivablesAging(priorRows, '9999-12-31').find(
          (account) => account.id === doc.data.party,
        )?.outstanding ??
        [])
      : []
  const invoiceRows = new Set<unknown>()
  function invoiceRow(row: string[]) {
    invoiceRows.add(row)
    return row
  }
  const receiptRowClass = (row: unknown) =>
    invoiceRows.has(row) ? 'receipt-invoice-row' : undefined
  function purchaseRows(sale: Row, due: number) {
    const bounced = new Set(
      active(priorRows, 'cheque_event')
        .filter((row) => row.data.status === 'Bounced')
        .map((row) => row.data.ref),
    )
    const payments = active(priorRows, 'payment').filter(
      (row) => row.data.ref === sale.id || row.data.invoice === sale.id,
    )
    const recorded = payments.map((row) => ({
      ...row.data,
      amount: bounced.has(row.id) ? 0 : row.data.amount,
    }))
    if (!payments.some((row) => row.data.ref === sale.id)) {
      recorded.unshift(...(sale.data.splits || []))
    }
    let applied = Math.max(0, (sale.data.total ?? due) - due)
    const breakdown: string[][] = []
    for (const payment of recorded) {
      if (!payment.method || payment.method === 'Credit') continue
      const amount = Math.min(applied, payment.amount || 0)
      if (amount <= 0) continue
      applied -= amount
      const bank = payment.bank ? byId.get(payment.bank)?.data.name : undefined
      breakdown.push([
        'Already paid',
        [payment.method, bank].filter(Boolean).join(' \u00b7 '),
        '',
        money(amount),
      ])
    }
    if (applied > 0)
      breakdown.push([
        'Already applied',
        'Source unavailable',
        '',
        money(applied),
      ])
    return [
      ...breakdown,
      ...(sale.data.lines || [])
        .filter((line) => line.qty > 0)
        .map((line) => [
          line.name,
          line.qty + ' ' + line.unit,
          money(line.rate),
          money(line.total),
        ]),
    ]
  }
  const linkedDue =
    linkedSale && doc
      ? doc.data.invoiceBalanceAfter === undefined
        ? invoiceDue(priorRows, linkedSale)
        : doc.data.invoiceBalanceAfter + (doc.data.amount || 0)
      : undefined
  const linkedBalanceAfter =
    linkedDue === undefined
      ? undefined
      : Math.max(0, linkedDue - (doc?.data.amount || 0))
  const receiptRows = doc
    ? [
        ...(generalUdhar
          ? [
              ['Payment for', 'Whole Udhar account', '', ''],
              ...wholeUdharPurchases.flatMap((entry) => {
                const sale = entry.sale ? byId.get(entry.sale) : undefined
                return [
                  invoiceRow([
                    sale
                      ? 'Invoice ' + (sale.data.code || '')
                      : 'Other account balance',
                    dayLabel(entry.date),
                    '',
                    money(entry.amount),
                  ]),
                  ...(sale ? purchaseRows(sale, entry.amount) : []),
                ]
              }),
              [
                'Udhar payment date',
                dayLabel(doc.data.date || shopDay()),
                '',
                '',
              ],
              [
                'Udhar balance before payment',
                '',
                '',
                doc.data.previousBalance === undefined
                  ? 'N/A'
                  : money(doc.data.previousBalance),
              ],
            ]
          : []),
        ...(linkedSale && linkedDue !== undefined
          ? [
              invoiceRow([
                'Invoice ' + (linkedSale.data.code || ''),
                linkedSale.data.date ? dayLabel(linkedSale.data.date) : 'N/A',
                '',
                money(linkedDue),
              ]),
              ...purchaseRows(linkedSale, linkedDue),
              [
                'Udhar payment date',
                dayLabel(doc.data.date || shopDay()),
                '',
                '',
              ],
            ]
          : []),
        ...InvoiceRows(doc, shop?.data.showPrevious !== false),
        ...(generalUdhar
          ? [
              [
                'Udhar balance remaining',
                '',
                '',
                doc.data.nextBalance === undefined
                  ? 'N/A'
                  : money(Math.max(0, doc.data.nextBalance)),
              ],
              ...(doc.data.nextBalance !== undefined && doc.data.nextBalance < 0
                ? [['Account credit', '', '', money(-doc.data.nextBalance)]]
                : []),
              ...(doc.data.nextBalance === 0
                ? [['Payment status', 'Udhar paid in full', '', '']]
                : []),
            ]
          : []),
        ...(linkedBalanceAfter !== undefined
          ? [
              [
                'Invoice balance after payment',
                '',
                '',
                money(linkedBalanceAfter),
              ],
              ...(linkedBalanceAfter === 0
                ? [['Payment status', 'Udhar paid in full', '', '']]
                : []),
            ]
          : []),
      ]
    : []
  const printOutput = doc && printing && (
    <Print
      shop={shop}
      meta={
        <p>
          {new Date(doc.created_at).toLocaleTimeString('en-PK', {
            timeZone: 'Asia/Karachi',
            hour: 'numeric',
            minute: '2-digit',
          })}{' '}
          Operator {doc.created_by.slice(0, 8)}
        </p>
      }
      title={
        (printing === 'Gate pass' ? 'Delivery slip' : docLabels[doc.kind]) +
        ' ' +
        doc.data.code +
        ' · ' +
        dayLabel(doc.data.date || shopDay()) +
        ' · ' +
        (party(doc)?.data.name || 'Walk-in')
      }
      rowClassName={receiptRowClass}
      thermal={printing === '80mm'}
      signature={printing !== '80mm'}
      head={
        printing === 'Gate pass'
          ? ['Item', 'Quantity']
          : ['Item', 'Quantity', 'Rate', 'Amount']
      }
      rows={
        printing === 'Gate pass'
          ? [
              ...(doc.data.lines || [])
                .filter((l) => l.qty > 0)
                .map((l) => [l.name, l.qty + ' ' + l.unit]),
              ['Vehicle', doc.data.vehicle],
              ['Driver', doc.data.driver],
              ['Site', doc.data.site],
            ]
          : receiptRows
      }
    />
  )
  return (
    <>
      {!preview && (
        <>
          <Page
            title={quotes ? 'Quotations' : 'Sales slips'}
            subtitle={
              quotes
                ? 'Prepare estimates and convert them to sales.'
                : 'Search invoices, purchases, returns and receipts.'
            }
            actions={
              <Button
                primary
                onClick={() => nav(quotes ? '/sale?mode=quote' : '/sale')}
              >
                <Plus size={16} /> {quotes ? 'New quotation' : 'New sale'}
              </Button>
            }
          />
          <Panel title={quotes ? 'Quotation register' : 'Document register'}>
            <div className="toolbar">
              <input
                aria-label="Search slips"
                placeholder="Search product, SR, customer or slip"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              <select
                aria-label="Document type"
                value={type}
                onChange={(e) => setType(e.target.value)}
              >
                <option value="">All documents</option>
                {Object.entries(docLabels).map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </select>
              {!quotes && (
                <Button
                  onClick={() => {
                    setDay('')
                    const date = from === today && to === today ? '' : today
                    setFrom(date)
                    setTo(date)
                  }}
                >
                  {from === today && to === today ? 'All dates' : 'Today'}
                </Button>
              )}
              <DateFilter
                from={from}
                to={to}
                change={(a, b) => {
                  setDay('')
                  setFrom(a)
                  setTo(b)
                }}
              />
            </div>
            <WeekFilter
              selected={day}
              setSelected={(date) => {
                setDay(date)
                setFrom('')
                setTo('')
              }}
            />
            <GridTable
              head={[
                'Reference',
                'Document',
                'Customer / supplier',
                'Products',
                'Date',
                'Total',
                'Status',
              ]}
              body={found.slice(0, 500).map((r) => {
                const d = r.data,
                  status =
                    d.status === 'Voided' || d.status === 'Converted'
                      ? d.status
                      : r.kind === 'sale' || r.kind === 'purchase'
                        ? (d.total || 0) <= (d.paid || 0)
                          ? 'Paid'
                          : d.paid
                            ? 'Partial'
                            : 'Credit'
                        : d.status || 'Recorded'
                return [
                  <button
                    className="text-button"
                    aria-current={doc?.id === r.id ? 'true' : undefined}
                    onClick={() => setParams({ document: r.id })}
                  >
                    <FileText size={16} />
                    {d.code}
                  </button>,
                  docLabels[r.kind],
                  party(r)?.data.name || 'Walk-in',
                  (d.lines || [])
                    .filter((line) => line.qty > 0)
                    .map((line) => line.name)
                    .join(', ') || 'N/A',
                  weekdayLabel(d.date || shopDay()) +
                    ' ' +
                    dayLabel(d.date || shopDay()),
                  money(d.total ?? d.amount),
                  <Badge
                    tone={
                      status === 'Paid'
                        ? 'success'
                        : status === 'Partial'
                          ? 'warning'
                          : status === 'Voided'
                            ? 'danger'
                            : 'info'
                    }
                  >
                    {status}
                  </Badge>,
                ]
              })}
            />
          </Panel>
        </>
      )}
      {doc && !reversing && (
        <Frame
          title={
            (docLabels[doc.kind] || 'Document') + ' ' + (doc.data.code || '')
          }
          close={close}
        >
          <p>
            {party(doc)?.data.name || 'Walk-in'} ·{' '}
            {dayLabel(doc.data.date || shopDay())} ·{' '}
            {doc.data.status || 'Recorded'}
          </p>
          <GridTable
            head={['Item', 'Quantity', 'Rate', 'Amount']}
            body={receiptRows}
            rowClassName={receiptRowClass}
          />
          {doc.data.creditBank && (
            <p>
              Udhar collection bank{' '}
              {rows.find((row) => row.id === doc.data.creditBank)?.data.name}
            </p>
          )}
          {doc.data.bank && (
            <p>
              Bank account{' '}
              {rows.find((row) => row.id === doc.data.bank)?.data.name}
            </p>
          )}
          {doc.data.reason && <p>{doc.data.reason}</p>}
          <div className="actions">
            <Button onClick={() => print('80mm')}>
              <Printer size={16} /> Print 80mm
            </Button>
            <Button onClick={() => print('A4')}>Print A4 / PDF</Button>
            {doc.data.lines?.length && (
              <Button onClick={() => print('Gate pass')}>Delivery slip</Button>
            )}
            {doc.kind === 'sale' &&
              doc.data.creditBank &&
              doc.data.customer &&
              doc.data.status !== 'Voided' &&
              invoiceDue(rows, doc) > 0 && (
                <Button
                  onClick={() =>
                    nav(
                      '/khata?action=payment&party=' +
                        doc.data.customer +
                        '&invoice=' +
                        doc.id,
                    )
                  }
                >
                  Collect Udhar
                </Button>
              )}
            {doc.kind === 'sale' && (
              <Button primary onClick={() => nav('/sale')}>
                New sale
              </Button>
            )}
            <Button
              onClick={() =>
                share(
                  party(doc)?.data.phone,
                  (docLabels[doc.kind] || 'Document') +
                    ' ' +
                    doc.data.code +
                    ' · ' +
                    money(doc.data.total ?? doc.data.amount),
                )
              }
            >
              <Send size={16} /> WhatsApp
            </Button>
            {permitted(session, 'reversals') &&
              ['sale', 'purchase'].includes(doc.kind) &&
              doc.data.status !== 'Voided' && (
                <>
                  <Button onClick={() => setReversing('return')}>
                    <RotateCcw size={16} /> Return
                  </Button>
                  <Button onClick={() => setReversing('void')}>Void</Button>
                </>
              )}
            {['held', 'quotation'].includes(doc.kind) &&
              doc.data.status !== 'Converted' && (
                <Button primary onClick={() => nav('/sale?source=' + doc.id)}>
                  {doc.kind === 'held' ? 'Resume bill' : 'Convert to sale'}
                </Button>
              )}
          </div>
        </Frame>
      )}
      {doc && reversing && (
        <Frame
          title={reversing === 'void' ? 'Void document' : 'Return materials'}
          close={() => setReversing('')}
        >
          <p>
            {reversing === 'void'
              ? 'Cancel the transaction and reverse its remaining stock and account effects. The original slip stays in the register.'
              : 'Record the quantities being returned and any refund. The original slip stays in the register.'}
          </p>
          <form onSubmit={runReverse}>
            {reversing !== 'void' && (
              <div className="scroll-table">
                <table
                  className="entry-grid return-grid"
                  aria-label="Return items"
                >
                  <thead>
                    <tr>
                      {[
                        'Product',
                        'Unit',
                        'Original quantity',
                        'Rate',
                        'Original amount',
                        'Return quantity',
                      ].map((label) => (
                        <th key={label} scope="col">
                          {label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {(doc.data.lines || []).map((line, index) => (
                      <tr key={index}>
                        <th scope="row">{line.name}</th>
                        <td>{line.unit}</td>
                        <td>{line.qty}</td>
                        <td>{money(line.rate)}</td>
                        <td>{money(line.total)}</td>
                        <td>
                          <input
                            aria-label={'Return quantity for ' + line.name}
                            name={'qty' + index}
                            type="number"
                            min="0"
                            max={line.qty}
                            step="any"
                            defaultValue="0"
                            autoFocus={index === 0}
                            onFocus={(e) => e.currentTarget.select()}
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {reversing !== 'void' && (
              <Field label="Cash refunded or received">
                <input
                  name="refund"
                  type="number"
                  min="0"
                  step=".01"
                  defaultValue="0"
                />
              </Field>
            )}
            <Field label="Reason">
              <textarea name="reason" required />
            </Field>
            <button className="primary">
              {reversing === 'void' ? 'Void and reverse' : 'Save return'}
            </button>
          </form>
        </Frame>
      )}
      {preview && printOutput
        ? createPortal(
            <div className="khata-slip-print">{printOutput}</div>,
            document.querySelector('.content')!,
          )
        : printOutput}
    </>
  )
}

function SlipPanel({
  title,
  close,
  children,
}: {
  title: string
  close: () => void
  children: ReactNode
}) {
  const panel = useRef<HTMLElement>(null)
  useEffect(() => {
    if (!panel.current?.contains(document.activeElement)) panel.current?.focus()
  }, [])
  return (
    <section
      ref={panel}
      tabIndex={-1}
      aria-label="Slip details"
      className="khata-slip"
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return
        event.stopPropagation()
        close()
      }}
    >
      <header>
        <h2>{title}</h2>
        <Button onClick={close}>Close</Button>
      </header>
      {children}
    </section>
  )
}
