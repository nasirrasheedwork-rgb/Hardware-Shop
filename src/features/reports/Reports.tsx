import { useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import {
  BarChart3,
  Boxes,
  ChartNoAxesCombined,
  ClipboardCheck,
  Coins,
  FileBarChart,
  Package,
  ReceiptText,
  TrendingUp,
  Truck,
  Users,
  Wallet,
} from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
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
  matches,
  shopDay,
  summarizeStock,
  type Row,
} from '../../lib/db'
import {
  Button,
  DateFilter,
  Empty,
  exportRows,
  GridTable,
  Page,
  Panel,
  SearchInput,
  Print,
} from '../../components/ui'
import { cost, gross, signed, within } from './Overview'
import { WeekFilter } from './WeekFilter'
const reports = [
  ['sales', 'Sales', 'Sales from your invoice and return register.', BarChart3],
  [
    'profit',
    'Profit and loss',
    'Revenue, cost of sales and operating expenses.',
    ChartNoAxesCombined,
  ],
  [
    'product-profit',
    'Product-wise profit',
    'Gross margin by material.',
    TrendingUp,
  ],
  [
    'purchases',
    'Purchases by supplier',
    'Purchases and returns grouped by supplier.',
    Truck,
  ],
  [
    'stock',
    'Stock valuation',
    'Quantities and weighted inventory value.',
    Boxes,
  ],
  ['low', 'Low stock', 'Products at or below minimum quantities.', Package],
  [
    'balances',
    'Receivables and payables',
    'Customer and supplier balances.',
    Coins,
  ],
  ['expenses', 'Expenses', 'Operating expenditure by category.', Wallet],
  [
    'top-products',
    'Top products',
    'Materials ranked by net sales.',
    ReceiptText,
  ],
  ['top-customers', 'Top customers', 'Customers ranked by net sales.', Users],
  [
    'closing',
    'Day-close history',
    'Expected, counted and difference by date.',
    ClipboardCheck,
  ],
] as const
export function Reports({ rows }: { rows: Row[] }) {
  const [params] = useSearchParams()
  const initialDay = params.get('day') || ''
  const [day, setDay] = useState(initialDay)
  const { report } = useParams(),
    today = shopDay(),
    [from, setFrom] = useState(initialDay),
    [to, setTo] = useState(initialDay),
    [group, setGroup] = useState('Day'),
    [query, setQuery] = useState(''),
    [printing, setPrinting] = useState(false)
  const current = reports.find((r) => r[0] === report),
    products = active(rows, 'product'),
    categories = active(rows, 'category'),
    inventory = summarizeStock(rows),
    sale = rows.filter(
      (r) =>
        !r.deleted_at &&
        ['sale', 'return'].includes(r.kind) &&
        within(r, from, to),
    )
  const label = (id?: string) =>
    rows.find((r) => r.id === id)?.data.name || 'Walk-in'
  const sums = new Map<string, { name: string; value: number; cost: number }>()
  const sum = (name: string, value: number, cost = 0) => {
    const old = sums.get(name) || { name, value: 0, cost: 0 }
    sums.set(name, { name, value: old.value + value, cost: old.cost + cost })
  }
  let headers = ['Name', 'Amount (PKR)'],
    data: (string | number)[][] = [],
    stats: [string, number][] = []
  const outflow = active(rows, 'expense').filter((r) => within(r, from, to))
  const productGroup = (l: { product: string; name: string }) =>
    group === 'Category'
      ? categories.find(
          (c) =>
            c.id === products.find((p) => p.id === l.product)?.data.category,
        )?.data.name || 'Uncategorized'
      : l.name
  if (report === 'profit') {
    const revenue = sale.reduce((a, r) => a + gross(r), 0),
      cogs = sale.reduce((a, r) => a + cost(r), 0),
      expense = outflow.reduce((n, r) => n + (r.data.amount || 0), 0)
    data = [
      ['Sales revenue', revenue / 100],
      ['Cost of goods sold', cogs / 100],
      ['Gross profit', (revenue - cogs) / 100],
      ['Operating expenses', expense / 100],
      ['Net profit', (revenue - cogs - expense) / 100],
    ]
    stats = [['Net profit', revenue - cogs - expense]]
  } else if (report === 'stock' || report === 'low') {
    headers = ['Material', 'Base unit', 'Stock', 'Minimum', 'Value (PKR)']
    data = products
      .filter(
        (p) =>
          report !== 'low' ||
          (!p.data.inactive &&
            (inventory.get(p.id)?.qty || 0) <= (p.data.min || 0)),
      )
      .map((p) => [
        p.data.name || '',
        p.data.unit || '',
        Number((inventory.get(p.id)?.qty || 0).toFixed(6)),
        p.data.min || 0,
        (inventory.get(p.id)?.value || 0) / 100,
      ])
    stats = [['Stock value', data.reduce((n, r) => n + Number(r[4]) * 100, 0)]]
  } else if (report === 'balances') {
    headers = ['Party', 'Type', 'Balance (PKR)']
    data = rows
      .filter((r) => !r.deleted_at && ['customer', 'supplier'].includes(r.kind))
      .map((r) => [r.data.name || '', r.kind, balance(rows, r.id) / 100])
    stats = ['customer', 'supplier'].map((kind) => [
      kind === 'customer' ? 'Receivable' : 'Payable',
      data
        .filter((r) => r[1] === kind)
        .reduce((n, r) => n + Math.max(0, Number(r[2]) * 100), 0),
    ])
  } else if (report === 'closing') {
    headers = [
      'Date',
      'Expected (PKR)',
      'Counted (PKR)',
      'Difference (PKR)',
      'Note',
    ]
    data = active(rows, 'close')
      .filter((r) => within(r, from, to))
      .map((r) => [
        dayLabel(r.data.date || today),
        (r.data.expected || 0) / 100,
        (r.data.amount || 0) / 100,
        (r.data.value || 0) / 100,
        r.data.note || '',
      ])
  } else if (report === 'purchases') {
    for (const r of rows.filter(
      (r) =>
        !r.deleted_at &&
        ['purchase', 'purchase_return'].includes(r.kind) &&
        within(r, from, to),
    ))
      sum(label(r.data.supplier), gross(r))
  } else if (report === 'expenses') {
    for (const r of outflow) sum(r.data.name || 'Other', r.data.amount || 0)
  } else if (
    ['sales', 'top-products', 'product-profit', 'top-customers'].includes(
      report || '',
    )
  ) {
    for (const r of sale) {
      if (
        report === 'top-customers' ||
        (report === 'sales' && group === 'Customer')
      )
        sum(label(r.data.customer), gross(r))
      else if (
        report === 'product-profit' ||
        report === 'top-products' ||
        ['Category', 'Product'].includes(group)
      )
        for (const l of r.data.lines || [])
          sum(productGroup(l), signed(r) * l.total, signed(r) * (l.cost || 0))
      else
        sum(
          group === 'Salesman'
            ? r.created_by.slice(0, 8)
            : group === 'Month'
              ? (r.data.date || '').slice(0, 7)
              : r.data.date || '',
          gross(r),
        )
    }
  }
  if (sums.size) {
    const sorted = Array.from(sums.values()).sort((a, b) => b.value - a.value)
    if (report === 'product-profit') {
      headers = ['Material', 'Sales (PKR)', 'Cost (PKR)', 'Gross profit (PKR)']
      data = sorted.map((r) => [
        r.name,
        r.value / 100,
        r.cost / 100,
        (r.value - r.cost) / 100,
      ])
      stats = [
        ['Gross profit', sorted.reduce((n, r) => n + r.value - r.cost, 0)],
      ]
    } else {
      data = sorted.map((r) => [r.name, r.value / 100])
      stats = [['Total', sorted.reduce((n, r) => n + r.value, 0)]]
    }
  }
  const updateDay = (date: string) => {
    setDay(date)
    setFrom(date)
    setTo(date)
  }
  if (!current) {
    const salesTotal = sale.reduce((total, row) => total + gross(row), 0)
    const expenseTotal = outflow.reduce(
      (total, row) => total + (row.data.amount || 0),
      0,
    )
    const totals: Record<string, [string, string]> = {
      sales: [money(salesTotal), 'Net sales'],
      profit: [
        money(
          salesTotal -
            sale.reduce((total, row) => total + cost(row), 0) -
            expenseTotal,
        ),
        'Net profit',
      ],
      'product-profit': [
        money(salesTotal - sale.reduce((total, row) => total + cost(row), 0)),
        'Gross profit',
      ],
      expenses: [money(expenseTotal), 'Operating expenses'],
      purchases: [
        money(
          rows
            .filter(
              (r) =>
                !r.deleted_at &&
                ['purchase', 'purchase_return'].includes(r.kind) &&
                within(r, from, to),
            )
            .reduce((total, row) => total + gross(row), 0),
        ),
        'Net purchases',
      ],
      stock: [
        money(
          [...inventory.values()].reduce(
            (total, item) => total + item.value,
            0,
          ),
        ),
        'Current stock value',
      ],
      low: [
        String(
          products.filter(
            (p) =>
              !p.data.inactive &&
              (inventory.get(p.id)?.qty || 0) <= (p.data.min || 0),
          ).length,
        ),
        'Products at or below minimum',
      ],
      balances: [
        money(
          active(rows, 'customer').reduce(
            (total, row) => total + Math.max(0, balance(rows, row.id)),
            0,
          ),
        ),
        'Currently owed by customers',
      ],
      'top-products': [
        String(
          new Set(
            sale.flatMap(
              (row) => row.data.lines?.map((line) => line.product) || [],
            ),
          ).size,
        ),
        'Products on sales and returns',
      ],
      'top-customers': [
        String(
          new Set(sale.map((row) => row.data.customer).filter(Boolean)).size,
        ),
        'Named customers on sales and returns',
      ],
      closing: [
        String(
          active(rows, 'close').filter((row) => within(row, from, to)).length,
        ),
        'Saved day closes',
      ],
    }
    return (
      <>
        <Page
          title="Reports"
          subtitle="Review sales, inventory and shop finances."
        />
        <div className="toolbar">
          <SearchInput
            label="Search reports"
            value={query}
            onChange={setQuery}
          />
        </div>
        <Panel title="Reporting period">
          <WeekFilter selected={day} setSelected={updateDay} />
          <p>
            {day
              ? dayLabel(day)
              : from && to
                ? dayLabel(from) + ' to ' + dayLabel(to)
                : 'All transaction dates'}
          </p>
        </Panel>
        <div className="report-grid">
          {reports
            .filter(([, name, desc]) => matches(query, name, desc))
            .map(([id, name, desc, Icon]) => (
              <Link
                className="panel report-tile"
                to={
                  '/reports/' +
                  id +
                  (day ? '?day=' + day : !from && !to ? '?period=all' : '')
                }
                key={id}
              >
                <span className="avatar">
                  <Icon size={20} />
                </span>
                <h2>{name}</h2>
                <strong className="report-card-value">{totals[id][0]}</strong>
                <small>{totals[id][1]}</small>
                <p>{desc}</p>
              </Link>
            ))}
        </div>
      </>
    )
  }
  const filtered = data.filter((row) => matches(query, ...row.map(String)))
  const display = filtered.map((r) =>
    r.map((c, i) =>
      typeof c === 'number' && headers[i].includes('PKR')
        ? money(Math.round(c * 100))
        : c,
    ),
  )
  const chartIndex =
    report === 'stock' || report === 'low'
      ? 4
      : report === 'balances'
        ? 2
        : report === 'closing' || report === 'product-profit'
          ? 3
          : 1
  const chart = filtered
    .slice(0, 25)
    .map((r) => ({ name: r[0], value: Number(r[chartIndex]) }))
  return (
    <>
      <Page
        title={current[1]}
        subtitle={current[2]}
        actions={
          <>
            <Link className="button" to="/reports">
              <FileBarChart size={16} /> All reports
            </Link>
            <Button
              onClick={() => void exportRows(current[1], headers, filtered)}
            >
              Export Excel
            </Button>
            <Button
              primary
              onClick={() => {
                setPrinting(true)
                setTimeout(() => window.print(), 150)
              }}
            >
              Print / PDF
            </Button>
          </>
        }
      />
      <Panel title="Filters">
        {!['stock', 'low', 'balances'].includes(report || '') && (
          <WeekFilter selected={day} setSelected={updateDay} />
        )}
        <div className="toolbar">
          <SearchInput
            label="Search report rows"
            value={query}
            onChange={setQuery}
          />
          {!['stock', 'low', 'balances'].includes(report || '') && (
            <DateFilter
              from={from}
              to={to}
              change={(a, b) => {
                setDay('')
                setFrom(a)
                setTo(b)
              }}
            />
          )}
          {report === 'sales' && (
            <select
              aria-label="Group sales"
              value={group}
              onChange={(e) => setGroup(e.target.value)}
            >
              {[
                'Day',
                'Month',
                'Category',
                'Product',
                'Customer',
                'Salesman',
              ].map((g) => (
                <option key={g}>{g}</option>
              ))}
            </select>
          )}
          {['stock', 'low', 'balances'].includes(report || '') && (
            <span>Current account and inventory records</span>
          )}
        </div>
      </Panel>
      {stats.length > 0 && (
        <div className="metrics four">
          {stats.map(([title, value]) => (
            <div key={title}>
              <BarChart3 />
              <span>{title}</span>
              <strong>{money(value)}</strong>
            </div>
          ))}
        </div>
      )}
      <Panel title="Summary chart">
        {chart.length ? (
          <ResponsiveContainer width="100%" height={248}>
            <BarChart data={chart}>
              <CartesianGrid vertical={false} stroke="var(--border)" />
              <XAxis dataKey="name" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip formatter={(v) => money(Number(v) * 100)} />
              <Bar
                dataKey="value"
                name="Amount"
                fill="#6366f1"
                radius={[5, 5, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        ) : (
          <Empty text="No data matches this report." />
        )}
      </Panel>
      <Panel title="Report details">
        <GridTable head={headers} body={display} />
      </Panel>
      {printing && (
        <Print
          title={current[1]}
          shop={active(rows, 'settings').find((r) => r.data.ref === 'shop')}
          rows={display}
          head={headers}
        />
      )}
    </>
  )
}
