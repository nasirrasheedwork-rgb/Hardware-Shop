import { active, defaults, shopDay, uid, type Change, type Row } from './index'
import { banks } from './banks'
import {
  availableMethods,
  commit,
  movement,
  ledger,
  postDocument,
  type Session,
} from '../../features/sales/transactions'
const catalog = [
  [
    'Cement',
    'DG Khan OPC',
    'Lucky OPC',
    'Bestway OPC',
    'Maple Leaf White',
    'Fauji SRC',
  ],
  [
    'Plastic',
    'PVC Pipe 1 inch',
    'PVC Pipe 2 inch',
    'Plastic Sheet Clear',
    'Polythene Bags',
    'Damp Proof Sheet',
  ],
  [
    'Chips',
    'White Chips No. 0',
    'Zebra Chips No. 1',
    'Black Chips No. 2',
    'Ziarat Chips No. 3',
    'Mixed Chips No. 4',
  ],
  [
    'Powder',
    'Marble Powder',
    'Chalk Powder',
    'Plaster of Paris',
    'Wall Putty',
    'Gypsum Powder',
  ],
  [
    'Color',
    'Red Oxide',
    'Yellow Oxide',
    'Black Oxide',
    'Green Oxide',
    'Blue Oxide',
  ],
]
export function seedCategories(s: Session) {
  return commit(s, (rows) => ({
    changes: defaults
      .filter(
        ([name]) => !active(rows, 'category').some((r) => r.data.name === name),
      )
      .map(([name, color]) => ({ kind: 'category', data: { name, color } })),
    result: undefined,
  }))
}
export const demoDataVersion = '2'

const sampleBanks = [
  { name: 'HBL (Demo)', amount: 12500000 },
  { name: 'MCB (Demo)', amount: 8500000 },
  { name: 'Meezan Bank (Demo)', amount: 6500000 },
]

async function seedDemoBanks(session: Session) {
  const key = 'demo-bank-samples'
  if (await session.db.sync_meta.get(key)) return
  await commit(session, (rows) => ({
    changes: sampleBanks
      .filter(
        (bank) =>
          !rows.some(
            (row) =>
              row.kind === 'settings' &&
              !row.deleted_at &&
              row.data.ref === 'bank' &&
              row.data.name?.toLowerCase() === bank.name.toLowerCase(),
          ),
      )
      .map((bank) => ({
        kind: 'settings',
        demo: true,
        data: { ...bank, ref: 'bank', note: 'Sample opening balance' },
      })),
    result: null,
  }))
  await session.db.sync_meta.put({ key, value: '1' })
}

async function seedDemoBankTransactions(session: Session) {
  const key = 'demo-bank-transactions'
  if (await session.db.sync_meta.get(key)) return

  const rows = await session.db.records.toArray()
  if (!availableMethods(rows).includes('Bank')) return
  const supplier = active(rows, 'supplier').find(
    (row) => row.demo && !row.data.inactive,
  )
  const product = active(rows, 'product').find(
    (row) => row.demo && !row.data.inactive && row.data.code === 'D-101',
  )
  const unit = product?.data.units?.[0]
  if (!supplier || !product || !unit?.purchase || !unit.retail) return

  const demoSession: Session = {
    ...session,
    owner: true,
    permissions: undefined,
  }
  for (const [index, sample] of sampleBanks.entries()) {
    const bank = banks(rows).find(
      (row) => row.demo && row.data.name === sample.name,
    )
    if (!bank) continue
    for (const kind of ['purchase', 'sale'] as const) {
      const purchase = kind === 'purchase'
      const qty = purchase ? 5 + index : 2 + index
      const rate = Math.max(
        100,
        Math.round((purchase ? unit.purchase : unit.retail) / 100) * 100,
      )
      await postDocument(
        demoSession,
        {
          date: shopDay(
            new Date(Date.now() - (purchase ? index + 1 : index) * 864e5),
          ),
          supplier: purchase ? supplier.id : undefined,
          lines: [
            {
              product: product.id,
              name: product.data.name || '',
              unit: unit.unit,
              factor: unit.factor,
              qty,
              rate,
              discount: 0,
              total: qty * rate,
            },
          ],
          splits: [{ method: 'Bank', bank: bank.id, amount: qty * rate }],
        },
        kind,
        undefined,
        false,
        true,
      )
    }
  }
  await session.db.sync_meta.put({ key, value: '1' })
}

export function initializeDemo(session: Session) {
  const { db } = session
  return db.transaction(
    'rw',
    db.records,
    db.sync_queue,
    db.sync_meta,
    async () => {
      const initialized = await db.sync_meta.get('initialized')
      if (initialized?.value === demoDataVersion) {
        await seedDemoBanks(session)
        await seedDemoBankTransactions(session)
        return
      }
      await db.records.clear()
      await db.sync_queue.clear()
      await db.sync_meta.clear()
      await seedDemoRecords(session)
      await db.sync_meta.put({ key: 'initialized', value: demoDataVersion })
    },
  )
}

