import { createPortal } from 'react-dom'
import {
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from 'react'
import { Package } from 'lucide-react'
import { toast } from 'sonner'
import {
  Badge,
  Button,
  Field,
  GridTable,
  WorkflowPage,
} from '../../components/ui'
import {
  active,
  matches,
  money,
  paisa,
  shopDay,
  summarizeStock,
  uid,
  type Change,
  type Data,
  type Row,
} from '../../lib/db'
import {
  commit,
  movement,
  permitted,
  type Session,
} from '../sales/transactions'
import { categorySubcategories } from './catalog'

type Draft = {
  key: string
  product: string
  name: string
  code: string
  category: string
  subcategory: string
  unit: string
  rates: NonNullable<Data['units']>
  qty: string
  weight: string
  fields: NonNullable<Data['customFields']>
}

const blank = (): Draft => ({
  key: uid(),
  product: '',
  name: '',
  code: '',
  category: '',
  subcategory: '',
  unit: 'Bag',
  rates: [{ unit: 'Bag', factor: 1, retail: 0, wholesale: 0, purchase: 0 }],
  qty: '',
  weight: '',
  fields: [],
})

export function StockEntry({
  rows,
  session,
  close,
}: {
  rows: Row[]
  session: Session
  close: () => void
}) {
  const [drafts, setDrafts] = useState(() => [blank()])
  const [search, setSearch] = useState<{
    key: string
    term: string
    index: number
  }>()
  const [details, setDetails] = useState<string>()
  const [fields, setFields] = useState<NonNullable<Data['customFields']>>([])
  const [saving, setSaving] = useState(false)
  const pending = useRef(false)
  const grid = useRef<HTMLDivElement>(null)
  const categories = active(rows, 'category').filter(
    (row) => !row.data.inactive,
  )
  const products = active(rows, 'product').filter((row) => !row.data.inactive)
  const inventory = useMemo(() => summarizeStock(rows), [rows])
  const editableRates = (
    ['retail', 'wholesale', 'special', 'purchase'] as const
  ).filter((rate) => rate !== 'purchase' || permitted(session, 'costs'))
  const update = (key: string, patch: Partial<Draft>) =>
    setDrafts((old) =>
      old.map((line) => (line.key === key ? { ...line, ...patch } : line)),
    )
  const focusProduct = (key: string) =>
    requestAnimationFrame(() =>
      grid.current
        ?.querySelector<HTMLInputElement>('[data-product-entry="' + key + '"]')
        ?.focus(),
    )
  const addRow = () => {
    const line = blank()
    setDrafts((old) => [...old, line])
    focusProduct(line.key)
  }
  function choose(line: Draft, product: Row) {
    update(line.key, {
      product: product.id,
      name: product.data.name || '',
      code: product.data.code || '',
      category: product.data.category || '',
      subcategory: product.data.subcategoryId || '',
      unit: product.data.unit || 'Bag',
      rates: product.data.units || line.rates,
    })
    setSearch(undefined)
    focusProduct(line.key)
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending.current || !permitted(session, 'stock-edit')) return
    const driver = String(
      new FormData(event.currentTarget).get('driver') || '',
    ).trim()
    pending.current = true
    setSaving(true)
    try {
      const used = drafts.filter(
        (line) =>
          line.name.trim() ||
          line.code.trim() ||
          line.product ||
          line.qty ||
          line.weight,
      )
      if (!used.length) throw Error('Enter at least one product.')
      await commit(session, (current) => {
        const existing = active(current, 'product')
        const categoryRows = active(current, 'category')
        const codes = new Set(
          existing.map((row) => row.data.code?.toLowerCase()),
        )
        const seen = new Set<string>()
        const changes: Change[] = []
        const date = shopDay()
        for (const line of used) {
          const product = existing.find((row) => row.id === line.product)
          if (line.product && (!product || product.data.inactive))
            throw Error('Select an active product.')
          const id = product?.id || uid()
          if (seen.has(id))
            throw Error('Enter a product only once per stock entry.')
          seen.add(id)
          const name = line.name.trim(),
            code = line.code.trim()
          const category = categoryRows.find((row) => row.id === line.category)
          const subcategory = categorySubcategories(category).find(
            (entry) => entry.id === line.subcategory && !entry.inactive,
          )
          if (
            !product &&
            (!name ||
              !code ||
              !category ||
              category.data.inactive ||
              !line.unit.trim())
          )
            throw Error(
              'New products need a name, SR number, category, and unit.',
            )
          if (!product && codes.has(code.toLowerCase()))
            throw Error('This SR number is already used: ' + code)
          codes.add(code.toLowerCase())
          const qty = Number(line.qty)
          const weightKg = line.weight === '' ? undefined : Number(line.weight)
          if (
            !Number.isFinite(qty) ||
            qty < 0 ||
            (weightKg !== undefined &&
              (!Number.isFinite(weightKg) || weightKg < 0))
          )
            throw Error('Enter valid quantities and weights.')
          const rates = line.rates.map((rate, index) =>
            index === 0 ? { ...rate, unit: line.unit.trim() } : rate,
          )
          if (
            rates.some(
              (rate) =>
                !rate.unit.trim() ||
                !Number.isFinite(rate.factor) ||
                rate.factor <= 0,
            ) ||
            new Set(rates.map((rate) => rate.unit.trim().toLowerCase()))
              .size !== rates.length
          )
            throw Error('Enter distinct units and positive conversion factors.')
          const customFields = [...fields, ...line.fields]
            .filter((field) => field.label.trim())
            .map((field) => ({
              label: field.label.trim(),
              value: field.value.trim(),
            }))
          const metadata = {
            driver: driver || product?.data.driver,
            weightKg: weightKg ?? product?.data.weightKg,
            customFields: customFields.length
              ? customFields
              : product?.data.customFields,
          }
          changes.push({
            id,
            kind: 'product',
            data: {
              ...product?.data,
              ...(!product && {
                name,
                code,
                category: category?.id,
                subcategoryId: subcategory?.id,
                unit: line.unit.trim(),
              }),
              units: rates,
              ...metadata,
            },
          })
          if (qty) {
            const entry = movement(
              id,
              qty,
              Math.round(qty * (rates[0].purchase || 0)),
              id,
              date,
              product ? 'stock intake' : 'opening',
            )
            changes.push({
              ...entry,
              data: {
                ...entry.data,
                driver: driver || undefined,
                weightKg,
                customFields,
              },
            })
          }
          for (const rate of rates) {
            if (
              rate.retail !==
              product?.data.units?.find((unit) => unit.unit === rate.unit)
                ?.retail
            ) {
              changes.push({
                kind: 'rate',
                data: {
                  product: id,
                  unit: rate.unit,
                  amount: rate.retail,
                  date,
                },
              })
            }
          }
        }
        return { changes, result: undefined }
      })
      toast.success(used.length === 1 ? 'Product saved' : 'Products saved')
      close()
    } catch (error) {
      toast.error((error as Error).message)
    } finally {
      pending.current = false
      setSaving(false)
    }
  }

  return (
    <WorkflowPage title="Add product" close={close}>
      <form
        onSubmit={save}
        onKeyDown={(event) => {
          if (event.key === 'F8' || event.key === 'F6') {
            event.preventDefault()
            if (event.repeat) return
            if (event.key === 'F8') event.currentTarget.requestSubmit()
            else addRow()
          }
        }}
      >
        <div className="toolbar">
          <Field label="Driver name">
            <input name="driver" />
          </Field>
          <Button onClick={addRow}>
            Add product row <kbd>F6</kbd>
          </Button>
          <button type="submit" className="primary" disabled={saving}>
            Save products <kbd>F8</kbd>
          </button>
        </div>
        <div
          ref={grid}
          className="stock-entry-grid"
          onKeyDown={(event) => {
            if (
              event.defaultPrevented ||
              event.key !== 'ArrowDown' ||
              event.altKey ||
              event.ctrlKey ||
              event.metaKey ||
              event.shiftKey
            )
              return
            const target = event.target
            if (!(target instanceof HTMLElement)) return
            const row = target.closest('tr')
            if (!row || row.nextElementSibling || !row.closest('tbody')) return
            event.preventDefault()
            const last = drafts.at(-1)
            if (!last || (!last.name.trim() && !last.product)) return
            addRow()
          }}
        >
          <GridTable
            keyboardNavigation
            head={[
              'Product',
              'SR number',
              'Category',
              'Subcategory',
              'Unit',
              ...editableRates.map(
                (rate) => rate[0].toUpperCase() + rate.slice(1),
              ),
              'In stock',
              'Quantity to add',
              'Weight (kg)',
              'Actions',
            ]}
            body={drafts.map((line, position) => {
              const number = position + 1
              const picker = search?.key === line.key ? search : undefined
              const results = picker
                ? products
                    .filter((product) =>
                      matches(
                        picker.term,
                        product.data.name,
                        product.data.code,
                      ),
                    )
                    .slice(0, 8)
                : []
              const subcategories = categorySubcategories(
                categories.find((row) => row.id === line.category),
              ).filter((entry) => !entry.inactive)
              return [
                <div className="stock-product-cell">
                  <input
                    autoFocus={position === 0}
                    aria-label={'Product name ' + number}
                    role="combobox"
                    aria-autocomplete="list"
                    aria-expanded={!!picker && results.length > 0}
                    aria-controls={
                      picker && results.length
                        ? 'stock-options-' + line.key
                        : undefined
                    }
                    aria-activedescendant={
                      picker && results[picker.index]
                        ? 'stock-options-' + line.key + '-' + picker.index
                        : undefined
                    }
                    onClick={() => {
                      if (!picker)
                        setSearch({ key: line.key, term: '', index: 0 })
                    }}
                    data-product-entry={line.key}
                    placeholder="Type a name or search products"
                    value={picker?.term ?? line.name}
                    onChange={(event) => {
                      const term = event.target.value
                      if (!line.product) update(line.key, { name: term })
                      setSearch({ key: line.key, term, index: -1 })
                    }}
                    onBlur={(event) => {
                      if (
                        !event.currentTarget.parentElement?.contains(
                          event.relatedTarget,
                        )
                      )
                        setSearch(undefined)
                    }}
                    onKeyDown={(event) => {
                      if (event.key === 'Escape' && picker) {
                        event.preventDefault()
                        event.stopPropagation()
                        setSearch(undefined)
                      }
                      if (event.key === 'Enter') {
                        event.preventDefault()
                        if (!picker)
                          setSearch({ key: line.key, term: '', index: 0 })
                        else if (results[picker.index])
                          choose(line, results[picker.index])
                        else setSearch(undefined)
                      }
                      if (
                        picker &&
                        results.length &&
                        ['ArrowUp', 'ArrowDown'].includes(event.key)
                      ) {
                        event.preventDefault()
                        const step = event.key === 'ArrowDown' ? 1 : -1
                        setSearch({
                          ...picker,
                          index: Math.min(
                            results.length - 1,
                            Math.max(0, picker.index + step),
                          ),
                        })
                      }
                    }}
                  />
                  {picker && results.length > 0 && (
                    <ProductDropdown
                      anchor={() =>
                        grid.current?.querySelector<HTMLInputElement>(
                          '[data-product-entry="' + line.key + '"]',
                        )
                      }
                      id={'stock-options-' + line.key}
                      products={results}
                      stock={inventory}
                      selected={picker.index}
                      choose={(product) => choose(line, product)}
                    />
                  )}
                </div>,
                <input
                  aria-label={'SR number ' + number}
                  readOnly={!!line.product}
                  value={line.code}
                  onChange={(event) =>
                    update(line.key, { code: event.target.value })
                  }
                />,
                <select
                  aria-label={'Category ' + number}
                  disabled={!!line.product}
                  value={line.category}
                  onChange={(event) =>
                    update(line.key, {
                      category: event.target.value,
                      subcategory: '',
                    })
                  }
                >
                  <option value="">Select category</option>
                  {categories.map((row) => (
                    <option key={row.id} value={row.id}>
                      {row.data.name}
                    </option>
                  ))}
                </select>,
                <select
                  aria-label={'Subcategory ' + number}
                  disabled={!!line.product}
                  value={line.subcategory}
                  onChange={(event) =>
                    update(line.key, { subcategory: event.target.value })
                  }
                >
                  <option value="">No subcategory</option>
                  {subcategories.map((entry) => (
                    <option key={entry.id} value={entry.id}>
                      {entry.name}
                    </option>
                  ))}
                </select>,
                <input
                  aria-label={'Unit ' + number}
                  readOnly={!!line.product}
                  value={line.unit}
                  onChange={(event) =>
                    update(line.key, { unit: event.target.value })
                  }
                />,
                ...editableRates.map((rate) => (
                  <input
                    aria-label={rate + ' rate ' + number}
                    type="number"
                    min="0"
                    step=".01"
                    value={(line.rates[0][rate] || 0) / 100}
                    onFocus={(event) => event.currentTarget.select()}
                    onChange={(event) =>
                      update(line.key, {
                        rates: [
                          {
                            ...line.rates[0],
                            [rate]: paisa(event.target.value),
                          },
                          ...line.rates.slice(1),
                        ],
                      })
                    }
                  />
                )),
                inventory.get(line.product)?.qty || 0,
                <input
                  aria-label={'Quantity to add ' + number}
                  type="number"
                  min="0"
                  step="any"
                  value={line.qty}
                  onChange={(event) =>
                    update(line.key, { qty: event.target.value })
                  }
                />,
                <input
                  aria-label={'Weight (kg) ' + number}
                  type="number"
                  min="0"
                  step="any"
                  value={line.weight}
                  onChange={(event) =>
                    update(line.key, { weight: event.target.value })
                  }
                />,
                <div className="actions">
                  <Button
                    onClick={() =>
                      setDetails(details === line.key ? undefined : line.key)
                    }
                  >
                    Units and fields
                  </Button>
                  <Button
                    onClick={() => {
                      setDrafts((old) =>
                        old.length > 1
                          ? old.filter((entry) => entry.key !== line.key)
                          : [blank()],
                      )
                      setSearch(undefined)
                    }}
                  >
                    Remove
                  </Button>
                </div>,
              ]
            })}
          />
        </div>
        {drafts
          .filter((line) => line.key === details)
          .map((line) => (
            <section key={line.key}>
              <h3>Additional units</h3>
              {line.rates.slice(1).map((unit, offset) => {
                const index = offset + 1
                const editUnit = (patch: Partial<typeof unit>) =>
                  update(line.key, {
                    rates: line.rates.map((rate, position) =>
                      position === index ? { ...rate, ...patch } : rate,
                    ),
                  })
                return (
                  <div className="toolbar" key={index}>
                    <Field label="Unit">
                      <input
                        required
                        value={unit.unit}
                        onChange={(event) =>
                          editUnit({ unit: event.target.value })
                        }
                      />
                    </Field>
                    <Field label="Base factor">
                      <input
                        required
                        type="number"
                        min=".000001"
                        step="any"
                        value={unit.factor}
                        onChange={(event) =>
                          editUnit({ factor: Number(event.target.value) })
                        }
                      />
                    </Field>
                    {editableRates.map((rate) => (
                      <Field key={rate} label={rate}>
                        <input
                          type="number"
                          min="0"
                          step=".01"
                          value={(unit[rate] || 0) / 100}
                          onChange={(event) =>
                            editUnit({ [rate]: paisa(event.target.value) })
                          }
                        />
                      </Field>
                    ))}
                    <Button
                      onClick={() =>
                        update(line.key, {
                          rates: line.rates.filter(
                            (_, position) => position !== index,
                          ),
                        })
                      }
                    >
                      Remove unit
                    </Button>
                  </div>
                )
              })}
              <Button
                onClick={() =>
                  update(line.key, {
                    rates: [
                      ...line.rates,
                      { unit: '', factor: 1, retail: 0, wholesale: 0 },
                    ],
                  })
                }
              >
                Add unit
              </Button>
            </section>
          ))}
        {details && drafts.some((line) => line.key === details) && (
          <FieldEditor
            title="Product fields"
            fields={drafts.find((line) => line.key === details)?.fields || []}
            change={(next) => update(details, { fields: next })}
          />
        )}
        <FieldEditor
          title="Stock entry fields"
          fields={fields}
          change={setFields}
        />
      </form>
    </WorkflowPage>
  )
}

