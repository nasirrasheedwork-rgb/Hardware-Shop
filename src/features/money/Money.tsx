import { Documents } from '../sales/Documents'
import { shift } from '../reports/dates'
import { WeekFilter } from '../reports/WeekFilter'
import {
  banks,
  checkBank,
  collectibleInvoices,
  invoiceDue,
} from '../../lib/db/banks'
import { useState, type FormEvent } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import {
  BookOpen,
  Plus,
  Send,
  Users,
  Wallet,
  Landmark,
  Banknote,
} from 'lucide-react'
import { toast } from 'sonner'
import {
  active,
  balance,
  dayLabel,
  matches,
  money,
  paisa,
  shopDay,
  uid,
  type Data,
  type Row,
} from '../../lib/db'
import {
  Badge,
  Button,
  DateFilter,
  Field,
  GridTable,
  WorkflowPage,
  SidePanel,
  SearchInput,
  Page,
  Panel,
  Print,
  share,
} from '../../components/ui'
import { ageLabels, receivablesAging } from './aging'
import {
  cashOf,
  cashTotal,
  cashOpeningRecord,
  chequeStatus,
  commit,
  ledger,
  availableMethods,
  postPayment,
  permitted,
  type Session,
} from '../sales/transactions'
export const customerTypes = [
  'Regular',
  'Contractor',
  'Mason',
  'Builder/Company',
  'Walk-in',
]
export const expenses = [
  'Rent',
  'Electricity',
  'Salary',
  'Tea / food',
  'Fuel',
  'Loading / unloading',
  'Repair',
  'Other',
]
const value = (f: FormData, key: string) => String(f.get(key) || '').trim()
export function Parties({
  rows,
  session,
  kind,
  khata = false,
}: {
  rows: Row[]
  session: Session
  kind: 'customer' | 'supplier'
  khata?: boolean
}) {
  const [params, setParams] = useSearchParams(),
    nav = useNavigate(),
    [tab, setTab] = useState<'customer' | 'supplier'>(kind),
    [query, set] = useState(''),
    [editor, setEditor] = useState<string | null>(null),
    [activeLedgerRow, setActiveLedgerRow] = useState(''),
    [paymentParty, setPaymentParty] = useState(''),
    [pay, setPay] = useState(khata && params.get('action') === 'payment'),
    [from, setFrom] = useState(''),
    [to, setTo] = useState(''),
    [view, setView] = useState('Ledger'),
    [purchaseDay, setPurchaseDay] = useState(''),
    [agingDate, setAgingDate] = useState(''),
    [accountQuery, setAccountQuery] = useState(''),
    [printing, setPrinting] = useState(false)
  const all = active(rows, khata ? tab : kind),
    party = all.find((p) => p.id === params.get('party')),
    editing = all.find((p) => p.id === editor)
  const customerAccount = (khata ? tab : kind) === 'customer'
  const recordsById = new Map(
    rows.filter((row) => !row.deleted_at).map((row) => [row.id, row]),
  )
  const slip =
    customerAccount && party
      ? rows.find(
          (row) =>
            row.id === params.get('slip') &&
            (row.data.customer || row.data.party) === party.id,
        )
      : undefined
  const slipId = slip?.id
  const selectSlip = (id: string, ledgerRow = '') => {
    setActiveLedgerRow(ledgerRow)
    setPrinting(false)
    setParams((current) => {
      const next = new URLSearchParams(current)
      if (id) next.set('slip', id)
      else next.delete('slip')
      return next
    })
  }
  const aging =
    khata && tab === 'customer'
      ? receivablesAging(rows, shopDay(), agingDate)
      : []
  const lastTrade = new Map<string, string>()
  for (const row of active(
    rows,
    (khata ? tab : kind) === 'supplier' ? 'purchase' : 'sale',
  )) {
    const account = row.data.customer || row.data.supplier
    const date = row.data.date
    if (
      account &&
      date &&
      row.data.status !== 'Voided' &&
      date > (lastTrade.get(account) || '')
    )
      lastTrade.set(account, date)
  }
  const agingTotals = ageLabels.map((_, i) =>
      aging.reduce((sum, row) => sum + row.totals[i], 0),
    ),
    agingSum = agingTotals.reduce((a, b) => a + b, 0)
  const tradeDates = new Set(
    active(rows, (khata ? tab : kind) === 'supplier' ? 'purchase' : 'sale')
      .filter(
        (row) => row.data.status !== 'Voided' && row.data.date === purchaseDay,
      )
      .map((row) => row.data.customer || row.data.supplier),
  )
  const filtered = all.filter(
      (p) =>
        (!khata || tab !== 'customer' || balance(rows, p.id) > 0) &&
        (!purchaseDay || tradeDates.has(p.id)) &&
        matches(query, p.data.name, p.data.phone, p.data.partyType),
    ),
    ledgerRows = active(rows, 'ledger')
      .filter((r) => r.data.party === party?.id)
      .sort(
        (a, b) =>
          (a.data.date || '').localeCompare(b.data.date || '') ||
          a.created_at.localeCompare(b.created_at),
      )
  const opening = ledgerRows
    .filter((r) => from && (r.data.date || '') < from)
    .reduce((n, r) => n + (r.data.amount || 0), 0)
  let running = opening
  const statement = ledgerRows
    .filter(
      (r) =>
        (!from || (r.data.date || '') >= from) &&
        (!to || (r.data.date || '') <= to),
    )
    .map((r) => {
      const amount = r.data.amount || 0
      running += amount
      const source = recordsById.get(r.data.ref || '')
      const payment =
        source?.kind === 'cheque_event'
          ? recordsById.get(source.data.ref || '')
          : source
      const target =
        payment?.kind === 'payment' && payment.data.ref
          ? recordsById.get(payment.data.ref)
          : payment
      const document =
        target &&
        ['sale', 'return', 'payment'].includes(target.kind) &&
        (target.data.customer || target.data.party) === party?.id
          ? target
          : undefined
      const lines = source?.data.lines?.filter((line) => line.qty > 0) || []
      const productText = (line: (typeof lines)[number]) =>
        [
          line.name + (line.sr ? ' (' + line.sr + ')' : ''),
          line.qty + ' ' + line.unit + ' x ' + money(line.rate),
          ...(line.discount ? ['Discount ' + money(line.discount)] : []),
          'Total ' + money(line.total),
        ].join(' | ')
      const cells = [
        dayLabel(r.data.date || shopDay()),
        r.data.note,
        ...(customerAccount ? [lines.map(productText).join('; ') || ''] : []),
        (customerAccount && document?.data.code) ||
          source?.data.code ||
          r.data.ref?.slice(0, 8),
        amount > 0 ? money(amount) : '—',
        amount < 0 ? money(-amount) : '—',
        money(running),
      ]
      return { cells, document, lines, productText, rowId: r.id }
    })
  const ledgerHead = [
    'Date',
    'Description',
    ...(customerAccount ? ['Products'] : []),
    'Reference',
    'Debit',
    'Credit',
    'Running balance',
  ]
  const balanceRow = (label: string, amount: number) => [
    '',
    label,
    ...(customerAccount ? [''] : []),
    '',
    '',
    '',
    money(amount),
  ]
  const openingRow = balanceRow('Opening balance', opening)
  const closingRow = balanceRow('Closing balance', running)
  const printRows = [
    openingRow,
    ...statement.map((row) => row.cells),
    closingRow,
  ]
  const ledgerBody = [
    openingRow,
    ...statement
      .filter((row) => matches(accountQuery, ...row.cells.map(String)))
      .map(({ cells, document, lines, productText, rowId }) => {
        if (!customerAccount) return cells
        const [date, description, , reference, ...amounts] = cells
        return [
          date,
          description,
          lines.length ? (
            <ul className="khata-ledger-products">
              {lines.map((line, index) => (
                <li key={index}>{productText(line)}</li>
              ))}
            </ul>
          ) : (
            ''
          ),
          document ? (
            <button
              type="button"
              className="text-button"
              aria-current={
                slipId === document.id &&
                (activeLedgerRow ? rowId === activeLedgerRow : lines.length > 0)
                  ? 'true'
                  : undefined
              }
              onClick={() => selectSlip(document.id, rowId)}
            >
              {reference}
            </button>
          ) : (
            reference
          ),
          ...amounts,
        ]
      }),
    closingRow,
  ]
  const payments = active(rows, 'payment').filter(
    (r) => r.data.party === party?.id,
  )
  const invoices = active(
    rows,
    (khata ? tab : kind) === 'customer' ? 'sale' : 'purchase',
  ).filter((r) => (r.data.customer || r.data.supplier) === party?.id)
  const choose = (id: string) => {
    setParams(id ? { party: id } : {})
    setPrinting(false)
  }
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget),
      name = value(f, 'name'),
      id = editing?.id || uid(),
      opening = paisa(f.get('opening'))
    try {
      if (!permitted(session, 'contacts') || !name) throw Error('Enter a name.')
      await commit(session, () => ({
        changes: [
          {
            id,
            kind: khata ? tab : kind,
            data: {
              ...editing?.data,
              name,
              phone: value(f, 'phone'),
              address: value(f, 'address'),
              cnic: value(f, 'cnic'),
              limit: paisa(f.get('limit')),
              partyType: value(f, 'type'),
              brand: value(f, 'company'),
              note: value(f, 'note'),
              inactive: f.has('inactive'),
            },
          },
          ...(!editing && opening
            ? [ledger(id, opening, id, shopDay(), 'Opening balance')]
            : []),
        ],
        result: id,
      }))
      setEditor(null)
      choose(id)
      toast.success('Contact saved')
    } catch (e) {
      toast.error((e as Error).message)
    }
  }
  const reminder = (p: Row, urdu = false) =>
    share(
      p.data.phone,
      urdu
        ? 'السلام علیکم، آپ کے کھاتے میں ' +
            money(balance(rows, p.id)) +
            ' بقایا ہے۔ شکریہ۔'
        : 'Hello ' +
            p.data.name +
            ', your current shop balance is ' +
            money(balance(rows, p.id)) +
            '. Thank you.',
    )
  return (
    <>
      <Page
        title={
          khata
            ? 'Khata and payments'
            : kind === 'customer'
              ? 'Customers'
              : 'Suppliers'
        }
        subtitle={
          khata
            ? 'Track outstanding balances, payments and account statements.'
            : 'Manage contacts and review account activity.'
        }
        actions={
          <>
            {khata && (
              <Button
                onClick={() => {
                  setPaymentParty('')
                  setPay(true)
                }}
              >
                <Wallet size={16} /> Record payment
              </Button>
            )}
            {permitted(session, 'contacts') && (
              <Button primary onClick={() => setEditor('')}>
                <Plus size={16} /> Add {khata ? tab : kind}
              </Button>
            )}
          </>
        }
      />
      {khata && (
        <div className="chips">
          <button
            className={tab === 'customer' ? 'selected' : ''}
            onClick={() => {
              setTab('customer')
              choose('')
            }}
          >
            Receivables
          </button>
          {permitted(session, 'purchases') && (
            <button
              className={tab === 'supplier' ? 'selected' : ''}
              onClick={() => {
                setTab('supplier')
                choose('')
              }}
            >
              Payables
            </button>
          )}
        </div>
      )}
      <Panel
        title={
          khata
            ? 'Account balances'
            : kind === 'customer'
              ? 'Customer directory'
              : 'Supplier directory'
        }
      >
        <div className="toolbar">
          <input
            placeholder="Search name, phone or type…"
            value={query}
            onChange={(e) => set(e.target.value)}
          />
        </div>
        <WeekFilter selected={purchaseDay} setSelected={setPurchaseDay} />
        <GridTable
          head={[
            'Name',
            'Phone',
            'Type',
            'Last purchase',
            'Balance',
            'Actions',
          ]}
          empty={
            khata && tab === 'customer'
              ? 'No customers with a pending balance match these filters.'
              : undefined
          }
          body={filtered.slice(0, 500).map((p) => [
            <button className="text-button person" onClick={() => choose(p.id)}>
              <span className="avatar">
                <Users size={17} />
              </span>
              <strong>{p.data.name}</strong>
            </button>,
            p.data.phone || '—',
            p.data.partyType ||
              p.data.brand ||
              ((khata ? tab : kind) === 'supplier' ? 'Supplier' : 'Regular'),
            lastTrade.has(p.id) ? dayLabel(lastTrade.get(p.id)!) : '—',
            <strong className={balance(rows, p.id) > 0 ? 'danger-text' : ''}>
              {money(balance(rows, p.id))}
            </strong>,
            <div className="actions">
              <Button
                onClick={() => {
                  setPaymentParty(p.id)
                  setPay(true)
                }}
              >
                Payment
              </Button>
              {p.data.phone && (
                <Button onClick={() => reminder(p)}>
                  <Send size={14} /> Remind
                </Button>
              )}
            </div>,
          ])}
        />
      </Panel>
      {khata && tab === 'customer' && (
        <Panel
          title="Receivables aging"
          action={agingSum > 0 && <Badge tone="info">{money(agingSum)}</Badge>}
        >
          <WeekFilter selected={agingDate} setSelected={setAgingDate} />
          <p className="due-date">
            {agingDate
              ? 'Unpaid purchases from ' + dayLabel(agingDate)
              : 'Outstanding balances across all dates'}
          </p>
          {aging.length ? (
            <>
              <div
                className="aging-bar"
                aria-label="Receivables aging distribution"
              >
                {agingTotals.map(
                  (n, i) =>
                    n > 0 && (
                      <span
                        key={i}
                        title={ageLabels[i] + ' ' + money(n)}
                        style={{
                          width: (n / agingSum) * 100 + '%',
                          background: [
                            '#0ea5e9',
                            '#818cf8',
                            '#f59e0b',
                            '#f43f5e',
                          ][i],
                        }}
                      />
                    ),
                )}
              </div>
              <GridTable
                head={[
                  'Customer',
                  'Unpaid purchase dates',
                  ...ageLabels,
                  'Total',
                ]}
                body={aging.map((r) => [
                  <button className="text-button" onClick={() => choose(r.id)}>
                    {r.name}
                  </button>,
                  r.purchaseDates.map(dayLabel).join(', ') || '—',
                  ...r.totals.map((n) => (n ? money(n) : '—')),
                  <strong>{money(r.total)}</strong>,
                ])}
              />
            </>
          ) : (
            <p>
              {agingDate
                ? 'No unpaid purchases from this date.'
                : 'There are no open receivables to age.'}
            </p>
          )}
        </Panel>
      )}
      {party && (
        <WorkflowPage
          title={party.data.name || 'Account'}
          close={() => choose('')}
        >
          <div
            className={
              slipId ? 'khata-account-layout with-slip' : 'khata-account-layout'
            }
          >
            <div className="khata-account-record">
              <p>
                {[party.data.partyType, party.data.phone, party.data.address]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
              {!!party.data.limit && (
                <p>
                  Credit limit {money(party.data.limit)}{' '}
                  <progress
                    max={party.data.limit}
                    value={Math.max(0, balance(rows, party.id))}
                  />
                </p>
              )}
              <div className="metrics four">
                <div>
                  <BookOpen />
                  <span>Total purchases</span>
                  <strong>
                    {money(
                      invoices.reduce((n, r) => n + (r.data.total || 0), 0),
                    )}
                  </strong>
                </div>
                <div>
                  <Wallet />
                  <span>Total paid</span>
                  <strong>
                    {money(
                      payments.reduce((n, r) => n + (r.data.amount || 0), 0),
                    )}
                  </strong>
                </div>
                <div>
                  <Landmark />
                  <span>Balance due</span>
                  <strong className="danger-text">
                    {money(balance(rows, party.id))}
                  </strong>
                </div>
                <div>
                  <Banknote />
                  <span>Last payment</span>
                  <strong>
                    {payments.length
                      ? dayLabel(
                          payments
                            .map((p) => p.data.date || '')
                            .sort()
                            .at(-1) || '',
                        )
                      : '—'}
                  </strong>
                </div>
              </div>
              <div className="actions">
                <Button
                  primary
                  onClick={() => {
                    setPaymentParty(party.id)
                    setPay(true)
                  }}
                >
                  Record payment
                </Button>
                {permitted(session, 'contacts') && (
                  <Button onClick={() => setEditor(party.id)}>
                    Edit contact
                  </Button>
                )}
                {party.data.phone && (
                  <>
                    <Button onClick={() => reminder(party)}>
                      WhatsApp reminder
                    </Button>
                    <Button onClick={() => reminder(party, true)}>
                      Urdu reminder
                    </Button>
                  </>
                )}
              </div>
              <SearchInput
                label="Search account records"
                value={accountQuery}
                onChange={setAccountQuery}
              />
              <div className="chips">
                {['Ledger', 'Invoices', 'Payments'].map((t) => (
                  <button
                    key={t}
                    className={view === t ? 'selected' : ''}
                    onClick={() => setView(t)}
                  >
                    {t}
                  </button>
                ))}
              </div>
              {view === 'Ledger' ? (
                <>
                  <div className="toolbar">
                    <DateFilter
                      from={from}
                      to={to}
                      change={(a, b) => {
                        setFrom(a)
                        setTo(b)
                      }}
                    />
                    <Button
                      onClick={() => {
                        setPrinting(true)
                        setTimeout(() => window.print(), 130)
                      }}
                    >
                      Print statement / PDF
                    </Button>
                    <Button
                      onClick={() =>
                        share(
                          party.data.phone,
                          party.data.name +
                            '\n' +
                            printRows
                              .map((r) => r.filter(Boolean).join(' · '))
                              .join('\n'),
                        )
                      }
                    >
                      Share statement
                    </Button>
                  </div>
                  <GridTable head={ledgerHead} body={ledgerBody} />
                </>
              ) : (
                <GridTable
                  head={['Date', 'Reference', 'Amount']}
                  body={(view === 'Invoices' ? invoices : payments)
                    .filter((r) =>
                      matches(
                        accountQuery,
                        r.data.code,
                        r.data.date,
                        r.data.method,
                        r.data.note,
                      ),
                    )
                    .map((r) => [
                      dayLabel(r.data.date || shopDay()),
                      <button
                        className="text-button"
                        aria-current={
                          slipId === (r.data.ref || r.id) ? 'true' : undefined
                        }
                        onClick={() => {
                          const id = r.data.ref || r.id
                          if (customerAccount) selectSlip(id)
                          else nav('/slips?document=' + id)
                        }}
                      >
                        {r.data.code || r.data.method}
                      </button>,
                      money(r.data.total ?? r.data.amount),
                    ])}
                />
              )}
            </div>
            {slipId && (
              <Documents
                key={slipId}
                rows={rows}
                session={session}
                preview={{
                  id: slipId,
                  close: () => selectSlip(''),
                  select: selectSlip,
                }}
              />
            )}
          </div>
        </WorkflowPage>
      )}
      {editor !== null && (
        <SidePanel
          title={editor ? 'Edit contact' : 'Add contact'}
          close={() => setEditor(null)}
        >
          <form onSubmit={save}>
            <div className="form-grid">
              <Field label="Name">
                <input name="name" required defaultValue={editing?.data.name} />
              </Field>
              <Field label="Phone">
                <input
                  name="phone"
                  type="tel"
                  defaultValue={editing?.data.phone}
                />
              </Field>
              <Field label="Address">
                <input name="address" defaultValue={editing?.data.address} />
              </Field>
              {(khata ? tab : kind) === 'customer' ? (
                <>
                  <Field label="Customer type">
                    <select name="type" defaultValue={editing?.data.partyType}>
                      {customerTypes.map((t) => (
                        <option key={t}>{t}</option>
                      ))}
                    </select>
                  </Field>
                  <Field label="CNIC (optional)">
                    <input name="cnic" defaultValue={editing?.data.cnic} />
                  </Field>
                  <Field label="Credit limit">
                    <input
                      type="number"
                      min="0"
                      step=".01"
                      name="limit"
                      defaultValue={(editing?.data.limit || 0) / 100}
                    />
                  </Field>
                </>
              ) : (
                <Field label="Company">
                  <input name="company" defaultValue={editing?.data.brand} />
                </Field>
              )}
              {!editing && (
                <Field label="Opening balance">
                  <input type="number" step=".01" name="opening" />
                </Field>
              )}
              <Field label="Notes">
                <input name="note" defaultValue={editing?.data.note} />
              </Field>
              <label className="check">
                <input
                  type="checkbox"
                  name="inactive"
                  defaultChecked={editing?.data.inactive}
                />{' '}
                Inactive
              </label>
            </div>
            <button className="primary">Save contact</button>
          </form>
        </SidePanel>
      )}
      {pay && (
        <SidePanel
          title="Record payment"
          close={() => {
            setPaymentParty('')
            setPay(false)
          }}
        >
          <PaymentForm
            key={paymentParty || party?.id || 'choose-account'}
            rows={all}
            records={rows}
            paymentMethods={availableMethods(rows).filter(
              (method) => method !== 'Cheque',
            )}
            party={paymentParty || party?.id}
            initialInvoice={params.get('invoice') || undefined}
            session={session}
            onSave={(id, account) => {
              setPaymentParty('')
              setPay(false)
              if (customerAccount) {
                setPrinting(false)
                setView('Payments')
                setParams({ party: account, slip: id })
              } else nav('/slips?document=' + id)
            }}
          />
        </SidePanel>
      )}
      {printing && party && (
        <Print
          title={'Account statement · ' + party.data.name}
          rows={printRows}
          head={ledgerHead}
          shop={active(rows, 'settings').find((r) => r.data.ref === 'shop')}
          signature
        />
      )}
    </>
  )
}
function PaymentForm({
  rows,
  records,
  party,
  session,
  onSave,
  paymentMethods,
  initialInvoice,
}: {
  rows: Row[]
  records: Row[]
  party?: string
  session: Session
  onSave: (id: string, account: string) => void
  paymentMethods: string[]
  initialInvoice?: string
}) {
  const [accountId, setAccountId] = useState(party || '')
  const [methodChoice, setMethod] = useState('Cash')
  const [invoiceChoice, setInvoice] = useState(initialInvoice)
  const [amount, setAmount] = useState('')
  const [saving, setSaving] = useState(false)
  const invoices = collectibleInvoices(records, accountId)
  const invoice = invoices.find(
    (row) => row.id === (invoiceChoice ?? invoices[0]?.id),
  )
  const method = invoice?.data.creditBank ? 'Bank' : methodChoice
  const accounts = banks(records)
  const assigned = accounts.find(
    (account) => account.id === invoice?.data.creditBank,
  )
  const account = rows.find((row) => row.id === accountId)
  const due =
    account?.kind === 'customer'
      ? Math.max(0, balance(records, accountId))
      : undefined
  const maximum = invoice
    ? Math.min(invoiceDue(records, invoice), due ?? 0)
    : due
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setSaving(true)
    const f = new FormData(e.currentTarget)
    try {
      const id = await postPayment(session, {
        party: accountId,
        amount: paisa(f.get('amount')),
        method,
        bank: assigned?.id || value(f, 'bank') || undefined,
        invoice: invoice?.id,
        date: value(f, 'date'),
        note: value(f, 'note'),
        cheque: value(f, 'cheque'),
        due: value(f, 'due'),
      })
      toast.success('Payment recorded')
      onSave(id, accountId)
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setSaving(false)
    }
  }
  return (
    <form onSubmit={save}>
      <div className="form-grid">
        {party ? (
          <div>
            <small>
              {account?.kind === 'customer' ? 'Customer' : 'Supplier'}
            </small>
            <strong>{account?.data.name}</strong>
          </div>
        ) : (
          <Field label="Account">
            <select
              name="party"
              aria-label="Account"
              required
              value={accountId}
              onChange={(event) => {
                setAccountId(event.target.value)
                setInvoice(undefined)
                setAmount('')
              }}
            >
              <option value="">Choose an account</option>
              {rows
                .filter((p) => !p.data.inactive)
                .map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.data.name}
                  </option>
                ))}
            </select>
          </Field>
        )}
        {due !== undefined && (
          <p>
            Balance due <strong>{money(due)}</strong>
          </p>
        )}
        {!!invoices.length && (
          <Field label="Udhar invoice">
            <select
              aria-label="Udhar invoice"
              value={invoice?.id || ''}
              onChange={(event) => {
                setInvoice(event.target.value)
                setAmount('')
              }}
            >
              <option value="">General (whole Udhar account)</option>
              {invoices.map((row) => (
                <option key={row.id} value={row.id}>
                  {row.data.code} / {dayLabel(row.data.date || shopDay())} /{' '}
                  {row.data.lines?.map((line) => line.name).join(', ')} /{' '}
                  {money(invoiceDue(records, row))}
                </option>
              ))}
            </select>
          </Field>
        )}
        <Field label="Amount (Rs)">
          <input
            name="amount"
            type="number"
            min=".01"
            step=".01"
            max={maximum === undefined ? undefined : maximum / 100}
            value={amount}
            onChange={(event) => {
              const next = event.target.value
              setAmount(
                next && maximum !== undefined && paisa(Number(next)) > maximum
                  ? String(maximum / 100)
                  : next,
              )
            }}
            required
          />
        </Field>
        <Field label="Date">
          <input name="date" type="date" defaultValue={shopDay()} required />
        </Field>
        <Field label="Method">
          <select
            aria-label="Method"
            value={method}
            disabled={!!invoice?.data.creditBank}
            onChange={(e) => setMethod(e.target.value)}
          >
            {(invoice?.data.creditBank ? ['Bank'] : paymentMethods)
              .filter((m) => m !== 'Credit')
              .map((m) => (
                <option key={m}>{m}</option>
              ))}
          </select>
        </Field>
        {method === 'Bank' && (
          <Field label="Bank account">
            <select
              aria-label="Bank account"
              name="bank"
              key={invoice?.id || 'general'}
              defaultValue={assigned?.id || ''}
              disabled={!!invoice}
              required
            >
              <option value="">Choose bank account</option>
              {accounts.map((account) => (
                <option key={account.id} value={account.id}>
                  {account.data.name}
                </option>
              ))}
            </select>
          </Field>
        )}
        {method === 'Cheque' && (
          <>
            <Field label="Cheque number">
              <input name="cheque" required />
            </Field>
            <Field label="Due date">
              <input name="due" type="date" required />
            </Field>
          </>
        )}
        <Field label="Note">
          <input name="note" />
        </Field>
      </div>
      <button className="primary" disabled={saving || maximum === 0}>
        Save payment
      </button>
    </form>
  )
}
export function Cheques({ rows, session }: { rows: Row[]; session: Session }) {
  const [tab, set] = useState('Pending')
  const [query, setQuery] = useState('')
  const events = new Map(
    active(rows, 'cheque_event').map((r) => [r.data.ref, r.data.status]),
  )
  const found = active(rows, 'payment').filter(
    (r) =>
      r.data.method === 'Cheque' &&
      (events.get(r.id) || 'Pending') === tab &&
      matches(
        query,
        r.data.cheque,
        r.data.due,
        r.data.code,
        rows.find((p) => p.id === r.data.party)?.data.name,
      ),
  )
  const mark = async (id: string, status: 'Cleared' | 'Bounced') => {
    try {
      await chequeStatus(session, id, status)
      toast.success('Cheque ' + status.toLowerCase())
    } catch (e) {
      toast.error((e as Error).message)
    }
  }
  return (
    <>
      <Page
        title="Cheques"
        subtitle="Review incoming and outgoing cheques and their due dates."
      />
      <Panel title="Cheque register">
        <div className="toolbar">
          <SearchInput
            label="Search cheque number or party"
            value={query}
            onChange={setQuery}
          />
        </div>
        <div className="chips">
          {['Pending', 'Cleared', 'Bounced'].map((s) => (
            <button
              key={s}
              onClick={() => set(s)}
              className={tab === s ? 'selected' : ''}
            >
              {s}
            </button>
          ))}
        </div>
        <GridTable
          head={['Cheque', 'Party', 'Amount', 'Due date', 'Status', 'Actions']}
          body={found.map((r) => [
            r.data.cheque,
            rows.find((p) => p.id === r.data.party)?.data.name || 'Walk-in',
            money(r.data.amount),
            dayLabel(r.data.due || shopDay()),
            <Badge
              tone={
                tab === 'Pending' && r.data.due && r.data.due < shopDay()
                  ? 'danger'
                  : tab === 'Pending'
                    ? 'warning'
                    : tab === 'Cleared'
                      ? 'success'
                      : 'danger'
              }
            >
              {tab === 'Pending' && r.data.due && r.data.due < shopDay()
                ? 'Overdue'
                : tab}
            </Badge>,
            tab === 'Pending' && session.owner ? (
              <div className="actions">
                <Button onClick={() => void mark(r.id, 'Cleared')}>
                  Clear
                </Button>
                <Button onClick={() => void mark(r.id, 'Bounced')}>
                  Bounce
                </Button>
              </div>
            ) : (
              '—'
            ),
          ])}
        />
      </Panel>
    </>
  )
}
export function Expenses({ rows, session }: { rows: Row[]; session: Session }) {
  const [params] = useSearchParams()
  const [query, setQuery] = useState('')
  const [day, setDay] = useState('')
  const [expenseMethod, setExpenseMethod] = useState('Cash')
  const [add, set] = useState(params.get('action') === 'add'),
    [from, setFrom] = useState(''),
    [to, setTo] = useState('')
  const custom =
    active(rows, 'settings')
      .find((r) => r.data.name === 'Expense categories')
      ?.data.note?.split('\n')
      .filter(Boolean) || expenses
  const data = active(rows, 'expense')
    .filter((row) => !day || row.data.date === day)
    .filter((r) => matches(query, r.data.name, r.data.note, r.data.method))
    .filter(
      (r) =>
        (!from || (r.data.date || '') >= from) &&
        (!to || (r.data.date || '') <= to),
    )
    .sort((a, b) => (b.data.date || '').localeCompare(a.data.date || ''))
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget),
      amount = paisa(f.get('amount')),
      method = value(f, 'method')
    try {
      if (!permitted(session, 'expenses') || amount <= 0)
        throw Error('Enter a positive amount.')
      await commit(session, (current) => {
        const bank = value(f, 'bank') || undefined
        if (
          !availableMethods(current).includes(method) ||
          method === 'Cheque' ||
          method === 'Credit'
        )
          throw Error('Choose an available expense payment method.')
        if (method === 'Bank') checkBank(current, bank, true)
        return {
          changes: [
            {
              kind: 'expense',
              data: {
                name: value(f, 'category'),
                amount,
                method,
                bank,
                cash: -cashOf(method, amount),
                date: value(f, 'date'),
                note: value(f, 'note'),
              },
            },
          ],
          result: null,
        }
      })
      set(false)
      toast.success('Expense recorded')
    } catch (e) {
      toast.error((e as Error).message)
    }
  }
  return (
    <>
      <Page
        title="Expenses"
        subtitle="Record and review daily operating costs."
        actions={
          <Button primary onClick={() => set(true)}>
            <Plus size={16} /> Add expense
          </Button>
        }
      />
      <Panel
        title="Expense register"
        action={
          <Badge tone="warning">
            {money(data.reduce((a, r) => a + (r.data.amount || 0), 0))}
          </Badge>
        }
      >
        <div className="toolbar">
          <SearchInput
            label="Search expenses"
            value={query}
            onChange={setQuery}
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
        <DateFilter
          from={from}
          to={to}
          change={(a, b) => {
            setDay('')
            setFrom(a)
            setTo(b)
          }}
        />
        <GridTable
          head={['Date', 'Category', 'Method', 'Note', 'Amount']}
          body={data.map((r) => [
            dayLabel(r.data.date || shopDay()),
            r.data.name,
            r.data.method,
            r.data.note,
            money(r.data.amount),
          ])}
        />
      </Panel>
      {add && (
        <SidePanel title="Add expense" close={() => set(false)}>
          <form onSubmit={save}>
            <div className="form-grid">
              <Field label="Category">
                <select name="category">
                  {custom.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </Field>
              <Field label="Amount">
                <input
                  name="amount"
                  type="number"
                  min=".01"
                  step=".01"
                  required
                />
              </Field>
              <Field label="Date">
                <input
                  name="date"
                  type="date"
                  defaultValue={shopDay()}
                  required
                />
              </Field>
              <Field label="Method">
                <select
                  name="method"
                  value={expenseMethod}
                  onChange={(event) => setExpenseMethod(event.target.value)}
                >
                  {availableMethods(rows)
                    .filter((method) => method !== 'Cheque')
                    .filter((m) => m !== 'Credit' && m !== 'Cheque')
                    .map((m) => (
                      <option key={m}>{m}</option>
                    ))}
                </select>
              </Field>
              {expenseMethod === 'Bank' && (
                <Field label="Bank account">
                  <select name="bank" aria-label="Bank account" required>
                    <option value="">Choose bank account</option>
                    {banks(rows).map((account) => (
                      <option key={account.id} value={account.id}>
                        {account.data.name}
                      </option>
                    ))}
                  </select>
                </Field>
              )}
              <Field label="Note">
                <input name="note" />
              </Field>
            </div>
            <button className="primary">Save expense</button>
          </form>
        </SidePanel>
      )}
    </>
  )
}
export function CashBook({ rows, session }: { rows: Row[]; session: Session }) {
  const [query, setQuery] = useState('')
  const [settingOpening, setSettingOpening] = useState(false)
  const [date, setDate] = useState(shopDay()),
    [count, setCount] = useState(''),
    [note, setNote] = useState('')
  const openingRecord = cashOpeningRecord(rows, date)
  const openingCash =
    openingRecord?.data.date === date
      ? openingRecord.data.amount || 0
      : cashTotal(rows, shift(date, -1))
  const expected = cashTotal(rows, date),
    counted = paisa(Number(count))
  const entries = rows
    .filter(
      (r) =>
        !r.deleted_at &&
        r.data.date === date &&
        r.data.cash &&
        matches(
          query,
          r.kind,
          r.data.name,
          r.data.code,
          r.data.method,
          r.data.note,
          rows.find((p) => p.id === r.data.ref)?.data.code,
        ),
    )
    .sort((a, b) => a.created_at.localeCompare(b.created_at))
  async function saveOpening(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const amount = paisa(data.get('amount'))
    try {
      if (
        !permitted(session, 'cash') ||
        !Number.isSafeInteger(amount) ||
        amount < 0
      )
        throw Error('Enter a valid opening cash amount.')
      await commit(session, (current) => {
        const previous = cashOpeningRecord(current, date)
        return {
          changes: [
            {
              kind: 'settings',
              id: previous?.data.date === date ? previous.id : undefined,
              data: {
                ref: 'cash-opening',
                date,
                amount,
                note: value(data, 'note'),
              },
            },
          ],
          result: null,
        }
      })
      setSettingOpening(false)
      toast.success('Opening cash saved')
    } catch (error) {
      toast.error((error as Error).message)
    }
  }
  async function close(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    try {
      if (!permitted(session, 'cash')) throw Error('Owner access required.')
      await commit(session, (current) => {
        const previous = active(current, 'close').find(
            (r) => r.data.date === date,
          ),
          expected = cashTotal(current, date)
        return {
          changes: [
            {
              id: previous?.id,
              kind: 'close',
              data: {
                date,
                expected,
                amount: counted,
                value: counted - expected,
                note,
              },
            },
          ],
          result: null,
        }
      })
      toast.success('Day close saved.')
    } catch (e) {
      toast.error((e as Error).message)
    }
  }
  return (
    <>
      <Page
        title="Cash book"
        subtitle="Reconcile daily cash receipts and payments."
        actions={
          <Field label="Business date">
            <input
              type="date"
              value={date}
              onChange={(e) => {
                setDate(e.target.value || shopDay())
                setCount('')
                setNote('')
              }}
            />
          </Field>
        }
      />
      <div className="two">
        <Panel title="Cash timeline">
          <p>
            Physical cash received and paid out on the selected business date.
            Bank transfers and unpaid Udhar do not move cash.
          </p>
          <div className="toolbar">
            <SearchInput
              label="Search cash entries"
              value={query}
              onChange={setQuery}
            />
          </div>
          <GridTable
            head={['Reference', 'Entry', 'Cash in', 'Cash out']}
            body={entries.map((r) => [
              r.data.code ||
                rows.find((x) => x.id === r.data.ref)?.data.code ||
                '—',
              r.data.name || r.kind,
              (r.data.cash || 0) > 0 ? money(r.data.cash) : '—',
              (r.data.cash || 0) < 0 ? money(-(r.data.cash || 0)) : '—',
            ])}
          />
        </Panel>
        <Panel
          title="Day close"
          action={
            permitted(session, 'cash') && (
              <Button onClick={() => setSettingOpening(true)}>
                Set opening cash
              </Button>
            )
          }
        >
          <p>
            Expected cash is the recorded cash balance through this date. Count
            the cash in the drawer, enter it below, and save the difference with
            a note.
          </p>
          <form onSubmit={close}>
            <div className="totals">
              <div>
                <span>Opening cash</span>
                <b>{money(openingCash)}</b>
              </div>
              <div>
                <span>Cash in minus cash out</span>
                <b>{money(expected - openingCash)}</b>
              </div>
              <div>
                <span>Expected cash</span>
                <b>{money(expected)}</b>
              </div>
            </div>
            <Field label="Counted cash">
              <input
                type="number"
                min="0"
                step=".01"
                required
                value={count}
                onChange={(e) => setCount(e.target.value)}
              />
            </Field>
            <Field label="Note">
              <textarea
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </Field>
            {count !== '' && (
              <Badge tone={counted === expected ? 'success' : 'danger'}>
                Difference {money(counted - expected)}
              </Badge>
            )}{' '}
            <button className="primary">Save day close</button>
          </form>
        </Panel>
      </div>
      {settingOpening && (
        <SidePanel
          title="Set opening cash"
          close={() => setSettingOpening(false)}
        >
          <p>
            Enter the actual cash in the drawer at the start of {dayLabel(date)}
            . This replaces the carried balance for that date. Cash sales,
            payments and expenses for the day are applied afterward.
          </p>
          <form onSubmit={saveOpening}>
            <Field label="Opening cash (Rs)">
              <input
                type="number"
                name="amount"
                min="0"
                step=".01"
                required
                defaultValue={Math.max(0, openingCash) / 100}
              />
            </Field>
            <Field label="Note">
              <input
                name="note"
                placeholder="For example, starting drawer float"
              />
            </Field>
            <button className="primary">Save opening cash</button>
          </form>
        </SidePanel>
      )}
      <Panel title="Day-close history">
        <GridTable
          head={['Date', 'Expected', 'Counted', 'Difference', 'Note']}
          body={active(rows, 'close')
            .sort((a, b) =>
              (b.data.date || '').localeCompare(a.data.date || ''),
            )
            .map((r) => [
              dayLabel(r.data.date || shopDay()),
              money(r.data.expected),
              money(r.data.amount),
              money(r.data.value),
              r.data.note,
            ])}
        />
      </Panel>
    </>
  )
}