export function seedDemo(s: Session) {
  return s.db.transaction(
    'rw',
    s.db.records,
    s.db.sync_queue,
    s.db.sync_meta,
    () => seedDemoRecords(s),
  )
}
async function seedDemoRecords(s: Session) {
  await seedCategories(s)
  const created = await commit(s, (rows) => {
    if (rows.some((r) => r.demo && !r.deleted_at))
      throw Error('Demo records are already loaded.')
    const date = shopDay(new Date(Date.now() - 7 * 864e5)),
      changes: Change[] = [],
      products: {
        id: string
        name: string
        unit: string
        rate: number
        group: number
      }[] = [],
      customers: string[] = []
    catalog.forEach(([category, ...names], group) =>
      names.forEach((entry, i) => {
        const id = uid(),
          cat = active(rows, 'category').find(
            (r) => r.data.name === category,
          )?.id
        const unit = group === 0 ? 'Bag' : group === 1 ? 'Piece' : 'Kg',
          retail = [132500, 58000, 8500, 4200, 46500][group] + i * 1300,
          cost = Math.round(retail * 0.76),
          qty = i === 4 ? 8 : 120 + i * 40
        const name = entry + ' (Demo)'
        const units = [
          {
            unit,
            factor: 1,
            retail,
            wholesale: Math.round(retail * 0.95),
            purchase: cost,
          },
        ]
        if (unit === 'Kg')
          for (const [u, f] of [
            ['Bag', 25],
            ['Maund', 40],
            ['Ton', 1000],
          ] as const)
            units.push({
              unit: u,
              factor: f,
              retail: retail * f,
              wholesale: Math.round(retail * 0.95) * f,
              purchase: cost * f,
            })
        changes.push({
          id,
          kind: 'product',
          data: {
            name,
            code: 'D-' + (group + 1) + String(i + 1).padStart(2, '0'),
            category: cat,
            unit,
            min: 20,
            units,
            subcategoryId:
              'default-' +
              [
                [0, 0, 0, 2, 1],
                [1, 1, 0, 2, 0],
                [0, 1, 2, 3, 4],
                [0, 1, 2, 3, 2],
                [0, 1, 2, 3, 5],
              ][group][i],
          },
          demo: true,
        })
        changes.push({
          ...movement(id, qty, qty * cost, id, date, 'opening'),
          demo: true,
        })
        products.push({ id, name, unit, rate: retail, group })
      }),
    )
    for (const [i, name] of [
      'Ahmed Builders',
      'Bilal Khan',
      'Hassan Traders',
      'Imran Mason',
      'Usman & Sons',
    ].entries()) {
      const id = uid()
      customers.push(id)
      changes.push({
        id,
        kind: 'customer',
        demo: true,
        data: {
          name: name + ' (Demo)',
          phone: '0300000000' + i,
          partyType: [
            'Builder/Company',
            'Regular',
            'Contractor',
            'Mason',
            'Regular',
          ][i],
          limit: 25000000,
        },
      })
      if (i % 2 === 0)
        changes.push({
          ...ledger(id, (i + 1) * 387000, id, date, 'Opening balance'),
          demo: true,
        })
    }
    changes.push({
      kind: 'customer',
      demo: true,
      data: {
        name: 'Gulberg Renovations (Demo)',
        partyType: 'Contractor',
        phone: '03000000005',
      },
    })
    for (const name of [
      'National Cement Supply',
      'Al Noor Materials',
      'Pak Stone Supply',
    ])
      changes.push({
        kind: 'supplier',
        demo: true,
        data: { name: name + ' (Demo)' },
      })
    return { changes, result: { products, customers } }
  })
  await s.db.sync_meta.bulkDelete([
    'demo-bank-samples',
    'demo-bank-transactions',
  ])
  await seedDemoBanks(s)
  for (let day = 6; day >= 0; day--)
    for (let i = 0; i < 3; i++) {
      const p =
        created.products[((6 - day) * 7 + i * 5) % created.products.length]
      const qty = 1 + i,
        total = p.rate * qty,
        date = shopDay(new Date(Date.now() - day * 864e5))
      await postDocument(
        s,
        {
          customer: created.customers[(day + i) % 5],
          date,
          lines: [
            {
              product: p.id,
              name: p.name,
              unit: p.unit,
              qty,
              factor: 1,
              rate: p.rate,
              total,
              discount: 0,
            },
          ],
          splits: [
            {
              method: 'Cash',
              amount: i === 0 ? total : i === 1 ? Math.floor(total / 2) : 0,
            },
          ],
        },
        'sale',
        undefined,
        true,
        true,
      )
    }
  await seedDemoBankTransactions(s)
}
export async function clearDemo(s: Session) {
  await commit(s, (rows) => ({
    changes: rows
      .filter((r) => r.demo && !r.deleted_at)
      .map((r) => ({
        id: r.id,
        kind: r.kind,
        data: r.data,
        demo: true,
        remove: true,
      })),
    result: undefined,
  }))
}
export const isDemo = (rows: Row[]) => rows.some((r) => r.demo && !r.deleted_at)
