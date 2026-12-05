import Dexie, { type Table } from 'dexie'
export type Kind =
  | 'category'
  | 'product'
  | 'customer'
  | 'supplier'
  | 'sale'
  | 'quotation'
  | 'held'
  | 'purchase'
  | 'return'
  | 'purchase_return'
  | 'movement'
  | 'ledger'
  | 'payment'
  | 'expense'
  | 'close'
  | 'settings'
  | 'audit'
  | 'rate'
  | 'cheque_event'
export interface Line {
  product: string
  sr?: string
  name: string
  unit: string
  qty: number
  factor: number
  rate: number
  discount: number
  total: number
  cost?: number
}
export interface Data {
  name?: string
  code?: string
  category?: string
  color?: string
  subcategory?: string
  subcategoryId?: string
  subcategories?: { id: string; name: string; inactive?: boolean }[]
  paymentMethods?: string[]
  staffRoleName?: string
  staffPermissions?: string[]
  brand?: string
  grade?: string
  unit?: string
  min?: number
  inactive?: boolean
  phone?: string
  address?: string
  cnic?: string
  partyType?: string
  limit?: number
  note?: string
  reason?: string
  method?: string
  bank?: string
  creditBank?: string
  invoice?: string
  invoiceBalanceAfter?: number
  udharPurchases?: { sale?: string; date: string; amount: number }[]
  status?: string
  date?: string
  product?: string
  customer?: string
  supplier?: string
  party?: string
  ref?: string
  qty?: number
  value?: number
  cash?: number
  amount?: number
  paid?: number
  expected?: number
  total?: number
  subtotal?: number
  charges?: number
  discount?: number
  rounding?: number
  lines?: Line[]
  splits?: { method: string; amount: number; bank?: string }[]
  units?: {
    unit: string
    factor: number
    retail: number
    wholesale: number
    special?: number
    purchase?: number
  }[]
  vehicle?: string
  driver?: string
  weightKg?: number
  customFields?: { label: string; value: string }[]
  site?: string
  cheque?: string
  due?: string
  footer?: string
  negative?: boolean
  old?: Data
  after?: Data
  format?: string
  ntn?: string
  logo?: string
  bill?: string
  delivery?: number
  labour?: number
  other?: number
  nearest?: boolean
  showPrevious?: boolean
  previousBalance?: number
  nextBalance?: number
}
export interface Row {
  id: string
  kind: Kind
  created_at: string
  updated_at: string
  deleted_at: string | null
  device_id: string
  created_by: string
  synced: boolean
  demo: boolean
  data: Data
}
export interface Pending {
  seq?: number
  batch: string
  rows: Row[]
  attempts: number
  retryAt: number
  error?: string
}
class ShopDB extends Dexie {
  records!: Table<Row, string>
  sync_queue!: Table<Pending, number>
  sync_meta!: Table<{ key: string; value: string }, string>
  constructor(name: string) {
    super(name)
    this.version(1).stores({
      records: 'id,kind,updated_at,created_at,[kind+created_at]',
      sync_queue: '++seq,batch',
      sync_meta: 'key',
    })
  }
}
export const device =
  localStorage.getItem('hardware-device') || crypto.randomUUID()
localStorage.setItem('hardware-device', device)
export const shopDay = (date: Date | string = new Date()) =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Karachi',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(date))
export const weekdayLabel = (day: string) =>
  new Intl.DateTimeFormat('en-GB', {
    weekday: 'short',
    timeZone: 'UTC',
  }).format(new Date(day + 'T12:00:00Z'))
export const dayLabel = (day: string) => day.split('-').reverse().join('-')
export const money = (p = 0) =>
  'Rs ' + (p / 100).toLocaleString('en-PK', { maximumFractionDigits: 2 })
export const paisa = (value: FormDataEntryValue | null | number | undefined) =>
  Math.round(Number(value || 0) * 100)
export const num = (value: FormDataEntryValue | null | undefined) =>
  Number(value || 0)
export const words = (query: string) => query.trim().toLowerCase()
export const matches = (query: string, ...fields: (string | undefined)[]) =>
  words(query)
    .split(/\s+/)
    .every((word) => fields.join(' ').toLowerCase().includes(word))
export const uid = () => crypto.randomUUID()
export const openShop = (scope = 'local') => new ShopDB('hardware-erp-' + scope)
export type Database = ReturnType<typeof openShop>
export const active = (rows: Row[], kind: Kind) =>
  rows.filter((row) => row.kind === kind && !row.deleted_at)
export const stock = (rows: Row[], id: string) =>
  active(rows, 'movement')
    .filter((r) => r.data.product === id)
    .reduce((a, r) => a + (r.data.qty || 0), 0)
export const balance = (rows: Row[], id: string) =>
  active(rows, 'ledger')
    .filter((r) => r.data.party === id)
    .reduce((a, r) => a + (r.data.amount || 0), 0)
