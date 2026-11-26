import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  ArrowDownLeft,
  ArrowUpRight,
  BarChart3,
  Boxes,
  CalendarDays,
  ChartNoAxesCombined,
  ChevronRight,
  CircleDollarSign,
  ClipboardCheck,
  Download,
  Landmark,
  Package,
  Plus,
  ReceiptText,
  ShoppingCart,
  Tags,
  Truck,
  Wallet,
} from 'lucide-react'
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  active,
  balance,
  dayLabel,
  money,
  shopDay,
  summarizeStock,
  type Row,
} from '../../lib/db'
import {
  Badge,
  Button,
  DateFilter,
  Empty,
  exportRows,
  GridTable,
  Page,
  Panel,
  share,
} from '../../components/ui'
import { cashTotal } from '../sales/transactions'
import { ProductAvatar } from '../inventory/Inventory'
export const shift = (day: string, delta: number) => {
  const d = new Date(day + 'T12:00:00Z')
  d.setUTCDate(d.getUTCDate() + delta)
  return shopDay(d)
}
const formatShort = (p: number) =>
  Math.abs(p) >= 1e9
    ? 'Rs ' + (p / 1e9).toFixed(2).replace(/0$/, '') + ' Cr'
    : Math.abs(p) >= 1e7
      ? 'Rs ' + (p / 1e7).toFixed(2).replace(/0$/, '') + ' Lac'
      : money(p)
export const within = (r: Row, a: string, b: string) =>
  (!a || (r.data.date || '') >= a) && (!b || (r.data.date || '') <= b)
export const signed = (r: Row) =>
  r.kind === 'return' || r.kind === 'purchase_return' ? -1 : 1
export const gross = (r: Row) => signed(r) * (r.data.total || 0)
export const cost = (r: Row) =>
  signed(r) * (r.data.lines || []).reduce((a, l) => a + (l.cost || 0), 0)