function ProductDropdown({
  anchor,
  id,
  products,
  stock,
  selected,
  choose,
}: {
  anchor: () => HTMLInputElement | null | undefined
  id: string
  products: Row[]
  stock: ReturnType<typeof summarizeStock>
  selected: number
  choose: (product: Row) => void
}) {
  const dropdown = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const position = () => {
      const input = anchor()
      const panel = dropdown.current
      if (!input || !panel) return
      const rect = input.getBoundingClientRect()
      const width = Math.min(Math.max(rect.width, 470), window.innerWidth - 16)
      const below = window.innerHeight - rect.bottom - 8
      const above = rect.top - 8
      const openAbove = below < 180 && above > below
      panel.style.width = width + 'px'
      panel.style.left =
        Math.max(8, Math.min(rect.left, window.innerWidth - width - 8)) + 'px'
      panel.style.maxHeight =
        Math.max(0, Math.min(260, openAbove ? above : below)) + 'px'
      panel.style.top = openAbove ? '' : rect.bottom + 4 + 'px'
      panel.style.bottom = openAbove
        ? window.innerHeight - rect.top + 4 + 'px'
        : ''
    }
    position()
    window.addEventListener('scroll', position, true)
    window.addEventListener('resize', position)
    return () => {
      window.removeEventListener('scroll', position, true)
      window.removeEventListener('resize', position)
    }
  }, [anchor])
  useLayoutEffect(() => {
    const panel = dropdown.current
    const option = panel?.children[selected]
    if (!(option instanceof HTMLElement) || !panel) return
    if (option.offsetTop < panel.scrollTop) panel.scrollTop = option.offsetTop
    const bottom = option.offsetTop + option.offsetHeight
    if (bottom > panel.scrollTop + panel.clientHeight)
      panel.scrollTop = bottom - panel.clientHeight
  }, [selected, products])
  return createPortal(
    <div
      id={id}
      ref={dropdown}
      className="stock-product-options"
      role="listbox"
      aria-label="Matching products"
    >
      {products.map((product, index) => (
        <button
          id={id + '-' + index}
          key={product.id}
          type="button"
          tabIndex={-1}
          role="option"
          aria-selected={index === selected}
          className={index === selected ? 'picker-row selected' : 'picker-row'}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => choose(product)}
        >
          <span className="avatar">
            <Package size={17} />
          </span>
          <span>
            <b>{product.data.name}</b>
            <small>{product.data.code}</small>
          </span>
          <Badge>
            {Number((stock.get(product.id)?.qty || 0).toFixed(4))}{' '}
            {product.data.unit}
          </Badge>
          <strong>{money(product.data.units?.[0]?.retail)}</strong>
        </button>
      ))}
    </div>,
    document.body,
  )
}

function FieldEditor({
  title,
  fields,
  change,
}: {
  title: string
  fields: NonNullable<Data['customFields']>
  change: (fields: NonNullable<Data['customFields']>) => void
}) {
  return (
    <section>
      <h3>{title}</h3>
      {fields.map((field, index) => (
        <div className="toolbar" key={index}>
          <Field label="Field name">
            <input
              autoFocus
              required
              value={field.label}
              onChange={(event) =>
                change(
                  fields.map((item, position) =>
                    position === index
                      ? { ...item, label: event.target.value }
                      : item,
                  ),
                )
              }
            />
          </Field>
          <Field label="Field value">
            <input
              value={field.value}
              onChange={(event) =>
                change(
                  fields.map((item, position) =>
                    position === index
                      ? { ...item, value: event.target.value }
                      : item,
                  ),
                )
              }
            />
          </Field>
          <Button
            onClick={() =>
              change(fields.filter((_, position) => position !== index))
            }
          >
            Remove field
          </Button>
        </div>
      ))}
      <Button onClick={() => change([...fields, { label: '', value: '' }])}>
        Add custom field
      </Button>
    </section>
  )
}
