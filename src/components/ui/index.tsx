import {
  createContext,
  useId,
  useState,
  type ComponentProps,
  useContext,
  useEffect,
  useRef,
  type ReactNode,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react'
import { createPortal } from 'react-dom'
import { ArrowLeft, PackageOpen, Search, Eye, EyeOff } from 'lucide-react'
import { dayLabel, money, shopDay, type Row } from '../../lib/db'
export function SearchInput({
  label,
  value,
  onChange,
}: {
  label: string
  value: string
  onChange: (value: string) => void
}) {
  return (
    <label className="search-box list-search">
      <Search size={16} />
      <input
        type="search"
        aria-label={label}
        placeholder={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  )
}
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
export const WorkflowHost = createContext<HTMLDivElement | null>(null)

export function WorkflowPage({
  title,
  children,
  close,
}: {
  title: string
  children: ReactNode
  close: () => void
}) {
  const host = useContext(WorkflowHost)
  const screen = useRef<HTMLElement>(null)
  const titleRef = useRef<HTMLHeadingElement>(null)
  const goBack = useRef(close)
  goBack.current = close
  useEffect(() => {
    if (!host || !screen.current) return
    window.scrollTo(0, 0)
    if (!screen.current.contains(document.activeElement))
      titleRef.current?.focus({ preventScroll: true })
    const onKey = (event: KeyboardEvent) => {
      if (
        event.key === 'Escape' &&
        !document.querySelector('dialog:modal') &&
        host.lastElementChild === screen.current
      ) {
        event.preventDefault()
        goBack.current()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [host])
  if (!host) return null
  return createPortal(
    <section className="workflow-page" aria-label={title} ref={screen}>
      <header className="page-head">
        <h1 ref={titleRef} tabIndex={-1}>
          {title}
        </h1>
        <button type="button" onClick={close}>
          <ArrowLeft size={16} /> Back
        </button>
      </header>
      <div className="panel workflow-body">{children}</div>
    </section>,
    host,
  )
}
export function SidePanel({
  title,
  children,
  close,
}: {
  title: string
  children: ReactNode
  close: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const id = useId()
  useEffect(() => {
    ref.current?.showModal()
  }, [])
  return createPortal(
    <dialog
      ref={ref}
      className="staff-editor"
      aria-labelledby={id}
      onCancel={(event) => {
        event.preventDefault()
        close()
      }}
    >
      <header>
        <h2 id={id}>{title}</h2>
        <Button onClick={close}>Close</Button>
      </header>
      {children}
    </dialog>,
    document.body,
  )
}

export function SecretInput({
  type: _type,
  ...props
}: ComponentProps<'input'>) {
  const [visible, setVisible] = useState(false)
  return (
    <span className="staff-pin-input">
      <input {...props} type={visible ? 'text' : 'password'} />
      <button
        type="button"
        className="icon"
        aria-label={visible ? 'Hide PIN' : 'Show PIN'}
        onClick={() => setVisible((value) => !value)}
      >
        {visible ? <EyeOff size={17} /> : <Eye size={17} />}
      </button>
    </span>
  )
}

function navigateTable(event: ReactKeyboardEvent<HTMLTableElement>) {
  const { key, target } = event
  if (
    event.defaultPrevented ||
    event.altKey ||
    event.ctrlKey ||
    event.metaKey ||
    event.shiftKey ||
    !(target instanceof HTMLElement)
  )
    return
  const control =
    'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled])'
  if (!target.matches(control)) return
  const cell = target.closest('td')
  const row = cell?.closest('tr')
  if (!cell || !row) return

  let next: HTMLElement | null | undefined
  if (key === 'ArrowUp' || key === 'ArrowDown') {
    const adjacent =
      key === 'ArrowUp' ? row.previousElementSibling : row.nextElementSibling
    next =
      adjacent?.children[cell.cellIndex]?.querySelector<HTMLElement>(control) ||
      adjacent?.querySelector<HTMLElement>(control)
  } else if (key === 'ArrowLeft' || key === 'ArrowRight') {
    const fields = Array.from(row.querySelectorAll<HTMLElement>(control))
    next = fields[fields.indexOf(target) + (key === 'ArrowLeft' ? -1 : 1)]
  } else return

  if (
    key === 'ArrowDown' &&
    !row.nextElementSibling &&
    !next &&
    event.currentTarget.closest('.stock-entry-grid')
  )
    return
  event.preventDefault()
  next?.focus()
}
export function GridTable({
  head,
  body,
  rowClassName,
  keyboardNavigation = false,
  empty = 'No matching records.',
}: {
  head: string[]
  body: ReactNode[][]
  keyboardNavigation?: boolean
  rowClassName?: (row: ReactNode[]) => string | undefined
  empty?: string
}) {
  return body.length ? (
    <div className="scroll-table">
      <table
        className={keyboardNavigation ? 'keyboard-table' : undefined}
        onKeyDown={keyboardNavigation ? navigateTable : undefined}
      >
        <thead>
          <tr>
            {head.map((h, i) => (
              <th key={i}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {body.map((row, i) => (
            <tr key={i} className={rowClassName?.(row)}>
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
  rowClassName,
}: {
  title: string
  rows: ReactNode[][]
  head: string[]
  thermal?: boolean
  shop?: Row
  signature?: boolean
  meta?: ReactNode
  rowClassName?: (row: ReactNode[]) => string | undefined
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
      <GridTable head={head} body={rows} rowClassName={rowClassName} />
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
