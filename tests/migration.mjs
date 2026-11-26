import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'
const pg = new PGlite()
const account = '00000000-0000-4000-8000-000000000001',
  outsider = '00000000-0000-4000-8000-000000000002'
await pg.exec(`
 create role anon; create role authenticated; create schema auth;
 create table auth.users(id uuid primary key);
 create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
 create function auth.jwt() returns jsonb language sql stable as $$ select current_setting('request.jwt.claims',true)::jsonb $$;
 grant usage on schema auth to authenticated;
 insert into auth.users values ('${account}'),('${outsider}');
`)
await pg.exec(
  await fs.readFile(
    new URL('../supabase/migrations/0001_hardware.sql', import.meta.url),
    'utf8',
  ),
)
const impersonate = async (id, role) => {
  await pg.query(
    "select set_config('request.jwt.claim.sub',$1,false),set_config('request.jwt.claims',$2,false)",
    [id, JSON.stringify({ app_metadata: { hardware_role: role } })],
  )
  await pg.exec('set role authenticated')
}
await impersonate(account, 'owner')
const id = '00000000-0000-4000-8000-000000000003',
  device = '00000000-0000-4000-8000-000000000004'
const product = {
  id,
  kind: 'product',
  created_at: '2026-01-01T00:00:00.000Z',
  updated_at: '2026-01-01T00:00:00.000Z',
  deleted_at: null,
  device_id: device,
  created_by: account,
  demo: false,
  data: { name: 'Chips' },
}
const push = (batch, records) =>
  pg.query('select hardware_push($1,$2)', [batch, JSON.stringify(records)])
const pull = async (after = '0') =>
  (await pg.query('select * from hardware_pull($1)', [after])).rows
const batch = () => crypto.randomUUID()
const first = batch()
await push(first, [product])
await push(first, [product])
const initial = await pull()
assert.equal(initial.length, 1)
await push(batch(), [
  {
    ...product,
    updated_at: '2026-01-02T00:00:00.000Z',
    data: { name: 'White chips' },
  },
])
const updated = await pull(initial[0].version)
assert.equal(updated[0].record.data.name, 'White chips')
const otherDevice = crypto.randomUUID(),
  movement = (id, device_id, qty) => ({
    ...product,
    id,
    kind: 'movement',
    device_id,
    data: { product: product.id, qty },
  })
await push(batch(), [movement(crypto.randomUUID(), device, 100)])
await push(batch(), [movement(crypto.randomUUID(), device, -40)])
await push(batch(), [movement(crypto.randomUUID(), otherDevice, -25)])
assert.equal(
  (await pull())
    .filter((r) => r.record.kind === 'movement')
    .reduce((n, r) => n + r.record.data.qty, 0),
  35,
)
await pg.query('select hardware_snapshot()')
assert.equal((await pg.query('select * from hardware_backups')).rows.length, 1)
await impersonate(outsider, 'owner')
assert.equal((await pull()).length, 0)
await impersonate(account, 'staff')
assert.equal((await pull()).length, 0)
await assert.rejects(push(batch(), [product]), /Owner access required/)
await pg.close()
console.log(
  'Migration, tenant isolation, replay, changes, combined device stock and snapshot passed.',
)