export function Overview({
  rows,
  owner,
  name,
}: {
  rows: Row[]
  owner: boolean
  name: string
}) {
  const nav = useNavigate(),
    today = shopDay(),
    [period, setPeriod] = useState('7 days'),
    [date, setDate] = useState<[string, string]>([shift(today, -6), today]),
    [chart, setChart] = useState('Daily')
  const [from, to] =
    period === 'Custom'
      ? date[0] <= date[1]
        ? date
        : [date[1], date[0]]
      : [
          period === 'Today'
            ? today
            : period === '30 days'
              ? shift(today, -29)
              : period === 'This month'
                ? today.slice(0, 7) + '-01'
                : shift(today, -6),
          today,
        ]
  const len = Math.max(
    1,
    Math.min(
      366,
      Math.round((Date.parse(to) - Date.parse(from)) / 864e5) + 1 || 1,
    ),
  )
  const sales = active(rows, 'sale'),
    returns = active(rows, 'return'),
    transactions = [...sales, ...returns],
    expenses = active(rows, 'expense'),
    payments = active(rows, 'payment'),
    products = active(rows, 'product'),
    customers = active(rows, 'customer'),
    suppliers = active(rows, 'supplier'),
    categories = active(rows, 'category')
  const inventory = useMemo(() => summarizeStock(rows), [rows]),
    productMap = new Map(products.map((r) => [r.id, r])),
    customerMap = new Map(customers.map((r) => [r.id, r]))
  const totals = (a: string, b: string) => {
    const docs = transactions.filter((r) => within(r, a, b)),
      costs = expenses
        .filter((r) => within(r, a, b))
        .reduce((n, r) => n + (r.data.amount || 0), 0),
      total = docs.reduce((n, r) => n + gross(r), 0)
    const refunds = docs
      .filter((r) => r.kind === 'return')
      .reduce((n, r) => n + Math.max(0, -(r.data.cash || 0)), 0)
    return {
      total,
      cash:
        payments
          .filter((r) => within(r, a, b) && (r.data.cash || 0) > 0)
          .reduce((n, r) => n + (r.data.cash || 0), 0) - refunds,
      credit: docs.reduce(
        (n, r) => n + signed(r) * ((r.data.total || 0) - (r.data.paid || 0)),
        0,
      ),
      profit: total - docs.reduce((n, r) => n + cost(r), 0) - costs,
      expenses: costs,
    }
  }
  const now = totals(from, to),
    prev = totals(shift(from, -len), shift(from, -1))
  const byDate = new Map<
    string,
    { total: number; cash: number; credit: number; profit: number }
  >()
  const dateTotals = (date: string) => {
    let value = byDate.get(date)
    if (!value) {
      value = { total: 0, cash: 0, credit: 0, profit: 0 }
      byDate.set(date, value)
    }
    return value
  }
  for (const row of transactions.filter((r) => within(r, from, to))) {
    const d = dateTotals(row.data.date || ''),
      amount = gross(row)
    d.total += amount
    d.profit += amount - cost(row)
    d.credit += signed(row) * ((row.data.total || 0) - (row.data.paid || 0))
    if (row.kind === 'return') d.cash += row.data.cash || 0
  }
  for (const r of expenses.filter((r) => within(r, from, to)))
    dateTotals(r.data.date || '').profit -= r.data.amount || 0
  for (const r of payments.filter(
    (r) => within(r, from, to) && (r.data.cash || 0) > 0,
  ))
    dateTotals(r.data.date || '').cash += r.data.cash || 0
  const daily = Array.from({ length: len }, (_, i) => {
    const date = shift(from, i)
    return { date, ...dateTotals(date) }
  })
  const aggregate = new Map<
    string,
    { label: string; total: number; profit: number }
  >()
  for (const [i, d] of daily.entries()) {
    const key =
      chart === 'Monthly'
        ? d.date.slice(0, 7)
        : chart === 'Weekly'
          ? shift(from, Math.floor(i / 7) * 7)
          : d.date
    const data = aggregate.get(key) || {
      label: chart === 'Monthly' ? key : dayLabel(key).slice(0, 5),
      total: 0,
      profit: 0,
    }
    aggregate.set(key, {
      ...data,
      total: data.total + d.total,
      profit: data.profit + d.profit,
    })
  }
  const categoryTotals = new Map<string, number>(),
    items = new Map<string, number>()
  for (const r of transactions.filter((r) => within(r, from, to)))
    for (const l of r.data.lines || []) {
      const key = productMap.get(l.product)?.data.category || '',
        value = signed(r) * l.total
      categoryTotals.set(key, (categoryTotals.get(key) || 0) + value)
      items.set(l.product, (items.get(l.product) || 0) + value)
    }
  const donut = Array.from(categoryTotals, ([id, value]) => {
    const c = categories.find((r) => r.id === id)
    return {
      name: c?.data.name || 'Uncategorized',
      value: Math.max(0, value),
      color: c?.data.color || '#64748b',
    }
  }).filter((r) => r.value > 0)
  const donutTotal = donut.reduce((n, r) => n + r.value, 0),
    alerts = products.filter(
      (p) =>
        !p.data.inactive &&
        (inventory.get(p.id)?.qty || 0) <= (p.data.min || 0),
    ),
    dues = customers
      .map((p) => ({ p, due: balance(rows, p.id) }))
      .filter((p) => p.due > 0)
      .sort((a, b) => b.due - a.due)
  const payable = suppliers.reduce(
    (n, p) => n + Math.max(0, balance(rows, p.id)),
    0,
  )
  const report = [
    ['Total sales', now.total],
    ['Cash received', now.cash],
    ['Credit given', now.credit],
    ...(owner
      ? [
          ['Net profit', now.profit],
          ['Expenses', now.expenses],
        ]
      : []),
  ] as [string, number][]
  const hour = Number(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Karachi',
      hour: '2-digit',
    })
      .format(new Date())
      .slice(0, 2),
  )
  const welcome =
    hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'
  const shop = active(rows, 'settings').find((r) => r.data.ref === 'shop')
  const steps = [
    ['Add shop details', !!shop?.data.name, '/settings'],
    ['Add products', products.length > 0, '/products'],
    ['Set opening stock', inventory.size > 0, '/products'],
    ['Add customers', customers.length > 0, '/customers'],
    ['Make first sale', sales.length > 0, '/sale'],
  ] as const
  const exportOverview = () =>
    void exportRows(
      'Overview ' + today,
      ['Metric', 'Amount (PKR)'],
      report.map(([label, p]) => [label, p / 100]),
    )
  return (
    <>
      <Page
        title={welcome + ', ' + name}
        subtitle="Here’s how your shop is doing."
        actions={
          <>
            {owner && (
              <Button onClick={exportOverview}>
                <Download size={16} /> Export
              </Button>
            )}
            <Button primary onClick={() => nav('/sale')}>
              <Plus size={17} /> New sale
            </Button>
          </>
        }
      />
      <div className="overview-period">
        <div className="segmented">
          <CalendarDays size={16} />
          {['Today', '7 days', '30 days', 'This month', 'Custom'].map((t) => (
            <button
              key={t}
              className={period === t ? 'selected' : ''}
              onClick={() => setPeriod(t)}
            >
              {t}
            </button>
          ))}
        </div>
        {period === 'Custom' && (
          <DateFilter
            from={from}
            to={to}
            change={(a, b) => {
              if (a && b) setDate([a, b])
            }}
          />
        )}
      </div>
      {!sales.length && (
        <Panel
          title="Set up your shop"
          action={
            <Badge tone="info">
              {steps.filter((s) => s[1]).length * 20}% complete
            </Badge>
          }
        >
          <div className="onboarding">
            {steps.map(([label, done, path]) => (
              <Link key={label} to={path}>
                <ClipboardCheck
                  size={18}
                  className={done ? 'success-text' : ''}
                />
                {label}
                {done && <Badge tone="success">Done</Badge>}
              </Link>
            ))}
          </div>
          {owner && (
            <Link className="subtle-link" to="/settings?tab=Demo data">
              Load demo data
            </Link>
          )}
        </Panel>
      )}
      <div className="kpis">
        {(
          [
            {
              key: 'total',
              label: 'Total sales',
              icon: ShoppingCart,
              color: '#6366f1',
            },
            {
              key: 'cash',
              label: 'Cash received',
              icon: Wallet,
              color: '#10b981',
            },
            {
              key: 'credit',
              label: 'Credit given',
              icon: ReceiptText,
              color: '#0ea5e9',
            },
            {
              key: 'profit',
              label: 'Net profit',
              icon: ChartNoAxesCombined,
              color: now.profit < 0 ? '#f43f5e' : '#10b981',
            },
          ] as const
        )
          .filter((k) => owner || k.key !== 'profit')
          .map(({ key, label, icon: Icon, color }) => {
            const change = prev[key]
              ? Math.round(((now[key] - prev[key]) / Math.abs(prev[key])) * 100)
              : null
            return (
              <article className="kpi" key={key}>
                <div className="kpi-top">
                  <span
                    className="avatar"
                    style={{ background: color + '19', color }}
                  >
                    <Icon size={19} />
                  </span>
                  {change !== null && (
                    <Badge tone={change >= 0 ? 'success' : 'danger'}>
                      {change >= 0 ? (
                        <ArrowUpRight size={13} />
                      ) : (
                        <ArrowDownLeft size={13} />
                      )}{' '}
                      {Math.abs(change)}%
                    </Badge>
                  )}
                </div>
                <div className="kpi-label">{label}</div>
                <strong title={money(now[key])}>{formatShort(now[key])}</strong>
                <div className="spark">
                  <ResponsiveContainer width="100%" height={39}>
                    <LineChart data={daily}>
                      <Line
                        type="monotone"
                        dataKey={key}
                        stroke={color}
                        strokeWidth={2}
                        dot={false}
                        isAnimationActive={false}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </article>
            )
          })}
      </div>
      {owner && (
        <div className="metrics four">
          {[
            {
              label: 'Cash in hand',
              value: cashTotal(rows, to),
              icon: Landmark,
            },
            {
              label: 'Total receivable',
              value: dues.reduce((n, d) => n + d.due, 0),
              icon: CircleDollarSign,
            },
            { label: 'Total payable', value: payable, icon: Truck },
            { label: 'Expenses', value: now.expenses, icon: Wallet },
          ].map(({ label, value, icon: Icon }) => (
            <div key={label}>
              <Icon size={19} />
              <span>{label}</span>
              <strong title={money(value)}>{formatShort(value)}</strong>
            </div>
          ))}
        </div>
      )}
      <div className="dashboard-grid">
        <Panel
          title="Sales trend"
          action={
            <div className="segmented mini">
              {['Daily', 'Weekly', 'Monthly'].map((t) => (
                <button
                  key={t}
                  className={chart === t ? 'selected' : ''}
                  onClick={() => setChart(t)}
                >
                  {t}
                </button>
              ))}
            </div>
          }
        >
          {transactions.some((r) => within(r, from, to)) ? (
            <>
              <div className="chart">
                <ResponsiveContainer width="100%" height={235}>
                  <AreaChart
                    data={Array.from(aggregate.values())}
                    margin={{ left: 6, right: 10, top: 14, bottom: 4 }}
                  >
                    <defs>
                      <linearGradient
                        id="sales-gradient"
                        x1="0"
                        y1="0"
                        x2="0"
                        y2="1"
                      >
                        <stop
                          offset="0%"
                          stopColor="#6366f1"
                          stopOpacity=".29"
                        />
                        <stop
                          offset="100%"
                          stopColor="#6366f1"
                          stopOpacity=".015"
                        />
                      </linearGradient>
                    </defs>
                    <CartesianGrid
                      vertical={false}
                      stroke="var(--border)"
                      strokeDasharray="4 4"
                    />
                    <XAxis
                      dataKey="label"
                      tickLine={false}
                      axisLine={false}
                      tick={{ fill: 'var(--muted)', fontSize: 11 }}
                    />
                    <YAxis
                      tickLine={false}
                      axisLine={false}
                      tick={{ fill: 'var(--muted)', fontSize: 11 }}
                      tickFormatter={(v) =>
                        v === 0
                          ? '0'
                          : Number((Number(v) / 100000).toFixed(1)) + 'k'
                      }
                    />
                    <Tooltip formatter={(v) => money(Number(v))} />
                    <Area
                      type="monotone"
                      dataKey="total"
                      name="Sales"
                      stroke="#6366f1"
                      strokeWidth={2.5}
                      fill="url(#sales-gradient)"
                    />
                    {owner && (
                      <Area
                        type="monotone"
                        dataKey="profit"
                        name="Net profit"
                        stroke="#10b981"
                        strokeDasharray="6 4"
                        fill="none"
                        strokeWidth={2}
                      />
                    )}
                  </AreaChart>
                </ResponsiveContainer>
              </div>
              <div className="chart-legend">
                <span>
                  <i /> Sales
                </span>
                {owner && (
                  <span>
                    <i className="profit-dot" /> Net profit
                  </span>
                )}
              </div>
            </>
          ) : (
            <Empty
              text="No sales for this period."
              action={<Link to="/sale">Create a sale</Link>}
            />
          )}
        </Panel>
        <Panel title="Sales by category">
          {donut.length ? (
            <>
              <div className="donut">
                <ResponsiveContainer width="100%" height={168}>
                  <PieChart>
                    <Pie
                      data={donut}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={54}
                      outerRadius={75}
                      paddingAngle={4}
                      stroke="none"
                      isAnimationActive={false}
                    >
                      {donut.map((c) => (
                        <Cell key={c.name} fill={c.color} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(v) => money(Number(v))} />
                  </PieChart>
                </ResponsiveContainer>
                <div>
                  <small>Total sales</small>
                  <strong>{formatShort(donutTotal)}</strong>
                </div>
              </div>
              <ul className="category-legend">
                {donut.map((c) => (
                  <li key={c.name}>
                    <span>
                      <i style={{ background: c.color }} />
                      {c.name}
                    </span>
                    <b>{money(c.value)}</b>
                    <small>{Math.round((c.value / donutTotal) * 100)}%</small>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <Empty
              text="Category sales will appear here."
              action={<Link to="/products">Browse products</Link>}
            />
          )}
        </Panel>
        <Panel
          title="Recent sales"
          action={
            <Link className="subtle-link" to="/slips">
              View all <ChevronRight size={15} />
            </Link>
          }
        >
          <GridTable
            head={['Invoice', 'Customer', 'Items', 'Amount', 'Status']}
            body={sales
              .slice()
              .sort((a, b) => b.created_at.localeCompare(a.created_at))
              .slice(0, 5)
              .map((r) => {
                const person = customerMap.get(r.data.customer || ''),
                  status =
                    r.data.status === 'Voided'
                      ? 'Voided'
                      : (r.data.total || 0) === (r.data.paid || 0)
                        ? 'Paid'
                        : r.data.paid
                          ? 'Partial'
                          : 'Credit'
                return [
                  <Link to={'/slips?document=' + r.id}>{r.data.code}</Link>,
                  <span className="person">
                    <span className="avatar small">
                      {person?.data.name?.[0] || 'W'}
                    </span>
                    {person?.data.name || 'Walk-in'}
                  </span>,
                  r.data.lines?.length || 0,
                  money(r.data.total),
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
        <Panel
          title="Stock alerts"
          action={<Badge tone="warning">{alerts.length} items</Badge>}
        >
          {alerts.length ? (
            <div className="stock-alerts">
              {alerts.slice(0, 5).map((p) => (
                <div className="stock-alert" key={p.id}>
                  <ProductAvatar
                    row={p}
                    category={categories.find((c) => c.id === p.data.category)}
                  />
                  <div>
                    <b>{p.data.name}</b>
                    <small>
                      {Number((inventory.get(p.id)?.qty || 0).toFixed(4))}{' '}
                      {p.data.unit} · Min {p.data.min || 0}
                    </small>
                    <progress
                      max={p.data.min || 1}
                      value={Math.max(0, inventory.get(p.id)?.qty || 0)}
                    />
                  </div>
                  {owner && (
                    <Link to={'/purchases?product=' + p.id}>Reorder</Link>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <Empty
              text="All products are above their minimum stock."
              action={<Link to="/products">View products</Link>}
            />
          )}
        </Panel>
      </div>
      <div className="three">
        <Panel title="Top customers by amount due">
          {dues.length ? (
            <div className="stack-list">
              {dues.slice(0, 5).map(({ p, due }) => (
                <div key={p.id}>
                  <Link to={'/khata?party=' + p.id}>{p.data.name}</Link>
                  <strong>{money(due)}</strong>
                  {p.data.phone && (
                    <Button
                      onClick={() =>
                        share(
                          p.data.phone,
                          'Hello ' +
                            p.data.name +
                            ', your balance is ' +
                            money(due) +
                            '. Thank you.',
                        )
                      }
                    >
                      Remind
                    </Button>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <Empty text="There are no outstanding customer balances." />
          )}
        </Panel>
        <Panel title="Top selling products">
          {items.size ? (
            <div className="stack-list">
              {Array.from(items)
                .sort((a, b) => b[1] - a[1])
                .slice(0, 5)
                .map(([id, value]) => (
                  <div key={id}>
                    <span>{productMap.get(id)?.data.name}</span>
                    <strong>{money(value)}</strong>
                  </div>
                ))}
            </div>
          ) : (
            <Empty text="Product rankings will appear after a sale." />
          )}
        </Panel>
        <Panel title="Quick actions">
          <div className="quick-actions">
            {[
              { label: 'New sale', route: '/sale', icon: ShoppingCart },
              {
                label: 'Receive payment',
                route: '/khata?action=payment',
                icon: Wallet,
              },
              ...(owner
                ? [
                    { label: 'New purchase', route: '/purchases', icon: Truck },
                    {
                      label: 'Add expense',
                      route: '/expenses?action=add',
                      icon: ReceiptText,
                    },
                    { label: 'Update rates', route: '/rates', icon: Tags },
                    { label: 'Day close', route: '/cash', icon: Landmark },
                  ]
                : []),
            ].map(({ label, route, icon: Icon }) => (
              <Link key={route} to={route}>
                <Icon size={17} />
                {label}
              </Link>
            ))}
          </div>
        </Panel>
      </div>
    </>
  )
}
