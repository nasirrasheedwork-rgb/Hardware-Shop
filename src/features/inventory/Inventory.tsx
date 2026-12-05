import { StockEntry } from './StockEntry'
import { WeekFilter } from '../reports/WeekFilter'
import { categorySubcategories, subcategoryName } from './catalog'
import { useMemo, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import {
  Boxes,
  Grid2X2,
  List,
  Package,
  Plus,
  Search,
  SlidersHorizontal,
  Tags,
} from 'lucide-react'
import { Line, LineChart, ResponsiveContainer, Tooltip, XAxis } from 'recharts'
import { toast } from 'sonner'
import {
  active,
  dayLabel,
  matches,
  money,
  num,
  paisa,
  shopDay,
  summarizeStock,
  uid,
  type Change,
  type Data,
  type Row,
} from '../../lib/db'
import {
  Badge,
  Button,
  Empty,
  Field,
  GridTable,
  SidePanel,
  WorkflowPage,
  SearchInput,
  Page,
  Panel,
  Print,
} from '../../components/ui'
import {
  permitted,
  commit,
  movement,
  type Session,
} from '../sales/transactions'
export const units = [
  'Bag',
  'Kg',
  'Maund',
  'Ton',
  'Piece',
  'Packet',
  'Feet',
  'Litre',
]
export function ProductAvatar({ row, category }: { row: Row; category?: Row }) {
  const color = category?.data.color || '#64748b'
  return (
    <span className="avatar" style={{ color, background: color + '22' }}>
      {row.data.name
        ?.split(' ')
        .slice(0, 2)
        .map((w) => w[0])
        .join('')
        .toUpperCase() || <Package size={16} />}
    </span>
  )
}
export function Inventory({
  rows,
  session,
}: {
  rows: Row[]
  session: Session
}) {
  const [query, setQuery] = useState(''),
    [category, setCategory] = useState(''),
    [stockFilter, setStockFilter] = useState(''),
    [status, setStatus] = useState('active'),
    [grid, setGrid] = useState(false),
    [detailQuery, setDetailQuery] = useState(''),
    [edit, setEdit] = useState<string | null>(null),
    [adjust, setAdjust] = useState(false),
    [brand, setBrand] = useState(''),
    [sub, setSub] = useState('')
  const catalogResults = useRef<HTMLDivElement>(null)
  const [params, setParams] = useSearchParams()
  const detail = params.get('product')
  const adding = params.get('action') === 'add'
  const setDetail = (value: string) => {
    setDetailQuery('')
    setParams(value ? { product: value } : {})
  }
  const nav = useNavigate(),
    all = active(rows, 'product'),
    categories = active(rows, 'category'),
    inventory = useMemo(() => summarizeStock(rows), [rows])
  const st = (p: Row) => inventory.get(p.id)?.qty || 0,
    tone = (p: Row) =>
      st(p) <= 0 ? 'danger' : st(p) <= (p.data.min || 0) ? 'warning' : 'success'
  const found = all.filter(
    (p) =>
      matches(query, p.data.name, p.data.code, p.data.brand) &&
      (!category || p.data.category === category) &&
      (!stockFilter || tone(p) === stockFilter) &&
      (!brand || p.data.brand === brand) &&
      (!sub || subcategoryName(p, categories) === sub) &&
      (!status || (status === 'inactive') === !!p.data.inactive),
  )
  const selected = all.find((p) => p.id === detail),
    previous = all.find((p) => p.id === edit)
  const rateHistory = selected
    ? active(rows, 'rate')
        .filter(
          (m) =>
            m.data.product === selected.id &&
            matches(detailQuery, m.data.unit, m.data.date),
        )
        .sort((a, b) => a.created_at.localeCompare(b.created_at))
    : []
  const recentSales = selected
    ? active(rows, 'sale')
        .filter(
          (r) =>
            r.data.lines?.some((l) => l.product === selected.id) &&
            matches(
              detailQuery,
              r.data.code,
              r.data.date,
              rows.find((p) => p.id === r.data.customer)?.data.name,
            ),
        )
        .sort((a, b) => b.created_at.localeCompare(a.created_at))
        .slice(0, 8)
    : []
  const rateChart = rateHistory
    .filter(
      (r) =>
        r.data.unit === selected?.data.unit &&
        (!r.data.status || r.data.status === 'retail'),
    )
    .slice(-15)
    .map((r) => ({
      date: dayLabel(r.data.date || shopDay()),
      amount: r.data.amount || 0,
    }))
  const configure = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = new FormData(e.currentTarget),
      qty = num(form.get('qty'))
    if (!selected || !qty) return toast.error('Enter a nonzero quantity.')
    try {
      await commit(session, (current) => {
        const existing = summarizeStock(current).get(selected.id) || {
          qty: 0,
          value: 0,
        }
        if (
          existing.qty + qty < 0 &&
          !active(current, 'settings').find((r) => r.data.ref === 'shop')?.data
            .negative
        )
          throw Error('Adjustment would make stock negative.')
        return {
          changes: [
            movement(
              selected.id,
              qty,
              Math.round(
                qty * (existing.qty > 0 ? existing.value / existing.qty : 0),
              ),
              selected.id,
              shopDay(),
              String(form.get('reason')),
            ),
          ],
          result: null,
        }
      })
      toast.success('Stock adjusted')
      setAdjust(false)
    } catch (error) {
      toast.error((error as Error).message)
    }
  }
  return (
    <>
      <Page
        title="Products"
        subtitle="Manage materials, stock levels and rates."
        actions={
          <>
            <Button onClick={() => setGrid(!grid)}>
              {grid ? <List size={16} /> : <Grid2X2 size={16} />}{' '}
              {grid ? 'Table' : 'Grid'}
            </Button>
            {permitted(session, 'stock-edit') && (
              <Button primary onClick={() => setParams({ action: 'add' })}>
                <Plus size={16} /> Add product
              </Button>
            )}
          </>
        }
      />
      <div className="metrics four">
        <div>
          <Package />
          <span>Total products</span>
          <strong>{all.length}</strong>
        </div>
        {permitted(session, 'costs') && (
          <div>
            <Boxes />
            <span>Stock value</span>
            <strong>
              {money(
                Array.from(inventory.values()).reduce((a, v) => a + v.value, 0),
              )}
            </strong>
          </div>
        )}
        <div>
          <SlidersHorizontal />
          <span>Low stock</span>
          <strong>{all.filter((p) => tone(p) === 'warning').length}</strong>
        </div>
        <div>
          <Tags />
          <span>Out of stock</span>
          <strong>{all.filter((p) => tone(p) === 'danger').length}</strong>
        </div>
      </div>
      <Panel title="Product catalog">
        <div className="toolbar">
          <label className="search-box">
            <Search size={16} />
            <input
              placeholder="Search by name, SR or brand…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && found[0]) {
                  event.preventDefault()
                  setDetail(found[0].id)
                }
                if (event.key === 'ArrowDown') {
                  event.preventDefault()
                  catalogResults.current
                    ?.querySelector<HTMLElement>('button')
                    ?.focus()
                }
              }}
            />
          </label>
          <select
            aria-label="Stock status"
            value={stockFilter}
            onChange={(e) => setStockFilter(e.target.value)}
          >
            <option value="">All stock levels</option>
            <option value="success">In stock</option>
            <option value="warning">Low stock</option>
            <option value="danger">Out of stock</option>
          </select>
          <select
            aria-label="Product status"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          >
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
            <option value="">All statuses</option>
          </select>
          {[
            [brand, setBrand, 'brand'],
            [sub, setSub, 'subcategory'],
          ].map(([value, set, key]) => (
            <select
              key={String(key)}
              aria-label={String(key)}
              value={String(value)}
              onChange={(e) => (set as (v: string) => void)(e.target.value)}
            >
              <option value="">
                {key === 'brand' ? 'All brands' : 'All subcategories'}
              </option>
              {[
                ...new Set(
                  all
                    .map((p) =>
                      key === 'brand'
                        ? p.data.brand
                        : subcategoryName(p, categories),
                    )
                    .filter(Boolean),
                ),
              ].map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          ))}
        </div>
        <div className="chips">
          <button
            className={!category ? 'selected' : ''}
            onClick={() => setCategory('')}
          >
            All categories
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
        <div ref={catalogResults}>
          {grid ? (
            <div
              className="product-grid"
              onKeyDown={(event) => {
                if (!(event.target instanceof HTMLButtonElement)) return
                if (
                  !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(
                    event.key,
                  )
                )
                  return
                event.preventDefault()
                const next =
                  event.key === 'ArrowLeft' || event.key === 'ArrowUp'
                    ? event.target.previousElementSibling
                    : event.target.nextElementSibling
                if (next instanceof HTMLButtonElement) next.focus()
              }}
            >
              {found.length ? (
                found.slice(0, 300).map((p) => (
                  <button
                    className="product-tile"
                    key={p.id}
                    onClick={() => setDetail(p.id)}
                  >
                    <ProductAvatar
                      row={p}
                      category={categories.find(
                        (c) => c.id === p.data.category,
                      )}
                    />
                    <strong>{p.data.name}</strong>
                    <small>{p.data.code}</small>
                    <progress
                      max={Math.max(p.data.min || 1, st(p))}
                      value={Math.max(0, st(p))}
                    />
                    <div className="bill-line-meta">
                      <Badge tone={tone(p)}>
                        {Number(st(p).toFixed(4))} {p.data.unit}
                      </Badge>
                      <strong>{money(p.data.units?.[0]?.retail)}</strong>
                    </div>
                  </button>
                ))
              ) : (
                <Empty text="No products match these filters." />
              )}
            </div>
          ) : (
            <GridTable
              keyboardNavigation
              head={['Material', 'Category', 'Stock', 'Retail', 'Status']}
              body={found.slice(0, 500).map((p) => {
                const c = categories.find((c) => c.id === p.data.category)
                return [
                  <button
                    className="text-button person"
                    onClick={() => setDetail(p.id)}
                  >
                    <ProductAvatar row={p} category={c} />
                    <span>
                      <strong>{p.data.name}</strong>
                      <small>{p.data.code}</small>
                    </span>
                  </button>,
                  c?.data.name,
                  Number(st(p).toFixed(4)) + ' ' + p.data.unit,
                  money(p.data.units?.[0]?.retail),
                  <Badge tone={tone(p)}>
                    {p.data.inactive
                      ? 'Inactive'
                      : tone(p) === 'danger'
                        ? 'Out of stock'
                        : tone(p) === 'warning'
                          ? 'Low stock'
                          : 'In stock'}
                  </Badge>,
                ]
              })}
            />
          )}
        </div>
      </Panel>
      {selected && (
        <WorkflowPage
          title={selected.data.name || 'Product'}
          close={() => setDetail('')}
        >
          <p>
            {selected.data.code} · {selected.data.brand} {selected.data.note}
          </p>
          {selected.data.driver && <p>Driver name {selected.data.driver}</p>}
          {selected.data.weightKg !== undefined && (
            <p>Weight {selected.data.weightKg} kg</p>
          )}
          {selected.data.customFields?.map((field, index) => (
            <p key={index}>
              <strong>{field.label}</strong> {field.value}
            </p>
          ))}

          <div className="actions">
            <Button primary onClick={() => nav('/sale?product=' + selected.id)}>
              Sell this
            </Button>
            {permitted(session, 'stock-edit') && (
              <>
                <Button onClick={() => setEdit(selected.id)}>
                  Edit product
                </Button>
                <Button onClick={() => setAdjust(true)}>Adjust stock</Button>
                <Button
                  onClick={() => nav('/purchases?product=' + selected.id)}
                >
                  Reorder
                </Button>
              </>
            )}
          </div>
          <SearchInput
            label="Search product records"
            value={detailQuery}
            onChange={setDetailQuery}
          />
          <h3>Units and rates</h3>
          <GridTable
            head={[
              'Unit',
              'Base factor',
              'Retail',
              'Wholesale',
              ...(permitted(session, 'costs') ? ['Purchase'] : []),
            ]}
            body={(selected.data.units || [])
              .filter((u) => matches(detailQuery, u.unit))
              .map((u) => [
                u.unit,
                u.factor,
                money(u.retail),
                money(u.wholesale),
                ...(permitted(session, 'costs') ? [money(u.purchase)] : []),
              ])}
          />
          <h3>Rate history</h3>
          {rateChart.length > 1 && (
            <ResponsiveContainer width="100%" height={138}>
              <LineChart data={rateChart}>
                <XAxis dataKey="date" tick={{ fontSize: 10 }} />
                <Tooltip formatter={(v) => money(Number(v))} />
                <Line
                  type="linear"
                  dataKey="amount"
                  name="Retail rate"
                  stroke="#6366f1"
                  strokeWidth={2}
                  isAnimationActive={false}
                />
              </LineChart>
            </ResponsiveContainer>
          )}
          <GridTable
            head={['Date', 'Unit', 'Retail rate']}
            body={[...rateHistory]
              .reverse()
              .slice(0, 15)
              .map((r) => [
                dayLabel(r.data.date || shopDay()),
                r.data.unit,
                money(r.data.amount),
              ])}
          />
          <h3>Recent sales</h3>
          <GridTable
            head={['Date', 'Invoice', 'Quantity']}
            body={recentSales.map((r) => [
              dayLabel(r.data.date || shopDay()),
              <Link to={'/slips?document=' + r.id}>{r.data.code}</Link>,
              r.data.lines
                ?.filter((l) => l.product === selected.id)
                .map((l) => l.qty + ' ' + l.unit)
                .join(', '),
            ])}
          />
          <h3>Stock movements</h3>
          <GridTable
            head={['Date', 'Type', 'Quantity']}
            body={active(rows, 'movement')
              .filter(
                (m) =>
                  m.data.product === selected.id &&
                  matches(detailQuery, m.data.reason, m.data.date),
              )
              .sort((a, b) => b.created_at.localeCompare(a.created_at))
              .slice(0, 15)
              .map((m) => [
                dayLabel(m.data.date || shopDay()),
                m.data.reason,
                m.data.qty,
              ])}
          />
        </WorkflowPage>
      )}
      {adding && permitted(session, 'stock-edit') && (
        <StockEntry rows={rows} session={session} close={() => setParams({})} />
      )}
      {edit !== null && (
        <ProductEditor
          key={edit}
          row={previous}
          categories={categories}
          session={session}
          close={() => setEdit(null)}
        />
      )}
      {adjust && (
        <SidePanel title="Stock adjustment" close={() => setAdjust(false)}>
          <form onSubmit={configure}>
            <Field label={'Change in ' + selected?.data.unit}>
              <input name="qty" type="number" step="any" required autoFocus />
            </Field>
            <Field label="Reason">
              <select name="reason">
                {[
                  'Damaged',
                  'Spillage / wastage',
                  'Torn bag',
                  'Counting correction',
                ].map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </Field>
            <button className="primary">Save adjustment</button>
          </form>
        </SidePanel>
      )}
    </>
  )
}
function ProductEditor({
  row,
  categories,
  session,
  close,
}: {
  row?: Row
  categories: Row[]
  session: Session
  close: () => void
}) {
  const [options, setOptions] = useState<NonNullable<Data['units']>>(
    row?.data.units || [
      { unit: 'Bag', factor: 1, retail: 0, wholesale: 0, purchase: 0 },
    ],
  )
  const [saving, setSaving] = useState(false)
  const [parent, setParent] = useState(row?.data.category || '')
  const [subcategory, setSubcategory] = useState(
    row?.data.subcategoryId || (row?.data.subcategory ? 'legacy' : ''),
  )
  const choices = categorySubcategories(categories.find((c) => c.id === parent))
  const edit = (i: number, data: Partial<NonNullable<Data['units']>[number]>) =>
    setOptions((prev) => prev.map((u, j) => (i === j ? { ...u, ...data } : u)))
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setSaving(true)
    const f = new FormData(e.currentTarget),
      id = row?.id || uid(),
      date = shopDay(),
      val = (k: string) => String(f.get(k) || '').trim()
    try {
      if (
        !permitted(session, 'stock-edit') ||
        !val('name') ||
        !val('code') ||
        !val('category') ||
        options.some((u) => !u.unit.trim() || u.factor <= 0) ||
        new Set(options.map((u) => u.unit.trim().toLowerCase())).size !==
          options.length
      )
        throw Error('Enter valid product details and distinct units.')
      await commit(session, (current) => {
        const category = active(current, 'category').find(
          (item) => item.id === parent,
        )
        if (
          !category ||
          (category.data.inactive && parent !== row?.data.category)
        )
          throw Error('Choose an active category.')
        if (subcategory && subcategory !== 'legacy') {
          const choice = categorySubcategories(category).find(
            (item) => item.id === subcategory,
          )
          const keepingAssigned =
            parent === row?.data.category &&
            subcategory === row?.data.subcategoryId
          if (!choice || (choice.inactive && !keepingAssigned))
            throw Error('Choose an active subcategory.')
        }
        if (
          active(current, 'product').some(
            (p) =>
              p.id !== id &&
              p.data.code?.toLowerCase() === val('code').toLowerCase(),
          )
        )
          throw Error('This SR number is already used.')
        const changes: Change[] = [
          {
            id,
            kind: 'product',
            data: {
              ...row?.data,
              name: val('name'),
              code: val('code'),
              category: val('category'),
              subcategory:
                subcategory === 'legacy' ? row?.data.subcategory : undefined,
              subcategoryId:
                subcategory && subcategory !== 'legacy'
                  ? subcategory
                  : undefined,
              brand: val('brand'),
              grade: val('grade'),
              color: val('color'),
              unit: options[0].unit,
              units: options,
              min: num(f.get('min')),
              note: val('note'),
              inactive: f.has('inactive'),
            },
          },
        ]
        const opening = num(f.get('opening'))
        if (!row && opening)
          changes.push(
            movement(
              id,
              opening,
              Math.round(opening * (options[0].purchase || 0)),
              id,
              date,
              'opening',
            ),
          )
        for (const option of options)
          if (
            option.retail !==
            row?.data.units?.find((u) => u.unit === option.unit)?.retail
          )
            changes.push({
              kind: 'rate',
              data: {
                product: id,
                unit: option.unit,
                amount: option.retail,
                date,
              },
            })
        return { changes, result: id }
      })
      toast.success('Product saved')
      close()
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setSaving(false)
    }
  }
  return (
    <SidePanel title={row ? 'Edit product' : 'Add product'} close={close}>
      <form onSubmit={save}>
        <div className="form-grid">
          <Field label="Name">
            <input required name="name" defaultValue={row?.data.name} />
          </Field>
          <Field label="SR number">
            <input required name="code" defaultValue={row?.data.code} />
          </Field>
          <Field label="Category">
            <select
              required
              name="category"
              value={parent}
              onChange={(e) => {
                setParent(e.target.value)
                setSubcategory('')
              }}
            >
              <option value="">Select category</option>
              {categories
                .filter((c) => !c.data.inactive || c.id === row?.data.category)
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.data.name}
                  </option>
                ))}
            </select>
          </Field>
          <Field label="Subcategory">
            <select
              aria-label="Subcategory"
              value={subcategory}
              onChange={(e) => setSubcategory(e.target.value)}
            >
              <option value="">No subcategory</option>
              {subcategory === 'legacy' && (
                <option value="legacy">{row?.data.subcategory}</option>
              )}
              {choices
                .filter(
                  (s) =>
                    !s.inactive ||
                    (parent === row?.data.category &&
                      s.id === row?.data.subcategoryId),
                )
                .map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
            </select>
          </Field>
          {[
            ['Brand', 'brand', row?.data.brand],
            ['Size / grade', 'grade', row?.data.grade],
            ['Color', 'color', row?.data.color],
            ['Notes', 'note', row?.data.note],
          ].map(([label, key, value]) => (
            <Field key={key} label={label!}>
              <input name={key} defaultValue={value} />
            </Field>
          ))}
          <Field label="Minimum stock">
            <input
              type="number"
              name="min"
              min="0"
              step="any"
              defaultValue={row?.data.min || 0}
            />
          </Field>
          {!row && (
            <Field label="Opening stock">
              <input
                type="number"
                name="opening"
                min="0"
                step="any"
                defaultValue="0"
              />
            </Field>
          )}
          <label className="check">
            <input
              type="checkbox"
              name="inactive"
              defaultChecked={row?.data.inactive}
            />{' '}
            Inactive
          </label>
        </div>
        <h3>Units and rates</h3>
        <datalist id="shop-units">
          {units.map((u) => (
            <option key={u} value={u} />
          ))}
        </datalist>
        {options.map((u, i) => (
          <div className="form-grid unit-editor" key={i}>
            <Field label={i === 0 ? 'Base unit' : 'Unit'}>
              <input
                required
                list="shop-units"
                disabled={i === 0 && !!row}
                value={u.unit}
                onChange={(e) => edit(i, { unit: e.target.value })}
              />
            </Field>
            <Field label="Base factor">
              <input
                required
                type="number"
                min=".000001"
                step="any"
                value={u.factor}
                disabled={i === 0}
                onChange={(e) => edit(i, { factor: Number(e.target.value) })}
              />
            </Field>
            {(['retail', 'wholesale', 'special', 'purchase'] as const)
              .filter(
                (key) => key !== 'purchase' || permitted(session, 'costs'),
              )
              .map((k) => (
                <Field key={k} label={k[0].toUpperCase() + k.slice(1)}>
                  <input
                    type="number"
                    min="0"
                    step=".01"
                    value={(u[k] || 0) / 100}
                    onChange={(e) => edit(i, { [k]: paisa(e.target.value) })}
                  />
                </Field>
              ))}
            {i > 0 && (
              <Button
                onClick={() =>
                  setOptions((old) => old.filter((_, index) => index !== i))
                }
              >
                Remove unit
              </Button>
            )}
          </div>
        ))}
        <div className="actions">
          <Button
            onClick={() =>
              setOptions((o) => [
                ...o,
                { unit: '', factor: 1, retail: 0, wholesale: 0 },
              ])
            }
          >
            <Plus size={16} /> Add unit
          </Button>
          <button className="primary" disabled={saving}>
            Save product
          </button>
        </div>
      </form>
    </SidePanel>
  )
}
export function Movements({ rows }: { rows: Row[] }) {
  const [query, set] = useState('')
  const [day, setDay] = useState('')
  const products = new Map(
    active(rows, 'product').map((p) => [p.id, p.data.name]),
  )
  const data = active(rows, 'movement')
    .filter((row) => !day || row.data.date === day)
    .filter((r) =>
      matches(
        query,
        products.get(r.data.product || ''),
        r.data.reason,
        r.data.ref,
      ),
    )
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
  return (
    <>
      <Page
        title="Stock movements"
        subtitle="Review every stock entry by material and reference."
      />
      <Panel title="Movement history">
        <WeekFilter selected={day} setSelected={setDay} />
        <div className="toolbar">
          <input
            placeholder="Search material or movement"
            value={query}
            onChange={(e) => set(e.target.value)}
          />
        </div>
        <GridTable
          head={['Date', 'Product', 'Type', 'Quantity', 'Reference', 'User']}
          body={data.slice(0, 500).map((r) => [
            dayLabel(r.data.date || shopDay()),
            products.get(r.data.product || ''),
            r.data.reason,
            <b
              className={(r.data.qty || 0) < 0 ? 'danger-text' : 'success-text'}
            >
              {(r.data.qty || 0) > 0 ? '+' : ''}
              {Number((r.data.qty || 0).toFixed(4))}
            </b>,
            rows.find((x) => x.id === r.data.ref)?.data.code ||
              r.data.ref?.slice(0, 8),
            r.created_by.slice(0, 8),
          ])}
        />
      </Panel>
    </>
  )
}
export function Rates({ rows, session }: { rows: Row[]; session: Session }) {
  const cats = active(rows, 'category'),
    [category, setCategory] = useState(''),
    [query, setQuery] = useState(''),
    [draft, setDraft] = useState<Record<string, number>>({}),
    [printing, setPrinting] = useState(false)
  const products = active(rows, 'product').filter(
    (p) =>
      !p.data.inactive &&
      (!category || p.data.category === category) &&
      matches(
        query,
        p.data.name,
        p.data.code,
        p.data.brand,
        cats.find((c) => c.id === p.data.category)?.data.name,
      ),
  )
  const save = async () => {
    try {
      await commit(session, (current) => {
        if (!permitted(session, 'rates')) throw Error('Owner access required.')
        const changes: Change[] = []
        for (const p of active(current, 'product')) {
          let changed = false
          const units = p.data.units?.map((u, i) => {
            const updated = { ...u }
            for (const k of [
              'retail',
              'wholesale',
              'special',
              'purchase',
            ] as const) {
              const rate = draft[p.id + '|' + i + '|' + k]
              if (rate === undefined || rate === u[k]) continue
              if (rate < 0) throw Error('Rates must be nonnegative.')
              changed = true
              updated[k] = rate
              changes.push({
                kind: 'rate',
                data: {
                  product: p.id,
                  unit: u.unit,
                  amount: rate,
                  status: k,
                  date: shopDay(),
                },
              })
            }
            return updated
          })
          if (changed)
            changes.push({
              id: p.id,
              kind: 'product',
              data: { ...p.data, units },
            })
        }
        return { changes, result: null }
      })
      setDraft({})
      toast.success('Rates saved.')
    } catch (e) {
      toast.error((e as Error).message)
    }
  }
  const printHead = ['Material', 'Unit', 'Retail', 'Wholesale', 'Special'],
    printRows = products.flatMap((p) =>
      (p.data.units || []).map((u) => [
        p.data.name,
        u.unit,
        money(u.retail),
        money(u.wholesale),
        u.special ? money(u.special) : '—',
      ]),
    )
  return (
    <>
      <Page
        title="Update rates"
        subtitle="Edit today's rates in one table."
        actions={
          <>
            <Button
              onClick={() => {
                setPrinting(true)
                setTimeout(() => window.print(), 100)
              }}
            >
              Print rate list
            </Button>
            <Button primary onClick={() => void save()}>
              Save changes <kbd>F8</kbd>
            </Button>
          </>
        }
      />
      <div
        onKeyDown={(event) => {
          if (event.key !== 'F8' || event.repeat) return
          event.preventDefault()
          void save()
        }}
      >
        <Panel title="Rates by category">
          <div className="toolbar">
            <SearchInput
              label="Search materials or SR"
              value={query}
              onChange={setQuery}
            />
            <select
              aria-label="Category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            >
              <option value="">All categories</option>
              {cats.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.data.name}
                </option>
              ))}
            </select>
            <Link to="/products">Manage products</Link>
          </div>
          <GridTable
            keyboardNavigation
            head={[
              'Material',
              'Unit',
              'Retail',
              'Wholesale',
              'Special',
              'Purchase',
            ]}
            body={products.flatMap((p) =>
              (p.data.units || []).map((u, i) => [
                p.data.name,
                u.unit,
                ...(
                  ['retail', 'wholesale', 'special', 'purchase'] as const
                ).map((k) => {
                  const key = p.id + '|' + i + '|' + k
                  return (
                    <input
                      aria-label={p.data.name + ' ' + u.unit + ' ' + k}
                      onFocus={(event) => event.currentTarget.select()}
                      className={draft[key] !== undefined ? 'changed' : ''}
                      type="number"
                      min="0"
                      step=".01"
                      value={(draft[key] ?? u[k] ?? 0) / 100}
                      onChange={(e) =>
                        setDraft({ ...draft, [key]: paisa(e.target.value) })
                      }
                    />
                  )
                }),
              ]),
            )}
          />
        </Panel>
      </div>
      {printing && (
        <Print
          shop={active(rows, 'settings').find((r) => r.data.ref === 'shop')}
          title="Rate list"
          head={printHead}
          rows={printRows}
        />
      )}
    </>
  )
}
