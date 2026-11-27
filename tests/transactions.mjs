import 'fake-indexeddb/auto'
import assert from 'node:assert/strict'
import { createServer } from 'vite'
const local = new Map()
globalThis.localStorage = {
  getItem: (k) => local.get(k) || null,
  setItem: (k, v) => local.set(k, v),
}
const vite = await createServer({
  configFile: false,
  server: { middlewareMode: true },
  appType: 'custom',
})
try {
  const { openShop, uid, stock, balance, active } = await vite.ssrLoadModule(
    '/src/lib/db/index.ts',
  )
  const {
    commit,
    movement,
    postDocument,
    postPayment,
    reverseDocument,
    chequeStatus,
    cashTotal,
  } = await vite.ssrLoadModule('/src/features/sales/transactions.ts')
  const db = openShop('test'),
    session = { db, actor: uid(), owner: true, cloud: true }
  const product = uid(),
    customer = uid(),
    supplier = uid(),
    date = '2026-11-26'
  await commit(session, () => ({
    changes: [
      {
        id: product,
        kind: 'product',
        data: {
          name: 'White chips',
          unit: 'Kg',
          units: [
            { unit: 'Kg', factor: 1, retail: 10000, wholesale: 9000 },
            { unit: 'Bag', factor: 25, retail: 250000, wholesale: 225000 },
            { unit: 'Maund', factor: 40, retail: 400000, wholesale: 360000 },
          ],
        },
      },
      {
        id: customer,
        kind: 'customer',
        data: { name: 'Builder', phone: '03000000000' },
      },
      { id: supplier, kind: 'supplier', data: { name: 'Quarry' } },
      movement(product, 100, 600000, product, date, 'opening'),
    ],
    result: null,
  }))
  const line = (unit, qty, rate) => ({
    product,
    name: 'White chips',
    unit,
    qty,
    rate,
    factor: 1,
    discount: 0,
    total: Math.round(rate * qty),
  })
  const rows = () => db.records.toArray()
  const sale = await postDocument(
    session,
    {
      date,
      customer,
      lines: [
        line('Maund', 1, 400000),
        line('Bag', 1, 250000),
        line('Kg', 2.5, 10000),
      ],
    },
    'sale',
  )
  assert.equal(stock(await rows(), product), 32.5)
  assert.equal(balance(await rows(), customer), 675000)
  const original = (await db.records.get(sale)).data
  assert.equal(
    original.lines.reduce((a, l) => a + l.cost, 0),
    405000,
  )
  assert.equal((await db.records.get(sale)).data.code, 'THU-26-11-HE01')
  const cash = await postPayment(session, {
    date,
    party: customer,
    amount: 150000,
    method: 'Cash',
  })
  assert.equal((await db.records.get(cash)).data.code, 'THU-26-11-HE02')
  const cheque = await postPayment(session, {
    date,
    party: customer,
    amount: 50000,
    method: 'Cheque',
    due: date,
    cheque: '1001',
  })
  assert.equal(balance(await rows(), customer), 475000)
  await chequeStatus(session, cheque, 'Bounced')
  assert.equal(balance(await rows(), customer), 525000)
  await reverseDocument(session, sale, [0.5, 0, 0], 'Partial return')
  assert.equal(stock(await rows(), product), 52.5)
  await reverseDocument(session, sale, [], 'Void remaining items', true)
  assert.equal(stock(await rows(), product), 100)
  assert.equal(balance(await rows(), customer), -150000)
  await postDocument(
    session,
    {
      date,
      supplier,
      lines: [line('Kg', 50, 8000)],
      splits: [{ method: 'Cash', amount: 50000 }],
    },
    'purchase',
  )
  await commit(session, () => ({
    changes: [{ kind: 'expense', data: { date, amount: 10000, cash: -10000 } }],
    result: null,
  }))
  assert.equal(stock(await rows(), product), 150)
  assert.equal(balance(await rows(), supplier), 350000)
  assert.equal(cashTotal(await rows(), '9999-12-31'), 90000)
  assert.equal((await db.records.get(cash)).data.method, 'Cash')
  assert.equal(active(await rows(), 'return').length, 2)
  assert.equal(await db.sync_queue.count(), 9)
  await db.delete()
  console.log(
    'Converted stock, COGS, credit, cheque bounce, partial return, void, purchase, expense and queue passed.',
  )
} finally {
  await vite.close()
}