export const summarizeStock = (rows: Row[]) => {
  const result = new Map<string, { qty: number; value: number }>()
  for (const row of active(rows, 'movement')) {
    const { product, qty = 0, value = 0 } = row.data
    if (!product) continue
    const old = result.get(product) || { qty: 0, value: 0 }
    result.set(product, { qty: old.qty + qty, value: old.value + value })
  }
  return result
}
export const defaults = [
  ['Cement', '#64748b'],
  ['Plastic', '#0ea5e9'],
  ['Chips', '#8b5cf6'],
  ['Powder', '#f59e0b'],
  ['Color', '#ec4899'],
]
export interface Change {
  kind: Kind
  data: Data
  id?: string
  remove?: boolean
  demo?: boolean
}
export async function mutate<T>(
  db: Database,
  actor: string,
  work: (
    rows: Row[],
    number: (date?: string) => Promise<string>,
  ) =>
    | { changes: Change[]; result: T }
    | Promise<{ changes: Change[]; result: T }>,
  cloud: boolean,
) {
  return db.transaction(
    'rw',
    db.records,
    db.sync_queue,
    db.sync_meta,
    async () => {
      const rows = await db.records.toArray()
      const number = async (date = shopDay()) => {
        const parsed = new Date(date + 'T12:00:00Z')
        if (
          !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
          !Number.isFinite(parsed.getTime()) ||
          parsed.toISOString().slice(0, 10) !== date
        )
          throw Error('Choose a valid document date.')
        const shop = rows.find(
          (row) =>
            row.kind === 'settings' &&
            !row.deleted_at &&
            row.data.ref === 'shop',
        )
        const names =
          (shop?.data.name || 'Hardware ERP')
            .normalize('NFKD')
            .match(/[A-Za-z]+/g) || []
        const prefix = (
          names.length > 1
            ? (names[0]?.charAt(0) || '') + (names[1]?.charAt(0) || '')
            : names[0]?.slice(0, 2) || 'HE'
        )
          .toUpperCase()
          .padEnd(2, 'X')
        const base =
          weekdayLabel(date).toUpperCase() +
          '-' +
          date.slice(8) +
          '-' +
          date.slice(5, 7) +
          '-' +
          prefix
        const key = 'slip-counter:' + date
        let latest = Number((await db.sync_meta.get(key))?.value || 0)
        for (const row of rows) {
          if (row.data.date !== date) continue
          const used = row.data.code?.match(
            /^[A-Z]{3}-\d{2}-\d{2}-[A-Z]{2}(\d+)$/,
          )
          if (used) latest = Math.max(latest, Number(used[1]))
        }
        const next = latest + 1
        await db.sync_meta.put({ key, value: String(next) })
        return base + String(next).padStart(2, '0')
      }
      const { changes, result } = await work(rows, number)
      const before = new Map(rows.map((row) => [row.id, row]))
      let latest = Number((await db.sync_meta.get('write-clock'))?.value || 0)
      for (const change of changes) {
        const prior = change.id ? before.get(change.id) : undefined
        if (prior) latest = Math.max(latest, Date.parse(prior.updated_at))
      }
      const timestamp = Math.max(Date.now(), latest + 1)
      const at = new Date(timestamp).toISOString()
      if (changes.length)
        await db.sync_meta.put({ key: 'write-clock', value: String(timestamp) })
      const records: Row[] = []
      for (const change of changes) {
        const old = change.id ? before.get(change.id) : undefined
        const row: Row = {
          id: change.id || uid(),
          kind: change.kind,
          created_at: old?.created_at || at,
          updated_at: at,
          deleted_at: change.remove ? at : null,
          created_by: old?.created_by || actor,
          device_id: device,
          synced: !cloud,
          demo: change.demo ?? old?.demo ?? false,
          data: change.data,
        }
        records.push(row)
        if (change.kind !== 'audit')
          records.push({
            ...row,
            id: uid(),
            kind: 'audit',
            created_by: actor,
            deleted_at: change.remove && row.demo ? at : null,
            data: {
              name: change.kind,
              status: change.remove ? 'Removed' : old ? 'Updated' : 'Created',
              ref: row.id,
              note: row.data.name || row.data.code || row.data.reason,
              old: old?.data,
              after: change.remove ? undefined : row.data,
            },
          })
      }
      await db.records.bulkPut(records)
      if (cloud && records.length)
        await db.sync_queue.add({
          batch: uid(),
          rows: records,
          attempts: 0,
          retryAt: 0,
        })
      return result
    },
  )
}
export function backupDownload(name: string, contents: BlobPart, type: string) {
  const href = URL.createObjectURL(new Blob([contents], { type }))
  const a = document.createElement('a')
  a.href = href
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(href), 1000)
}
export async function backup(db: Database) {
  const data = await db.transaction(
    'r',
    db.records,
    db.sync_queue,
    db.sync_meta,
    async () => ({
      version: 1,
      records: await db.records.toArray(),
      queue: await db.sync_queue.toArray(),
      meta: await db.sync_meta.toArray(),
    }),
  )
  backupDownload(
    'hardware-erp-' + shopDay() + '.json',
    JSON.stringify(data),
    'application/json',
  )
}
export async function restore(db: Database, file: File) {
  const data = JSON.parse(await file.text())
  if (
    data.version !== 1 ||
    !Array.isArray(data.records) ||
    !Array.isArray(data.queue) ||
    !Array.isArray(data.meta) ||
    !data.records.every(
      (r: Row) =>
        typeof r.id === 'string' &&
        typeof r.kind === 'string' &&
        typeof r.updated_at === 'string' &&
        r.data,
    )
  )
    throw Error('Choose a valid Hardware ERP backup.')
  await db.transaction(
    'rw',
    db.records,
    db.sync_queue,
    db.sync_meta,
    async () => {
      await db.records.clear()
      await db.sync_queue.clear()
      await db.sync_meta.clear()
      await db.records.bulkPut(data.records)
      await db.sync_queue.bulkPut(data.queue)
      await db.sync_meta.bulkPut(data.meta)
    },
  )
}
