import { useEffect, useRef, type ReactNode } from 'react'
import { PackageOpen, X } from 'lucide-react'
import { dayLabel, money, shopDay, type Row } from '../../lib/db'
export const Field = ({
  label,
  children,
}: {
  label: string
  children: ReactNode
}) => (
  <label className="field">
    <span>{label}</span>
    {children}
  </label>
)
export const Empty = ({
  text,
  action,
}: {
  text: string
  action?: ReactNode
}) => (
  <div className="empty">
    <PackageOpen size={28} />
    <p>{text}</p>
    {action}
  </div>
)
export const Badge = ({
  children,
  tone = 'neutral',
}: {
  children: ReactNode
  tone?: string
}) => <span className={'badge ' + tone}>{children}</span>
export const Button = ({
  children,
  onClick,
  primary = false,
}: {
  children: ReactNode
  onClick?: () => void
  primary?: boolean
}) => (
  <button type="button" className={primary ? 'primary' : ''} onClick={onClick}>
    {children}
  </button>
)
export const Page = ({
  title,
  subtitle,
  actions,
}: {
  title: string
  subtitle?: string
  actions?: ReactNode
}) => (
  <header className="page-head">
    <div>
      <h1>{title}</h1>
      {subtitle && <p>{subtitle}</p>}
    </div>
    <div className="actions">{actions}</div>
  </header>
)
export const Panel = ({
  title,
  action,
  children,
}: {
  title: string
  action?: ReactNode
  children: ReactNode
}) => (
  <section className="panel">
    <header>
      <h2>{title}</h2>
      {action}
    </header>
    {children}
  </section>
)
export function Modal({
  title,
  children,
  close,
}: {
  title: string
  children: ReactNode
  close: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    dialog.current?.showModal()
  }, [])
  return (
    <dialog
      ref={dialog}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
    >
      <header>
        <h2>{title}</h2>
        <button aria-label="Close" className="icon" onClick={close}>
          <X size={18} />
        </button>
      </header>
      {children}
    </dialog>
  )
}
export function GridTable({
  head,
  body,
  empty = 'No matching records.',
}: {
  head: string[]
  body: ReactNode[][]
  empty?: string
}) {
  return body.length ? (
    <div className="scroll-table">
      <table>
        <thead>
          <tr>
            {head.map((h, i) => (
              <th key={i}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {body.map((row, i) => (
            <tr key={i}>
              {row.map((cell, j) => (
                <td key={j}>{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  ) : (
    <Empty text={empty} />
  )
}
export function DateFilter({
  from,
  to,
  change,
}: {
  from: string
  to: string
  change: (a: string, b: string) => void
}) {
  return (
    <div className="dates">
      <Field label="From">
        <input
          aria-label="From date"
          type="date"
          value={from}
          onChange={(e) => change(e.target.value, to)}
        />
      </Field>
      <Field label="To">
        <input
          aria-label="To date"
          type="date"
          value={to}
          onChange={(e) => change(from, e.target.value)}
        />
      </Field>
    </div>
  )
}
export function Print({
  title,
  rows,
  head,
  thermal = false,
  shop,
  signature = false,
  meta,
}: {
  title: string
  rows: ReactNode[][]
  head: string[]
  thermal?: boolean
  shop?: Row
  signature?: boolean
  meta?: ReactNode
}) {
  return (
    <div className={'print-document ' + (thermal ? 'thermal' : '')}>
      {shop?.data.logo && (
        <img className="print-logo" alt="Shop logo" src={shop.data.logo} />
      )}
      <h1>{shop?.data.name || 'Hardware ERP'}</h1>
      <p>
        {[shop?.data.address, shop?.data.phone, shop?.data.ntn]
          .filter(Boolean)
          .join(' · ')}
      </p>
      <h2>{title}</h2>
      {meta}
      <GridTable head={head} body={rows} />
      {signature && (
        <p className="signature">
          Prepared by __________________ &nbsp; Received by __________________
        </p>
      )}
      <p>{shop?.data.footer}</p>
    </div>
  )
}
export const today = () => dayLabel(shopDay())
export function share(phone: string | undefined, message: string) {
  const digits = (phone || '').replace(/\D/g, '').replace(/^0/, '92')
  window.open(
    'https://wa.me/' + digits + '?text=' + encodeURIComponent(message),
    '_blank',
    'noopener,noreferrer',
  )
}
export async function exportRows(
  title: string,
  head: string[],
  data: (string | number)[][],
) {
  const XLSX = await import('xlsx'),
    book = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(
    book,
    XLSX.utils.aoa_to_sheet([head, ...data]),
    'Report',
  )
  XLSX.writeFile(book, title + '.xlsx')
}
export function InvoiceRows(r: Row, showPrevious = true) {
  const d = r.data
  if (r.kind === 'payment')
    return [
      ['Method', d.method || '', '', ''],
      ...(d.cheque
        ? [['Cheque', d.cheque, '', dayLabel(d.due || shopDay())]]
        : []),
      ['Amount', '', '', money(d.amount)],
      ...(d.note ? [['Note', d.note, '', '']] : []),
    ]
  return [
    ...(d.lines || [])
      .filter((l) => l.qty > 0)
      .map((l) => [
        l.name,
        l.qty + ' ' + l.unit,
        money(l.rate),
        money(l.total),
      ]),
    ...(
      [
        ['Delivery / freight', d.delivery],
        ['Labour', d.labour],
        ['Other charges', d.other],
        ['Discount', d.discount],
        ['Rounding', d.rounding],
      ] as const
    )
      .filter(([, value]) => value)
      .map(([label, value]) => [label, '', '', money(value)]),
    ['Total', '', '', money(d.total)],
    ...(['sale', 'purchase', 'return', 'purchase_return'].includes(r.kind)
      ? [
          [
            r.kind.includes('return') ? 'Refunded' : 'Paid',
            '',
            '',
            money(d.paid),
          ],
          ['Balance', '', '', money((d.total || 0) - (d.paid || 0))],
        ]
      : []),
    ...(showPrevious &&
    d.previousBalance !== undefined &&
    d.nextBalance !== undefined
      ? [
          ['Previous account balance', '', '', money(d.previousBalance)],
          ['New account balance', '', '', money(d.nextBalance)],
        ]
      : []),
  ]
}
