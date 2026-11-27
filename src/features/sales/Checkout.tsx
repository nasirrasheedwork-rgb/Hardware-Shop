import { banks } from '../../lib/db/banks'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Search,
  ShoppingCart,
  Plus,
  Minus,
  Trash2,
  Printer,
  Pause,
  Save,
  Package,
  ChevronDown,
} from 'lucide-react'
import { toast } from 'sonner'
import { useNavigate, useSearchParams } from 'react-router-dom'
import {
  active,
  balance,
  matches,
  money,
  paisa,
  shopDay,
  summarizeStock,
  type Data,
  type Line,
  type Row,
} from '../../lib/db'
import {
  Badge,
  Button,
  Empty,
  Field,
  WorkflowPage,
  Page,
} from '../../components/ui'
import {
  calculate,
  commit,
  availableMethods,
  postDocument,
  permitted,
  hasUdharDetails,
  validCustomerPhone,
  type Session,
} from './transactions'
type Mode = 'sale' | 'quotation' | 'purchase'
export function Checkout({
  rows,
  session,
  mode,
}: {
  rows: Row[]
  session: Session
  mode: Mode
}) {
  const [params] = useSearchParams(),
    nav = useNavigate()
  const source = params.get('source') || undefined,
    initial = rows.find((r) => r.id === source)
  const [query, setQuery] = useState(''),
    [category, setCategory] = useState(''),
    [party, setParty] = useState(
      initial?.data.customer || initial?.data.supplier || '',
    )
  const [lines, setLines] = useState<Line[]>(initial?.data.lines || []),
    [delivery, setDelivery] = useState((initial?.data.delivery || 0) / 100),
    [labour, setLabour] = useState((initial?.data.labour || 0) / 100),
    [other, setOther] = useState((initial?.data.other || 0) / 100),
    [discount, setDiscount] = useState((initial?.data.discount || 0) / 100),
    [percent, setPercent] = useState(false)
  const paymentMethods = availableMethods(rows).filter(
    (method) => method !== 'Cheque',
  )
  const accounts = banks(rows)
  const [bank, setBank] = useState('')
  const [secondBank, setSecondBank] = useState('')
  const [creditBank, setCreditBank] = useState(initial?.data.creditBank || '')
  const [method, setMethod] = useState('Cash'),
    [received, setReceived] = useState(''),
    [second, setSecond] = useState(
      paymentMethods.find(
        (method) => method !== 'Cash' && method !== 'Credit',
      ) || 'Cash',
    ),
    [secondValue, setSecondValue] = useState(''),
    [split, setSplit] = useState(false),
    [cheque, setCheque] = useState(initial?.data.cheque || ''),
    [due, setDue] = useState(initial?.data.due || ''),
    [del, setDel] = useState<Data>({
      vehicle: initial?.data.vehicle,
      driver: initial?.data.driver,
      site: initial?.data.site,
      address: initial?.data.address,
    }),
    [busy, setBusy] = useState(false),
    [limit, setLimit] = useState<null | {
      kind: Mode | 'held'
      print: boolean
    }>(null)
  const [newCustomer, setNewCustomer] = useState(false)
  const search = useRef<HTMLInputElement>(null),
    initialized = useRef(false),
    saving = useRef(false)
  const purchase = mode === 'purchase',
    quote = mode === 'quotation'
  const categories = active(rows, 'category'),
    products = active(rows, 'product').filter((p) => !p.data.inactive),
    parties = active(rows, purchase ? 'supplier' : 'customer')
  const selected = parties.find((r) => r.id === party)
  const inventory = useMemo(() => summarizeStock(rows), [rows])
  const found = products
    .filter(
      (p) =>
        (!category || p.data.category === category) &&
        matches(query, p.data.name, p.data.code, p.data.brand),
    )
    .slice(0, 120)
  const rateFor = (
    u: NonNullable<Data['units']>[number],
    profile = selected?.data.partyType,
  ) =>
    purchase
      ? u.purchase || 0
      : profile === 'Contractor'
        ? u.wholesale || u.retail
        : profile === 'Builder/Company'
          ? u.special || u.wholesale || u.retail
          : u.retail
  const recalc = (line: Line, update: Partial<Line>) => {
    const l = { ...line, ...update }
    return { ...l, total: Math.max(0, Math.round(l.qty * l.rate) - l.discount) }
  }
  const add = (p: Row) => {
    const u = p.data.units?.[0]
    if (!u) return
    setLines((old) => {
      const index = old.findIndex(
        (l) => l.product === p.id && l.unit === u.unit,
      )
      if (index >= 0)
        return old.map((l, i) =>
          i === index ? recalc(l, { qty: l.qty + 1 }) : l,
        )
      return [
        ...old,
        recalc(
          {
            product: p.id,
            name: p.data.name || '',
            unit: u.unit,
            qty: 1,
            factor: u.factor,
            rate: rateFor(u),
            discount: 0,
            total: 0,
          },
          {},
        ),
      ]
    })
  }
  useEffect(() => {
    if (initialized.current) return
    initialized.current = true
    const p = products.find((r) => r.id === params.get('product'))
    if (p) add(p)
  }, [])
  const changeLine = (index: number, values: Partial<Line>) =>
    setLines((old) => old.map((l, i) => (i === index ? recalc(l, values) : l)))
  const selectParty = (id: string) => {
    setParty(id)
    const profile =
      parties.find((p) => p.id === id)?.data.partyType || 'Walk-in'
    setLines((old) =>
      old.map((l) => {
        const u = products
          .find((p) => p.id === l.product)
          ?.data.units?.find((u) => u.unit === l.unit)
        return u ? recalc(l, { rate: rateFor(u, profile) }) : l
      }),
    )
  }
  const base = lines.reduce((a, l) => a + l.total, 0),
    nearest = !!active(rows, 'settings').find((r) => r.data.ref === 'shop')
      ?.data.nearest
  const totals = calculate(
    lines,
    paisa(delivery),
    paisa(labour),
    paisa(other),
    percent ? Math.round((base * discount) / 100) : paisa(discount),
    nearest,
  )
  const clamp = (value: string, limit: number) =>
    Math.min(limit, Math.max(0, paisa(Number(value)) || 0))
  const cappedInput = (value: string, limit: number) =>
    value === '' ? '' : String(clamp(value, limit) / 100)
  const firstPaid =
    method === 'Credit'
      ? 0
      : received === ''
        ? totals.total
        : clamp(received, totals.total)
  const secondLimit = totals.total - firstPaid
  const canSplit = method !== 'Credit' && secondLimit > 0
  const showSecond = split && canSplit
  const secondPaid =
    showSecond && second !== 'Credit' ? clamp(secondValue, secondLimit) : 0
  const paid = firstPaid + secondPaid
  const outstanding = totals.total - paid
  const bankOptions = accounts.map((account) => (
    <option key={account.id} value={account.id}>
      {account.data.name}
    </option>
  ))
  useEffect(() => {
    if (!canSplit && split) {
      setSplit(false)
      setSecondValue('')
      setSecondBank('')
    }
  }, [canSplit, split])
  const needsUdharDetails =
    mode === 'sale' && outstanding > 0 && !hasUdharDetails(selected?.data)
  const save = async (kind: Mode | 'held', print = false, accepted = false) => {
    if (saving.current) return
    if (kind === 'sale' && needsUdharDetails) {
      setNewCustomer(true)
      return
    }
    saving.current = true
    setBusy(true)
    try {
      const id = await postDocument(
        session,
        {
          ...totals,
          ...del,
          lines,
          customer: purchase ? undefined : party || undefined,
          supplier: purchase ? party || undefined : undefined,
          date: del.date || shopDay(),
          splits: [
            {
              method,
              amount: firstPaid,
              bank: method === 'Bank' ? bank : undefined,
            },
            ...(showSecond
              ? [
                  {
                    method: second,
                    amount: secondPaid,
                    bank: second === 'Bank' ? secondBank : undefined,
                  },
                ]
              : []),
          ],
          creditBank: !purchase && outstanding > 0 ? creditBank : undefined,
          cheque,
          due,
        },
        kind,
        source,
        accepted,
      )
      setLimit(null)
      toast.success(kind === 'held' ? 'Bill held' : 'Document saved')
      nav('/slips?document=' + id + (print ? '&print=1' : ''))
    } catch (e) {
      if (e instanceof Error && e.message === 'CREDIT_LIMIT')
        setLimit({ kind, print })
      else toast.error(e instanceof Error ? e.message : 'Unable to save.')
    } finally {
      saving.current = false
      setBusy(false)
    }
  }
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (document.querySelector('.workflow-page')) return
      if (e.key === 'F4') {
        e.preventDefault()
        search.current?.focus()
      }
      if (e.key === 'F8' || e.key === 'F9') {
        e.preventDefault()
        void save(mode, e.key === 'F9')
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  })
  return (
    <>
      <Page
        title={purchase ? 'New purchase' : quote ? 'New quotation' : 'New sale'}
        subtitle={
          purchase
            ? 'Receive materials and track supplier balances.'
            : quote
              ? 'Prepare a price estimate. Stock and customer balances change when you convert it to a sale.'
              : 'Find materials and add them to the bill.'
        }
        actions={
          purchase ? (
            <Button onClick={() => nav('/slips?type=purchase')}>
              Purchase register
            </Button>
          ) : (
            <Button onClick={() => nav(quote ? '/sale' : '/sale?mode=quote')}>
              {quote ? 'Back to new sale' : 'Create quotation'}
            </Button>
          )
        }
      />
      <div className="pos">
        <section className="panel product-picker">
          <label className="search-box">
            <Search size={18} />
            <input
              ref={search}
              autoFocus
              placeholder="Search by name or SR…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && found[0]) add(found[0])
              }}
            />
            <kbd>F4</kbd>
          </label>
          <div className="chips">
            <button
              className={!category ? 'selected' : ''}
              onClick={() => setCategory('')}
            >
              All materials
            </button>
            {categories.map((c) => (
              <button
                key={c.id}
                className={category === c.id ? 'selected' : ''}
                onClick={() => setCategory(c.id)}
              >
                <i style={{ background: c.data.color }} />
                {c.data.name}
              </button>
            ))}
          </div>
          <div className="picker-list">
            {found.length ? (
              found.map((p) => {
                const c = categories.find((c) => c.id === p.data.category),
                  qty = inventory.get(p.id)?.qty || 0
                return (
                  <button
                    className="picker-row"
                    key={p.id}
                    onClick={() => add(p)}
                  >
                    <span
                      className="avatar"
                      style={{
                        color: c?.data.color,
                        background: (c?.data.color || '#64748b') + '22',
                      }}
                    >
                      <Package size={19} />
                    </span>
                    <span>
                      <b>{p.data.name}</b>
                      <small>
                        {p.data.code} · {c?.data.name}
                      </small>
                    </span>
                    <Badge
                      tone={
                        qty <= 0
                          ? 'danger'
                          : qty < (p.data.min || 0)
                            ? 'warning'
                            : 'success'
                      }
                    >
                      {Number(qty.toFixed(4))} {p.data.unit}
                    </Badge>
                    <strong>
                      {money(p.data.units?.[0] ? rateFor(p.data.units[0]) : 0)}
                    </strong>
                    <Plus size={16} />
                  </button>
                )
              })
            ) : (
              <Empty text="No products match this search." />
            )}
          </div>
        </section>
        <section className="panel bill">
          <header>
            <h2>
              <ShoppingCart size={20} />{' '}
              {purchase ? 'Purchase details' : 'Current bill'}
            </h2>
            <Badge>{lines.length} items</Badge>
          </header>
          <Field label={purchase ? 'Supplier' : 'Customer'}>
            <select value={party} onChange={(e) => selectParty(e.target.value)}>
              <option value="">
                {purchase ? 'Select a supplier' : 'Walk-in'}
              </option>
              {parties
                .filter((p) => !p.data.inactive)
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.data.name}
                  </option>
                ))}
            </select>
          </Field>
          {!purchase && permitted(session, 'contacts') && (
            <Button onClick={() => setNewCustomer(true)}>
              <Plus size={14} /> Quick add customer
            </Button>
          )}
          {selected && (
            <div className="bill-line-meta">
              <Badge>{selected.data.partyType || 'Supplier'}</Badge>
              <span>
                Previous balance <strong>{money(balance(rows, party))}</strong>
              </span>
            </div>
          )}
          <div className="bill-lines">
            {lines.length ? (
              lines.map((l, i) => {
                const p = products.find((p) => p.id === l.product)
                return (
                  <div className="bill-item" key={i}>
                    <div className="bill-line-meta">
                      <b>{l.name}</b>
                      <button
                        className="icon danger-text"
                        aria-label="Remove line"
                        onClick={() =>
                          setLines((old) => old.filter((_, j) => j !== i))
                        }
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                    <div className="form-grid compact">
                      <Field label="Unit">
                        <select
                          aria-label="Unit"
                          value={l.unit}
                          onChange={(e) => {
                            const u = p?.data.units?.find(
                              (u) => u.unit === e.target.value,
                            )
                            if (u)
                              changeLine(i, {
                                unit: u.unit,
                                factor: u.factor,
                                rate: rateFor(u),
                              })
                          }}
                        >
                          {p?.data.units?.map((u) => (
                            <option key={u.unit}>{u.unit}</option>
                          ))}
                        </select>
                      </Field>
                      <Field label="Qty">
                        <span className="stepper">
                          <button
                            aria-label="Decrease quantity"
                            onClick={() =>
                              changeLine(i, { qty: Math.max(0.001, l.qty - 1) })
                            }
                          >
                            <Minus size={13} />
                          </button>
                          <input
                            aria-label="Quantity"
                            type="number"
                            min=".001"
                            step="any"
                            value={l.qty}
                            onChange={(e) =>
                              changeLine(i, { qty: Number(e.target.value) })
                            }
                          />
                          <button
                            aria-label="Increase quantity"
                            onClick={() => changeLine(i, { qty: l.qty + 1 })}
                          >
                            <Plus size={13} />
                          </button>
                        </span>
                      </Field>
                      <Field label="Rate">
                        <input
                          type="number"
                          min="0"
                          step=".01"
                          disabled={
                            !(permitted(session, 'discounts') || purchase)
                          }
                          value={l.rate / 100}
                          onChange={(e) =>
                            changeLine(i, { rate: paisa(e.target.value) })
                          }
                        />
                      </Field>
                      {(permitted(session, 'discounts') || purchase) && (
                        <Field label="Line discount">
                          <input
                            type="number"
                            min="0"
                            step=".01"
                            value={l.discount / 100}
                            onChange={(e) =>
                              changeLine(i, { discount: paisa(e.target.value) })
                            }
                          />
                        </Field>
                      )}
                    </div>
                    <div className="bill-line-meta">
                      <small
                        className={
                          (inventory.get(l.product)?.qty || 0) <
                          l.qty * l.factor
                            ? 'danger-text'
                            : ''
                        }
                      >
                        {Number(
                          (
                            (inventory.get(l.product)?.qty || 0) / l.factor
                          ).toFixed(4),
                        )}{' '}
                        {l.unit} available
                      </small>
                      <strong>{money(l.total)}</strong>
                    </div>
                  </div>
                )
              })
            ) : (
              <Empty text="Add a material to start the bill." />
            )}
          </div>
          <details>
            <summary>
              <ChevronDown size={15} /> Charges, discount and delivery
            </summary>
            <div className="form-grid">
              {(
                [
                  [purchase ? 'Freight' : 'Delivery', delivery, setDelivery],
                  ['Labour', labour, setLabour],
                  ['Other', other, setOther],
                  ['Discount', discount, setDiscount],
                ] as const
              )
                .filter(
                  ([label]) =>
                    permitted(session, 'discounts') ||
                    purchase ||
                    label !== 'Discount',
                )
                .map(([label, value, set]) => (
                  <Field key={label} label={label}>
                    <input
                      type="number"
                      min="0"
                      step=".01"
                      value={value}
                      onChange={(e) => set(Number(e.target.value))}
                    />
                  </Field>
                ))}
              {(permitted(session, 'discounts') || purchase) && (
                <label className="check">
                  <input
                    type="checkbox"
                    checked={percent}
                    onChange={(e) => setPercent(e.target.checked)}
                  />{' '}
                  Discount as %
                </label>
              )}
              {(purchase
                ? ['bill', 'date']
                : (['vehicle', 'driver', 'site', 'address'] as const)
              ).map((k) => (
                <Field
                  key={k}
                  label={
                    (
                      {
                        bill: 'Supplier bill number',
                        date: 'Date',
                        vehicle: 'Vehicle number',
                        driver: 'Driver',
                        site: 'Site / project',
                        address: 'Delivery address',
                      } as Record<string, string>
                    )[k]
                  }
                >
                  <input
                    type={k === 'date' ? 'date' : 'text'}
                    value={
                      (del as Record<string, string>)[k] ||
                      (k === 'date' ? shopDay() : '')
                    }
                    onChange={(e) => setDel({ ...del, [k]: e.target.value })}
                  />
                </Field>
              ))}
            </div>
          </details>
          <div className="totals">
            <div>
              <span>Subtotal</span>
              <b>{money(totals.subtotal)}</b>
            </div>
            {totals.charges > 0 && (
              <div>
                <span>Charges</span>
                <b>{money(totals.charges)}</b>
              </div>
            )}
            {totals.discount > 0 && (
              <div>
                <span>Discount</span>
                <b>{money(totals.discount)}</b>
              </div>
            )}
            <div className="grand">
              <span>Grand total</span>
              <strong>{money(totals.total)}</strong>
            </div>
          </div>
          {!quote && (
            <>
              <div className="chips payment-methods">
                {paymentMethods.map((m) => (
                  <button
                    className={method === m ? 'selected' : ''}
                    key={m}
                    onClick={() => {
                      setMethod(m)
                      if (m === 'Credit') setSplit(false)
                    }}
                  >
                    {m === 'Credit' ? 'Credit (Udhar)' : m}
                  </button>
                ))}
              </div>
              <div className="form-grid">
                {method !== 'Credit' && (
                  <Field label={purchase ? 'Amount paid' : 'Amount received'}>
                    <input
                      type="number"
                      min="0"
                      step=".01"
                      max={totals.total / 100}
                      placeholder={
                        split ? '0' : (totals.total / 100).toFixed(2)
                      }
                      value={cappedInput(received, totals.total)}
                      onChange={(e) => {
                        const next = cappedInput(e.target.value, totals.total)
                        setReceived(next)
                        setSecondValue((current) =>
                          cappedInput(
                            current,
                            totals.total - clamp(next, totals.total),
                          ),
                        )
                      }}
                    />
                  </Field>
                )}
                {method === 'Bank' && (
                  <Field label="Bank account">
                    <select
                      aria-label="Bank account"
                      value={bank}
                      onChange={(e) => setBank(e.target.value)}
                    >
                      <option value="">Choose bank account</option>
                      {bankOptions}
                    </select>
                  </Field>
                )}
                {canSplit && (
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={split}
                      onChange={(e) => setSplit(e.target.checked)}
                    />{' '}
                    Split payment
                  </label>
                )}
                {showSecond && (
                  <>
                    <Field label="Second method">
                      <select
                        aria-label="Second method"
                        value={second}
                        onChange={(e) => setSecond(e.target.value)}
                      >
                        {paymentMethods.map((m) => (
                          <option key={m} value={m}>
                            {m === 'Credit' ? 'Credit (Udhar)' : m}
                          </option>
                        ))}
                      </select>
                    </Field>
                    {second !== 'Credit' && (
                      <Field label="Second amount">
                        <input
                          type="number"
                          min="0"
                          step=".01"
                          max={secondLimit / 100}
                          value={cappedInput(secondValue, secondLimit)}
                          onChange={(e) =>
                            setSecondValue(
                              cappedInput(e.target.value, secondLimit),
                            )
                          }
                        />
                      </Field>
                    )}
                    {second === 'Bank' && (
                      <Field label="Second bank account">
                        <select
                          aria-label="Second bank account"
                          value={secondBank}
                          onChange={(e) => setSecondBank(e.target.value)}
                        >
                          <option value="">Choose bank account</option>
                          {bankOptions}
                        </select>
                      </Field>
                    )}
                  </>
                )}
                {!purchase && outstanding > 0 && (
                  <Field label="Udhar collection bank">
                    <select
                      aria-label="Udhar collection bank"
                      value={creditBank}
                      onChange={(e) => setCreditBank(e.target.value)}
                    >
                      <option value="">No assigned bank</option>
                      {bankOptions}
                    </select>
                  </Field>
                )}
                {(method === 'Cheque' ||
                  (showSecond && second === 'Cheque')) && (
                  <>
                    <Field label="Cheque number">
                      <input
                        value={cheque}
                        onChange={(e) => setCheque(e.target.value)}
                      />
                    </Field>
                    <Field label="Due date">
                      <input
                        type="date"
                        value={due}
                        onChange={(e) => setDue(e.target.value)}
                      />
                    </Field>
                  </>
                )}
              </div>
              <div className="bill-line-meta">
                <span>
                  {purchase ? 'Remaining balance' : 'Credit (Udhar)'}{' '}
                  <strong>{money(outstanding)}</strong>
                </span>
                <span>
                  New balance{' '}
                  <strong>
                    {money(
                      (party ? balance(rows, party) : 0) + totals.total - paid,
                    )}
                  </strong>
                </span>
              </div>
            </>
          )}
          {needsUdharDetails && (
            <p role="status">
              Udhar requires a customer name and phone number.
            </p>
          )}
          <footer className="actions">
            {mode === 'sale' && (
              <button disabled={busy} onClick={() => void save('held')}>
                <Pause size={16} /> Hold
              </button>
            )}
            <button disabled={busy} onClick={() => void save(mode)}>
              <Save size={16} /> Save <kbd>F8</kbd>
            </button>
            <button
              className="primary"
              disabled={busy}
              onClick={() => void save(mode, true)}
            >
              <Printer size={16} /> Save and print <kbd>F9</kbd>
            </button>
          </footer>
        </section>
      </div>
      {newCustomer && (
        <WorkflowPage
          title={
            needsUdharDetails
              ? 'Customer details required for Udhar'
              : 'Quick add customer'
          }
          close={() => setNewCustomer(false)}
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault()
              const form = new FormData(e.currentTarget),
                name = String(form.get('name') || '').trim(),
                phone = String(form.get('phone') || '').trim()
              if (!name || (needsUdharDetails && !validCustomerPhone(phone))) {
                toast.error('Enter a customer name and valid phone number.')
                return
              }
              try {
                const existing = needsUdharDetails ? selected : undefined
                const id = existing?.id || crypto.randomUUID()
                await commit(session, () => ({
                  changes: [
                    {
                      id,
                      kind: 'customer',
                      data: {
                        ...existing?.data,
                        name,
                        phone,
                        partyType: existing?.data.partyType || 'Regular',
                      },
                    },
                  ],
                  result: id,
                }))
                if (!existing) selectParty(id)
                setNewCustomer(false)
                toast.success(existing ? 'Customer updated' : 'Customer added')
              } catch (e) {
                toast.error((e as Error).message)
              }
            }}
          >
            <Field label="Name">
              <input
                name="name"
                required
                defaultValue={
                  needsUdharDetails ? selected?.data.name : undefined
                }
              />
            </Field>
            <Field label="Phone">
              <input
                name="phone"
                type="tel"
                required={needsUdharDetails}
                defaultValue={
                  needsUdharDetails ? selected?.data.phone : undefined
                }
              />
            </Field>
            <button className="primary">
              {needsUdharDetails && selected
                ? 'Save customer details'
                : 'Add customer'}
            </button>
          </form>
        </WorkflowPage>
      )}
      {limit && (
        <WorkflowPage
          title="Customer credit limit exceeded"
          close={() => setLimit(null)}
        >
          <p>
            Saving this sale takes {selected?.data.name} above their credit
            limit of {money(selected?.data.limit)}.
          </p>
          <Button
            primary
            onClick={() => void save(limit.kind, limit.print, true)}
          >
            Approve and save
          </Button>
        </WorkflowPage>
      )}
    </>
  )
}
